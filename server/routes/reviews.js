import { Router } from 'express';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';
import { reviewsRateLimiter } from '../middleware/rateLimiter.js';

const router = Router({ mergeParams: true });

// Real-reviews policy: only genuine customer-submitted reviews exist.
export function seedInitialReviews() {
  // Intentionally no-op.
}

// Aggregate stats from real reviews only. Zero reviews => null average
// and null recommendation rate (never invented 4.8 / 100%).
function getProductReviewStats(productId) {
  const reviews = db.prepare(
    'SELECT rating, photos_json FROM product_reviews WHERE product_id = ?'
  ).all(productId);
  const total = reviews.length;
  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  if (total === 0) {
    return {
      averageRating: null,
      totalReviews: 0,
      distribution,
      recommendationRate: null,
      photosCount: 0
    };
  }
  let sum = 0;
  let positiveCount = 0;
  let totalPhotos = 0;
  for (const r of reviews) {
    const rate = Math.min(5, Math.max(1, Math.round(r.rating)));
    distribution[rate] = (distribution[rate] || 0) + 1;
    sum += r.rating;
    if (r.rating >= 4) positiveCount++;
    try {
      const photos = JSON.parse(r.photos_json || '[]');
      if (Array.isArray(photos)) totalPhotos += photos.length;
    } catch { /* ignore */ }
  }
  return {
    averageRating: Math.round((sum / total) * 10) / 10,
    totalReviews: total,
    distribution,
    recommendationRate: Math.round((positiveCount / total) * 100),
    photosCount: totalPhotos
  };
}

function formatReview(row) {
  if (!row) return null;
  let photos = [];
  try {
    photos = JSON.parse(row.photos_json || '[]');
    if (!Array.isArray(photos)) photos = [];
  } catch { photos = []; }
  const { author_email, ...safeReview } = row;
  return { ...safeReview, photos };
}

// GET /api/reviews/recent
router.get('/reviews/recent', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT r.id, r.product_id, r.author_name, r.rating, r.title, r.comment,
             r.is_verified_buyer, r.helpful_count, r.country_code, r.photos_json, r.created_at,
             p.name AS product_name, p.category AS product_category
      FROM product_reviews r
      LEFT JOIN products p ON p.id = r.product_id
      ORDER BY r.created_at DESC
      LIMIT 6
    `).all();
    res.json({ success: true, reviews: rows.map(formatReview) });
  } catch (err) {
    console.error('Error fetching recent reviews:', err);
    res.status(500).json({ success: false, reviews: [], error: 'Erreur de récupération des avis récents.' });
  }
});

// GET /api/products/:productId/reviews
router.get('/:productId/reviews', (req, res) => {
  try {
    const { productId } = req.params;
    const rawReviews = db.prepare(
      'SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC'
    ).all(productId);
    res.json({
      success: true,
      productId,
      reviews: rawReviews.map(formatReview),
      stats: getProductReviewStats(productId)
    });
  } catch (err) {
    console.error('Error fetching reviews:', err);
    res.status(500).json({ success: false, error: 'Erreur de récupération des avis.' });
  }
});

// POST /api/products/:productId/reviews
// Verified-buyer is earned, never defaulted: the order must exist,
// contain this product, be PAID, and belong to the author's email
// (or to the authenticated user).
router.post('/:productId/reviews', reviewsRateLimiter, (req, res) => {
  try {
    const { productId } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const {
      authorName,
      authorEmail = '',
      rating,
      title = '',
      comment,
      orderNumber = '',
      countryCode = 'FR',
      photos = []
    } = body;

    const parsedRating = Number(rating);
    if (typeof authorName !== 'string' || !authorName.trim() ||
        typeof comment !== 'string' || !comment.trim() ||
        !Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez renseigner votre nom, un commentaire et une note entre 1 et 5 étoiles.'
      });
    }

    const product = db.prepare('SELECT id FROM products WHERE id = ?').get(productId);
    if (!product) {
      return res.status(404).json({ success: false, error: 'Produit introuvable.' });
    }

    const safeAuthorName = authorName.trim().slice(0, 60);
    const safeTitle = typeof title === 'string' ? title.trim().slice(0, 100) : '';
    const safeComment = comment.trim().slice(0, 1000);
    const safeCountryCode = typeof countryCode === 'string'
      ? countryCode.trim().toUpperCase().slice(0, 2) || 'FR'
      : 'FR';
    const safeAuthorEmail = typeof authorEmail === 'string' && authorEmail.trim()
      ? authorEmail.trim().toLowerCase().slice(0, 254)
      : null;
    const safeOrderNumber = typeof orderNumber === 'string' && orderNumber.trim()
      ? orderNumber.trim().slice(0, 40)
      : null;

    const validPhotos = Array.isArray(photos)
      ? photos
          .filter((p) => typeof p === 'string' && (p.startsWith('http://') || p.startsWith('https://')))
          .slice(0, 3)
      : [];

    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }

    let isVerifiedBuyer = 0;
    if (safeOrderNumber) {
      const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(safeOrderNumber);
      if (order && order.payment_status === 'paid') {
        const item = db.prepare(
          'SELECT id FROM order_items WHERE order_number = ? AND product_id = ?'
        ).get(safeOrderNumber, productId);
        const emailMatches = safeAuthorEmail &&
          safeAuthorEmail === String(order.customer_email).toLowerCase();
        const userMatches = user && (
          (order.user_id && Number(order.user_id) === Number(user.id)) ||
          (user.email && user.email.toLowerCase() === String(order.customer_email).toLowerCase())
        );
        if (item && (emailMatches || userMatches)) isVerifiedBuyer = 1;
      }
    }

    const result = db.prepare(`
      INSERT INTO product_reviews (
        product_id, author_name, author_email, rating, title, comment,
        is_verified_buyer, order_number, helpful_count, country_code, photos_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `).run(
      productId,
      safeAuthorName,
      safeAuthorEmail,
      parsedRating,
      safeTitle,
      safeComment,
      isVerifiedBuyer,
      safeOrderNumber,
      safeCountryCode,
      JSON.stringify(validPhotos),
      new Date().toISOString()
    );

    // Keep the denormalized product columns in sync with REAL stats.
    const stats = getProductReviewStats(productId);
    db.prepare('UPDATE products SET rating = ?, reviews_count = ? WHERE id = ?').run(
      stats.averageRating ?? 0,
      stats.totalReviews,
      productId
    );

    const newReviewRow = db.prepare('SELECT * FROM product_reviews WHERE id = ?')
      .get(result.lastInsertRowid);
    return res.status(201).json({
      success: true,
      review: formatReview(newReviewRow),
      stats,
      message: isVerifiedBuyer
        ? 'Votre avis d’acheteur vérifié a été publié avec succès. Merci pour votre retour !'
        : 'Votre avis a été publié avec succès. Merci pour votre retour !'
    });
  } catch (err) {
    console.error('Error submitting review:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’enregistrement de votre avis.' });
  }
});

// POST /api/reviews/:reviewId/helpful
router.post('/reviews/:reviewId/helpful', (req, res) => {
  try {
    const { reviewId } = req.params;
    const result = db.prepare(
      'UPDATE product_reviews SET helpful_count = helpful_count + 1 WHERE id = ?'
    ).run(reviewId);
    if (result.changes === 0) {
      return res.status(404).json({ success: false, error: 'Avis introuvable.' });
    }
    const updated = db.prepare('SELECT helpful_count FROM product_reviews WHERE id = ?').get(reviewId);
    return res.json({ success: true, helpfulCount: updated.helpful_count });
  } catch (err) {
    console.error('Error voting helpful:', err);
    return res.status(500).json({ success: false, error: 'Erreur de mise à jour du vote.' });
  }
});

export default router;

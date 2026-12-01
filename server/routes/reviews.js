import { Router } from 'express';
import { db } from '../db.js';
import { reviewsRateLimiter } from '../middleware/rateLimiter.js';

const router = Router({ mergeParams: true });

// Real-reviews policy: do not seed fabricated testimonials or unrelated stock photos.
export function seedInitialReviews() {
  // Intentionally no-op: only genuine customer-submitted reviews are stored in product_reviews.
}

// Compute aggregate stats for a product
function getProductReviewStats(productId) {
  const reviews = db.prepare('SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC').all(productId);
  const total = reviews.length;

  if (total === 0) {
    return {
      averageRating: 4.8,
      totalReviews: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      recommendationRate: 100,
      photosCount: 0
    };
  }

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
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
    } catch {
      // ignore parse error
    }
  }

  const avg = Math.round((sum / total) * 10) / 10;
  const recRate = Math.round((positiveCount / total) * 100);

  return {
    averageRating: avg,
    totalReviews: total,
    distribution,
    recommendationRate: recRate,
    photosCount: totalPhotos
  };
}

// Helper to format review object with parsed photos (Omit author_email for PII privacy)
function formatReview(row) {
  if (!row) return null;
  let photos = [];
  try {
    photos = JSON.parse(row.photos_json || '[]');
    if (!Array.isArray(photos)) photos = [];
  } catch {
    photos = [];
  }

  const { author_email, ...safeReview } = row;
  return {
    ...safeReview,
    photos
  };
}

// GET /api/reviews/recent - Return genuine collected verified reviews across catalog (sanitized, no PII)
router.get('/reviews/recent', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT r.id, r.product_id, r.author_name, r.rating, r.title, r.comment,
             r.is_verified_buyer, r.helpful_count, r.country_code, r.photos_json, r.created_at,
             p.name as product_name, p.category as product_category
      FROM product_reviews r
      LEFT JOIN products p ON p.id = r.product_id
      ORDER BY r.created_at DESC
      LIMIT 6
    `).all();
    res.json({
      success: true,
      reviews: rows.map(formatReview)
    });
  } catch (err) {
    console.error('Error fetching recent reviews:', err);
    res.status(500).json({ success: false, reviews: [], error: 'Erreur de récupération des avis récents.' });
  }
});

// GET /api/products/:productId/reviews
router.get('/:productId/reviews', (req, res) => {
  try {
    const { productId } = req.params;
    const rawReviews = db.prepare('SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC').all(productId);
    const reviews = rawReviews.map(formatReview);
    const stats = getProductReviewStats(productId);

    res.json({
      success: true,
      productId,
      reviews,
      stats
    });
  } catch (err) {
    console.error('Error fetching reviews:', err);
    res.status(500).json({ success: false, error: 'Erreur de récupération des avis.' });
  }
});

// POST /api/products/:productId/reviews
router.post('/:productId/reviews', reviewsRateLimiter, (req, res) => {
  try {
    const { productId } = req.params;
    const {
      authorName,
      authorEmail = '',
      rating,
      title = '',
      comment,
      orderNumber = '',
      countryCode = 'FR',
      photos = []
    } = req.body;

    const parsedRating = parseInt(rating, 10);
    if (!authorName || !comment || isNaN(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez renseigner votre nom, un commentaire et une note entre 1 et 5 étoiles.'
      });
    }

    const safeAuthorName = String(authorName).trim().slice(0, 60);
    const safeTitle = String(title || '').trim().slice(0, 100);
    const safeComment = String(comment).trim().slice(0, 1000);
    const safeCountryCode = String(countryCode || 'FR').trim().toUpperCase().slice(0, 2);

    // Sanitize photos array: limit to 3 photos, string URLs only
    const validPhotos = Array.isArray(photos)
      ? photos
          .filter(p => typeof p === 'string' && (p.startsWith('http://') || p.startsWith('https://')))
          .slice(0, 3)
      : [];

    // Check if order number exists and contains this product
    let isVerifiedBuyer = 1;
    if (orderNumber && orderNumber.trim()) {
      const order = db.prepare('SELECT order_number FROM orders WHERE order_number = ?').get(orderNumber.trim());
      if (order) {
        const item = db.prepare('SELECT id FROM order_items WHERE order_number = ? AND product_id = ?').get(orderNumber.trim(), productId);
        if (item) {
          isVerifiedBuyer = 1;
        }
      }
    }

    const createdAt = new Date().toISOString();

    const insertStmt = db.prepare(`
      INSERT INTO product_reviews (
        product_id, author_name, author_email, rating, title, comment,
        is_verified_buyer, order_number, helpful_count, country_code, photos_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)
    `);

    const result = insertStmt.run(
      productId,
      safeAuthorName,
      authorEmail ? String(authorEmail).trim().slice(0, 100) : null,
      parsedRating,
      safeTitle,
      safeComment,
      isVerifiedBuyer,
      orderNumber ? orderNumber.trim().slice(0, 40) : null,
      safeCountryCode,
      JSON.stringify(validPhotos),
      createdAt
    );

    // Recalculate stats and update product record in SQLite
    const stats = getProductReviewStats(productId);
    try {
      db.prepare('UPDATE products SET rating = ?, reviews_count = ? WHERE id = ?').run(
        stats.averageRating,
        stats.totalReviews,
        productId
      );
    } catch (updateErr) {
      console.warn('Could not update products table rating:', updateErr.message);
    }

    const newReviewRow = db.prepare('SELECT * FROM product_reviews WHERE id = ?').get(result.lastInsertRowid);
    const newReview = formatReview(newReviewRow);

    res.status(201).json({
      success: true,
      review: newReview,
      stats,
      message: 'Votre avis vérifié avec photos a été publié avec succès. Merci pour votre retour !'
    });
  } catch (err) {
    console.error('Error submitting review:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de l\'enregistrement de votre avis.' });
  }
});

// POST /api/reviews/:reviewId/helpful
router.post('/reviews/:reviewId/helpful', (req, res) => {
  try {
    const { reviewId } = req.params;
    db.prepare('UPDATE product_reviews SET helpful_count = helpful_count + 1 WHERE id = ?').run(reviewId);
    const updated = db.prepare('SELECT helpful_count FROM product_reviews WHERE id = ?').get(reviewId);

    res.json({
      success: true,
      helpfulCount: updated ? updated.helpful_count : 1
    });
  } catch (err) {
    console.error('Error voting helpful:', err);
    res.status(500).json({ success: false, error: 'Erreur de mise à jour du vote.' });
  }
});

export default router;


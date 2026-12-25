import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';
import { reviewsRateLimiter } from '../middleware/rateLimiter.js';

const router = Router({ mergeParams: true });

// Real-reviews policy: only genuine customer-submitted reviews exist,
// and new submissions stay pending until an admin/support moderator
// approves them. Public lists and aggregates count approved only.
export function seedInitialReviews() {
  // Intentionally no-op.
}

let ensured = false;
export function ensureReviewModeration() {
  if (ensured) return;
  const cols = db.prepare('PRAGMA table_info(product_reviews)').all();
  if (cols.length > 0) {
    if (!cols.some((col) => col.name === 'status')) {
      // Existing rows become approved; new inserts set pending.
      db.exec("ALTER TABLE product_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
    }
    if (!cols.some((col) => col.name === 'moderated_at')) {
      db.exec('ALTER TABLE product_reviews ADD COLUMN moderated_at TEXT');
    }
    if (!cols.some((col) => col.name === 'moderated_by')) {
      db.exec('ALTER TABLE product_reviews ADD COLUMN moderated_by TEXT');
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS review_helpful_votes (
      review_id INTEGER NOT NULL,
      voter_key TEXT NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY (review_id, voter_key)
    );
  `);
  ensured = true;
}
ensureReviewModeration();

// Aggregate stats from APPROVED real reviews only. Zero reviews =>
// null average and null recommendation rate (never invented values).
function getProductReviewStats(productId) {
  const reviews = db.prepare(
    "SELECT rating, photos_json FROM product_reviews WHERE product_id = ? AND status = 'approved'"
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

export function syncProductReviewAggregate(productId) {
  const stats = getProductReviewStats(productId);
  db.prepare('UPDATE products SET rating = ?, reviews_count = ? WHERE id = ?').run(
    stats.averageRating ?? 0,
    stats.totalReviews,
    productId
  );
  return stats;
}

function formatReview(row) {
  if (!row) return null;
  let photos = [];
  try {
    photos = JSON.parse(row.photos_json || '[]');
    if (!Array.isArray(photos)) photos = [];
  } catch { photos = []; }
  const { author_email, moderated_by, ...safeReview } = row;
  return { ...safeReview, photos };
}

// Local rate limiter for helpful votes (per IP + path).
const helpfulHits = new Map();
function helpfulRateLimiter(req, res, next) {
  const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  const key = `${ip}:helpful`;
  const now = Date.now();
  let record = helpfulHits.get(key);
  if (!record || now - record.startTime > 10 * 60 * 1000) {
    record = { count: 1, startTime: now };
    helpfulHits.set(key, record);
  } else {
    record.count += 1;
  }
  if (record.count > 30) {
    return res.status(429).json({
      success: false,
      error: 'Trop de votes. Veuillez réessayer plus tard.'
    });
  }
  return next();
}

// GET /api/reviews/recent — approved only.
router.get('/reviews/recent', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT r.id, r.product_id, r.author_name, r.rating, r.title, r.comment,
             r.is_verified_buyer, r.helpful_count, r.country_code, r.photos_json, r.created_at,
             p.name AS product_name, p.category AS product_category
      FROM product_reviews r
      LEFT JOIN products p ON p.id = r.product_id
      WHERE r.status = 'approved'
      ORDER BY r.created_at DESC
      LIMIT 6
    `).all();
    res.json({ success: true, reviews: rows.map(formatReview) });
  } catch (err) {
    console.error('Error fetching recent reviews:', err);
    res.status(500).json({ success: false, reviews: [], error: 'Erreur de récupération des avis récents.' });
  }
});

// GET /api/products/:productId/reviews — approved only.
router.get('/:productId/reviews', (req, res) => {
  try {
    const { productId } = req.params;
    const rawReviews = db.prepare(
      "SELECT * FROM product_reviews WHERE product_id = ? AND status = 'approved' ORDER BY created_at DESC"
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

/**
 * POST /api/products/:productId/reviews
 * Submission requires an authenticated session OR a verified paid
 * order containing this product and matching the author email.
 * Verified-buyer is earned, never defaulted. New reviews are pending
 * moderation and are not public until approved.
 */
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

    for (const [field, value] of Object.entries({ authorName, authorEmail, title, comment, orderNumber, countryCode })) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return res.status(400).json({ success: false, error: `Champ ${field} invalide.` });
      }
    }
    if (photos !== undefined && !Array.isArray(photos)) {
      return res.status(400).json({ success: false, error: 'Photos invalides.' });
    }

    const parsedRating = Number(rating);
    if (typeof authorName !== 'string' || !authorName.trim() ||
        typeof comment !== 'string' || !comment.trim() ||
        !Number.isInteger(parsedRating) || parsedRating < 1 || parsedRating > 5) {
      return res.status(400).json({
        success: false,
        error: 'Veuillez renseigner votre nom, un commentaire et une note entre 1 et 5 étoiles.'
      });
    }
    if (comment.trim().length > 1000 || authorName.trim().length > 60
        || (typeof title === 'string' && title.trim().length > 100)) {
      return res.status(400).json({
        success: false,
        error: 'Votre avis dépasse la longueur maximale autorisée.'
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

    if (!user && !isVerifiedBuyer) {
      return res.status(403).json({
        success: false,
        error: 'Connectez-vous ou indiquez le numéro et l’email d’une commande payée contenant ce produit pour publier un avis.'
      });
    }

    const result = db.prepare(`
      INSERT INTO product_reviews (
        product_id, author_name, author_email, rating, title, comment,
        is_verified_buyer, order_number, helpful_count, country_code, photos_json, created_at, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'pending')
    `).run(
      productId,
      safeAuthorName,
      safeAuthorEmail || (user && user.email ? user.email.toLowerCase() : null),
      parsedRating,
      safeTitle,
      safeComment,
      isVerifiedBuyer,
      safeOrderNumber,
      safeCountryCode,
      JSON.stringify(validPhotos),
      new Date().toISOString()
    );

    // Pending reviews do not move the public aggregate.
    const stats = getProductReviewStats(productId);
    const newReviewRow = db.prepare('SELECT * FROM product_reviews WHERE id = ?')
      .get(result.lastInsertRowid);
    return res.status(201).json({
      success: true,
      review: formatReview(newReviewRow),
      stats,
      status: 'pending',
      message: 'Merci. Votre avis est en attente de modération et sera visible après validation.'
    });
  } catch (err) {
    console.error('Error submitting review:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’enregistrement de votre avis.' });
  }
});

// POST /api/reviews/:reviewId/helpful — one vote per voter (signed-in
// user id, otherwise a hash of the client IP). Repeat votes return
// the current count without incrementing.
router.post('/reviews/:reviewId/helpful', helpfulRateLimiter, (req, res) => {
  try {
    const reviewId = Number(req.params.reviewId);
    if (!Number.isInteger(reviewId) || reviewId < 1) {
      return res.status(404).json({ success: false, error: 'Avis introuvable.' });
    }
    const review = db.prepare(
      "SELECT id, helpful_count FROM product_reviews WHERE id = ? AND status = 'approved'"
    ).get(reviewId);
    if (!review) {
      return res.status(404).json({ success: false, error: 'Avis introuvable.' });
    }
    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const voterKey = user
      ? `user:${user.id}`
      : `ip:${crypto.createHash('sha256').update(String(ip)).digest('hex')}`;
    const inserted = db.prepare(`
      INSERT OR IGNORE INTO review_helpful_votes (review_id, voter_key, created_at)
      VALUES (?, ?, ?)
    `).run(reviewId, voterKey, new Date().toISOString());
    if (inserted.changes > 0) {
      db.prepare('UPDATE product_reviews SET helpful_count = helpful_count + 1 WHERE id = ?')
        .run(reviewId);
    }
    const updated = db.prepare('SELECT helpful_count FROM product_reviews WHERE id = ?').get(reviewId);
    return res.json({
      success: true,
      helpfulCount: updated.helpful_count,
      alreadyVoted: inserted.changes === 0
    });
  } catch (err) {
    console.error('Error voting helpful:', err);
    return res.status(500).json({ success: false, error: 'Erreur de mise à jour du vote.' });
  }
});

export default router;

// Customer alerts: back-in-stock subscriptions and abandoned-cart
// capture. Coordinator mounts this router at /api/alerts.
//
// Honesty rules: consent is explicit and required, cart totals are
// always recomputed from server product prices, responses to the
// back-in-stock endpoint are generic (no subscription enumeration),
// and nothing here sends email. Reminder sending lives in the admin
// routes and fails closed when email is unconfigured.

import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

let ensured = false;

export function ensureAlertTables() {
  if (ensured) return;
  // products.is_active is added lazily by the commerce modules; make
  // sure it exists before cart validation reads it.
  const cols = db.prepare('PRAGMA table_info(products)').all();
  if (cols.length > 0 && !cols.some((col) => col.name === 'is_active')) {
    db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS stock_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      product_id TEXT NOT NULL,
      consent INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'unsubscribed', 'notified')),
      unsubscribe_token_hash TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (email, product_id)
    );
    CREATE TABLE IF NOT EXISTS abandoned_carts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT NOT NULL,
      user_id INTEGER,
      items_json TEXT NOT NULL,
      subtotal REAL NOT NULL DEFAULT 0,
      consent INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'captured'
        CHECK (status IN ('captured', 'reminded', 'unsubscribed', 'converted')),
      access_token_hash TEXT,
      reminded_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_stock_alerts_product ON stock_alerts(product_id, status);
    CREATE INDEX IF NOT EXISTS idx_abandoned_carts_email ON abandoned_carts(email, status);
  `);
  ensured = true;
}

// Small local rate limiter (per IP + path), same trust model as the
// shared limiter: req.ip only, never a raw X-Forwarded-For header.
function makeRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const key = `${ip}:${req.baseUrl || ''}${req.path || ''}`;
    const now = Date.now();
    let record = hits.get(key);
    if (!record || now - record.startTime > windowMs) {
      record = { count: 1, startTime: now };
      hits.set(key, record);
    } else {
      record.count += 1;
    }
    if (record.count > max) {
      return res.status(429).json({
        success: false,
        error: 'Trop de demandes. Veuillez réessayer plus tard.'
      });
    }
    return next();
  };
}

const alertsRateLimiter = makeRateLimiter({ windowMs: 10 * 60 * 1000, max: 20 });

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function tokenMatches(candidate, storedHash) {
  if (typeof candidate !== 'string' || !candidate || !storedHash) return false;
  const a = Buffer.from(hashToken(candidate));
  const b = Buffer.from(String(storedHash));
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function parseEmail(value) {
  if (typeof value !== 'string') return null;
  const email = value.trim().toLowerCase().slice(0, 254);
  return EMAIL_REGEX.test(email) ? email : null;
}

const GENERIC_STOCK_MESSAGE = 'Si ce produit est épuisé, nous vous préviendrons par email dès son retour en stock.';

/**
 * POST /api/alerts/back-in-stock
 * Body: { email, productId, consent: true }
 * Generic response whether the subscription is new, a duplicate, or
 * the product does not exist. The unsubscribe token is returned once
 * for a new/reactivated subscription so the customer can opt out.
 */
router.post('/back-in-stock', alertsRateLimiter, (req, res) => {
  try {
    ensureAlertTables();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.email !== undefined && typeof body.email !== 'string') {
      return res.status(400).json({ success: false, error: 'Adresse email invalide.' });
    }
    if (body.productId !== undefined && typeof body.productId !== 'string' && typeof body.productId !== 'number') {
      return res.status(400).json({ success: false, error: 'Produit invalide.' });
    }
    const email = parseEmail(body.email);
    const productId = body.productId === undefined || body.productId === null
      ? ''
      : String(body.productId).trim().slice(0, 80);
    if (!email || !productId) {
      return res.status(400).json({ success: false, error: 'Email et produit requis.' });
    }
    if (body.consent !== true) {
      return res.status(400).json({
        success: false,
        error: 'Votre consentement est requis pour recevoir cette alerte.'
      });
    }

    const product = db.prepare('SELECT id FROM products WHERE id = ? OR slug = ? OR sku = ?')
      .get(productId, productId, productId);
    if (!product) {
      // Generic: do not confirm or deny catalogue details here.
      return res.json({ success: true, message: GENERIC_STOCK_MESSAGE });
    }

    const now = new Date().toISOString();
    const existing = db.prepare(
      'SELECT id, status FROM stock_alerts WHERE email = ? AND product_id = ?'
    ).get(email, product.id);
    if (existing && existing.status === 'active') {
      return res.json({ success: true, message: GENERIC_STOCK_MESSAGE });
    }
    const unsubscribeToken = newToken();
    if (existing) {
      db.prepare(`
        UPDATE stock_alerts
        SET status = 'active', consent = 1, unsubscribe_token_hash = ?, updated_at = ?
        WHERE id = ?
      `).run(hashToken(unsubscribeToken), now, existing.id);
    } else {
      db.prepare(`
        INSERT INTO stock_alerts
          (email, product_id, consent, status, unsubscribe_token_hash, created_at, updated_at)
        VALUES (?, ?, 1, 'active', ?, ?, ?)
      `).run(email, product.id, hashToken(unsubscribeToken), now, now);
    }
    return res.json({ success: true, message: GENERIC_STOCK_MESSAGE, unsubscribeToken });
  } catch (err) {
    console.error('Back-in-stock subscribe error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’inscription à l’alerte.' });
  }
});

/**
 * POST /api/alerts/abandoned-cart
 * Body: { email, consent: true, items: [{ id, quantity }] }
 * Items are validated and priced from the server catalogue. Returns
 * an access token the customer can use to read or unsubscribe.
 */
router.post('/abandoned-cart', alertsRateLimiter, (req, res) => {
  try {
    ensureAlertTables();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.email !== undefined && typeof body.email !== 'string') {
      return res.status(400).json({ success: false, error: 'Adresse email invalide.' });
    }
    const email = parseEmail(body.email);
    if (!email) {
      return res.status(400).json({ success: false, error: 'Adresse email invalide.' });
    }
    if (body.consent !== true) {
      return res.status(400).json({
        success: false,
        error: 'Votre consentement est requis pour enregistrer ce panier.'
      });
    }
    if (!Array.isArray(body.items) || body.items.length === 0 || body.items.length > 50) {
      return res.status(400).json({ success: false, error: 'Panier vide ou invalide.' });
    }

    const merged = new Map();
    for (const raw of body.items) {
      if (!raw || typeof raw !== 'object') {
        return res.status(400).json({ success: false, error: 'Article du panier invalide.' });
      }
      const lookup = typeof raw.id === 'string' || typeof raw.id === 'number'
        ? String(raw.id).trim().slice(0, 80)
        : '';
      const quantity = Number(raw.quantity ?? 1);
      if (!lookup || !Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
        return res.status(400).json({ success: false, error: 'Article du panier invalide.' });
      }
      const product = db.prepare(`
        SELECT id, name, price, image, is_active FROM products
        WHERE id = ? OR slug = ? OR sku = ?
      `).get(lookup, lookup, lookup);
      if (!product || product.is_active === 0) {
        return res.status(400).json({
          success: false,
          error: 'Un article de votre panier n’est plus disponible.'
        });
      }
      const existing = merged.get(product.id);
      if (existing) {
        existing.quantity += quantity;
        if (existing.quantity > 99) {
          return res.status(400).json({ success: false, error: 'Quantité invalide dans le panier.' });
        }
      } else {
        merged.set(product.id, {
          id: product.id,
          name: product.name,
          image: product.image || '',
          unitPrice: Number(product.price),
          quantity
        });
      }
    }
    const items = [...merged.values()];
    const subtotal = Math.round(
      items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0) * 100
    ) / 100;

    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }
    const accessToken = newToken();
    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO abandoned_carts
        (email, user_id, items_json, subtotal, consent, status, access_token_hash, created_at, updated_at)
      VALUES (?, ?, ?, ?, 1, 'captured', ?, ?, ?)
    `).run(
      email,
      user ? Number(user.id) : null,
      JSON.stringify(items),
      subtotal,
      hashToken(accessToken),
      now,
      now
    );
    return res.status(201).json({
      success: true,
      cart: { id: Number(result.lastInsertRowid), email, items, subtotal, status: 'captured' },
      accessToken,
      message: 'Panier enregistré. Vous pourrez le retrouver avec le lien reçu par email si les rappels sont activés.'
    });
  } catch (err) {
    console.error('Abandoned cart capture error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’enregistrement du panier.' });
  }
});

// GET /api/alerts/abandoned-cart/:id — own cart only, via access token
// (header x-cart-token preferred, query token for email links) or the
// authenticated owner session. Generic 404 otherwise.
router.get('/abandoned-cart/:id', alertsRateLimiter, (req, res) => {
  try {
    ensureAlertTables();
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ success: false, error: 'Panier introuvable.' });
    }
    const cart = db.prepare('SELECT * FROM abandoned_carts WHERE id = ?').get(id);
    if (!cart) {
      return res.status(404).json({ success: false, error: 'Panier introuvable.' });
    }
    const candidate = req.headers['x-cart-token']
      || (typeof req.query.token === 'string' ? req.query.token : '');
    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }
    const ownerSession = user && (
      (cart.user_id && Number(cart.user_id) === Number(user.id))
      || (user.email && user.email.toLowerCase() === cart.email.toLowerCase())
    );
    if (!ownerSession && !tokenMatches(candidate, cart.access_token_hash)) {
      return res.status(404).json({ success: false, error: 'Panier introuvable.' });
    }
    let items = [];
    try { items = JSON.parse(cart.items_json || '[]'); } catch { items = []; }
    return res.json({
      success: true,
      cart: {
        id: cart.id,
        email: cart.email,
        items,
        subtotal: Number(cart.subtotal),
        status: cart.status,
        remindedAt: cart.reminded_at,
        createdAt: cart.created_at
      }
    });
  } catch (err) {
    console.error('Abandoned cart fetch error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération du panier.' });
  }
});

/**
 * POST /api/alerts/unsubscribe
 * Body: { token } for a stock alert, or { cartId, token } for an
 * abandoned cart. Generic success response either way.
 */
router.post('/unsubscribe', alertsRateLimiter, (req, res) => {
  try {
    ensureAlertTables();
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    if (body.token !== undefined && typeof body.token !== 'string') {
      return res.status(400).json({ success: false, error: 'Lien de désinscription invalide.' });
    }
    const token = typeof body.token === 'string' ? body.token.trim() : '';
    if (!token) {
      return res.status(400).json({ success: false, error: 'Lien de désinscription invalide.' });
    }
    const now = new Date().toISOString();
    const tokenHash = hashToken(token);
    db.prepare(`
      UPDATE stock_alerts SET status = 'unsubscribed', updated_at = ?
      WHERE unsubscribe_token_hash = ? AND status = 'active'
    `).run(now, tokenHash);
    db.prepare(`
      UPDATE abandoned_carts SET status = 'unsubscribed', updated_at = ?
      WHERE access_token_hash = ? AND status IN ('captured', 'reminded')
    `).run(now, tokenHash);
    return res.json({
      success: true,
      message: 'Vous ne recevrez plus ces alertes.'
    });
  } catch (err) {
    console.error('Alerts unsubscribe error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la désinscription.' });
  }
});

export default router;

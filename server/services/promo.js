import crypto from 'node:crypto';
import { db } from '../db.js';

/**
 * Server-only promo validation and lifecycle.
 *
 * A code is only ever valid if a row exists in promo_codes (seeded from
 * server/data/promoCodes.json, or generated per-user for loyalty/newsletter).
 * There is no wildcard/prefix discount: invented codes are simply invalid.
 *
 * Lifecycle: validate (checkout) -> reservePromo (pending order created)
 * -> redeemPromo (payment confirmed, used_count++) or releasePromo
 * (order expired/failed, reservation deleted).
 */

export function normalizePromoCode(code) {
  return typeof code === 'string' ? code.trim().toUpperCase().slice(0, 64) : '';
}

export function normalizeEmail(email) {
  return typeof email === 'string' ? email.trim().toLowerCase().slice(0, 254) : '';
}

const GENERIC_INVALID = 'Ce code promo est invalide ou expiré.';

// expires_at may be a full ISO timestamp or a bare date (valid through
// the end of that day, UTC).
function expiryInstant(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T23:59:59.999Z`);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function startInstant(value) {
  if (!value) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return new Date(`${value}T00:00:00.000Z`);
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

function invalid(code, reason, message = GENERIC_INVALID) {
  return {
    valid: false,
    code,
    reason,
    discountAmount: 0,
    isFreeShipping: false,
    description: null,
    message
  };
}

/**
 * Validate a promo code against the DB.
 * opts.preview: cart-preview mode. Owner-bound codes still require the
 * matching email, but a per-email-limited code may preview without an
 * email (flagged requiresEmailAtCheckout; checkout enforces the limit).
 */
export function validatePromo({ code, subtotal = 0, email = '', preview = false } = {}) {
  const normalized = normalizePromoCode(code);
  const normalizedEmail = normalizeEmail(email);
  const amount = Number(subtotal);
  if (!normalized) return invalid(normalized, 'missing_code', 'Veuillez saisir un code promo.');
  if (!Number.isFinite(amount) || amount < 0) return invalid(normalized, 'invalid_subtotal');

  const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(normalized);
  if (!promo || !promo.is_active) return invalid(normalized, 'not_found');

  const now = new Date();
  const starts = startInstant(promo.starts_at);
  if (starts && now < starts) return invalid(normalized, 'not_started');
  const expires = expiryInstant(promo.expires_at);
  if (expires && now > expires) return invalid(normalized, 'expired');

  if (promo.min_amount && amount < Number(promo.min_amount)) {
    const missing = (Number(promo.min_amount) - amount).toFixed(2);
    return invalid(
      normalized,
      'min_amount',
      `Ce code est réservé aux paniers d'au moins ${Number(promo.min_amount).toFixed(2)} € (il vous manque ${missing} €).`
    );
  }

  // Owner-bound codes (loyalty/newsletter vouchers) only work for their owner.
  if (promo.owner_email) {
    if (!normalizedEmail || normalizedEmail !== String(promo.owner_email).toLowerCase()) {
      return invalid(normalized, 'owner_mismatch');
    }
  }

  // Global usage cap: redeemed (used_count) + currently reserved.
  if (promo.max_uses !== null && promo.max_uses !== undefined) {
    const reserved = db.prepare(
      "SELECT COUNT(*) AS c FROM promo_redemptions WHERE code = ? AND status = 'reserved'"
    ).get(normalized).c;
    if (Number(promo.used_count || 0) + reserved >= Number(promo.max_uses)) {
      return invalid(normalized, 'max_uses');
    }
  }

  let requiresEmailAtCheckout = false;
  if (promo.max_uses_per_email !== null && promo.max_uses_per_email !== undefined) {
    if (!normalizedEmail) {
      if (!preview) return invalid(normalized, 'email_required');
      requiresEmailAtCheckout = true;
    } else {
      const usedByEmail = db.prepare(
        'SELECT COUNT(*) AS c FROM promo_redemptions WHERE code = ? AND LOWER(email) = ?'
      ).get(normalized, normalizedEmail).c;
      if (usedByEmail >= Number(promo.max_uses_per_email)) {
        return invalid(normalized, 'max_uses_per_email');
      }
    }
  }

  let discountAmount = 0;
  if (promo.discount_percent) {
    discountAmount = Math.round(amount * (Number(promo.discount_percent) / 100) * 100) / 100;
  } else if (promo.fixed_discount) {
    discountAmount = Math.min(amount, Number(promo.fixed_discount));
  }
  discountAmount = Math.round(discountAmount * 100) / 100;

  return {
    valid: true,
    code: normalized,
    discountAmount,
    isFreeShipping: Boolean(promo.is_free_shipping),
    description: promo.description || null,
    message: `Code ${normalized} appliqué avec succès !`,
    requiresEmailAtCheckout,
    promo
  };
}

/** Reserve a code for a pending order. Idempotent per order number. */
export function reservePromo({ code, orderNumber, email }) {
  const normalized = normalizePromoCode(code);
  if (!normalized || !orderNumber) return false;
  db.prepare(`
    INSERT INTO promo_redemptions (code, order_number, email, status, created_at)
    VALUES (?, ?, ?, 'reserved', ?)
    ON CONFLICT(order_number) DO NOTHING
  `).run(normalized, orderNumber, normalizeEmail(email) || null, new Date().toISOString());
  const row = db.prepare('SELECT * FROM promo_redemptions WHERE order_number = ?').get(orderNumber);
  if (!row || row.code !== normalized) {
    throw new Error('Ce code promo est invalide ou expiré.');
  }
  return true;
}

/** Mark a reservation redeemed after confirmed payment (used_count++ once). */
export function redeemPromo(orderNumber) {
  const row = db.prepare('SELECT * FROM promo_redemptions WHERE order_number = ?').get(orderNumber);
  if (!row) return false;
  if (row.status === 'redeemed') return true;
  const result = db.prepare(
    "UPDATE promo_redemptions SET status = 'redeemed' WHERE order_number = ? AND status = 'reserved'"
  ).run(orderNumber);
  if (result.changes > 0) {
    db.prepare('UPDATE promo_codes SET used_count = COALESCE(used_count, 0) + 1 WHERE code = ?').run(row.code);
  }
  return true;
}

/** Release a reservation (order expired/failed). Redeemed codes stay used. */
export function releasePromo(orderNumber) {
  const result = db.prepare(
    "DELETE FROM promo_redemptions WHERE order_number = ? AND status = 'reserved'"
  ).run(orderNumber);
  return result.changes > 0;
}

/**
 * Create a unique, owner-bound, single-use promo code (loyalty rewards,
 * newsletter welcome). The code is crypto-random and never published.
 */
export function createUniquePromo({
  prefix = 'ESHOP',
  discountPercent = null,
  fixedDiscount = null,
  minAmount = 0,
  ownerEmail,
  expiresDays = 90,
  source = 'loyalty',
  description = '',
  badge = ''
} = {}) {
  const owner = normalizeEmail(ownerEmail);
  if (!owner) throw new Error('Un email propriétaire est requis pour générer un code.');
  const safePrefix = String(prefix || 'ESHOP').toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16) || 'ESHOP';
  const expiresAt = new Date(Date.now() + Number(expiresDays || 90) * 24 * 60 * 60 * 1000).toISOString();

  for (let attempt = 0; attempt < 10; attempt++) {
    const suffix = crypto.randomBytes(6).toString('hex').toUpperCase();
    const code = `${safePrefix}-${suffix}`;
    try {
      db.prepare(`
        INSERT INTO promo_codes (
          code, discount_percent, fixed_discount, min_amount, is_free_shipping,
          description, badge, is_active, max_uses, used_count,
          max_uses_per_email, expires_at, starts_at, owner_email, source
        ) VALUES (?, ?, ?, ?, 0, ?, ?, 1, 1, 0, 1, ?, NULL, ?, ?)
      `).run(
        code,
        discountPercent ? Number(discountPercent) : null,
        fixedDiscount ? Number(fixedDiscount) : null,
        Number(minAmount) || 0,
        description || '',
        badge || '',
        expiresAt,
        owner,
        source
      );
      return { code, expiresAt, ownerEmail: owner, source };
    } catch (err) {
      if (!/UNIQUE|PRIMARY KEY/i.test(err.message) || attempt === 9) throw err;
    }
  }
  throw new Error('Impossible de générer un code promo unique.');
}

/** Find a still-usable owner-bound code previously issued from a source. */
export function findUnusedOwnerPromo({ email, source }) {
  const owner = normalizeEmail(email);
  if (!owner) return null;
  const rows = db.prepare(`
    SELECT * FROM promo_codes
    WHERE LOWER(owner_email) = ? AND source = ? AND is_active = 1
      AND COALESCE(used_count, 0) = 0
    ORDER BY expires_at DESC
  `).all(owner, source);
  const now = new Date();
  for (const row of rows) {
    const expires = expiryInstant(row.expires_at);
    if (expires && now > expires) continue;
    const redemption = db.prepare(
      'SELECT COUNT(*) AS c FROM promo_redemptions WHERE code = ?'
    ).get(row.code).c;
    if (redemption === 0) return row;
  }
  return null;
}

import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { validatePromo, reservePromo, releasePromo } from './promo.js';
import { quoteShipping } from './shippingTax.js';

/**
 * Shared pending-order construction for POST /api/orders and the Stripe
 * payment routes. Prices, promo and shipping are always recomputed from
 * SQLite; client totals are ignored. Creating a pending order RESERVES
 * stock (atomically) and any promo code for 30 minutes; payment success
 * consumes the reservation, expiry/failure restores it.
 */

export const PENDING_ORDER_TTL_MS = 30 * 60 * 1000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export class OrderValidationError extends Error {
  constructor(message, statusCode = 400) {
    super(message);
    this.statusCode = statusCode;
  }
}

/**
 * Signed guest access token for one order (tracking, summary, invoice).
 * Issued only when ORDER_ACCESS_SECRET is set (>= 16 chars); without it
 * no token exists and guests use order number + matching email. In
 * production an unset secret therefore fails closed for tokens while
 * the email path keeps working. Format: v1.<payload>.<hmac>.
 */
function orderAccessSecret() {
  const secret = (process.env.ORDER_ACCESS_SECRET || '').trim();
  return secret.length >= 16 ? secret : null;
}

export function issueOrderAccessToken(orderNumber, email) {
  const secret = orderAccessSecret();
  if (!secret || !orderNumber || !email) return null;
  const payload = Buffer.from(JSON.stringify({
    o: String(orderNumber),
    e: String(email).trim().toLowerCase(),
    exp: Math.floor(Date.now() / 1000) + 180 * 24 * 60 * 60
  })).toString('base64url');
  const signature = crypto.createHmac('sha256', secret)
    .update(`v1.${payload}`).digest('base64url');
  return `v1.${payload}.${signature}`;
}

export function verifyOrderAccessToken(token, orderNumber, email) {
  const secret = orderAccessSecret();
  if (!secret || typeof token !== 'string' || !token) return false;
  const parts = token.split('.');
  if (parts.length !== 3 || parts[0] !== 'v1') return false;
  const expected = crypto.createHmac('sha256', secret)
    .update(`v1.${parts[1]}`).digest('base64url');
  const a = Buffer.from(parts[2]);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  let payload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch { return false; }
  if (!payload || payload.o !== String(orderNumber)) return false;
  if (payload.e !== String(email || '').trim().toLowerCase()) return false;
  if (!Number.isFinite(payload.exp) || payload.exp <= Math.floor(Date.now() / 1000)) return false;
  return true;
}

function getEstimatedDeliveryRange(shippingMethod = 'standard') {
  const days = shippingMethod === 'priority' ? 5 : 8;
  const target = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
  return target.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

function variantOf(rawItem) {
  const size = rawItem.selectedSize ? String(rawItem.selectedSize).trim().slice(0, 30) : '';
  const color = rawItem.selectedColor ? String(rawItem.selectedColor).trim().slice(0, 30) : '';
  const variant = rawItem.variant ? String(rawItem.variant).trim().slice(0, 61) : '';
  return variant || [size, color].filter(Boolean).join(' / ') || null;
}

/**
 * Shape validation only (no DB writes, no stock/promo checks): used to
 * reject malformed input with 400 before checking Stripe configuration.
 * Duplicate lines (same product + variant) are merged BEFORE the 99 cap.
 * Returns normalized { mergedItems, safeCustomer, shippingMethod }.
 */
export function validateOrderInput({ items, customer, shippingMethod = 'standard' } = {}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new OrderValidationError('Panier vide ou invalide.');
  }
  if (items.length > 50) {
    throw new OrderValidationError('La commande ne peut pas dépasser 50 articles distincts.');
  }
  if (!customer || typeof customer !== 'object' || Array.isArray(customer)) {
    throw new OrderValidationError('Informations client manquantes.');
  }
  for (const field of ['email', 'firstName', 'lastName', 'address', 'postalCode', 'city', 'phone', 'country', 'countryCode']) {
    if (customer[field] !== undefined && customer[field] !== null && typeof customer[field] !== 'string') {
      throw new OrderValidationError('Informations client invalides.');
    }
  }
  if (shippingMethod !== undefined && shippingMethod !== null && typeof shippingMethod !== 'string') {
    throw new OrderValidationError('Mode de livraison invalide.');
  }
  const email = typeof customer.email === 'string' ? customer.email.trim().toLowerCase() : '';
  if (!EMAIL_REGEX.test(email)) {
    throw new OrderValidationError('Adresse email client invalide.');
  }

  const merged = new Map();
  for (const rawItem of items) {
    if (!rawItem || typeof rawItem !== 'object') {
      throw new OrderValidationError('Article du panier invalide.');
    }
    const id = typeof rawItem.id === 'string' || typeof rawItem.id === 'number'
      ? String(rawItem.id).trim()
      : '';
    if (!id) throw new OrderValidationError('Article du panier invalide.');
    const quantity = Number(rawItem.quantity ?? 1);
    if (!Number.isInteger(quantity) || quantity < 1) {
      throw new OrderValidationError('Quantité invalide dans le panier.');
    }
    const variant = variantOf(rawItem);
    const key = `${id}\u0000${variant || ''}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += quantity;
    } else {
      merged.set(key, {
        lookupId: id,
        quantity,
        variant,
        selectedSize: rawItem.selectedSize ? String(rawItem.selectedSize).slice(0, 30) : null,
        selectedColor: rawItem.selectedColor ? String(rawItem.selectedColor).slice(0, 30) : null
      });
    }
  }
  const mergedItems = [...merged.values()];
  for (const item of mergedItems) {
    if (item.quantity > 99) {
      throw new OrderValidationError('La quantité par article ne peut pas dépasser 99.');
    }
  }

  const countryCode = String(customer.country || customer.countryCode || 'FR')
    .trim().toUpperCase().slice(0, 2) || 'FR';
  const safeCustomer = {
    email: email.slice(0, 254),
    firstName: String(customer.firstName || '').trim().slice(0, 60),
    lastName: String(customer.lastName || '').trim().slice(0, 60),
    address: String(customer.address || '').trim().slice(0, 120),
    postalCode: String(customer.postalCode || '').trim().slice(0, 20),
    city: String(customer.city || '').trim().slice(0, 60),
    phone: String(customer.phone || '').trim().slice(0, 30),
    countryCode
  };

  return {
    mergedItems,
    safeCustomer,
    shippingMethod: String(shippingMethod || 'standard').toLowerCase() === 'priority'
      ? 'priority'
      : 'standard'
  };
}

function restoreReservedStock(order) {
  if (!order.stock_reserved) return;
  const items = db.prepare(
    'SELECT product_id, SUM(quantity) AS qty FROM order_items WHERE order_number = ? GROUP BY product_id'
  ).all(order.order_number);
  const restore = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ?');
  for (const item of items) restore.run(item.qty, item.product_id);
}

/**
 * Move a still-pending order to a terminal unpaid status ('expiree' or
 * 'paiement_echoue'), restoring reserved stock and releasing its promo.
 * No-op for orders that already left the pending state.
 */
export function cancelPendingOrder(orderNumber, status = 'expiree') {
  return withTransaction(() => {
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order || order.status !== 'en_attente_de_paiement') {
      return { cancelled: false, order: order || null };
    }
    restoreReservedStock(order);
    releasePromo(orderNumber);
    db.prepare(`
      UPDATE orders
      SET status = ?, stock_reserved = 0,
          payment_status = CASE WHEN ? = 'paiement_echoue' THEN 'failed' ELSE payment_status END
      WHERE order_number = ?
    `).run(status, status, orderNumber);
    return { cancelled: true, order: db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber) };
  });
}

/** Expire pending orders past their reservation deadline. Returns count. */
export function expireStalePendingOrders(now = new Date()) {
  const stale = db.prepare(`
    SELECT order_number FROM orders
    WHERE status = 'en_attente_de_paiement'
      AND expires_at IS NOT NULL AND expires_at <= ?
  `).all(now.toISOString());
  let expired = 0;
  for (const row of stale) {
    if (cancelPendingOrder(row.order_number, 'expiree').cancelled) expired++;
  }
  return expired;
}

function reconstructPendingOrder(order) {
  const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(order.order_number);
  return {
    duplicate: true,
    orderNumber: order.order_number,
    safeCustomer: {
      email: order.customer_email,
      firstName: order.customer_first_name || '',
      lastName: order.customer_last_name || '',
      address: order.shipping_address || '',
      postalCode: order.postal_code || '',
      city: order.city || '',
      phone: '',
      countryCode: order.country_code
    },
    validatedItems: items.map((item) => ({
      id: item.product_id,
      name: item.product_name,
      image: item.product_image || '',
      price: Number(item.unit_price),
      quantity: item.quantity,
      variant: item.variant || null
    })),
    serverSubtotal: Number(order.subtotal),
    serverDiscountAmount: Number(order.discount_amount || 0),
    validatedPromoCode: order.discount_code || null,
    serverShippingFee: Number(order.shipping_fee || 0),
    serverTotalAmount: Number(order.total_amount),
    carrier: order.carrier,
    estimatedDelivery: order.estimated_delivery,
    expiresAt: order.expires_at,
    stripeSessionId: order.stripe_session_id || null,
    stripePaymentIntentId: order.stripe_payment_intent_id || null,
    stripeCheckoutUrl: order.stripe_checkout_url || null,
    accessToken: issueOrderAccessToken(order.order_number, order.customer_email),
    trackingSteps: JSON.parse(order.tracking_steps_json || '[]')
  };
}

function findIdempotentOrder(idempotencyKey, email) {
  // Matches the original key and suffixed replacements created after the
  // original order expired/failed (key#suffix).
  const escaped = idempotencyKey.replace(/[\\%_]/g, '\\$&');
  const candidates = db.prepare(`
    SELECT * FROM orders
    WHERE idempotency_key = ? OR idempotency_key LIKE ? ESCAPE '\\'
    ORDER BY created_at DESC
  `).all(idempotencyKey, `${escaped}#%`);
  if (candidates.length === 0) return { existing: null, reusable: null };
  const nowIso = new Date().toISOString();
  const reusable = candidates.find((order) =>
    order.customer_email.toLowerCase() === email &&
    order.status === 'en_attente_de_paiement' &&
    (!order.expires_at || order.expires_at > nowIso)
  );
  const foreign = candidates.find((order) => order.customer_email.toLowerCase() !== email);
  return { existing: candidates[0], reusable: reusable || null, foreign: foreign || null };
}

/**
 * Validate + persist a pending (unpaid) order with stock and promo
 * reserved. Throws OrderValidationError on any invalid input, including
 * an invalid/expired/exhausted promo code (never silently dropped).
 */
export function buildAndSavePendingOrder({
  items = [],
  customer = {},
  discountCode = '',
  shippingMethod = 'standard',
  idempotencyKey = null,
  userId = null,
  referralCode = null
} = {}) {
  expireStalePendingOrders();
  const productCols = db.prepare('PRAGMA table_info(products)').all();
  if (productCols.length > 0 && !productCols.some((col) => col.name === 'is_active')) {
    db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }

  const { mergedItems, safeCustomer, shippingMethod: normalizedMethod } =
    validateOrderInput({ items, customer, shippingMethod });

  const cleanIdempotencyKey = typeof idempotencyKey === 'string' && idempotencyKey.trim()
    ? idempotencyKey.trim().slice(0, 200)
    : null;

  let storedIdempotencyKey = cleanIdempotencyKey;
  if (cleanIdempotencyKey) {
    const { existing, reusable, foreign } = findIdempotentOrder(cleanIdempotencyKey, safeCustomer.email);
    if (reusable) return reconstructPendingOrder(reusable);
    if (foreign && !existing) throw new OrderValidationError('Clé d’idempotence déjà utilisée.', 409);
    if (foreign && existing && existing.customer_email.toLowerCase() !== safeCustomer.email) {
      throw new OrderValidationError('Clé d’idempotence déjà utilisée.', 409);
    }
    if (existing) {
      // Previous attempt expired/failed/was paid: create a fresh order
      // under a suffixed key so the unique index is respected.
      storedIdempotencyKey = `${cleanIdempotencyKey}#${crypto.randomBytes(4).toString('hex')}`;
    }
  }

  // Authoritative product lookup; merge again by canonical id + variant
  // in case the cart mixed id/slug/sku aliases of the same product.
  const byCanonical = new Map();
  for (const item of mergedItems) {
    const dbProd = db.prepare(
      'SELECT id, sku, slug, name, price, stock, image, details_json, is_active FROM products WHERE id = ? OR slug = ? OR sku = ?'
    ).get(item.lookupId, item.lookupId, item.lookupId);
    if (!dbProd) {
      throw new OrderValidationError("Un article de votre panier n'est plus disponible. Mettez votre panier à jour puis réessayez.");
    }
    let status = 'active';
    try {
      const details = JSON.parse(dbProd.details_json || '{}');
      if (details.status) status = details.status;
    } catch { /* malformed details: treat as active */ }
    if (dbProd.is_active === 0 || status === 'archived' || status === 'inactive') {
      throw new OrderValidationError(`L'article « ${dbProd.name} » n'est plus en vente actuellement. Veuillez retirer cet article pour finaliser votre commande.`);
    }
    const key = `${dbProd.id}\u0000${item.variant || ''}`;
    const existingLine = byCanonical.get(key);
    if (existingLine) {
      existingLine.quantity += item.quantity;
      if (existingLine.quantity > 99) {
        throw new OrderValidationError('La quantité par article ne peut pas dépasser 99.');
      }
    } else {
      byCanonical.set(key, {
        id: dbProd.id,
        sku: dbProd.sku,
        slug: dbProd.slug,
        name: dbProd.name,
        image: dbProd.image || '',
        price: Number(dbProd.price),
        quantity: item.quantity,
        variant: item.variant,
        selectedSize: item.selectedSize,
        selectedColor: item.selectedColor
      });
    }
  }
  const validatedItems = [...byCanonical.values()];
  const serverSubtotal = Math.round(
    validatedItems.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100
  ) / 100;

  // Promo: strict server validation; an invalid code fails checkout.
  let serverDiscountAmount = 0;
  let isFreeShippingPromo = false;
  let validatedPromoCode = null;
  if (discountCode !== null && discountCode !== undefined && String(discountCode).trim() !== '') {
    if (typeof discountCode !== 'string') {
      throw new OrderValidationError('Ce code promo est invalide ou expiré.');
    }
    const result = validatePromo({ code: discountCode, subtotal: serverSubtotal, email: safeCustomer.email });
    if (!result.valid) throw new OrderValidationError(result.message);
    validatedPromoCode = result.code;
    serverDiscountAmount = result.discountAmount;
    isFreeShippingPromo = result.isFreeShipping;
  }

  const shippingQuote = quoteShipping({
    countryCode: safeCustomer.countryCode,
    method: normalizedMethod,
    subtotal: serverSubtotal,
    isFreeShippingPromo
  });
  const serverShippingFee = shippingQuote.fee;
  const serverTotalAmount = Math.round(
    Math.max(0, serverSubtotal - serverDiscountAmount + serverShippingFee) * 100
  ) / 100;

  const countryCode = safeCustomer.countryCode;
  const carrier = normalizedMethod === 'priority'
    ? (countryCode === 'FR' ? 'Colissimo Express Suivi' : 'DHL Priority Europe')
    : (countryCode === 'FR' ? 'Colissimo Suivi' : 'Tracked EU Standard');
  const estimatedDelivery = getEstimatedDeliveryRange(normalizedMethod);
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + PENDING_ORDER_TTL_MS).toISOString();
  const trackingSteps = [
    { title: 'Paiement en cours de validation', date: 'Immédiat', done: false },
    { title: 'Préparation de votre commande', date: '1 à 2 jours ouvrés', done: false },
    { title: `Acheminement suivi ${carrier}`, date: normalizedMethod === 'priority' ? '3 à 5 jours ouvrés' : '5 à 9 jours ouvrés', done: false },
    { title: 'Livraison à domicile ou point relais', date: estimatedDelivery, done: false }
  ];
  const cleanReferralCode = typeof referralCode === 'string' && referralCode.trim()
    ? referralCode.trim().slice(0, 64)
    : null;

  // Aggregate quantity per product for the atomic stock reservation.
  const qtyByProduct = new Map();
  for (const item of validatedItems) {
    qtyByProduct.set(item.id, (qtyByProduct.get(item.id) || 0) + item.quantity);
  }

  const orderNumber = withTransaction(() => {
    // Reserve stock atomically: fails (and rolls back) if any product
    // no longer has enough units.
    const reserveStock = db.prepare(
      'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
    );
    for (const [productId, qty] of qtyByProduct) {
      const result = reserveStock.run(qty, productId, qty);
      if (result.changes === 0) {
        const prod = db.prepare('SELECT name, stock FROM products WHERE id = ?').get(productId);
        throw new OrderValidationError(
          `Le produit « ${prod ? prod.name : productId} » n'a plus assez d'exemplaires en stock disponible (${prod ? prod.stock : 0} restant(s)). Veuillez ajuster la quantité.`
        );
      }
    }

    let candidate;
    for (let attempt = 0; attempt < 20; attempt++) {
      candidate = `EU-${crypto.randomInt(100000, 1000000)}`;
      if (!db.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(candidate)) break;
      candidate = null;
    }
    if (!candidate) candidate = `EU-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 1000)}`;

    db.prepare(`
      INSERT INTO orders (
        order_number, customer_email, customer_first_name, customer_last_name,
        shipping_address, postal_code, city, country_code,
        subtotal, discount_amount, discount_code, shipping_fee, total_amount,
        carrier, estimated_delivery, status, tracking_steps_json, created_at,
        payment_status, expires_at, stock_reserved, idempotency_key,
        user_id, referral_code
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpaid', ?, 1, ?, ?, ?)
    `).run(
      candidate, safeCustomer.email, safeCustomer.firstName, safeCustomer.lastName,
      safeCustomer.address, safeCustomer.postalCode, safeCustomer.city, countryCode,
      serverSubtotal, serverDiscountAmount, validatedPromoCode, serverShippingFee,
      serverTotalAmount, carrier, estimatedDelivery, 'en_attente_de_paiement',
      JSON.stringify(trackingSteps), createdAt.toISOString(),
      expiresAt, storedIdempotencyKey,
      userId ? Number(userId) : null, cleanReferralCode
    );

    const insertItem = db.prepare(`
      INSERT INTO order_items (
        order_number, product_id, product_name, product_image, variant, unit_price, quantity
      ) VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    for (const item of validatedItems) {
      insertItem.run(candidate, item.id, item.name, item.image, item.variant, item.price, item.quantity);
    }

    if (validatedPromoCode) {
      reservePromo({ code: validatedPromoCode, orderNumber: candidate, email: safeCustomer.email });
    }
    return candidate;
  });

  return {
    duplicate: false,
    orderNumber,
    safeCustomer,
    validatedItems,
    serverSubtotal,
    serverDiscountAmount,
    validatedPromoCode,
    serverShippingFee,
    serverTotalAmount,
    carrier,
    estimatedDelivery,
    expiresAt,
    stripeSessionId: null,
    stripePaymentIntentId: null,
    stripeCheckoutUrl: null,
    accessToken: issueOrderAccessToken(orderNumber, safeCustomer.email),
    trackingSteps
  };
}

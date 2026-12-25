import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';
import { createUniquePromo } from '../services/promo.js';
import { ensureReviewModeration, syncProductReviewAggregate } from './reviews.js';
import { ensureAlertTables } from './alerts.js';
import { ensureShippingTables, listShippingRates } from '../services/shippingTax.js';
import { ensureAuditLogTable, logAdminAction, listAuditLog } from '../services/auditLog.js';
import * as emailService from '../services/email.js';

const router = Router();

// Scoped staff roles, read from users.role via the session:
// - admin: full access, including products, promos, customers,
//   subscribers, refunds, shipping rates and the audit log.
// - support: read orders/returns/products/shipping rates and
//   moderate reviews. No product/promo/customer/subscriber access,
//   no refunds, no fulfilment changes.
export function requireRole(...roles) {
  return (req, res, next) => {
    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }
    if (!user) {
      return res.status(401).json({ success: false, error: 'Accès non autorisé : session manquante ou expirée.' });
    }
    if (!roles.includes(user.role)) {
      return res.status(403).json({ success: false, error: 'Accès interdit : privilèges insuffisants pour cette action.' });
    }
    req.user = user;
    return next();
  };
}
const requireStaff = requireRole('admin', 'support');
const requireAdmin = requireRole('admin');
router.use(requireStaff);

// Lazy migrations owned by this module.
ensureReviewModeration();
ensureAlertTables();
ensureShippingTables();
ensureAuditLogTable();
{
  const productCols = db.prepare('PRAGMA table_info(products)').all();
  if (productCols.length > 0 && !productCols.some((col) => col.name === 'is_active')) {
    db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  if (productCols.length > 0 && !productCols.some((col) => col.name === 'admin_managed')) {
    db.exec('ALTER TABLE products ADD COLUMN admin_managed INTEGER NOT NULL DEFAULT 0');
  }
  const orderCols = db.prepare('PRAGMA table_info(orders)').all();
  if (orderCols.length > 0 && !orderCols.some((col) => col.name === 'tracking_number')) {
    db.exec('ALTER TABLE orders ADD COLUMN tracking_number TEXT');
  }
}

function parsePagination(req, defaultLimit = 50) {
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || defaultLimit));
  const page = Math.max(1, Number(req.query.page) || 1);
  const offset = req.query.offset !== undefined
    ? Math.max(0, Number(req.query.offset) || 0)
    : (page - 1) * limit;
  return { limit, page, offset };
}

function isPlainBody(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body);
}

const ORDER_STATUSES = new Set([
  'en_attente_de_paiement',
  'en_preparation',
  'Confirmée & en préparation',
  'Expédiée',
  'En cours de livraison',
  'Livrée',
  'Annulée',
  'paiement_echoue',
  'expiree'
]);

const RETURN_STATUSES = new Set([
  'En attente de validation',
  'En attente de dépôt',
  'Colis retour en transit',
  'Réceptionné & inspecté',
  'Remboursé',
  'Refusé'
]);

function stripeSecretKey() {
  return (process.env.STRIPE_SECRET_KEY || '').trim();
}
function stripeConfigured() {
  const key = stripeSecretKey();
  return key.startsWith('sk_live_') || key.startsWith('sk_test_');
}
async function stripeRequest(pathname, { method = 'GET', params = null, idempotencyKey = null } = {}) {
  const headers = { Authorization: `Bearer ${stripeSecretKey()}` };
  if (params) headers['Content-Type'] = 'application/x-www-form-urlencoded';
  if (idempotencyKey) headers['Idempotency-Key'] = idempotencyKey;
  const response = await fetch(`https://api.stripe.com${pathname}`, {
    method,
    headers,
    body: params || undefined
  });
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok && !data.error, status: response.status, data };
}

function likeTerm(value) {
  return `%${String(value).trim().replace(/[\\%_]/g, '\\$&')}%`;
}

// GET /api/admin/stats — revenue counts PAID orders only.
router.get('/stats', requireAdmin, (req, res) => {
  try {
    const totalRevRow = db.prepare(
      "SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE payment_status = 'paid'"
    ).get();
    const todayRevRow = db.prepare(
      "SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE payment_status = 'paid' AND date(COALESCE(paid_at, created_at)) = date('now')"
    ).get();
    const ordersCountRow = db.prepare('SELECT COUNT(*) AS count FROM orders').get();
    const paidOrdersRow = db.prepare(
      "SELECT COUNT(*) AS count FROM orders WHERE payment_status = 'paid'"
    ).get();
    const customersCountRow = db.prepare('SELECT COUNT(*) AS count FROM users').get();
    const subscribersCountRow = db.prepare('SELECT COUNT(*) AS count FROM newsletter').get();
    const lowStockRow = db.prepare('SELECT COUNT(*) AS count FROM products WHERE stock < 10').get();

    const ordersCount = ordersCountRow.count || 0;
    const paidOrdersCount = paidOrdersRow.count || 0;
    const totalRevenue = Number(Number(totalRevRow.total).toFixed(2));
    const todayRevenue = Number(Number(todayRevRow.total).toFixed(2));
    const averageCart = paidOrdersCount > 0
      ? Number((totalRevenue / paidOrdersCount).toFixed(2))
      : 0;

    const statusRows = db.prepare('SELECT status, COUNT(*) AS count FROM orders GROUP BY status').all();
    const statusBreakdown = {};
    for (const row of statusRows) statusBreakdown[row.status] = row.count;

    const categorySalesRows = db.prepare(`
      SELECT p.category, SUM(oi.quantity) AS total_sold
      FROM order_items oi
      JOIN products p ON oi.product_id = p.id
      JOIN orders o ON o.order_number = oi.order_number
      WHERE o.payment_status = 'paid'
      GROUP BY p.category
      ORDER BY total_sold DESC
      LIMIT 5
    `).all();

    const recentOrders = db.prepare(`
      SELECT order_number, customer_first_name, customer_last_name, customer_email,
             total_amount, status, payment_status, carrier, created_at
      FROM orders
      ORDER BY created_at DESC
      LIMIT 5
    `).all();

    res.json({
      success: true,
      stats: {
        totalRevenue,
        todayRevenue,
        ordersCount,
        paidOrdersCount,
        averageCart,
        customersCount: customersCountRow.count || 0,
        subscribersCount: subscribersCountRow.count || 0,
        lowStockCount: lowStockRow.count || 0,
        statusBreakdown,
        categorySales: categorySalesRows,
        recentOrders
      }
    });
  } catch (err) {
    console.error('Admin stats error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors du calcul des indicateurs.' });
  }
});

// GET /api/admin/orders
router.get('/orders', (req, res) => {
  try {
    const { status, q } = req.query;
    const { limit, offset } = parsePagination(req);
    let query = 'SELECT * FROM orders WHERE 1=1';
    const params = [];
    if (typeof status === 'string' && status && status !== 'all') {
      query += ' AND status = ?';
      params.push(status);
    }
    if (typeof q === 'string' && q.trim()) {
      query += " AND (order_number LIKE ? ESCAPE '\\' OR customer_email LIKE ? ESCAPE '\\' OR customer_last_name LIKE ? ESCAPE '\\')";
      const search = likeTerm(q);
      params.push(search, search, search);
    }
    query += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const orders = db.prepare(query).all(...params);
    const fullOrders = orders.map((o) => {
      const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(o.order_number);
      let steps = [];
      try { steps = JSON.parse(o.tracking_steps_json || '[]'); } catch { steps = []; }
      return {
        orderNumber: o.order_number,
        date: o.created_at,
        customerEmail: o.customer_email,
        firstName: o.customer_first_name,
        lastName: o.customer_last_name,
        shippingAddress: o.shipping_address,
        postalCode: o.postal_code,
        city: o.city,
        countryCode: o.country_code,
        subtotal: o.subtotal,
        discountAmount: o.discount_amount,
        shippingFee: o.shipping_fee,
        totalAmount: o.total_amount,
        carrier: o.carrier,
        trackingNumber: o.tracking_number || null,
        estimatedDelivery: o.estimated_delivery,
        status: o.status,
        paymentStatus: o.payment_status,
        steps,
        items
      };
    });

    res.json({ success: true, orders: fullOrders, total: fullOrders.length });
  } catch (err) {
    console.error('Admin orders fetch error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la récupération des commandes.' });
  }
});

// PATCH /api/admin/orders/:orderNumber/status — allowlisted statuses only.
router.patch('/orders/:orderNumber/status', requireAdmin, (req, res) => {
  try {
    const { orderNumber } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { status, carrier, trackingNumber, note } = body;

    if (typeof status !== 'string' || !ORDER_STATUSES.has(status)) {
      return res.status(400).json({ success: false, error: 'Statut de commande invalide.' });
    }
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }
    // Fulfilment statuses require a paid order.
    const fulfilment = ['en_preparation', 'Confirmée & en préparation', 'Expédiée',
      'En cours de livraison', 'Livrée'];
    if (fulfilment.includes(status) && order.payment_status !== 'paid') {
      return res.status(409).json({
        success: false,
        error: 'Cette commande n’est pas payée : elle ne peut pas passer en préparation/expédition.'
      });
    }

    let steps = [];
    try { steps = JSON.parse(order.tracking_steps_json || '[]'); } catch { steps = []; }
    const nowFormatted = new Date().toLocaleDateString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
    if ((carrier !== undefined && carrier !== null && typeof carrier !== 'string')
        || (trackingNumber !== undefined && trackingNumber !== null && typeof trackingNumber !== 'string')
        || (note !== undefined && note !== null && typeof note !== 'string')) {
      return res.status(400).json({ success: false, error: 'Champs de suivi invalides.' });
    }
    const safeCarrier = typeof carrier === 'string' && carrier.trim()
      ? carrier.trim().slice(0, 80)
      : null;
    const safeTracking = typeof trackingNumber === 'string' && trackingNumber.trim()
      ? trackingNumber.trim().slice(0, 80)
      : null;
    const safeNote = typeof note === 'string' ? note.trim().slice(0, 200) : '';

    if (status === 'Expédiée') {
      const stepTitle = safeTracking
        ? `Expédiée via ${safeCarrier || order.carrier} (N° ${safeTracking})`
        : `Colis expédié et remis à ${safeCarrier || order.carrier}`;
      steps = steps.map((s) => (s.title.includes('Préparation') || s.title.includes('confirmée')
        ? { ...s, done: true, completed: true }
        : s));
      steps.push({ title: stepTitle, date: nowFormatted, done: true, completed: true });
    } else if (status === 'En cours de livraison') {
      steps.push({
        title: "En cours d'acheminement / Livraison finale aujourd'hui",
        date: nowFormatted, done: true, completed: true
      });
    } else if (status === 'Livrée') {
      steps = steps.map((s) => ({ ...s, done: true, completed: true }));
      steps.push({
        title: 'Colis livré et réceptionné avec succès',
        date: nowFormatted, done: true, completed: true
      });
    } else if (status === 'Annulée') {
      steps.push({
        title: `Commande annulée ${safeNote ? `(${safeNote})` : ''}`,
        date: nowFormatted, done: false, completed: false
      });
    }

    db.prepare(`
      UPDATE orders SET status = ?, carrier = COALESCE(?, carrier),
        tracking_number = COALESCE(?, tracking_number), tracking_steps_json = ?
      WHERE order_number = ?
    `).run(status, safeCarrier, safeTracking, JSON.stringify(steps), orderNumber);
    logAdminAction(req, {
      action: 'order.status_update',
      entityType: 'order',
      entityId: orderNumber,
      details: { from: order.status, to: status, carrier: safeCarrier, trackingNumber: safeTracking }
    });

    const updated = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    res.json({
      success: true,
      order: {
        orderNumber: updated.order_number,
        status: updated.status,
        carrier: updated.carrier,
        trackingNumber: updated.tracking_number || null,
        steps
      },
      message: `Statut de la commande ${orderNumber} mis à jour : "${status}".`
    });
  } catch (err) {
    console.error('Admin update status error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du statut.' });
  }
});

// GET /api/admin/products — rating/reviews from real reviews only.
router.get('/products', (req, res) => {
  try {
    const { category, q, stockFilter } = req.query;
    const { limit, offset } = parsePagination(req, 100);
    let query = `
      SELECT p.id, p.sku, p.slug, p.name, p.category, p.subcategory, p.price,
             p.original_price, p.stock, p.is_active,
             p.image, p.is_best_seller, p.is_new,
             COALESCE(ROUND(AVG(r.rating), 1), 0) AS rating,
             COUNT(r.id) AS reviews_count
      FROM products p
      LEFT JOIN product_reviews r ON r.product_id = p.id AND r.status = 'approved'
      WHERE 1=1`;
    const params = [];
    if (typeof category === 'string' && category && category !== 'all') {
      query += ' AND p.category = ?';
      params.push(category);
    }
    if (typeof q === 'string' && q.trim()) {
      query += " AND (p.name LIKE ? ESCAPE '\\' OR p.sku LIKE ? ESCAPE '\\')";
      const search = likeTerm(q);
      params.push(search, search);
    }
    if (stockFilter === 'low') query += ' AND p.stock < 10 AND p.stock > 0';
    else if (stockFilter === 'out') query += ' AND p.stock <= 0';
    query += ' GROUP BY p.id ORDER BY p.stock ASC, p.name ASC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const products = db.prepare(query).all(...params)
      .map((row) => ({ ...row, isActive: Boolean(row.is_active) }));
    res.json({ success: true, products, total: products.length, limit, offset });
  } catch (err) {
    console.error('Admin products fetch error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la récupération des produits.' });
  }
});

// PATCH /api/admin/products/:id/stock
router.patch('/products/:id/stock', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { stock, delta } = body;
    const prod = db.prepare('SELECT id, name, stock FROM products WHERE id = ?').get(id);
    if (!prod) {
      return res.status(404).json({ success: false, error: 'Produit introuvable.' });
    }
    let newStock;
    if (typeof stock === 'number' && Number.isFinite(stock)) {
      newStock = Math.max(0, Math.floor(stock));
    } else if (typeof delta === 'number' && Number.isFinite(delta)) {
      newStock = Math.max(0, prod.stock + Math.floor(delta));
    } else {
      return res.status(400).json({ success: false, error: 'Valeur de stock invalide.' });
    }
    db.prepare('UPDATE products SET stock = ? WHERE id = ?').run(newStock, id);
    logAdminAction(req, {
      action: 'product.stock_update', entityType: 'product', entityId: id,
      details: { from: prod.stock, to: newStock }
    });
    res.json({
      success: true,
      id,
      name: prod.name,
      stock: newStock,
      message: `Stock du produit "${prod.name}" mis à jour : ${newStock} unités.`
    });
  } catch (err) {
    console.error('Admin stock update error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la modification du stock.' });
  }
});

// GET /api/admin/subscribers
router.get('/subscribers', requireAdmin, (req, res) => {
  try {
    const { limit, offset } = parsePagination(req);
    const subscribers = db.prepare(`
      SELECT email, promo_code, created_at FROM newsletter ORDER BY created_at DESC LIMIT ? OFFSET ?
    `).all(limit, offset);
    res.json({ success: true, subscribers, total: subscribers.length });
  } catch (err) {
    console.error('Admin subscribers fetch error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la récupération des abonnés.' });
  }
});

// GET /api/admin/returns
router.get('/returns', (req, res) => {
  try {
    const { status, q } = req.query;
    let sql = 'SELECT * FROM order_returns WHERE 1=1';
    const params = [];
    if (typeof status === 'string' && status && status !== 'all') {
      sql += ' AND status = ?';
      params.push(status);
    }
    if (typeof q === 'string' && q.trim()) {
      sql += " AND (id LIKE ? ESCAPE '\\' OR order_number LIKE ? ESCAPE '\\' OR customer_email LIKE ? ESCAPE '\\' OR customer_name LIKE ? ESCAPE '\\')";
      const search = likeTerm(q);
      params.push(search, search, search, search);
    }
    const { limit, offset } = parsePagination(req);
    sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const returns = db.prepare(sql).all(...params);
    const parsedReturns = returns.map((ret) => {
      let items = [];
      try { items = JSON.parse(ret.items_json || '[]'); } catch { items = []; }
      return {
        id: ret.id,
        orderNumber: ret.order_number,
        customerEmail: ret.customer_email,
        customerName: ret.customer_name,
        reason: ret.reason,
        details: ret.details,
        items,
        refundMode: ret.refund_mode,
        returnLabelBarcode: ret.return_label_barcode,
        status: ret.status,
        refundAmount: ret.refund_amount,
        refundStatus: ret.refund_status,
        stripeRefundId: ret.stripe_refund_id,
        createdAt: ret.created_at,
        updatedAt: ret.updated_at
      };
    });
    res.json({ success: true, returns: parsedReturns, total: parsedReturns.length });
  } catch (err) {
    console.error('Admin returns fetch error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la récupération des retours.' });
  }
});

/**
 * PATCH /api/admin/returns/:rmaId/status
 * Moving a return to 'Remboursé' performs a REAL Stripe refund of
 * refund_amount (idempotency key = RMA id). If Stripe is unconfigured
 * or the order has no PaymentIntent, this fails 503 and the return is
 * NOT marked refunded. Store-credit returns need no Stripe call.
 */
router.patch('/returns/:rmaId/status', requireAdmin, async (req, res) => {
  try {
    const { rmaId } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { status } = body;
    if (typeof status !== 'string' || !RETURN_STATUSES.has(status)) {
      return res.status(400).json({ success: false, error: 'Statut de retour invalide.' });
    }
    const ret = db.prepare('SELECT * FROM order_returns WHERE id = ?').get(rmaId);
    if (!ret) {
      return res.status(404).json({ success: false, error: 'Dossier de retour introuvable.' });
    }
    const nowIso = new Date().toISOString();

    if (status !== 'Remboursé') {
      db.prepare('UPDATE order_returns SET status = ?, updated_at = ? WHERE id = ?')
        .run(status, nowIso, rmaId);
      logAdminAction(req, {
        action: 'return.status_update', entityType: 'return', entityId: rmaId,
        details: { from: ret.status, to: status }
      });
      return res.json({
        success: true,
        rmaId,
        status,
        updatedAt: nowIso,
        message: `Le dossier ${rmaId} est passé au statut "${status}".`
      });
    }

    // Already refunded: idempotent no-op.
    if (ret.status === 'Remboursé' && ret.refund_status === 'succeeded') {
      return res.json({
        success: true,
        rmaId,
        status,
        updatedAt: ret.updated_at,
        stripeRefundId: ret.stripe_refund_id,
        message: `Le dossier ${rmaId} était déjà remboursé.`
      });
    }

    if (ret.refund_mode === 'store_credit' || ret.refund_mode === 'store_credit_bonus') {
      // Real store credit: a unique owner-bound voucher for the exact
      // refund amount (no bonus), issued to the customer.
      const voucher = createUniquePromo({
        prefix: 'AVOIR',
        fixedDiscount: Number(ret.refund_amount),
        minAmount: 0,
        ownerEmail: ret.customer_email,
        expiresDays: 365,
        source: 'return',
        description: `Avoir retour ${rmaId}`,
        badge: 'Avoir'
      });
      db.prepare(`
        UPDATE order_returns
        SET status = 'Remboursé', refund_status = 'store_credit', updated_at = ?
        WHERE id = ?
      `).run(nowIso, rmaId);
      logAdminAction(req, {
        action: 'return.refund_store_credit', entityType: 'return', entityId: rmaId,
        details: { amount: Number(ret.refund_amount) }
      });
      return res.json({
        success: true,
        rmaId,
        status,
        updatedAt: nowIso,
        storeCreditCode: voucher.code,
        message: `Avoir de ${Number(ret.refund_amount).toFixed(2)} € émis pour le dossier ${rmaId} (code personnel ${voucher.code}).`
      });
    }

    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(ret.order_number);
    if (!order || order.payment_status !== 'paid') {
      return res.status(409).json({
        success: false,
        error: 'Commande non payée : aucun remboursement Stripe possible.'
      });
    }
    if (!stripeConfigured()) {
      return res.status(503).json({
        success: false,
        error: 'Remboursement impossible : la passerelle Stripe n’est pas configurée. Le retour n’a pas été marqué remboursé.'
      });
    }

    let paymentIntentId = order.stripe_payment_intent_id || null;
    if (!paymentIntentId && order.stripe_session_id) {
      const session = await stripeRequest(
        `/v1/checkout/sessions/${encodeURIComponent(order.stripe_session_id)}`
      );
      if (session.ok && typeof session.data.payment_intent === 'string') {
        paymentIntentId = session.data.payment_intent;
        db.prepare('UPDATE orders SET stripe_payment_intent_id = ? WHERE order_number = ?')
          .run(paymentIntentId, order.order_number);
      }
    }
    if (!paymentIntentId) {
      return res.status(503).json({
        success: false,
        error: 'Aucun paiement Stripe associé à cette commande : remboursement automatique impossible. Le retour n’a pas été marqué remboursé.'
      });
    }

    const refund = await stripeRequest('/v1/refunds', {
      method: 'POST',
      params: new URLSearchParams({
        payment_intent: paymentIntentId,
        amount: String(Math.round(Number(ret.refund_amount) * 100)),
        'metadata[returnId]': rmaId,
        'metadata[orderNumber]': ret.order_number
      }),
      idempotencyKey: `return-refund-${rmaId}`
    });
    if (!refund.ok || !refund.data.id) {
      db.prepare("UPDATE order_returns SET refund_status = 'failed', updated_at = ? WHERE id = ?")
        .run(nowIso, rmaId);
      console.error('Stripe refund failed:', refund.data.error?.message || refund.status);
      return res.status(502).json({
        success: false,
        error: 'Le remboursement Stripe a échoué. Le retour n’a pas été marqué remboursé.'
      });
    }

    const refundStatus = refund.data.status === 'succeeded' ? 'succeeded' : (refund.data.status || 'pending');
    db.prepare(`
      UPDATE order_returns
      SET status = 'Remboursé', stripe_refund_id = ?, refund_status = ?, updated_at = ?
      WHERE id = ?
    `).run(refund.data.id, refundStatus, nowIso, rmaId);
    logAdminAction(req, {
      action: 'return.refund_stripe', entityType: 'return', entityId: rmaId,
      details: { amount: Number(ret.refund_amount), refundStatus }
    });

    return res.json({
      success: true,
      rmaId,
      status,
      updatedAt: nowIso,
      stripeRefundId: refund.data.id,
      refundStatus,
      message: `Remboursement Stripe de ${Number(ret.refund_amount).toFixed(2)} € effectué pour le dossier ${rmaId}.`
    });
  } catch (err) {
    console.error('Admin update return status error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du statut du retour.' });
  }
});


// ---------------------------------------------------------------------
// Commerce completeness: product/promo CRUD, customers, review
// moderation, shipping rates, audit log, alerts admin, fulfilment.
// Mutations are admin-only (support is read + review moderation) and
// every mutation writes an audit_log entry.
// ---------------------------------------------------------------------

function validPrice(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 && n <= 100000 ? Math.round(n * 100) / 100 : null;
}
function validStock(value) {
  const n = Number(value);
  return Number.isInteger(n) && n >= 0 && n <= 1000000 ? n : null;
}
function slugify(value) {
  return String(value || '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

// POST /api/admin/products — create (admin only).
router.post('/products', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const { name, category, subcategory = null, price, originalPrice = null, stock = 0, image, shortDescription = null, sku = null } = req.body;
    for (const [field, value] of Object.entries({ name, category, subcategory, image, shortDescription, sku })) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return res.status(400).json({ success: false, error: `Champ ${field} invalide.` });
      }
    }
    const safePrice = validPrice(price);
    const safeStock = validStock(stock);
    if (!name || !name.trim() || !category || !category.trim() || !image || !image.trim()
        || safePrice === null || safeStock === null) {
      return res.status(400).json({
        success: false,
        error: 'Nom, catégorie, image, prix positif et stock valide requis.'
      });
    }
    let safeOriginal = null;
    if (originalPrice !== null && originalPrice !== undefined) {
      safeOriginal = validPrice(originalPrice);
      if (safeOriginal === null) return res.status(400).json({ success: false, error: 'Prix barré invalide.' });
    }
    const baseSlug = slugify(name) || 'produit';
    let id = null;
    let slug = null;
    for (let attempt = 0; attempt < 20 && !id; attempt++) {
      const suffix = crypto.randomInt(1000, 10000);
      const candidateId = `${baseSlug}-${suffix}`;
      const candidateSlug = candidateId;
      if (!db.prepare('SELECT 1 FROM products WHERE id = ? OR slug = ?').get(candidateId, candidateSlug)) {
        id = candidateId;
        slug = candidateSlug;
      }
    }
    if (!id) return res.status(409).json({ success: false, error: 'Impossible de générer un identifiant produit unique.' });
    db.prepare(`
      INSERT INTO products
        (id, sku, slug, name, category, subcategory, price, original_price, stock,
         rating, reviews_count, image, is_best_seller, is_new, short_description, details_json, is_active, admin_managed)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, 0, 1, ?, '{}', 1, 1)
    `).run(
      id,
      sku && sku.trim() ? sku.trim().slice(0, 60) : null,
      slug,
      name.trim().slice(0, 160),
      category.trim().slice(0, 60),
      subcategory && subcategory.trim() ? subcategory.trim().slice(0, 60) : null,
      safePrice,
      safeOriginal,
      safeStock,
      image.trim().slice(0, 500),
      shortDescription && shortDescription.trim() ? shortDescription.trim().slice(0, 500) : null
    );
    logAdminAction(req, {
      action: 'product.create', entityType: 'product', entityId: id,
      details: { name: name.trim(), price: safePrice, stock: safeStock }
    });
    return res.status(201).json({
      success: true,
      product: { id, slug, name: name.trim(), category: category.trim(), price: safePrice, stock: safeStock, isActive: true }
    });
  } catch (err) {
    console.error('Admin product create error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la création du produit.' });
  }
});

// PATCH /api/admin/products/:id — update price/stock/active/etc.
router.patch('/products/:id', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const { id } = req.params;
    const product = db.prepare('SELECT * FROM products WHERE id = ?').get(id);
    if (!product) return res.status(404).json({ success: false, error: 'Produit introuvable.' });
    const body = req.body;
    const updates = {};
    if (body.name !== undefined) {
      if (typeof body.name !== 'string' || !body.name.trim()) return res.status(400).json({ success: false, error: 'Nom invalide.' });
      updates.name = body.name.trim().slice(0, 160);
    }
    if (body.category !== undefined) {
      if (typeof body.category !== 'string' || !body.category.trim()) return res.status(400).json({ success: false, error: 'Catégorie invalide.' });
      updates.category = body.category.trim().slice(0, 60);
    }
    if (body.subcategory !== undefined) {
      if (body.subcategory !== null && typeof body.subcategory !== 'string') return res.status(400).json({ success: false, error: 'Sous-catégorie invalide.' });
      updates.subcategory = body.subcategory ? body.subcategory.trim().slice(0, 60) : null;
    }
    if (body.price !== undefined) {
      const price = validPrice(body.price);
      if (price === null) return res.status(400).json({ success: false, error: 'Prix invalide.' });
      updates.price = price;
    }
    if (body.originalPrice !== undefined) {
      if (body.originalPrice === null) updates.original_price = null;
      else {
        const price = validPrice(body.originalPrice);
        if (price === null) return res.status(400).json({ success: false, error: 'Prix barré invalide.' });
        updates.original_price = price;
      }
    }
    if (body.stock !== undefined) {
      const stock = validStock(body.stock);
      if (stock === null) return res.status(400).json({ success: false, error: 'Stock invalide.' });
      updates.stock = stock;
    }
    if (body.isActive !== undefined) {
      if (typeof body.isActive !== 'boolean') return res.status(400).json({ success: false, error: 'Statut actif invalide.' });
      updates.is_active = body.isActive ? 1 : 0;
    }
    if (body.shortDescription !== undefined) {
      if (body.shortDescription !== null && typeof body.shortDescription !== 'string') return res.status(400).json({ success: false, error: 'Description invalide.' });
      updates.short_description = body.shortDescription ? body.shortDescription.trim().slice(0, 500) : null;
    }
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, error: 'Aucun champ modifiable fourni.' });
    }
    updates.admin_managed = 1;
    const assignments = Object.keys(updates).map((col) => `${col} = ?`).join(', ');
    db.prepare(`UPDATE products SET ${assignments} WHERE id = ?`)
      .run(...Object.values(updates), id);
    logAdminAction(req, {
      action: 'product.update', entityType: 'product', entityId: id,
      details: updates
    });
    const updated = db.prepare('SELECT id, name, category, price, stock, is_active FROM products WHERE id = ?').get(id);
    return res.json({
      success: true,
      product: { ...updated, isActive: Boolean(updated.is_active) }
    });
  } catch (err) {
    console.error('Admin product update error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du produit.' });
  }
});

// DELETE /api/admin/products/:id — soft deactivate (never hard delete:
// order history references products).
router.delete('/products/:id', requireAdmin, (req, res) => {
  try {
    const { id } = req.params;
    const result = db.prepare('UPDATE products SET is_active = 0 WHERE id = ?').run(id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Produit introuvable.' });
    logAdminAction(req, {
      action: 'product.deactivate', entityType: 'product', entityId: id, details: {}
    });
    return res.json({ success: true, id, isActive: false, message: 'Produit désactivé. Il n’apparaît plus dans la boutique.' });
  } catch (err) {
    console.error('Admin product deactivate error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la désactivation du produit.' });
  }
});

// PATCH /api/admin/orders/:orderNumber/fulfilment — carrier, tracking
// number and optional allowlisted status (paid orders only).
router.patch('/orders/:orderNumber/fulfilment', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const { orderNumber } = req.params;
    const { carrier, trackingNumber, status } = req.body;
    for (const [field, value] of Object.entries({ carrier, trackingNumber, status })) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return res.status(400).json({ success: false, error: `Champ ${field} invalide.` });
      }
    }
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    if (status !== undefined && status !== null && !ORDER_STATUSES.has(status)) {
      return res.status(400).json({ success: false, error: 'Statut de commande invalide.' });
    }
    const fulfilment = ['en_preparation', 'Confirmée & en préparation', 'Expédiée', 'En cours de livraison', 'Livrée'];
    if (status && fulfilment.includes(status) && order.payment_status !== 'paid') {
      return res.status(409).json({ success: false, error: 'Cette commande n’est pas payée.' });
    }
    const safeCarrier = typeof carrier === 'string' && carrier.trim() ? carrier.trim().slice(0, 80) : null;
    const safeTracking = typeof trackingNumber === 'string' && trackingNumber.trim()
      ? trackingNumber.trim().slice(0, 80) : null;
    if (!safeCarrier && !safeTracking && !status) {
      return res.status(400).json({ success: false, error: 'Transporteur, numéro de suivi ou statut requis.' });
    }
    let steps = [];
    try { steps = JSON.parse(order.tracking_steps_json || '[]'); } catch { steps = []; }
    if (safeTracking && safeTracking !== order.tracking_number) {
      steps.push({
        title: `Expédiée via ${safeCarrier || order.carrier} (N° ${safeTracking})`,
        date: new Date().toLocaleDateString('fr-FR', {
          day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
        }),
        done: true,
        completed: true
      });
    }
    db.prepare(`
      UPDATE orders SET carrier = COALESCE(?, carrier),
        tracking_number = COALESCE(?, tracking_number),
        status = COALESCE(?, status), tracking_steps_json = ?
      WHERE order_number = ?
    `).run(safeCarrier, safeTracking, status || null, JSON.stringify(steps), orderNumber);
    logAdminAction(req, {
      action: 'order.fulfilment_update', entityType: 'order', entityId: orderNumber,
      details: { carrier: safeCarrier, trackingNumber: safeTracking, status: status || null }
    });
    const updated = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    return res.json({
      success: true,
      order: {
        orderNumber: updated.order_number,
        status: updated.status,
        carrier: updated.carrier,
        trackingNumber: updated.tracking_number || null,
        steps
      }
    });
  } catch (err) {
    console.error('Admin fulfilment error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour de l’expédition.' });
  }
});

// --- Promo CRUD (admin only) ------------------------------------------

function formatPromo(row) {
  return {
    code: row.code,
    discountPercent: row.discount_percent,
    fixedDiscount: row.fixed_discount,
    minAmount: row.min_amount,
    isFreeShipping: Boolean(row.is_free_shipping),
    description: row.description,
    badge: row.badge,
    isActive: Boolean(row.is_active),
    maxUses: row.max_uses,
    usedCount: row.used_count || 0,
    maxUsesPerEmail: row.max_uses_per_email,
    startsAt: row.starts_at,
    expiresAt: row.expires_at,
    ownerEmail: row.owner_email,
    source: row.source
  };
}

function parsePromoInput(body, { partial = false } = {}) {
  const out = {};
  const fail = (error) => ({ error });
  if (!partial || body.code !== undefined) {
    if (typeof body.code !== 'string' || !/^[A-Za-z0-9][A-Za-z0-9_-]{2,63}$/.test(body.code.trim())) {
      return fail('Code promo invalide (3 à 64 caractères, lettres, chiffres, tirets).');
    }
    out.code = body.code.trim().toUpperCase();
  }
  const hasPercent = body.discountPercent !== undefined && body.discountPercent !== null;
  const hasFixed = body.fixedDiscount !== undefined && body.fixedDiscount !== null;
  if (!partial && !hasPercent && !hasFixed && body.isFreeShipping !== true) {
    return fail('Indiquez une remise en pourcentage, un montant fixe ou la livraison offerte.');
  }
  if (hasPercent) {
    const n = Number(body.discountPercent);
    if (!Number.isInteger(n) || n < 1 || n > 90) return fail('Pourcentage invalide (1 à 90).');
    out.discount_percent = n;
  } else if (!partial) out.discount_percent = null;
  if (hasFixed) {
    const n = Number(body.fixedDiscount);
    if (!Number.isFinite(n) || n <= 0 || n > 10000) return fail('Montant fixe invalide.');
    out.fixed_discount = Math.round(n * 100) / 100;
  } else if (!partial) out.fixed_discount = null;
  if (body.isFreeShipping !== undefined) {
    if (typeof body.isFreeShipping !== 'boolean') return fail('Livraison offerte invalide.');
    out.is_free_shipping = body.isFreeShipping ? 1 : 0;
  } else if (!partial) out.is_free_shipping = 0;
  if (body.minAmount !== undefined) {
    if (body.minAmount === null) out.min_amount = null;
    else {
      const n = Number(body.minAmount);
      if (!Number.isFinite(n) || n < 0) return fail('Montant minimum invalide.');
      out.min_amount = Math.round(n * 100) / 100;
    }
  } else if (!partial) out.min_amount = null;
  for (const [input, column] of [['maxUses', 'max_uses'], ['maxUsesPerEmail', 'max_uses_per_email']]) {
    if (body[input] !== undefined) {
      if (body[input] === null) out[column] = null;
      else {
        const n = Number(body[input]);
        if (!Number.isInteger(n) || n < 1 || n > 1000000) return fail('Plafond d’utilisation invalide.');
        out[column] = n;
      }
    } else if (!partial) out[column] = null;
  }
  for (const [input, column] of [['startsAt', 'starts_at'], ['expiresAt', 'expires_at']]) {
    if (body[input] !== undefined) {
      if (body[input] === null || body[input] === '') out[column] = null;
      else if (typeof body[input] !== 'string' || Number.isNaN(new Date(body[input]).getTime())) {
        return fail('Date invalide.');
      } else out[column] = body[input].trim().slice(0, 40);
    } else if (!partial) out[column] = null;
  }
  if (out.starts_at && out.expires_at && new Date(out.starts_at) > new Date(out.expires_at)) {
    return fail('La date de début doit précéder la date de fin.');
  }
  if (body.description !== undefined) {
    if (body.description !== null && typeof body.description !== 'string') return fail('Description invalide.');
    out.description = body.description ? body.description.trim().slice(0, 200) : null;
  } else if (!partial) out.description = null;
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') return fail('Statut actif invalide.');
    out.is_active = body.isActive ? 1 : 0;
  } else if (!partial) out.is_active = 1;
  return { value: out };
}

router.get('/promos', requireAdmin, (req, res) => {
  try {
    const { limit, offset } = parsePagination(req);
    const total = db.prepare('SELECT COUNT(*) AS c FROM promo_codes').get().c;
    const rows = db.prepare(
      'SELECT * FROM promo_codes ORDER BY code ASC LIMIT ? OFFSET ?'
    ).all(limit, offset);
    return res.json({ success: true, promos: rows.map(formatPromo), total, limit, offset });
  } catch (err) {
    console.error('Admin promos list error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des codes promo.' });
  }
});

router.post('/promos', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const parsed = parsePromoInput(req.body);
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const v = parsed.value;
    if (db.prepare('SELECT 1 FROM promo_codes WHERE code = ?').get(v.code)) {
      return res.status(409).json({ success: false, error: 'Ce code promo existe déjà.' });
    }
    db.prepare(`
      INSERT INTO promo_codes
        (code, discount_percent, fixed_discount, min_amount, is_free_shipping,
         description, badge, is_active, max_uses, used_count, max_uses_per_email,
         expires_at, starts_at, owner_email, source)
      VALUES (?, ?, ?, ?, ?, ?, NULL, ?, ?, 0, ?, ?, ?, NULL, 'admin')
    `).run(
      v.code, v.discount_percent, v.fixed_discount, v.min_amount, v.is_free_shipping,
      v.description, v.is_active, v.max_uses, v.max_uses_per_email, v.expires_at, v.starts_at
    );
    logAdminAction(req, {
      action: 'promo.create', entityType: 'promo', entityId: v.code, details: v
    });
    const row = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(v.code);
    return res.status(201).json({ success: true, promo: formatPromo(row) });
  } catch (err) {
    console.error('Admin promo create error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la création du code promo.' });
  }
});

router.patch('/promos/:code', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const code = String(req.params.code || '').trim().toUpperCase();
    const existing = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(code);
    if (!existing) return res.status(404).json({ success: false, error: 'Code promo introuvable.' });
    const parsed = parsePromoInput({ ...req.body, code: undefined }, { partial: true });
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const updates = parsed.value;
    delete updates.code;
    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ success: false, error: 'Aucun champ modifiable fourni.' });
    }
    const assignments = Object.keys(updates).map((col) => `${col} = ?`).join(', ');
    db.prepare(`UPDATE promo_codes SET ${assignments} WHERE code = ?`)
      .run(...Object.values(updates), code);
    logAdminAction(req, {
      action: 'promo.update', entityType: 'promo', entityId: code, details: updates
    });
    const row = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(code);
    return res.json({ success: true, promo: formatPromo(row) });
  } catch (err) {
    console.error('Admin promo update error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du code promo.' });
  }
});

router.delete('/promos/:code', requireAdmin, (req, res) => {
  try {
    const code = String(req.params.code || '').trim().toUpperCase();
    const result = db.prepare('UPDATE promo_codes SET is_active = 0 WHERE code = ?').run(code);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Code promo introuvable.' });
    logAdminAction(req, {
      action: 'promo.deactivate', entityType: 'promo', entityId: code, details: {}
    });
    return res.json({ success: true, code, isActive: false });
  } catch (err) {
    console.error('Admin promo deactivate error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la désactivation du code promo.' });
  }
});

// --- Customers (admin only, no password hashes ever) -------------------

router.get('/customers', requireAdmin, (req, res) => {
  try {
    const { q } = req.query;
    if (q !== undefined && typeof q !== 'string') {
      return res.status(400).json({ success: false, error: 'Recherche invalide.' });
    }
    const { limit, offset, page } = parsePagination(req);
    const conditions = [];
    const params = [];
    if (typeof q === 'string' && q.trim()) {
      conditions.push("(email LIKE ? ESCAPE '\\' OR first_name LIKE ? ESCAPE '\\' OR last_name LIKE ? ESCAPE '\\')");
      const term = likeTerm(q);
      params.push(term, term, term);
    }
    const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const total = db.prepare(`SELECT COUNT(*) AS c FROM users ${where}`).get(...params).c;
    const rows = db.prepare(`
      SELECT id, email, first_name, last_name, phone, city, country_code, role,
             email_verified, phone_verified, created_at
      FROM users ${where} ORDER BY created_at DESC LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return res.json({
      success: true,
      total,
      page,
      limit,
      customers: rows.map((row) => ({
        id: row.id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        phone: row.phone,
        city: row.city,
        countryCode: row.country_code,
        role: row.role,
        emailVerified: Boolean(row.email_verified),
        phoneVerified: Boolean(row.phone_verified),
        createdAt: row.created_at
      }))
    });
  } catch (err) {
    console.error('Admin customers list error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des clients.' });
  }
});

router.get('/customers/:id', requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ success: false, error: 'Client introuvable.' });
    }
    const row = db.prepare(`
      SELECT id, email, first_name, last_name, phone, shipping_address, postal_code,
             city, country_code, role, email_verified, phone_verified, created_at
      FROM users WHERE id = ?
    `).get(id);
    if (!row) return res.status(404).json({ success: false, error: 'Client introuvable.' });
    const orders = row.email
      ? db.prepare(`
          SELECT order_number, total_amount, status, payment_status, created_at
          FROM orders WHERE user_id = ? OR LOWER(customer_email) = LOWER(?)
          ORDER BY created_at DESC LIMIT 20
        `).all(id, row.email)
      : db.prepare(`
          SELECT order_number, total_amount, status, payment_status, created_at
          FROM orders WHERE user_id = ? ORDER BY created_at DESC LIMIT 20
        `).all(id);
    return res.json({
      success: true,
      customer: {
        id: row.id,
        email: row.email,
        firstName: row.first_name,
        lastName: row.last_name,
        phone: row.phone,
        shippingAddress: row.shipping_address,
        postalCode: row.postal_code,
        city: row.city,
        countryCode: row.country_code,
        role: row.role,
        emailVerified: Boolean(row.email_verified),
        phoneVerified: Boolean(row.phone_verified),
        createdAt: row.created_at,
        orders: orders.map((o) => ({
          orderNumber: o.order_number,
          totalAmount: Number(o.total_amount),
          status: o.status,
          paymentStatus: o.payment_status,
          createdAt: o.created_at
        }))
      }
    });
  } catch (err) {
    console.error('Admin customer detail error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération du client.' });
  }
});

// --- Review moderation (admin + support) -------------------------------

router.get('/reviews', (req, res) => {
  try {
    const { status = 'pending' } = req.query;
    if (typeof status !== 'string' || !['pending', 'approved', 'rejected', 'all'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Statut de modération invalide.' });
    }
    const { limit, offset } = parsePagination(req);
    const where = status === 'all' ? '' : 'WHERE r.status = ?';
    const params = status === 'all' ? [] : [status];
    const total = db.prepare(
      `SELECT COUNT(*) AS c FROM product_reviews r ${where}`
    ).get(...params).c;
    const rows = db.prepare(`
      SELECT r.id, r.product_id, r.author_name, r.author_email, r.rating, r.title,
             r.comment, r.is_verified_buyer, r.order_number, r.helpful_count,
             r.status, r.created_at, p.name AS product_name
      FROM product_reviews r
      LEFT JOIN products p ON p.id = r.product_id
      ${where}
      ORDER BY r.created_at DESC LIMIT ? OFFSET ?
    `).all(...params, limit, offset);
    return res.json({
      success: true,
      total,
      limit,
      offset,
      reviews: rows.map((row) => ({
        id: row.id,
        productId: row.product_id,
        productName: row.product_name,
        authorName: row.author_name,
        authorEmail: row.author_email,
        rating: row.rating,
        title: row.title,
        comment: row.comment,
        isVerifiedBuyer: Boolean(row.is_verified_buyer),
        orderNumber: row.order_number,
        helpfulCount: row.helpful_count,
        status: row.status,
        createdAt: row.created_at
      }))
    });
  } catch (err) {
    console.error('Admin reviews list error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des avis.' });
  }
});

router.patch('/reviews/:id/moderate', (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const id = Number(req.params.id);
    const { status } = req.body;
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ success: false, error: 'Avis introuvable.' });
    }
    if (typeof status !== 'string' || !['approved', 'rejected', 'pending'].includes(status)) {
      return res.status(400).json({ success: false, error: 'Statut de modération invalide.' });
    }
    const review = db.prepare('SELECT id, product_id, status FROM product_reviews WHERE id = ?').get(id);
    if (!review) return res.status(404).json({ success: false, error: 'Avis introuvable.' });
    db.prepare(`
      UPDATE product_reviews SET status = ?, moderated_at = ?, moderated_by = ? WHERE id = ?
    `).run(status, new Date().toISOString(), req.user.email || String(req.user.id), id);
    const stats = syncProductReviewAggregate(review.product_id);
    logAdminAction(req, {
      action: 'review.moderate', entityType: 'review', entityId: id,
      details: { from: review.status, to: status, productId: review.product_id }
    });
    return res.json({ success: true, id, status, stats });
  } catch (err) {
    console.error('Admin review moderate error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la modération de l’avis.' });
  }
});

// --- Shipping zones/rates ----------------------------------------------

router.get('/shipping-rates', (req, res) => {
  try {
    return res.json({ success: true, rates: listShippingRates() });
  } catch (err) {
    console.error('Admin shipping rates list error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des tarifs de livraison.' });
  }
});

function parseShippingInput(body, { partial = false } = {}) {
  const out = {};
  const fail = (error) => ({ error });
  if (!partial || body.zoneName !== undefined) {
    if (typeof body.zoneName !== 'string' || !body.zoneName.trim()) return fail('Nom de zone requis.');
    out.zone_name = body.zoneName.trim().slice(0, 80);
  }
  if (!partial || body.countryCode !== undefined) {
    if (typeof body.countryCode !== 'string'
        || !(/^([A-Za-z]{2}|\*)$/.test(body.countryCode.trim()))) {
      return fail('Code pays invalide (2 lettres ou * pour le reste du monde).');
    }
    out.country_code = body.countryCode.trim().toUpperCase();
  }
  if (!partial || body.method !== undefined) {
    if (body.method !== 'standard' && body.method !== 'priority') return fail('Mode de livraison invalide.');
    out.method = body.method;
  }
  if (!partial || body.fee !== undefined) {
    const fee = Number(body.fee);
    if (!Number.isFinite(fee) || fee < 0 || fee > 1000) return fail('Tarif invalide.');
    out.fee = Math.round(fee * 100) / 100;
  }
  if (body.freeThreshold !== undefined) {
    if (body.freeThreshold === null || body.freeThreshold === '') out.free_threshold = null;
    else {
      const n = Number(body.freeThreshold);
      if (!Number.isFinite(n) || n < 0) return fail('Seuil de livraison offerte invalide.');
      out.free_threshold = Math.round(n * 100) / 100;
    }
  } else if (!partial) out.free_threshold = null;
  if (body.deliveryEstimate !== undefined) {
    if (typeof body.deliveryEstimate !== 'string' || !body.deliveryEstimate.trim()) return fail('Délai de livraison invalide.');
    out.delivery_estimate = body.deliveryEstimate.trim().slice(0, 80);
  } else if (!partial) out.delivery_estimate = '5 to 9 business days';
  if (body.isActive !== undefined) {
    if (typeof body.isActive !== 'boolean') return fail('Statut actif invalide.');
    out.is_active = body.isActive ? 1 : 0;
  } else if (!partial) out.is_active = 1;
  return { value: out };
}

router.post('/shipping-rates', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const parsed = parseShippingInput(req.body);
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const v = parsed.value;
    if (db.prepare('SELECT 1 FROM shipping_rates WHERE country_code = ? AND method = ?')
      .get(v.country_code, v.method)) {
      return res.status(409).json({ success: false, error: 'Un tarif existe déjà pour ce pays et ce mode.' });
    }
    const now = new Date().toISOString();
    const result = db.prepare(`
      INSERT INTO shipping_rates
        (zone_name, country_code, method, fee, free_threshold, delivery_estimate, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(v.zone_name, v.country_code, v.method, v.fee, v.free_threshold,
      v.delivery_estimate, v.is_active, now, now);
    logAdminAction(req, {
      action: 'shipping_rate.create', entityType: 'shipping_rate',
      entityId: Number(result.lastInsertRowid), details: v
    });
    return res.status(201).json({ success: true, rates: listShippingRates() });
  } catch (err) {
    console.error('Admin shipping rate create error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la création du tarif.' });
  }
});

router.patch('/shipping-rates/:id', requireAdmin, (req, res) => {
  try {
    if (!isPlainBody(req)) return res.status(400).json({ success: false, error: 'Corps de requête invalide.' });
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(404).json({ success: false, error: 'Tarif introuvable.' });
    const existing = db.prepare('SELECT * FROM shipping_rates WHERE id = ?').get(id);
    if (!existing) return res.status(404).json({ success: false, error: 'Tarif introuvable.' });
    const parsed = parseShippingInput(req.body, { partial: true });
    if (parsed.error) return res.status(400).json({ success: false, error: parsed.error });
    const updates = { ...parsed.value, updated_at: new Date().toISOString() };
    const assignments = Object.keys(updates).map((col) => `${col} = ?`).join(', ');
    try {
      db.prepare(`UPDATE shipping_rates SET ${assignments} WHERE id = ?`)
        .run(...Object.values(updates), id);
    } catch (err) {
      if (String(err.message).includes('UNIQUE')) {
        return res.status(409).json({ success: false, error: 'Un tarif existe déjà pour ce pays et ce mode.' });
      }
      throw err;
    }
    logAdminAction(req, {
      action: 'shipping_rate.update', entityType: 'shipping_rate', entityId: id,
      details: parsed.value
    });
    return res.json({ success: true, rates: listShippingRates() });
  } catch (err) {
    console.error('Admin shipping rate update error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du tarif.' });
  }
});

router.delete('/shipping-rates/:id', requireAdmin, (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) return res.status(404).json({ success: false, error: 'Tarif introuvable.' });
    const result = db.prepare('UPDATE shipping_rates SET is_active = 0, updated_at = ? WHERE id = ?')
      .run(new Date().toISOString(), id);
    if (result.changes === 0) return res.status(404).json({ success: false, error: 'Tarif introuvable.' });
    logAdminAction(req, {
      action: 'shipping_rate.deactivate', entityType: 'shipping_rate', entityId: id, details: {}
    });
    return res.json({ success: true, id, isActive: false, rates: listShippingRates() });
  } catch (err) {
    console.error('Admin shipping rate deactivate error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la désactivation du tarif.' });
  }
});

// --- Audit log (admin only) --------------------------------------------

router.get('/audit-log', requireAdmin, (req, res) => {
  try {
    const { limit, offset } = parsePagination(req);
    const { total, entries } = listAuditLog({ limit, offset });
    return res.json({ success: true, total, limit, offset, entries });
  } catch (err) {
    console.error('Admin audit log error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération du journal d’audit.' });
  }
});

// --- Alerts admin: stock alerts + abandoned carts (admin only) ---------

router.get('/stock-alerts', requireAdmin, (req, res) => {
  try {
    const { limit, offset } = parsePagination(req);
    const total = db.prepare('SELECT COUNT(*) AS c FROM stock_alerts').get().c;
    const rows = db.prepare(`
      SELECT a.id, a.email, a.product_id, a.status, a.created_at, p.name AS product_name, p.stock
      FROM stock_alerts a LEFT JOIN products p ON p.id = a.product_id
      ORDER BY a.created_at DESC LIMIT ? OFFSET ?
    `).all(limit, offset);
    return res.json({
      success: true,
      total,
      alerts: rows.map((row) => ({
        id: row.id,
        email: row.email,
        productId: row.product_id,
        productName: row.product_name,
        stock: row.stock,
        status: row.status,
        createdAt: row.created_at
      }))
    });
  } catch (err) {
    console.error('Admin stock alerts error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des alertes stock.' });
  }
});

router.get('/abandoned-carts', requireAdmin, (req, res) => {
  try {
    const { limit, offset } = parsePagination(req);
    const total = db.prepare('SELECT COUNT(*) AS c FROM abandoned_carts').get().c;
    const rows = db.prepare(
      'SELECT * FROM abandoned_carts ORDER BY created_at DESC LIMIT ? OFFSET ?'
    ).all(limit, offset);
    return res.json({
      success: true,
      total,
      carts: rows.map((row) => {
        let items = [];
        try { items = JSON.parse(row.items_json || '[]'); } catch { items = []; }
        return {
          id: row.id,
          email: row.email,
          items,
          subtotal: Number(row.subtotal),
          status: row.status,
          remindedAt: row.reminded_at,
          createdAt: row.created_at
        };
      })
    });
  } catch (err) {
    console.error('Admin abandoned carts error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des paniers abandonnés.' });
  }
});

// POST /api/admin/abandoned-carts/:id/remind
// Sends a reminder through the existing email service. Fail-closed:
// 503 when email is unconfigured (or no generic sender is exported),
// and reminded_at is only set after a real successful send.
router.post('/abandoned-carts/:id/remind', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id < 1) {
      return res.status(404).json({ success: false, error: 'Panier introuvable.' });
    }
    const cart = db.prepare('SELECT * FROM abandoned_carts WHERE id = ?').get(id);
    if (!cart) return res.status(404).json({ success: false, error: 'Panier introuvable.' });
    if (cart.status === 'unsubscribed' || cart.status === 'converted') {
      return res.status(409).json({ success: false, error: 'Ce panier ne peut plus recevoir de rappel.' });
    }
    if (!emailService.isEmailConfigured()) {
      return res.status(503).json({
        success: false,
        error: 'Envoi d’email non configuré sur le serveur. Aucun rappel envoyé.'
      });
    }
    const sendGeneric = emailService.sendEmail || emailService.sendGenericEmail;
    if (typeof sendGeneric !== 'function') {
      return res.status(503).json({
        success: false,
        error: 'Service email sans expéditeur générique disponible. Aucun rappel envoyé.'
      });
    }
    let items = [];
    try { items = JSON.parse(cart.items_json || '[]'); } catch { items = []; }
    const lines = items.map((item) => `- ${item.name} x${item.quantity} : ${(Number(item.unitPrice) * item.quantity).toFixed(2)} EUR`);
    const result = await sendGeneric({
      to: cart.email,
      subject: 'Votre panier vous attend sur eshopstore.shop',
      text: [
        'Bonjour,',
        '',
        'Vous avez laissé ces articles dans votre panier :',
        ...lines,
        '',
        `Sous-total : ${Number(cart.subtotal).toFixed(2)} EUR (TVA incluse, livraison calculée à la commande).`,
        '',
        'Revenez quand vous voulez pour finaliser votre commande.'
      ].join('\n'),
      html: `<p>Bonjour,</p><p>Vous avez laissé ces articles dans votre panier :</p><ul>${
        items.map((item) => `<li>${emailService.escapeHtml(item.name)} x${item.quantity}</li>`).join('')
      }</ul><p>Sous-total : ${Number(cart.subtotal).toFixed(2)} EUR (TVA incluse, livraison calculée à la commande).</p>`
    });
    if (!result || !result.success) {
      return res.status(503).json({
        success: false,
        error: 'Le rappel n’a pas pu être envoyé. Le panier n’est pas marqué comme relancé.'
      });
    }
    const now = new Date().toISOString();
    db.prepare("UPDATE abandoned_carts SET status = 'reminded', reminded_at = ?, updated_at = ? WHERE id = ?")
      .run(now, now, id);
    logAdminAction(req, {
      action: 'abandoned_cart.remind', entityType: 'abandoned_cart', entityId: id,
      details: { email: cart.email }
    });
    return res.json({ success: true, id, remindedAt: now });
  } catch (err) {
    console.error('Admin abandoned cart remind error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’envoi du rappel.' });
  }
});


export default router;

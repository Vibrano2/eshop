import { Router } from 'express';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';
import { createUniquePromo } from '../services/promo.js';

const router = Router();

// Require an authenticated admin session (cookie or Bearer, via session.js).
function requireAdmin(req, res, next) {
  let user = null;
  try { user = getSessionUser(req); } catch { user = null; }
  if (!user) {
    return res.status(401).json({ success: false, error: 'Accès non autorisé : session manquante ou expirée.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Accès interdit : privilèges administrateur requis.' });
  }
  req.user = user;
  return next();
}
router.use(requireAdmin);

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
router.get('/stats', (req, res) => {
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
    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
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
    query += ' ORDER BY created_at DESC LIMIT ?';
    params.push(limit);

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
router.patch('/orders/:orderNumber/status', (req, res) => {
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
      UPDATE orders SET status = ?, carrier = COALESCE(?, carrier), tracking_steps_json = ?
      WHERE order_number = ?
    `).run(status, safeCarrier, JSON.stringify(steps), orderNumber);

    const updated = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    res.json({
      success: true,
      order: {
        orderNumber: updated.order_number,
        status: updated.status,
        carrier: updated.carrier,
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
    let query = `
      SELECT p.id, p.sku, p.name, p.category, p.subcategory, p.price, p.stock,
             p.image, p.is_best_seller, p.is_new,
             COALESCE(ROUND(AVG(r.rating), 1), 0) AS rating,
             COUNT(r.id) AS reviews_count
      FROM products p
      LEFT JOIN product_reviews r ON r.product_id = p.id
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
    query += ' GROUP BY p.id ORDER BY p.stock ASC, p.name ASC';

    const products = db.prepare(query).all(...params);
    res.json({ success: true, products, total: products.length });
  } catch (err) {
    console.error('Admin products fetch error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la récupération des produits.' });
  }
});

// PATCH /api/admin/products/:id/stock
router.patch('/products/:id/stock', (req, res) => {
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
router.get('/subscribers', (req, res) => {
  try {
    const subscribers = db.prepare(`
      SELECT email, promo_code, created_at FROM newsletter ORDER BY created_at DESC
    `).all();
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
    sql += ' ORDER BY created_at DESC';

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
router.patch('/returns/:rmaId/status', async (req, res) => {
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

export default router;

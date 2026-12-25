import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { sendOrderConfirmationEmail } from '../services/email.js';
import { generateInvoicePdf } from '../services/invoicePdf.js';
import { getSessionUser } from '../services/session.js';
import { getLegalIdentity } from '../services/legal.js';
import {
  buildAndSavePendingOrder,
  OrderValidationError,
  issueOrderAccessToken,
  verifyOrderAccessToken
} from '../services/orderBuilder.js';
import { orderRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// Lazy migration: carrier tracking number set by admin fulfilment.
{
  const cols = db.prepare('PRAGMA table_info(orders)').all();
  if (cols.length > 0 && !cols.some((col) => col.name === 'tracking_number')) {
    db.exec('ALTER TABLE orders ADD COLUMN tracking_number TEXT');
  }
}

// Guest order access (tracking/summary) is rate limited per IP so
// order numbers cannot be enumerated. req.ip only, never raw
// X-Forwarded-For.
const guestAccessHits = new Map();
function guestAccessRateLimiter(req, res, next) {
  const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  let record = guestAccessHits.get(ip);
  if (!record || now - record.startTime > 10 * 60 * 1000) {
    record = { count: 1, startTime: now };
    guestAccessHits.set(ip, record);
  } else {
    record.count += 1;
  }
  if (record.count > 30) {
    return res.status(429).json({
      success: false,
      error: 'Trop de demandes de suivi. Veuillez réessayer plus tard.'
    });
  }
  return next();
}


// Authorize access to an order (admin, owner session, or guest who
// supplies the exact order email).
function verifyOrderAccess(order, req) {
  let user = null;
  try { user = getSessionUser(req); } catch { user = null; }
  if (user) {
    if (user.role === 'admin') return { allowed: true, user };
    if (order.user_id && Number(order.user_id) === Number(user.id)) {
      return { allowed: true, user };
    }
    if (user.email && user.email.toLowerCase() === order.customer_email.toLowerCase()) {
      return { allowed: true, user };
    }
  }
  const candidateRaw = req.headers['x-order-email']
    || req.body?.customerEmail
    || req.body?.email
    || req.query.email
    || '';
  const candidateEmail = typeof candidateRaw === 'string'
    ? candidateRaw.trim().toLowerCase()
    : '';
  if (candidateEmail && candidateEmail === order.customer_email.toLowerCase()) {
    return { allowed: true, guest: true };
  }
  const tokenRaw = req.headers['x-order-access-token']
    || req.body?.accessToken
    || req.body?.token
    || req.query.token
    || req.query.accessToken
    || '';
  if (typeof tokenRaw === 'string' && tokenRaw
      && verifyOrderAccessToken(tokenRaw, order.order_number, order.customer_email)) {
    return { allowed: true, guest: true, viaToken: true };
  }
  return { allowed: false };
}

/**
 * POST /api/orders
 * Creates a PENDING, UNPAID order only (stock/promo reserved 30 min).
 * Nothing is confirmed, credited or emailed until Stripe payment is
 * verified through the payment routes/webhook.
 */
router.post('/', orderRateLimiter, (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const customer = body.customer && typeof body.customer === 'object' ? body.customer : {};
    if (!customer.address || typeof customer.address !== 'string' || !customer.address.trim()) {
      return res.status(400).json({
        success: false,
        error: 'Champs obligatoires manquants (email, adresse de livraison, articles).'
      });
    }
    let user = null;
    try { user = getSessionUser(req); } catch { user = null; }
    const headerKey = req.headers['idempotency-key'];

    const pending = buildAndSavePendingOrder({
      items: body.items,
      customer,
      discountCode: body.discountCode ?? '',
      shippingMethod: body.shippingMethod ?? 'standard',
      referralCode: body.referralCode ?? null,
      idempotencyKey: body.idempotencyKey
        || (typeof headerKey === 'string' ? headerKey : null),
      userId: user ? user.id : null
    });

    return res.status(pending.duplicate ? 200 : 201).json({
      success: true,
      duplicate: Boolean(pending.duplicate),
      paymentRequired: true,
      order: {
        orderNumber: pending.orderNumber,
        date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' }),
        items: pending.validatedItems,
        customer: pending.safeCustomer,
        subtotal: pending.serverSubtotal,
        discountAmount: pending.serverDiscountAmount,
        discountCode: pending.validatedPromoCode,
        shippingFee: pending.serverShippingFee,
        totalAmount: pending.serverTotalAmount,
        estimatedDelivery: pending.estimatedDelivery,
        carrier: pending.carrier,
        status: 'en_attente_de_paiement',
        paymentStatus: 'unpaid',
        accessToken: pending.accessToken || null,
        expiresAt: pending.expiresAt,
        trackingSteps: pending.trackingSteps
      },
      message: 'Commande créée en attente de paiement. Elle ne sera confirmée qu’après validation du paiement Stripe.'
    });
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return res.status(err.statusCode).json({ success: false, error: err.message });
    }
    console.error('Error creating order:', err);
    return res.status(500).json({ success: false, error: 'Échec de création de la commande' });
  }
});

// POST /api/orders/:orderNumber/resend-confirmation — paid orders only,
// honest about whether the email actually went out.
router.post('/:orderNumber/resend-confirmation', async (req, res) => {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }
    if (!verifyOrderAccess(order, req).allowed) {
      return res.status(403).json({
        success: false,
        error: 'Accès restreint. Authentification requise pour renvoyer cet email.'
      });
    }
    if (order.payment_status !== 'paid') {
      return res.status(409).json({
        success: false,
        error: 'Cette commande n’est pas encore payée : aucun email de confirmation ne peut être envoyé.'
      });
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    const emailResult = await sendOrderConfirmationEmail({
      orderNumber: order.order_number,
      customerEmail: order.customer_email,
      customerFirstName: order.customer_first_name,
      customerLastName: order.customer_last_name,
      shippingAddress: order.shipping_address,
      postalCode: order.postal_code,
      city: order.city,
      countryCode: order.country_code,
      carrier: order.carrier,
      estimatedDelivery: order.estimated_delivery,
      subtotal: order.subtotal,
      discountAmount: order.discount_amount,
      shippingFee: order.shipping_fee,
      totalAmount: order.total_amount,
      items: items.map((item) => ({
        name: item.product_name,
        quantity: item.quantity,
        unitPrice: item.unit_price,
        variant: item.variant
      }))
    });
    if (!emailResult || !emailResult.success) {
      return res.status(503).json({
        success: false,
        error: emailResult && emailResult.configured === false
          ? 'Envoi d’email non configuré sur le serveur.'
          : 'L’email de confirmation n’a pas pu être envoyé.'
      });
    }
    return res.json({
      success: true,
      accessToken: issueOrderAccessToken(order.order_number, order.customer_email),
      message: `Email de confirmation renvoyé à ${order.customer_email}.`
    });
  } catch (err) {
    console.error('Error resending order email:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’envoi de l’email.' });
  }
});

// GET /api/orders/:orderNumber — owner/admin/verified guest only.
router.get('/:orderNumber', (req, res) => {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable' });
    }
    if (!verifyOrderAccess(order, req).allowed) {
      return res.status(403).json({
        success: false,
        error: 'Accès restreint. Veuillez vous connecter ou indiquer l’adresse email de la commande pour consulter ces informations.'
      });
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    return res.json({
      success: true,
      order: {
        ...order,
        items,
        trackingSteps: JSON.parse(order.tracking_steps_json || '[]')
      }
    });
  } catch (err) {
    console.error('Error retrieving order:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération de la commande' });
  }
});

// GET /api/orders/:orderNumber/track
// No longer public by order number alone: requires the matching
// order email, a signed access token, or the owner/admin session.
// Unknown order and wrong credentials return the same generic 404.
router.get('/:orderNumber/track', guestAccessRateLimiter, (req, res) => {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order || !verifyOrderAccess(order, req).allowed) {
      return res.status(404).json({
        success: false,
        error: 'Commande introuvable. Vérifiez le numéro de commande et l’adresse email utilisée.'
      });
    }
    return res.json({
      success: true,
      tracking: {
        orderNumber: order.order_number,
        carrier: order.carrier,
        trackingNumber: order.tracking_number || null,
        status: order.status,
        paymentStatus: order.payment_status,
        estimatedDelivery: order.estimated_delivery,
        steps: JSON.parse(order.tracking_steps_json || '[]')
      }
    });
  } catch (err) {
    console.error('Error tracking order:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors du suivi' });
  }
});

// GET /api/orders/:orderNumber/summary
// Compact customer summary (totals, items, returns status) for the
// owner session, matching email, or signed access token. Generic
// 404 for unknown order or wrong credentials.
router.get('/:orderNumber/summary', guestAccessRateLimiter, (req, res) => {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order || !verifyOrderAccess(order, req).allowed) {
      return res.status(404).json({
        success: false,
        error: 'Commande introuvable. Vérifiez le numéro de commande et l’adresse email utilisée.'
      });
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    const returns = db.prepare(
      'SELECT id, status, refund_status, refund_amount, created_at, updated_at FROM order_returns WHERE order_number = ? ORDER BY created_at DESC'
    ).all(orderNumber);
    return res.json({
      success: true,
      summary: {
        orderNumber: order.order_number,
        status: order.status,
        paymentStatus: order.payment_status,
        carrier: order.carrier,
        trackingNumber: order.tracking_number || null,
        estimatedDelivery: order.estimated_delivery,
        subtotal: Number(order.subtotal),
        discountAmount: Number(order.discount_amount || 0),
        shippingFee: Number(order.shipping_fee || 0),
        totalAmount: Number(order.total_amount),
        items: items.map((item) => ({
          productId: item.product_id,
          name: item.product_name,
          image: item.product_image,
          variant: item.variant,
          unitPrice: Number(item.unit_price),
          quantity: item.quantity
        })),
        returns: returns.map((ret) => ({
          id: ret.id,
          status: ret.status,
          refundStatus: ret.refund_status,
          refundAmount: Number(ret.refund_amount),
          createdAt: ret.created_at,
          updatedAt: ret.updated_at
        })),
        accessToken: issueOrderAccessToken(order.order_number, order.customer_email),
        createdAt: order.created_at
      }
    });
  } catch (err) {
    console.error('Error retrieving order summary:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération de la commande' });
  }
});

// Invoice PDF, paid orders only. Prefer the x-order-email or
// x-order-access-token header, or a POST body { email } /
// { accessToken }, so credentials stay out of URLs and logs. The
// legacy ?email= query form still works for compatibility.
function handleInvoicePdf(req, res) {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable' });
    }
    if (!verifyOrderAccess(order, req).allowed) {
      return res.status(403).json({
        success: false,
        error: 'Accès restreint. Veuillez vous connecter ou indiquer l’adresse email de la commande pour télécharger cette facture.'
      });
    }
    if (order.payment_status !== 'paid') {
      return res.status(409).json({
        success: false,
        error: 'Facture disponible uniquement après paiement confirmé de la commande.'
      });
    }
    const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="facture-FAC-${orderNumber}.pdf"`);
    generateInvoicePdf(order, items, res);
    return undefined;
  } catch (err) {
    console.error('Error generating invoice PDF:', err);
    if (!res.headersSent) {
      return res.status(500).json({ success: false, error: 'Erreur lors de la génération du PDF de facture' });
    }
    return undefined;
  }
}
router.get('/:orderNumber/invoice.pdf', handleInvoicePdf);
router.post('/:orderNumber/invoice.pdf', handleInvoicePdf);

// Statuses from which a paid order may be returned. Requiring strictly
// 'Livrée' would break the existing flow (admins move orders through
// en_preparation/Expédiée/... and customers may withdraw before
// delivery), so: paid AND not pending/failed/expired/cancelled.
const RETURNABLE_STATUSES = new Set([
  'en_preparation',
  'Confirmée & en préparation',
  'Expédiée',
  'En cours de livraison',
  'Livrée'
]);

/**
 * POST /api/orders/:orderNumber/returns
 * Refund is computed from server order_items only; unknown items are
 * rejected, quantities are capped by ordered minus already-returned,
 * and no warehouse/label is invented when returns are unconfigured.
 */
router.post('/:orderNumber/returns', (req, res) => {
  try {
    const { orderNumber } = req.params;
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { items, reason, details = '', refundMode = 'original_payment' } = body;

    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }
    if (!verifyOrderAccess(order, req).allowed) {
      return res.status(403).json({
        success: false,
        error: 'Accès restreint. Veuillez vous connecter pour effectuer une demande de retour.'
      });
    }
    if (order.payment_status !== 'paid' || !RETURNABLE_STATUSES.has(order.status)) {
      return res.status(409).json({
        success: false,
        error: 'Seules les commandes payées et confirmées peuvent faire l’objet d’un retour.'
      });
    }
    if (!Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, error: 'Veuillez sélectionner au moins un article à retourner.' });
    }
    if (details !== '' && typeof details !== 'string') {
      return res.status(400).json({ success: false, error: 'Détails du retour invalides.' });
    }
    if (typeof refundMode !== 'string') {
      return res.status(400).json({ success: false, error: 'Mode de remboursement invalide.' });
    }
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return res.status(400).json({ success: false, error: 'Veuillez spécifier le motif du retour.' });
    }
    if (!['original_payment', 'store_credit', 'store_credit_bonus'].includes(refundMode)) {
      return res.status(400).json({ success: false, error: 'Mode de remboursement invalide.' });
    }

    const orderItemsDb = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    const orderItemsMap = new Map();
    for (const item of orderItemsDb) {
      const existing = orderItemsMap.get(String(item.product_id));
      if (existing) {
        existing.quantity += item.quantity;
      } else {
        orderItemsMap.set(String(item.product_id), { ...item });
      }
    }

    // Quantities already covered by existing (non-rejected) returns.
    const alreadyReturned = new Map();
    const existingReturns = db.prepare(
      "SELECT items_json, status FROM order_returns WHERE order_number = ? AND status != 'Refusé'"
    ).all(orderNumber);
    for (const ret of existingReturns) {
      let parsed = [];
      try { parsed = JSON.parse(ret.items_json || '[]'); } catch { parsed = []; }
      if (!Array.isArray(parsed)) continue;
      for (const entry of parsed) {
        const pid = String(entry.productId || entry.product_id || entry.id || '');
        const qty = Number(entry.quantity) || 0;
        if (pid && qty > 0) alreadyReturned.set(pid, (alreadyReturned.get(pid) || 0) + qty);
      }
    }

    // Merge duplicate lines, reject unknown items, cap by remaining qty.
    const requested = new Map();
    for (const item of items) {
      if (!item || typeof item !== 'object') {
        return res.status(400).json({ success: false, error: 'Article de retour invalide.' });
      }
      const productId = String(item.productId || item.product_id || item.id || '').trim();
      const quantity = Number(item.quantity);
      if (!productId || !Number.isInteger(quantity) || quantity < 1) {
        return res.status(400).json({ success: false, error: 'Article de retour invalide.' });
      }
      if (!orderItemsMap.has(productId)) {
        return res.status(400).json({
          success: false,
          error: 'Un article demandé ne figure pas dans cette commande.'
        });
      }
      requested.set(productId, (requested.get(productId) || 0) + quantity);
    }

    let refundAmount = 0;
    const returnItems = [];
    for (const [productId, quantity] of requested) {
      const dbItem = orderItemsMap.get(productId);
      const remaining = dbItem.quantity - (alreadyReturned.get(productId) || 0);
      if (remaining <= 0) {
        return res.status(409).json({
          success: false,
          error: 'Un retour est déjà en cours ou effectué pour ces articles.'
        });
      }
      if (quantity > remaining) {
        return res.status(400).json({
          success: false,
          error: `Quantité de retour supérieure à la quantité commandée pour « ${dbItem.product_name} ».`
        });
      }
      refundAmount += quantity * Number(dbItem.unit_price);
      returnItems.push({
        productId,
        name: dbItem.product_name,
        quantity,
        unitPrice: Number(dbItem.unit_price)
      });
    }
    // Store credit is worth exactly the refund amount (no bonus inflation).
    refundAmount = Math.round(refundAmount * 100) / 100;
    const normalizedRefundMode = refundMode === 'original_payment' ? 'original_payment' : 'store_credit';

    let rmaId = null;
    for (let attempt = 0; attempt < 20 && !rmaId; attempt++) {
      const candidate = `RMA-${crypto.randomInt(100000, 1000000)}-${crypto.randomInt(100, 1000)}`;
      if (!db.prepare('SELECT 1 FROM order_returns WHERE id = ?').get(candidate)) {
        rmaId = candidate;
      }
    }
    if (!rmaId) rmaId = `RMA-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 1000)}`;
    const nowIso = new Date().toISOString();
    const customerName = `${order.customer_first_name || ''} ${order.customer_last_name || ''}`.trim() || 'Client';

    // Returns destination comes from legal configuration only. When it
    // is not configured we say so honestly instead of inventing a
    // warehouse, barcode or prepaid label.
    let warehouse = null;
    try {
      const legal = getLegalIdentity();
      if (legal && legal.returns && legal.returns.configured) {
        warehouse = {
          name: legal.returns.name,
          address: legal.returns.address,
          postalCode: legal.returns.postalCode,
          city: legal.returns.city,
          country: legal.returns.country
        };
      }
    } catch { warehouse = null; }
    const status = warehouse ? 'En attente de dépôt' : 'En attente de validation';

    db.prepare(`
      INSERT INTO order_returns (
        id, order_number, customer_email, customer_name,
        reason, details, items_json, refund_mode, return_label_barcode,
        status, refund_amount, created_at, updated_at, refund_status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, 'pending')
    `).run(
      rmaId,
      orderNumber,
      order.customer_email,
      customerName,
      reason.trim().slice(0, 100),
      String(details || '').slice(0, 500),
      JSON.stringify(returnItems),
      normalizedRefundMode,
      status,
      refundAmount,
      nowIso,
      nowIso
    );

    return res.status(201).json({
      success: true,
      returnRequest: {
        id: rmaId,
        orderNumber,
        customerEmail: order.customer_email,
        customerName,
        senderAddress: {
          address: order.shipping_address,
          postalCode: order.postal_code,
          city: order.city,
          countryCode: order.country_code
        },
        warehouse,
        reason: reason.trim().slice(0, 100),
        details: String(details || '').slice(0, 500),
        items: returnItems,
        refundMode: normalizedRefundMode,
        returnLabelBarcode: null,
        status,
        refundAmount,
        createdAt: nowIso
      },
      message: warehouse
        ? 'Demande de retour enregistrée. Expédiez les articles à l’adresse de retour indiquée ; le remboursement sera effectué après réception et validation.'
        : 'Demande de retour enregistrée. L’adresse de retour et les instructions d’expédition vous seront envoyées après validation de votre demande.'
    });
  } catch (err) {
    console.error('Error creating return request:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la création de la demande de retour.' });
  }
});

// GET /api/orders/:orderNumber/returns — owner/admin/verified guest only.
router.get('/:orderNumber/returns', (req, res) => {
  try {
    const { orderNumber } = req.params;
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }
    if (!verifyOrderAccess(order, req).allowed) {
      return res.status(403).json({ success: false, error: 'Accès restreint.' });
    }
    const returns = db.prepare(
      'SELECT * FROM order_returns WHERE order_number = ? ORDER BY created_at DESC'
    ).all(orderNumber);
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
        createdAt: ret.created_at,
        updatedAt: ret.updated_at
      };
    });
    return res.json({ success: true, returns: parsedReturns });
  } catch (err) {
    console.error('Error fetching order returns:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des retours.' });
  }
});

export default router;

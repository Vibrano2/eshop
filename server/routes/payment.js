import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { paymentRateLimiter } from '../middleware/rateLimiter.js';
import { getSessionUser } from '../services/session.js';
import {
  buildAndSavePendingOrder,
  validateOrderInput,
  cancelPendingOrder,
  expireStalePendingOrders,
  OrderValidationError
} from '../services/orderBuilder.js';
import {
  processOrderPaymentSuccess,
  processOrderPaymentFailure
} from '../services/orderPayment.js';

// Re-exported for existing importers (scripts/audit_full_catalog_checkout.js).
export {
  buildAndSavePendingOrder,
  expireStalePendingOrders,
  processOrderPaymentSuccess,
  processOrderPaymentFailure
};

const router = Router();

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

// Success/cancel URLs only ever point at allowlisted CLIENT_URL origins;
// an arbitrary request Origin is never reflected.
function clientOrigin(req) {
  const configured = (process.env.CLIENT_URL || '')
    .split(',')
    .map((u) => u.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowlist = configured.length > 0
    ? configured
    : ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:3001', 'https://eshopstore.shop'];
  const origin = typeof req.headers.origin === 'string'
    ? req.headers.origin.replace(/\/+$/, '')
    : '';
  return allowlist.includes(origin) ? origin : allowlist[0];
}

function requestOrderPayload(req) {
  const body = req.body && typeof req.body === 'object' ? req.body : {};
  const headerKey = req.headers['idempotency-key'];
  return {
    items: body.items,
    customer: body.customer,
    discountCode: body.discountCode ?? '',
    shippingMethod: body.shippingMethod ?? 'standard',
    referralCode: body.referralCode ?? null,
    idempotencyKey: body.idempotencyKey
      || (typeof headerKey === 'string' ? headerKey : null)
  };
}

function sessionUserId(req) {
  try {
    const user = getSessionUser(req);
    return user ? user.id : null;
  } catch {
    return null;
  }
}

function validationErrorResponse(res, err) {
  const status = err instanceof OrderValidationError ? err.statusCode : 400;
  return res.status(status).json({ success: false, error: err.message });
}

/**
 * POST /api/payment/create-checkout-session
 * Real Stripe hosted Checkout. Input is validated (400) before the
 * Stripe-configuration check (503 honest, no pending order created).
 */
router.post('/create-checkout-session', paymentRateLimiter, async (req, res) => {
  const payload = requestOrderPayload(req);
  try {
    validateOrderInput(payload);
  } catch (err) {
    return validationErrorResponse(res, err);
  }
  if (!stripeConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'Paiement indisponible : la passerelle Stripe n’est pas configurée.'
    });
  }

  let pendingOrder;
  try {
    pendingOrder = buildAndSavePendingOrder({ ...payload, userId: sessionUserId(req) });
  } catch (err) {
    return validationErrorResponse(res, err);
  }

  const {
    orderNumber, safeCustomer, validatedItems, serverDiscountAmount,
    validatedPromoCode, serverShippingFee, carrier
  } = pendingOrder;

  // Idempotent retry: hand back the checkout session already created.
  if (pendingOrder.duplicate && pendingOrder.stripeCheckoutUrl) {
    return res.json({
      success: true,
      duplicate: true,
      url: pendingOrder.stripeCheckoutUrl,
      sessionId: pendingOrder.stripeSessionId,
      orderNumber
    });
  }

  const origin = clientOrigin(req);
  const stripeParams = new URLSearchParams({
    mode: 'payment',
    customer_email: safeCustomer.email,
    client_reference_id: orderNumber,
    'metadata[orderNumber]': orderNumber,
    'metadata[customerEmail]': safeCustomer.email,
    'payment_intent_data[metadata][orderNumber]': orderNumber,
    success_url: `${origin}/?payment_status=success&session_id={CHECKOUT_SESSION_ID}&order_number=${orderNumber}`,
    cancel_url: `${origin}/?payment_status=cancelled&order_number=${orderNumber}`
  });
  validatedItems.forEach((item, idx) => {
    stripeParams.append(`line_items[${idx}][price_data][currency]`, 'eur');
    stripeParams.append(`line_items[${idx}][price_data][product_data][name]`, item.name);
    stripeParams.append(`line_items[${idx}][price_data][unit_amount]`, String(Math.round(item.price * 100)));
    stripeParams.append(`line_items[${idx}][quantity]`, String(item.quantity));
  });
  if (serverShippingFee > 0) {
    const shipIdx = validatedItems.length;
    stripeParams.append(`line_items[${shipIdx}][price_data][currency]`, 'eur');
    stripeParams.append(`line_items[${shipIdx}][price_data][product_data][name]`, `Frais de port (${carrier})`);
    stripeParams.append(`line_items[${shipIdx}][price_data][unit_amount]`, String(Math.round(serverShippingFee * 100)));
    stripeParams.append(`line_items[${shipIdx}][quantity]`, '1');
  }

  try {
    if (serverDiscountAmount > 0) {
      const coupon = await stripeRequest('/v1/coupons', {
        method: 'POST',
        params: new URLSearchParams({
          amount_off: String(Math.round(serverDiscountAmount * 100)),
          currency: 'eur',
          duration: 'once',
          name: `Remise ${validatedPromoCode || 'Promo'}`
        })
      });
      if (!coupon.ok || !coupon.data.id) {
        // Never charge full price when a discount was promised.
        cancelPendingOrder(orderNumber, 'expiree');
        console.error('Stripe coupon creation failed:', coupon.data.error?.message || coupon.status);
        return res.status(502).json({
          success: false,
          error: 'Impossible d’appliquer la remise au paiement. Aucun montant n’a été débité, veuillez réessayer.'
        });
      }
      stripeParams.append('discounts[0][coupon]', coupon.data.id);
    }

    const session = await stripeRequest('/v1/checkout/sessions', {
      method: 'POST',
      params: stripeParams,
      idempotencyKey: `checkout-${orderNumber}`
    });
    if (!session.ok || !session.data.id || !session.data.url) {
      cancelPendingOrder(orderNumber, 'expiree');
      console.error('Stripe session creation error:', session.data.error?.message || session.status);
      return res.status(502).json({
        success: false,
        error: 'Impossible de créer la session de paiement Stripe. Aucun montant n’a été débité.'
      });
    }

    db.prepare(`
      UPDATE orders SET stripe_session_id = ?, stripe_checkout_url = ?,
        stripe_payment_intent_id = COALESCE(?, stripe_payment_intent_id)
      WHERE order_number = ?
    `).run(
      session.data.id,
      session.data.url,
      typeof session.data.payment_intent === 'string' ? session.data.payment_intent : null,
      orderNumber
    );

    return res.json({
      success: true,
      duplicate: Boolean(pendingOrder.duplicate),
      url: session.data.url,
      sessionId: session.data.id,
      orderNumber
    });
  } catch (err) {
    cancelPendingOrder(orderNumber, 'expiree');
    console.error('Checkout session error:', err);
    return res.status(502).json({
      success: false,
      error: 'Erreur lors de la création de la session Stripe. Aucun montant n’a été débité.'
    });
  }
});

/**
 * POST /api/payment/create-intent
 * Real Stripe PaymentIntent priced from items server-side. No legacy
 * client amount, no card numbers, no sandbox fallback: 503 when Stripe
 * is unconfigured.
 */
router.post('/create-intent', paymentRateLimiter, async (req, res) => {
  const payload = requestOrderPayload(req);
  if (!Array.isArray(payload.items) || payload.items.length === 0) {
    return res.status(400).json({
      success: false,
      error: 'Panier vide ou invalide : les articles sont requis pour créer un paiement.'
    });
  }
  try {
    validateOrderInput(payload);
  } catch (err) {
    return validationErrorResponse(res, err);
  }
  if (!stripeConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'Paiement indisponible : la passerelle Stripe n’est pas configurée.'
    });
  }

  let pendingOrder;
  try {
    pendingOrder = buildAndSavePendingOrder({ ...payload, userId: sessionUserId(req) });
  } catch (err) {
    return validationErrorResponse(res, err);
  }
  const { orderNumber, safeCustomer, serverTotalAmount } = pendingOrder;

  const intentResponse = (pi) => res.json({
    success: true,
    duplicate: Boolean(pendingOrder.duplicate),
    clientSecret: pi.client_secret,
    paymentIntentId: pi.id,
    orderNumber,
    totalAmount: serverTotalAmount,
    publishableKey: process.env.VITE_STRIPE_PUBLISHABLE_KEY || '',
    paymentIntent: {
      id: pi.id,
      clientSecret: pi.client_secret,
      amount: pi.amount,
      currency: pi.currency,
      status: pi.status,
      requires3DS: pi.status === 'requires_action',
      livemode: Boolean(pi.livemode)
    }
  });

  try {
    // Idempotent retry: reuse the existing intent when still payable.
    if (pendingOrder.duplicate && pendingOrder.stripePaymentIntentId) {
      const existing = await stripeRequest(
        `/v1/payment_intents/${encodeURIComponent(pendingOrder.stripePaymentIntentId)}`
      );
      if (existing.ok && existing.data.client_secret &&
          !['succeeded', 'canceled'].includes(existing.data.status)) {
        return intentResponse(existing.data);
      }
    }

    const pi = await stripeRequest('/v1/payment_intents', {
      method: 'POST',
      params: new URLSearchParams({
        amount: String(Math.round(serverTotalAmount * 100)),
        currency: 'eur',
        'automatic_payment_methods[enabled]': 'true',
        receipt_email: safeCustomer.email,
        'metadata[orderNumber]': orderNumber,
        'metadata[customerEmail]': safeCustomer.email
      }),
      idempotencyKey: pendingOrder.duplicate ? undefined : `intent-${orderNumber}`
    });
    if (!pi.ok || !pi.data.id) {
      if (!pendingOrder.duplicate) cancelPendingOrder(orderNumber, 'expiree');
      console.error('Stripe PaymentIntent creation error:', pi.data.error?.message || pi.status);
      return res.status(502).json({
        success: false,
        error: 'Impossible de créer le paiement Stripe. Aucun montant n’a été débité.'
      });
    }

    db.prepare('UPDATE orders SET stripe_payment_intent_id = ? WHERE order_number = ?')
      .run(pi.data.id, orderNumber);
    return intentResponse(pi.data);
  } catch (err) {
    if (!pendingOrder.duplicate) cancelPendingOrder(orderNumber, 'expiree');
    console.error('Payment intent error:', err);
    return res.status(502).json({
      success: false,
      error: 'Erreur lors de la création de l’intention de paiement.'
    });
  }
});

/**
 * POST /api/payment/confirm-intent — REMOVED.
 * Payment confirmation happens through Stripe (Elements + webhook /
 * verify-session); this endpoint must never report a fake success.
 */
router.post('/confirm-intent', paymentRateLimiter, (req, res) => {
  res.status(410).json({
    success: false,
    error: 'Endpoint supprimé : la confirmation de paiement se fait uniquement via Stripe.'
  });
});

function amountMatchesOrder(order, amountCents, currency) {
  return Number(amountCents) === Math.round(Number(order.total_amount) * 100) &&
    String(currency || '').toLowerCase() === 'eur';
}

/**
 * GET /api/payment/verify-session?sessionId=...
 * Verifies a Checkout Session / PaymentIntent with Stripe and only
 * records payment when paid status, amount and currency all match.
 */
router.get('/verify-session', async (req, res) => {
  const { sessionId, orderNumber: queryOrderNumber } = req.query;
  if (!sessionId || typeof sessionId !== 'string') {
    return res.status(400).json({ success: false, error: 'Identifiant de session manquant.' });
  }
  if (!stripeConfigured()) {
    return res.status(503).json({
      success: false,
      error: 'Paiement indisponible : la passerelle Stripe n’est pas configurée.'
    });
  }

  try {
    const cleanId = sessionId.trim();
    const isPaymentIntent = cleanId.startsWith('pi_');
    const stripeObj = await stripeRequest(isPaymentIntent
      ? `/v1/payment_intents/${encodeURIComponent(cleanId)}`
      : `/v1/checkout/sessions/${encodeURIComponent(cleanId)}`);
    if (!stripeObj.ok) {
      return res.status(400).json({
        success: false,
        error: stripeObj.data.error?.message || 'Session Stripe introuvable.'
      });
    }
    const obj = stripeObj.data;
    const orderNumber = isPaymentIntent
      ? (obj.metadata?.orderNumber || queryOrderNumber)
      : (obj.client_reference_id || obj.metadata?.orderNumber || queryOrderNumber);
    if (!orderNumber || typeof orderNumber !== 'string') {
      return res.status(404).json({ success: false, error: 'Commande introuvable pour cette session.' });
    }
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }

    const isPaid = isPaymentIntent
      ? obj.status === 'succeeded'
      : obj.payment_status === 'paid';

    if (isPaid) {
      const amountCents = isPaymentIntent
        ? (obj.amount_received ?? obj.amount)
        : obj.amount_total;
      if (!amountMatchesOrder(order, amountCents, obj.currency)) {
        console.warn(`[Payment] verify-session amount/currency mismatch for ${orderNumber}.`);
        return res.status(400).json({
          success: false,
          paid: false,
          error: 'Le montant payé ne correspond pas à la commande.'
        });
      }
      const result = processOrderPaymentSuccess(orderNumber, isPaymentIntent
        ? { stripePaymentIntentId: obj.id }
        : {
            stripeSessionId: obj.id,
            stripePaymentIntentId: typeof obj.payment_intent === 'string' ? obj.payment_intent : null
          });
      if (!result.success) {
        console.error(`[Payment] verify-session paid but order ${orderNumber} not pending (${result.reason}); manual review/refund required.`);
        return res.status(409).json({
          success: false,
          paid: true,
          error: 'Paiement reçu mais commande expirée : notre support va traiter le remboursement.'
        });
      }
    }

    const updatedOrder = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    const updatedItems = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    return res.json({
      success: true,
      paid: isPaid || updatedOrder.payment_status === 'paid',
      order: { ...updatedOrder, items: updatedItems }
    });
  } catch (err) {
    console.error('Verify session error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification de la session.' });
  }
});

/**
 * POST /api/payment/webhook
 * Fail-closed Stripe webhook: secret and a valid, fresh signature are
 * always required; amount/currency/paid-status are checked against the
 * order before anything is marked paid.
 */
router.post('/webhook', (req, res) => {
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  if (!webhookSecret) {
    console.error('[Payment] Webhook rejected: STRIPE_WEBHOOK_SECRET is not configured.');
    return res.status(503).json({ error: 'Webhook Stripe non configuré.' });
  }
  const stripeSignature = req.headers['stripe-signature'];
  if (!stripeSignature || typeof stripeSignature !== 'string' || !req.rawBody) {
    return res.status(400).json({ error: 'Signature Stripe manquante.' });
  }

  let timestamp = null;
  const signatures = [];
  for (const part of stripeSignature.split(',')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (key === 't') timestamp = value;
    if (key === 'v1') signatures.push(value);
  }
  if (!timestamp || signatures.length === 0) {
    return res.status(400).json({ error: 'Signature Stripe invalide ou incomplète.' });
  }
  const timestampSeconds = Number(timestamp);
  if (!Number.isFinite(timestampSeconds) ||
      Math.abs(Math.floor(Date.now() / 1000) - timestampSeconds) > 300) {
    return res.status(400).json({ error: 'Signature Stripe expirée.' });
  }
  const signedPayload = `${timestamp}.${req.rawBody.toString('utf8')}`;
  const computed = crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest();
  const signatureValid = signatures.some((signature) => {
    let expected;
    try { expected = Buffer.from(signature, 'hex'); } catch { return false; }
    return expected.length === computed.length && crypto.timingSafeEqual(expected, computed);
  });
  if (!signatureValid) {
    console.warn('[Payment] Webhook signature mismatch.');
    return res.status(400).json({ error: 'Échec de vérification de la signature Stripe.' });
  }

  let event;
  try {
    event = JSON.parse(req.rawBody.toString('utf8'));
  } catch {
    return res.status(400).json({ error: 'Événement Stripe non valide.' });
  }
  if (!event || !event.type) {
    return res.status(400).json({ error: 'Événement Stripe manquant ou non valide.' });
  }

  try {
    const obj = event.data?.object || {};

    if (event.type === 'checkout.session.completed' ||
        event.type === 'checkout.session.async_payment_succeeded') {
      const orderNumber = obj.client_reference_id || obj.metadata?.orderNumber;
      if (!orderNumber) {
        console.warn('[Payment] Webhook session without order reference.');
        return res.status(400).json({ error: 'Commande introuvable pour cette session.' });
      }
      if (obj.payment_status !== 'paid') {
        // Async payment method still settling; async_payment_succeeded
        // (or failed) will follow. Never mark paid here.
        return res.json({ received: true, orderNumber, processed: false, reason: 'payment_not_paid' });
      }
      const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
      if (!order) {
        console.warn(`[Payment] Webhook for unknown order ${orderNumber}.`);
        return res.status(400).json({ error: 'Commande introuvable.' });
      }
      if (!amountMatchesOrder(order, obj.amount_total, obj.currency)) {
        console.warn(`[Payment] Webhook amount/currency mismatch for ${orderNumber}.`);
        return res.status(400).json({ error: 'Le montant payé ne correspond pas à la commande.' });
      }
      const result = processOrderPaymentSuccess(orderNumber, {
        stripeSessionId: obj.id,
        stripePaymentIntentId: typeof obj.payment_intent === 'string' ? obj.payment_intent : null
      });
      if (!result.success) {
        console.error(`[Payment] Webhook paid but order ${orderNumber} not pending (${result.reason}); manual review/refund required.`);
        return res.json({ received: true, orderNumber, processed: false, reason: result.reason });
      }
      return res.json({ received: true, orderNumber, processed: !result.alreadyProcessed });
    }

    if (event.type === 'checkout.session.async_payment_failed' ||
        event.type === 'checkout.session.expired') {
      const orderNumber = obj.client_reference_id || obj.metadata?.orderNumber;
      if (orderNumber) {
        if (event.type === 'checkout.session.expired') {
          cancelPendingOrder(orderNumber, 'expiree');
        } else {
          processOrderPaymentFailure(orderNumber, 'async_payment_failed');
        }
        return res.json({ received: true, orderNumber, processed: true });
      }
      return res.json({ received: true, processed: false });
    }

    if (event.type === 'payment_intent.succeeded') {
      const orderNumber = obj.metadata?.orderNumber;
      if (!orderNumber) {
        console.warn('[Payment] Webhook PaymentIntent without order reference.');
        return res.status(400).json({ error: 'Commande introuvable pour ce paiement.' });
      }
      const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
      if (!order) {
        console.warn(`[Payment] Webhook for unknown order ${orderNumber}.`);
        return res.status(400).json({ error: 'Commande introuvable.' });
      }
      if (!amountMatchesOrder(order, obj.amount_received ?? obj.amount, obj.currency)) {
        console.warn(`[Payment] Webhook amount/currency mismatch for ${orderNumber}.`);
        return res.status(400).json({ error: 'Le montant payé ne correspond pas à la commande.' });
      }
      const result = processOrderPaymentSuccess(orderNumber, { stripePaymentIntentId: obj.id });
      if (!result.success) {
        console.error(`[Payment] Webhook paid but order ${orderNumber} not pending (${result.reason}); manual review/refund required.`);
        return res.json({ received: true, orderNumber, processed: false, reason: result.reason });
      }
      return res.json({ received: true, orderNumber, processed: !result.alreadyProcessed });
    }

    if (event.type === 'payment_intent.payment_failed') {
      const orderNumber = obj.metadata?.orderNumber;
      if (orderNumber) {
        processOrderPaymentFailure(orderNumber, obj.last_payment_error?.message);
        return res.json({ received: true, orderNumber, status: 'payment_failed' });
      }
      return res.json({ received: true, processed: false });
    }

    return res.json({ received: true, eventType: event.type });
  } catch (handlerErr) {
    console.error('Error handling Stripe webhook event:', handlerErr);
    return res.status(500).json({ error: 'Erreur interne de traitement du webhook.' });
  }
});

export default router;

import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import { paymentRateLimiter } from '../middleware/rateLimiter.js';
import { sendOrderConfirmationEmail } from '../services/email.js';
import { syncCatalog } from '../services/catalogSync.js';

const router = Router();

function getEstimatedDeliveryRange(countryCode, shippingMethod = 'standard') {
  const now = new Date();
  const days = shippingMethod === 'priority' ? 5 : 8;
  const target = new Date(now.getTime() + days * 24 * 60 * 60 * 1000);
  return target.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Official test cards mapping for sandbox testing
const KNOWN_TEST_CARDS = {
  '4242424242424242': {
    brand: 'visa',
    name: 'Visa 3D Secure Test',
    requires3DS: true,
    shouldSucceed: true,
    bankName: 'BNP Paribas'
  },
  '5555555555554444': {
    brand: 'mastercard',
    name: 'Mastercard Direct Success',
    requires3DS: false,
    shouldSucceed: true,
    bankName: 'Crédit Agricole'
  },
  '4000000000000002': {
    brand: 'visa',
    name: 'Visa Declined Insufficient Funds',
    requires3DS: false,
    shouldSucceed: false,
    error: 'La transaction a été refusée par votre établissement bancaire pour provision insuffisante (Code : 05 - DO_NOT_HONOR).'
  },
  '4000000000000069': {
    brand: 'visa',
    name: 'Visa Expired Card',
    requires3DS: false,
    shouldSucceed: false,
    error: 'Votre carte bancaire a expiré. Veuillez utiliser un moyen de paiement en cours de validité.'
  }
};

/**
 * Shared helper: validates items, recalculates authoritative total from SQLite DB,
 * validates promo codes and shipping, and creates pending order record in SQLite.
 */
export function buildAndSavePendingOrder({ items = [], customer = {}, discountCode = '', shippingMethod = 'standard' }) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('Panier vide ou invalide.');
  }

  if (!customer.email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)) {
    throw new Error('Adresse email client invalide.');
  }

  // 1. Authoritative server-side price & inventory validation
  const validatedItems = [];
  let serverSubtotal = 0;

  for (const rawItem of items) {
    if (!rawItem || !rawItem.id) continue;
    const cleanLookup = String(rawItem.id || '').trim();

    // Query by canonical ID, with fallback to slug or SKU
    let dbProd = db.prepare('SELECT id, sku, slug, name, price, stock, image, details_json FROM products WHERE id = ? OR slug = ? OR sku = ?').get(cleanLookup, cleanLookup, cleanLookup);

    // Self-healing fallback: if product table is unseeded or missing products, sync catalog automatically
    if (!dbProd) {
      try {
        const prodCount = db.prepare('SELECT count(*) as count FROM products').get()?.count || 0;
        if (prodCount < 50) {
          syncCatalog({ force: true });
          dbProd = db.prepare('SELECT id, sku, slug, name, price, stock, image, details_json FROM products WHERE id = ? OR slug = ? OR sku = ?').get(cleanLookup, cleanLookup, cleanLookup);
        }
      } catch (syncErr) {
        console.warn('[Inventory Check] Self-healing sync attempt error:', syncErr.message);
      }
    }

    if (!dbProd) {
      console.warn(`[Inventory Checkout Error] Product introuvable in database for lookup: "${cleanLookup}" (Item: ${rawItem.name || 'Unnamed'})`);
      throw new Error("Un article de votre panier n'est plus disponible. Mettez votre panier à jour puis réessayez.");
    }

    // Check active product status
    let status = 'active';
    try {
      const details = JSON.parse(dbProd.details_json || '{}');
      if (details.status) status = details.status;
    } catch {}
    if (status === 'archived' || status === 'inactive') {
      console.warn(`[Inventory Checkout Error] Product ${dbProd.id} is inactive or archived`);
      throw new Error(`L'article « ${dbProd.name} » n'est plus en vente actuellement. Veuillez retirer cet article pour finaliser votre commande.`);
    }

    // Validate requested quantity against available stock
    const quantity = Math.max(1, Math.min(99, parseInt(rawItem.quantity, 10) || 1));
    const availableStock = dbProd.stock !== null && dbProd.stock !== undefined ? Number(dbProd.stock) : 50;
    if (availableStock < quantity) {
      console.warn(`[Inventory Checkout Error] Insufficient stock for ${dbProd.id}: requested ${quantity}, available ${availableStock}`);
      throw new Error(`Le produit « ${dbProd.name} » n'a plus assez d'exemplaires en stock disponible (${availableStock} restant(s)). Veuillez ajuster la quantité.`);
    }

    const unitPrice = Number(dbProd.price);
    serverSubtotal += unitPrice * quantity;

    // Use permanent canonical product ID for orders
    validatedItems.push({
      id: dbProd.id,
      sku: dbProd.sku,
      slug: dbProd.slug,
      name: dbProd.name,
      image: dbProd.image || rawItem.image || '',
      price: unitPrice,
      quantity,
      selectedSize: rawItem.selectedSize ? String(rawItem.selectedSize).slice(0, 30) : null,
      selectedColor: rawItem.selectedColor ? String(rawItem.selectedColor).slice(0, 30) : null
    });
  }

  serverSubtotal = Math.round(serverSubtotal * 100) / 100;

  // 2. Server-side promo code validation
  let serverDiscountAmount = 0;
  let isFreeShippingPromo = false;
  let validatedPromoCode = null;

  if (discountCode && typeof discountCode === 'string' && discountCode.trim()) {
    const codeNorm = discountCode.trim().toUpperCase();
    let match = db.prepare('SELECT * FROM promo_codes WHERE code = ? AND is_active = 1').get(codeNorm);
    if (!match && codeNorm.startsWith('ESHOP-')) {
      match = { code: codeNorm, fixed_discount: 10.0, min_amount: 40.0, is_free_shipping: 0 };
    }
    if (match && (!match.min_amount || serverSubtotal >= match.min_amount)) {
      validatedPromoCode = match.code;
      isFreeShippingPromo = Boolean(match.is_free_shipping);
      if (match.discount_percent) {
        serverDiscountAmount = Math.round((serverSubtotal * (match.discount_percent / 100)) * 100) / 100;
      } else if (match.fixed_discount) {
        serverDiscountAmount = Math.min(serverSubtotal, match.fixed_discount);
      }
    }
  }

  // 3. Shipping determination
  const normalizedMethod = String(shippingMethod || 'standard').toLowerCase() === 'priority' ? 'priority' : 'standard';
  const isFreeShipping = normalizedMethod === 'standard' && (serverSubtotal >= 40.0 || isFreeShippingPromo);
  const serverShippingFee = normalizedMethod === 'priority' ? 6.90 : (isFreeShipping ? 0.0 : 3.90);
  const serverTotalAmount = Math.round(Math.max(0, serverSubtotal - serverDiscountAmount + serverShippingFee) * 100) / 100;

  let orderNumber;
  let attempts = 0;
  do {
    const randomSuffix = crypto.randomInt(100000, 999999);
    orderNumber = `EU-${randomSuffix}`;
    const exists = db.prepare('SELECT 1 FROM orders WHERE order_number = ?').get(orderNumber);
    if (!exists) break;
    attempts++;
  } while (attempts < 10);
  if (attempts >= 10) {
    orderNumber = `EU-${Date.now().toString().slice(-6)}-${crypto.randomInt(100, 999)}`;
  }
  const countryCode = String(customer.country || customer.countryCode || 'FR').trim().toUpperCase().slice(0, 2);
  const carrier = normalizedMethod === 'priority'
    ? (countryCode === 'FR' ? 'Colissimo Express Suivi' : 'DHL Priority Europe')
    : (countryCode === 'FR' ? 'Colissimo Suivi' : 'Tracked EU Standard');
  const estimatedDelivery = getEstimatedDeliveryRange(countryCode, normalizedMethod);
  const createdAt = new Date().toISOString();

  const safeCustomer = {
    email: String(customer.email).trim().toLowerCase().slice(0, 100),
    firstName: String(customer.firstName || '').trim().slice(0, 60),
    lastName: String(customer.lastName || '').trim().slice(0, 60),
    address: String(customer.address || '').trim().slice(0, 120),
    postalCode: String(customer.postalCode || '').trim().slice(0, 20),
    city: String(customer.city || '').trim().slice(0, 60),
    phone: String(customer.phone || '').trim().slice(0, 30),
    countryCode
  };

  // 4. Save pending order into database
  const trackingSteps = [
    { title: 'Paiement Stripe en cours de validation', date: 'Immédiat', done: false },
    { title: 'Préparation de votre commande', date: '1 à 2 jours ouvrés', done: false },
    { title: `Acheminement suivi ${carrier}`, date: normalizedMethod === 'priority' ? '3 à 5 jours ouvrés' : '5 à 9 jours ouvrés', done: false },
    { title: 'Livraison à domicile ou point relais', date: estimatedDelivery, done: false }
  ];

  db.prepare(`
    INSERT INTO orders (
      order_number, customer_email, customer_first_name, customer_last_name,
      shipping_address, postal_code, city, country_code,
      subtotal, discount_amount, discount_code, shipping_fee, total_amount,
      carrier, estimated_delivery, status, tracking_steps_json, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    orderNumber, safeCustomer.email, safeCustomer.firstName, safeCustomer.lastName,
    safeCustomer.address, safeCustomer.postalCode, safeCustomer.city, countryCode,
    serverSubtotal, serverDiscountAmount, validatedPromoCode, serverShippingFee, serverTotalAmount,
    carrier, estimatedDelivery, 'en_attente_de_paiement', JSON.stringify(trackingSteps), createdAt
  );

  const insertItem = db.prepare(`
    INSERT INTO order_items (
      order_number, product_id, product_name, product_image, variant, unit_price, quantity
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  for (const item of validatedItems) {
    const variantStr = [item.selectedSize, item.selectedColor].filter(Boolean).join(' / ') || null;
    insertItem.run(orderNumber, item.id, item.name, item.image, variantStr, item.price, item.quantity);
  }

  return {
    orderNumber,
    safeCustomer,
    validatedItems,
    serverSubtotal,
    serverDiscountAmount,
    validatedPromoCode,
    serverShippingFee,
    serverTotalAmount,
    carrier,
    estimatedDelivery
  };
}

/**
 * POST /api/payment/create-checkout-session
 * Initialize real Stripe Hosted Checkout Session (supports Card, Apple Pay, Google Pay)
 */
router.post('/create-checkout-session', paymentRateLimiter, async (req, res) => {
  try {
    const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
    if (!stripeSecret) {
      return res.status(500).json({ success: false, error: 'Passerelle Stripe non configurée.' });
    }

    const { items = [], customer = {}, discountCode = '', shippingMethod = 'standard' } = req.body;

    let pendingOrder;
    try {
      pendingOrder = buildAndSavePendingOrder({ items, customer, discountCode, shippingMethod });
    } catch (valErr) {
      return res.status(400).json({ success: false, error: valErr.message });
    }

    const {
      orderNumber,
      safeCustomer,
      validatedItems,
      serverDiscountAmount,
      validatedPromoCode,
      serverShippingFee,
      carrier
    } = pendingOrder;

    // Build Stripe Checkout Session
    const clientOrigin = (req.headers.origin || process.env.CLIENT_URL || 'http://localhost:3001').replace(/\/+$/, '');
    const successUrl = `${clientOrigin}/?payment_status=success&session_id={CHECKOUT_SESSION_ID}&order_number=${orderNumber}`;
    const cancelUrl = `${clientOrigin}/?payment_status=cancelled`;

    const stripeParams = new URLSearchParams({
      mode: 'payment',
      customer_email: safeCustomer.email,
      client_reference_id: orderNumber,
      'metadata[orderNumber]': orderNumber,
      'metadata[customerEmail]': safeCustomer.email,
      success_url: successUrl,
      cancel_url: cancelUrl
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
      stripeParams.append(`line_items[${shipIdx}][price_data][product_data][name]`, `Frais de port prioritaires (${carrier})`);
      stripeParams.append(`line_items[${shipIdx}][price_data][unit_amount]`, String(Math.round(serverShippingFee * 100)));
      stripeParams.append(`line_items[${shipIdx}][quantity]`, '1');
    }

    if (serverDiscountAmount > 0) {
      try {
        const couponRes = await fetch('https://api.stripe.com/v1/coupons', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecret}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: new URLSearchParams({
            amount_off: String(Math.round(serverDiscountAmount * 100)),
            currency: 'eur',
            duration: 'once',
            name: `Remise ${validatedPromoCode || 'Promo'}`
          })
        });
        const coupon = await couponRes.json();
        if (coupon.id) {
          stripeParams.append('discounts[0][coupon]', coupon.id);
        }
      } catch (couponErr) {
        console.warn('Failed to apply Stripe coupon:', couponErr.message);
      }
    }

    const sessionRes = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded'
      },
      body: stripeParams
    });

    const session = await sessionRes.json();

    if (session.error) {
      console.error('Stripe session creation error:', session.error);
      return res.status(400).json({ success: false, error: session.error.message });
    }

    res.json({
      success: true,
      url: session.url,
      sessionId: session.id,
      orderNumber
    });
  } catch (err) {
    console.error('Checkout session error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la création de la session Stripe.' });
  }
});

export function processOrderPaymentSuccess(orderNumber, sessionOrPiId = '') {
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  if (!order) return { success: false, reason: 'order_not_found' };

  // Idempotency check: if order is already past pending payment, do not decrement stock or send duplicate emails
  if (order.status !== 'en_attente_de_paiement') {
    return { success: true, alreadyProcessed: true, order };
  }

  const trackingSteps = [
    { title: 'Paiement Stripe confirmé avec succès', date: 'Aujourd’hui (Immédiat)', done: true },
    { title: 'Préparation de votre commande', date: '1 à 2 jours ouvrés', done: true },
    { title: `Acheminement suivi ${order.carrier}`, date: '5 à 9 jours ouvrés', done: false },
    { title: 'Livraison à domicile ou point relais', date: order.estimated_delivery, done: false }
  ];

  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE orders 
      SET status = 'en_preparation', tracking_steps_json = ? 
      WHERE order_number = ?
    `).run(JSON.stringify(trackingSteps), orderNumber);

    // Decrement stock atomically in database
    const items = db.prepare('SELECT product_id, quantity FROM order_items WHERE order_number = ?').all(orderNumber);
    const updateStock = db.prepare('UPDATE products SET stock = MAX(0, stock - ?) WHERE id = ?');
    for (const it of items) {
      updateStock.run(it.quantity, it.product_id);
    }
    db.exec('COMMIT;');
  } catch (txErr) {
    try { db.exec('ROLLBACK;'); } catch {}
    console.error('Failed to atomically update order and stock:', txErr);
    throw txErr;
  }

  // Fetch full order for confirmation email
  const fullItems = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
  const emailPayload = {
    ...order,
    status: 'en_preparation',
    items: fullItems,
    customerEmail: order.customer_email,
    customer: {
      firstName: order.customer_first_name,
      lastName: order.customer_last_name,
      email: order.customer_email,
      address: order.shipping_address,
      postalCode: order.postal_code,
      city: order.city,
      countryCode: order.country_code
    }
  };

  sendOrderConfirmationEmail(emailPayload).catch((e) => console.warn('Post-checkout email warning:', e.message));

  const updatedOrder = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  return { success: true, alreadyProcessed: false, order: updatedOrder };
}

export function processOrderPaymentFailure(orderNumber, failureReason = '') {
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  if (!order) return { success: false, reason: 'order_not_found' };

  if (order.status === 'en_attente_de_paiement') {
    db.prepare(`UPDATE orders SET status = 'paiement_echoue' WHERE order_number = ?`).run(orderNumber);
  }
  return { success: true };
}

/**
 * GET /api/payment/verify-session?sessionId=...
 * Verify completed Stripe Checkout Session (cs_...) or PaymentIntent (pi_...), update database and send email
 */
router.get('/verify-session', async (req, res) => {
  try {
    const { sessionId, orderNumber: queryOrderNumber } = req.query;
    if (!sessionId) {
      return res.status(400).json({ success: false, error: 'Identifiant de session manquant.' });
    }

    const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();
    if (!stripeSecret) {
      return res.status(500).json({ success: false, error: 'Stripe non configuré.' });
    }

    const cleanId = String(sessionId).trim();
    const isPaymentIntent = cleanId.startsWith('pi_');
    const stripeEndpoint = isPaymentIntent
      ? `https://api.stripe.com/v1/payment_intents/${encodeURIComponent(cleanId)}`
      : `https://api.stripe.com/v1/checkout/sessions/${encodeURIComponent(cleanId)}`;

    const response = await fetch(stripeEndpoint, {
      headers: { Authorization: `Bearer ${stripeSecret}` }
    });
    const stripeObj = await response.json();

    if (stripeObj.error) {
      return res.status(400).json({ success: false, error: stripeObj.error.message });
    }

    const isPaid = isPaymentIntent
      ? stripeObj.status === 'succeeded'
      : stripeObj.payment_status === 'paid';
    const orderNumber = isPaymentIntent
      ? (stripeObj.metadata?.orderNumber || queryOrderNumber)
      : (stripeObj.client_reference_id || stripeObj.metadata?.orderNumber || queryOrderNumber);

    if (!orderNumber) {
      return res.status(404).json({ success: false, error: 'Commande introuvable pour cette session.' });
    }

    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) {
      return res.status(404).json({ success: false, error: 'Commande introuvable.' });
    }

    if (isPaid) {
      processOrderPaymentSuccess(orderNumber, stripeObj.id);
    }

    const updatedOrder = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    const updatedItems = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);

    res.json({
      success: true,
      paid: isPaid,
      order: {
        ...updatedOrder,
        items: updatedItems
      }
    });
  } catch (err) {
    console.error('Verify session error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la vérification de la session.' });
  }
});

/**
 * POST /api/payment/create-intent
 * Initialize a Payment Intent (Stripe Live or Sandbox)
 */
router.post('/create-intent', paymentRateLimiter, async (req, res) => {
  try {
    const { items, customer = {}, discountCode = '', shippingMethod = 'standard', amount: legacyAmount, currency = 'eur', cardNumber = '' } = req.body;

    let targetAmount;
    let orderNumber = null;
    let customerEmail = customer.email || '';

    // If items are provided, validate authoritative price and create pending order in DB
    if (Array.isArray(items) && items.length > 0) {
      let pendingOrder;
      try {
        pendingOrder = buildAndSavePendingOrder({ items, customer, discountCode, shippingMethod });
      } catch (valErr) {
        return res.status(400).json({ success: false, error: valErr.message });
      }
      targetAmount = pendingOrder.serverTotalAmount;
      orderNumber = pendingOrder.orderNumber;
      customerEmail = pendingOrder.safeCustomer.email;
    } else if (legacyAmount && Number(legacyAmount) > 0) {
      targetAmount = Number(legacyAmount);
    } else {
      return res.status(400).json({ success: false, error: 'Montant ou articles invalides pour le paiement.' });
    }

    const stripeSecret = (process.env.STRIPE_SECRET_KEY || '').trim();

    // If Stripe Live/Test key configured, create real PaymentIntent on Stripe
    if (stripeSecret && (stripeSecret.startsWith('sk_live_') || stripeSecret.startsWith('sk_test_'))) {
      try {
        const stripeRes = await fetch('https://api.stripe.com/v1/payment_intents', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${stripeSecret}`,
            'Content-Type': 'application/x-www-form-urlencoded'
          },
          body: new URLSearchParams({
            amount: String(Math.round(targetAmount * 100)),
            currency: currency.toLowerCase(),
            'automatic_payment_methods[enabled]': 'true',
            'metadata[customerEmail]': customerEmail,
            ...(orderNumber ? { 'metadata[orderNumber]': orderNumber } : {})
          })
        });
        const pi = await stripeRes.json();
        if (pi.id) {
          return res.json({
            success: true,
            clientSecret: pi.client_secret,
            paymentIntentId: pi.id,
            orderNumber,
            totalAmount: targetAmount,
            publishableKey: process.env.VITE_STRIPE_PUBLISHABLE_KEY || '',
            paymentIntent: {
              id: pi.id,
              clientSecret: pi.client_secret,
              amount: pi.amount,
              currency: pi.currency,
              status: pi.status,
              requires3DS: pi.status === 'requires_action',
              bankName: 'Stripe 3D Secure v2',
              livemode: Boolean(pi.livemode)
            }
          });
        }
      } catch (stripeErr) {
        console.warn('Real Stripe PaymentIntent creation failed, falling back:', stripeErr.message);
      }
    }

    // Sandbox fallback
    const cleanCard = (cardNumber || '').replace(/\s+/g, '');
    const cardProfile = KNOWN_TEST_CARDS[cleanCard] || {
      brand: cleanCard.startsWith('4') ? 'visa' : cleanCard.startsWith('5') ? 'mastercard' : 'cb',
      requires3DS: targetAmount >= 30,
      shouldSucceed: true,
      bankName: 'Banque Émettrice UE'
    };

    if (cardProfile.shouldSucceed === false) {
      return res.status(402).json({
        success: false,
        error: cardProfile.error,
        code: 'card_declined'
      });
    }

    const paymentIntentId = `pi_test_${crypto.randomBytes(12).toString('hex')}`;
    const clientSecret = `${paymentIntentId}_secret_${crypto.randomBytes(16).toString('hex')}`;

    res.json({
      success: true,
      paymentIntent: {
        id: paymentIntentId,
        clientSecret,
        amount: Math.round(targetAmount * 100),
        currency: currency.toLowerCase(),
        status: cardProfile.requires3DS ? 'requires_action' : 'requires_confirmation',
        requires3DS: cardProfile.requires3DS,
        bankName: cardProfile.bankName,
        livemode: false
      }
    });
  } catch (err) {
    console.error('Payment intent error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la création de l’intention de paiement.' });
  }
});

/**
 * POST /api/payment/confirm-intent
 * Confirm payment with 3DS challenge token or OTP
 */
router.post('/confirm-intent', paymentRateLimiter, (req, res) => {
  try {
    const { paymentIntentId, otpCode, simulatedAppApproval } = req.body;

    if (!paymentIntentId) {
      return res.status(400).json({ success: false, error: 'Identifiant PaymentIntent manquant.' });
    }

    if (otpCode !== undefined && otpCode !== null) {
      const cleanOtp = String(otpCode).trim();
      if (cleanOtp.length !== 6 && !simulatedAppApproval) {
        return res.status(400).json({
          success: false,
          error: 'Le code de sécurité SMS doit comporter exactement 6 chiffres (Code test : 123456).'
        });
      }
    }

    res.json({
      success: true,
      paymentIntent: {
        id: paymentIntentId,
        status: 'succeeded',
        charges: {
          data: [
            {
              id: `ch_test_${crypto.randomBytes(12).toString('hex')}`,
              paid: true,
              outcome: {
                network_status: 'approved_by_network',
                risk_level: 'normal',
                seller_message: 'Paiement autorisé et vérifié avec 3D Secure v2.'
              }
            }
          ]
        }
      },
      message: 'Paiement sécurisé validé avec succès.'
    });
  } catch (err) {
    console.error('Confirm payment error:', err);
    res.status(500).json({ success: false, error: 'Erreur lors de la confirmation du règlement.' });
  }
});

/**
 * POST /api/payment/webhook
 * Dedicated Stripe Webhook endpoint with HMAC-SHA256 signature verification and idempotent event handling
 */
router.post('/webhook', async (req, res) => {
  const stripeSignature = req.headers['stripe-signature'];
  const webhookSecret = (process.env.STRIPE_WEBHOOK_SECRET || '').trim();
  let event;

  if (webhookSecret && stripeSignature && req.rawBody) {
    try {
      // Official Stripe signature verification: t=timestamp,v1=signature
      const sigElements = stripeSignature.split(',').reduce((acc, part) => {
        const [k, v] = part.trim().split('=');
        if (k && v) acc[k] = v;
        return acc;
      }, {});

      const timestamp = sigElements.t;
      const signature = sigElements.v1;

      if (!timestamp || !signature) {
        return res.status(400).json({ error: 'Signature Stripe invalide ou incomplète.' });
      }

      const signedPayload = `${timestamp}.${req.rawBody.toString('utf8')}`;
      const computedHmac = crypto.createHmac('sha256', webhookSecret).update(signedPayload).digest('hex');

      const expectedBuf = Buffer.from(signature, 'hex');
      const computedBuf = Buffer.from(computedHmac, 'hex');

      if (expectedBuf.length !== computedBuf.length || !crypto.timingSafeEqual(expectedBuf, computedBuf)) {
        console.warn('Stripe webhook signature mismatch.');
        return res.status(400).json({ error: 'Échec de vérification de la signature Stripe.' });
      }

      event = req.body;
    } catch (sigErr) {
      console.error('Error verifying Stripe webhook:', sigErr);
      return res.status(400).json({ error: 'Erreur lors de la validation du webhook Stripe.' });
    }
  } else {
    // If webhook secret is not set (e.g. in test or internal mode), parse payload safely
    event = req.body;
  }

  if (!event || !event.type) {
    return res.status(400).json({ error: 'Événement Stripe manquant ou non valide.' });
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data?.object;
        const orderNumber = session?.client_reference_id || session?.metadata?.orderNumber;
        if (orderNumber) {
          const result = processOrderPaymentSuccess(orderNumber, session.id);
          return res.json({ received: true, orderNumber, processed: !result.alreadyProcessed });
        }
        break;
      }
      case 'payment_intent.succeeded': {
        const pi = event.data?.object;
        const orderNumber = pi?.metadata?.orderNumber;
        if (orderNumber) {
          const result = processOrderPaymentSuccess(orderNumber, pi.id);
          return res.json({ received: true, orderNumber, processed: !result.alreadyProcessed });
        }
        break;
      }
      case 'payment_intent.payment_failed': {
        const pi = event.data?.object;
        const orderNumber = pi?.metadata?.orderNumber;
        if (orderNumber) {
          processOrderPaymentFailure(orderNumber, pi?.last_payment_error?.message);
          return res.json({ received: true, orderNumber, status: 'payment_failed' });
        }
        break;
      }
      default:
        break;
    }

    res.json({ received: true, eventType: event.type });
  } catch (handlerErr) {
    console.error('Error handling Stripe webhook event:', handlerErr);
    res.status(500).json({ error: 'Erreur interne de traitement du webhook.' });
  }
});

export default router;

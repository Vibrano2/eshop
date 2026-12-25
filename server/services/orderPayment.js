import { db, withTransaction } from '../db.js';
import { redeemPromo } from './promo.js';
import { cancelPendingOrder } from './orderBuilder.js';
import { sendOrderConfirmationEmail } from './email.js';

/**
 * Payment outcome handling. Success is only ever recorded here, after the
 * caller (webhook / verify-session) has verified amount, currency and
 * paid status with Stripe. Idempotent: only the pending -> paid
 * transition has side effects (promo redemption, loyalty credit, email).
 */

function creditLoyalty(order) {
  const pointsEarned = Math.floor(Number(order.total_amount) || 0);

  // Buyer points go to the buyer's own account (by user_id, else by the
  // order email) — never to an account named by a client-supplied code.
  let buyerAccount = null;
  if (order.user_id) {
    buyerAccount = db.prepare('SELECT * FROM loyalty_accounts WHERE user_id = ?').get(order.user_id);
  }
  if (!buyerAccount) {
    buyerAccount = db.prepare(
      'SELECT * FROM loyalty_accounts WHERE LOWER(email) = ?'
    ).get(String(order.customer_email).toLowerCase());
  }
  if (buyerAccount && pointsEarned > 0) {
    const inserted = db.prepare(`
      INSERT OR IGNORE INTO loyalty_history (id, referral_code, label, points, type, date)
      VALUES (?, ?, ?, ?, 'credit', date('now'))
    `).run(`order-${order.order_number}`, buyerAccount.referral_code,
      `Commande ${order.order_number}`, pointsEarned);
    if (inserted.changes > 0) {
      db.prepare('UPDATE loyalty_accounts SET points = points + ? WHERE referral_code = ?')
        .run(pointsEarned, buyerAccount.referral_code);
    }
  }

  // Referral bonus: +20 to the referrer, once per paid order, only when
  // the stored referral code belongs to a different, verified account.
  if (order.referral_code) {
    const referrer = db.prepare(
      'SELECT * FROM loyalty_accounts WHERE referral_code = ?'
    ).get(order.referral_code);
    const referrerEmail = referrer?.email ? String(referrer.email).toLowerCase() : null;
    const isDifferentAccount = referrer &&
      (!buyerAccount || referrer.referral_code !== buyerAccount.referral_code) &&
      referrerEmail &&
      referrerEmail !== String(order.customer_email).toLowerCase();
    let verified = false;
    if (isDifferentAccount) {
      if (referrer.user_id) {
        const user = db.prepare('SELECT email_verified FROM users WHERE id = ?').get(referrer.user_id);
        verified = Boolean(user && user.email_verified);
      } else {
        // Legacy account without a linked user: distinct email is the
        // strongest signal available.
        verified = true;
      }
    }
    if (isDifferentAccount && verified) {
      const inserted = db.prepare(`
        INSERT OR IGNORE INTO loyalty_history (id, referral_code, label, points, type, date)
        VALUES (?, ?, ?, 20, 'credit', date('now'))
      `).run(`referral-${order.order_number}`, referrer.referral_code,
        `Parrainage commande ${order.order_number}`);
      if (inserted.changes > 0) {
        db.prepare(`
          UPDATE loyalty_accounts
          SET points = points + 20, referrals_count = referrals_count + 1
          WHERE referral_code = ?
        `).run(referrer.referral_code);
      }
    }
  }
  return pointsEarned;
}

/**
 * Record a verified payment. `stripeIds` may be an object
 * { stripeSessionId, stripePaymentIntentId } or a legacy id string.
 */
export function processOrderPaymentSuccess(orderNumber, stripeIds = {}) {
  const ids = typeof stripeIds === 'string'
    ? (stripeIds.startsWith('pi_')
      ? { stripePaymentIntentId: stripeIds }
      : { stripeSessionId: stripeIds })
    : (stripeIds || {});

  const outcome = withTransaction(() => {
    const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    if (!order) return { success: false, reason: 'order_not_found' };
    if (order.status !== 'en_attente_de_paiement') {
      if (order.payment_status === 'paid') {
        return { success: true, alreadyProcessed: true, order };
      }
      // Paid after expiry/failure: money moved but the reservation is
      // gone. Do not fulfil silently; caller logs for manual refund.
      return { success: false, reason: 'order_not_pending', order };
    }

    const trackingSteps = [
      { title: 'Paiement confirmé avec succès', date: 'Aujourd’hui (Immédiat)', done: true },
      { title: 'Préparation de votre commande', date: '1 à 2 jours ouvrés', done: true },
      { title: `Acheminement suivi ${order.carrier}`, date: '5 à 9 jours ouvrés', done: false },
      { title: 'Livraison à domicile ou point relais', date: order.estimated_delivery, done: false }
    ];

    db.prepare(`
      UPDATE orders SET
        status = 'en_preparation',
        payment_status = 'paid',
        paid_at = ?,
        stock_reserved = 0,
        stripe_session_id = COALESCE(?, stripe_session_id),
        stripe_payment_intent_id = COALESCE(?, stripe_payment_intent_id),
        tracking_steps_json = ?
      WHERE order_number = ?
    `).run(
      new Date().toISOString(),
      ids.stripeSessionId || null,
      ids.stripePaymentIntentId || null,
      JSON.stringify(trackingSteps),
      orderNumber
    );

    // Stock was already decremented at reservation time. Only legacy
    // orders without a reservation decrement now (floored at 0: the
    // payment is real, so fulfilment proceeds and ops are warned).
    if (!order.stock_reserved) {
      const items = db.prepare(
        'SELECT product_id, SUM(quantity) AS qty FROM order_items WHERE order_number = ? GROUP BY product_id'
      ).all(orderNumber);
      for (const item of items) {
        const result = db.prepare(
          'UPDATE products SET stock = stock - ? WHERE id = ? AND stock >= ?'
        ).run(item.qty, item.product_id, item.qty);
        if (result.changes === 0) {
          console.warn(`[Payment] Stock insuffisant pour ${item.product_id} (commande ${orderNumber} payée sans réservation); stock ramené à 0.`);
          db.prepare('UPDATE products SET stock = 0 WHERE id = ?').run(item.product_id);
        }
      }
    }

    redeemPromo(orderNumber);
    const pointsEarned = creditLoyalty(order);

    const updated = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
    return { success: true, alreadyProcessed: false, order: updated, pointsEarned };
  });

  if (outcome.success && !outcome.alreadyProcessed) {
    const order = outcome.order;
    const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(orderNumber);
    // Normalized camelCase payload per the email service contract.
    Promise.resolve(sendOrderConfirmationEmail({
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
    })).then((result) => {
      if (result && result.success === false) {
        console.warn(`[Payment] Confirmation email not sent for ${orderNumber} (configured: ${Boolean(result.configured)}).`);
      }
    }).catch((e) => console.warn('Post-checkout email warning:', e.message));
  }

  return outcome;
}

/** Record a failed payment: restore reserved stock, release promo. */
export function processOrderPaymentFailure(orderNumber, failureReason = '') {
  const order = db.prepare('SELECT order_number FROM orders WHERE order_number = ?').get(orderNumber);
  if (!order) return { success: false, reason: 'order_not_found' };
  if (failureReason) {
    console.warn(`[Payment] Payment failed for ${orderNumber}: ${String(failureReason).slice(0, 200)}`);
  }
  const { cancelled } = cancelPendingOrder(orderNumber, 'paiement_echoue');
  return { success: true, cancelled };
}

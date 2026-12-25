import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated environment BEFORE importing the app: throwaway DB, env-only admin
// bootstrap with a runtime-generated password, signed-webhook secret, and no
// Stripe secret key (payment creation must fail honestly with 503).
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eshop-test-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_FILE = path.join(tmpDir, 'test.db');
process.env.ADMIN_EMAIL = 'admin@test.example';
process.env.ADMIN_PASSWORD = crypto.randomBytes(18).toString('hex');
process.env.STRIPE_WEBHOOK_SECRET = `whsec_${crypto.randomBytes(16).toString('hex')}`;
delete process.env.STRIPE_SECRET_KEY;
process.env.CLIENT_URL = 'https://allowed.example';
delete process.env.TRUST_PROXY;
// SMS OTP: dummy KYA env (transport is mocked below, no real SMS/network),
// runtime pepper, raised per-IP OTP caps so the suite is not throttled.
process.env.KYA_API_KEY = `kya_test_${crypto.randomBytes(12).toString('hex')}`;
process.env.KYA_SENDER_ID = 'ESHOPSTORE';
process.env.OTP_PEPPER = crypto.randomBytes(24).toString('hex');
process.env.AUTH_RATE_MAX = '100';
process.env.GENERAL_RATE_MAX = '10000';
process.env.OTP_REQUEST_RATE_MAX = '100';
process.env.OTP_VERIFY_RATE_MAX = '100';
process.env.OTP_IP_HOURLY_MAX = '1000';

const { default: app } = await import('../index.js');
const { db } = await import('../db.js');
const { setSmsFetchForTests } = await import('../services/kyaSms.js');

// Mock KYA transport: captures every request, never touches the network.
const smsSent = [];
let smsShouldFail = false;
setSmsFetchForTests(async (url, options) => {
  smsSent.push({ url, options, body: JSON.parse(options.body) });
  if (smsShouldFail) {
    return { ok: false, status: 400, json: async () => ({ reason: 'error', errors: { to: ['invalid'] } }) };
  }
  return { ok: true, status: 200, json: async () => ({ reason: 'success', data: [{ messageId: 'mock-1' }] }) };
});
function lastSmsCode() {
  const message = smsSent[smsSent.length - 1].body.message;
  const match = message.match(/\b(\d{6})\b/);
  assert.ok(match, 'SMS message carries a 6-digit code');
  return match[1];
}

let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(app);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch {}
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const post = (url, body, headers = {}) => fetch(`${baseUrl}${url}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body)
});

function signWebhook(payloadObject, { timestamp = Math.floor(Date.now() / 1000), secret = process.env.STRIPE_WEBHOOK_SECRET } = {}) {
  const raw = JSON.stringify(payloadObject);
  const signature = crypto.createHmac('sha256', secret).update(`${timestamp}.${raw}`).digest('hex');
  return { raw, header: `t=${timestamp},v1=${signature}` };
}

const sendWebhook = (payloadObject, opts) => {
  const { raw, header } = signWebhook(payloadObject, opts);
  return fetch(`${baseUrl}/api/payment/webhook`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'stripe-signature': header },
    body: raw
  });
};

let userCounter = 0;
async function registerUser({ verified = false, points = null } = {}) {
  userCounter += 1;
  const email = `user.${Date.now()}.${userCounter}@example.com`;
  const password = crypto.randomBytes(12).toString('hex');
  const res = await post('/api/auth/register', {
    email, password, firstName: 'Test', lastName: 'User'
  });
  assert.equal(res.status, 201);
  const data = await res.json();
  if (verified) {
    db.prepare('UPDATE users SET email_verified = 1 WHERE email = ?').run(email);
  }
  if (points !== null) {
    db.prepare('UPDATE loyalty_accounts SET points = ? WHERE email = ?').run(points, email);
  }
  return { email, password, token: data.token, user: data.user };
}

function firstProduct() {
  const prod = db.prepare('SELECT id, price, stock FROM products ORDER BY rowid LIMIT 1').get();
  assert.ok(prod, 'catalogue seeded');
  return prod;
}

const customer = (email) => ({
  email, firstName: 'Paul', lastName: 'Bert', address: '15 Avenue Foch',
  postalCode: '75016', city: 'Paris', countryCode: 'FR'
});

describe('1. Health, headers, CORS', () => {
  test('health is minimal (no env/memory leak)', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.status, 'ok');
    assert.equal(body.environment, undefined);
    assert.equal(body.memory, undefined);
    assert.equal(body.uptime, undefined);
  });

  test('security headers applied, x-powered-by hidden', async () => {
    const res = await fetch(`${baseUrl}/api/health`);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.ok(res.headers.get('content-security-policy')?.includes("default-src 'self'"));
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('CORS allows allowlisted origin with credentials', async () => {
    const res = await fetch(`${baseUrl}/api/products`, { headers: { Origin: 'https://allowed.example' } });
    assert.equal(res.headers.get('access-control-allow-origin'), 'https://allowed.example');
    assert.equal(res.headers.get('access-control-allow-credentials'), 'true');
  });

  test('CORS does not reflect arbitrary origins', async () => {
    const res = await fetch(`${baseUrl}/api/products`, { headers: { Origin: 'https://evil.example' } });
    assert.notEqual(res.headers.get('access-control-allow-origin'), 'https://evil.example');
    assert.equal(res.headers.get('access-control-allow-origin'), null);
  });

  test('rate limit headers present', async () => {
    const res = await fetch(`${baseUrl}/api/products`);
    assert.ok(res.headers.has('x-ratelimit-limit'));
  });

  test('legal identity is honest/unconfigured without env', async () => {
    const res = await fetch(`${baseUrl}/api/legal`);
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.configured, false);
    assert.equal(body.siret, null);
    assert.equal(body.vatNumber, null);
  });
});

describe('2. Auth & admin bootstrap', () => {
  test('weak password rejected', async () => {
    const res = await post('/api/auth/register', {
      email: 'short.pw@example.com', password: 'short', firstName: 'Jean', lastName: 'Dupont'
    });
    assert.equal(res.status, 400);
  });

  test('register: unverified, 0 loyalty points, hashed session at rest', async () => {
    const { email, token, user } = await registerUser();
    assert.equal(user.email, email);
    assert.equal(user.role, 'customer');
    assert.equal(user.loyaltyPoints, 0);
    const row = db.prepare('SELECT email_verified FROM users WHERE email = ?').get(email);
    assert.equal(row.email_verified, 0);
    const sessions = db.prepare('SELECT token FROM sessions').all();
    assert.ok(sessions.length > 0);
    assert.ok(!sessions.some((s) => s.token === token), 'raw token must not be stored');
  });

  test('duplicate email rejected, wrong/unknown password 401, non-string 400', async () => {
    const { email, password } = await registerUser();
    const dup = await post('/api/auth/register', { email, password, firstName: 'A', lastName: 'B' });
    assert.equal(dup.status, 409);
    assert.equal((await post('/api/auth/login', { email, password: 'wrong-password-123' })).status, 401);
    assert.equal((await post('/api/auth/login', { email: 'nobody@example.com', password: 'whatever-123' })).status, 401);
    assert.equal((await post('/api/auth/login', { email: { x: 1 }, password: 'whatever-123' })).status, 400);
  });

  test('/me requires auth, works with Bearer and cookie', async () => {
    const { email, token } = await registerUser();
    assert.equal((await fetch(`${baseUrl}/api/auth/me`)).status, 401);
    const bearer = await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(bearer.status, 200);
    assert.equal((await bearer.json()).user.email, email);
    const cookie = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: `eshop_session=${token}` } });
    assert.equal(cookie.status, 200);
  });

  test('no hardcoded admin: env-bootstrapped admin logs in, burned creds do not', async () => {
    const ok = await post('/api/auth/login', {
      email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD
    });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.user.role, 'admin');
    const stats = await fetch(`${baseUrl}/api/admin/stats`, {
      headers: { Authorization: `Bearer ${data.token}` }
    });
    assert.equal(stats.status, 200);
    const burned = await post('/api/auth/login', {
      email: 'admin@eshopstore.shop', password: 'not-the-real-password'
    });
    assert.equal(burned.status, 401);
  });

  test('customer forbidden from admin, unauthenticated 401', async () => {
    const { token } = await registerUser();
    assert.equal((await fetch(`${baseUrl}/api/admin/stats`)).status, 401);
    const res = await fetch(`${baseUrl}/api/admin/stats`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(res.status, 403);
  });
});

describe('3. Orders: pending/unpaid only, server-priced, stock reserved', () => {
  test('POST /api/orders cannot create a confirmed free order', async () => {
    const prod = firstProduct();
    const stockBefore = db.prepare('SELECT stock FROM products WHERE id = ?').get(prod.id).stock;
    const res = await post('/api/orders', {
      customer: customer('victim@example.com'),
      items: [{ id: prod.id, price: 0.01, quantity: 2 }],
      subtotal: 0.02, totalAmount: 0.02, referralCode: 'WHATEVER'
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    assert.equal(data.paymentRequired, true);
    assert.equal(data.order.status, 'en_attente_de_paiement');
    const expectedSubtotal = Math.round(prod.price * 2 * 100) / 100;
    assert.equal(data.order.subtotal, expectedSubtotal);
    assert.ok(data.order.totalAmount > 0.02);
    const row = db.prepare('SELECT status, payment_status, stock_reserved FROM orders WHERE order_number = ?')
      .get(data.order.orderNumber);
    assert.equal(row.payment_status, 'unpaid');
    assert.equal(row.stock_reserved, 1);
    const stockAfter = db.prepare('SELECT stock FROM products WHERE id = ?').get(prod.id).stock;
    assert.equal(stockAfter, stockBefore - 2, 'stock reserved, not sold');
    const loyalty = db.prepare('SELECT count(*) AS c FROM loyalty_history WHERE id LIKE ?')
      .get(`%${data.order.orderNumber}%`);
    assert.equal(loyalty.c, 0, 'no loyalty before payment');
  });

  test('duplicate lines merged; unknown product 400', async () => {
    const prod = firstProduct();
    const res = await post('/api/orders', {
      customer: customer('merge@example.com'),
      items: [{ id: prod.id, quantity: 1 }, { id: prod.id, quantity: 1 }]
    });
    assert.equal(res.status, 201);
    const data = await res.json();
    const items = db.prepare('SELECT quantity FROM order_items WHERE order_number = ?').all(data.order.orderNumber);
    assert.equal(items.length, 1);
    assert.equal(items[0].quantity, 2);
    const bad = await post('/api/orders', {
      customer: customer('merge@example.com'),
      items: [{ id: 'non-existent-product-99999', quantity: 1 }]
    });
    assert.equal(bad.status, 400);
  });

  test('idempotency key returns same pending order', async () => {
    const prod = firstProduct();
    const payload = {
      customer: customer('idem@example.com'),
      items: [{ id: prod.id, quantity: 1 }],
      idempotencyKey: crypto.randomUUID()
    };
    const first = await (await post('/api/orders', payload)).json();
    const second = await (await post('/api/orders', payload)).json();
    assert.equal(second.order.orderNumber, first.order.orderNumber);
  });

  test('invoice and resend blocked for unpaid orders; IDOR enforced', async () => {
    const prod = firstProduct();
    const email = 'unpaid.invoice@example.com';
    const created = await (await post('/api/orders', {
      customer: customer(email), items: [{ id: prod.id, quantity: 1 }]
    })).json();
    const num = created.order.orderNumber;
    const invoice = await fetch(`${baseUrl}/api/orders/${num}/invoice.pdf?email=${encodeURIComponent(email)}`);
    assert.equal(invoice.status, 409);
    assert.equal((await post(`/api/orders/${num}/resend-confirmation`, { email })).status, 409);
    assert.equal((await fetch(`${baseUrl}/api/orders/${num}`)).status, 403);
    assert.equal((await fetch(`${baseUrl}/api/orders/${num}?email=${encodeURIComponent(email)}`)).status, 200);
  });
});

describe('4. Promo & loyalty abuse blocked', () => {
  test('invented ESHOP-* code grants nothing; non-string code 400', async () => {
    const res = await post('/api/promo/validate', { code: 'ESHOP-HACKED', subtotal: 100, email: 'a@example.com' });
    const data = await res.json();
    assert.equal(data.valid, false);
    assert.equal(data.discountAmount, 0);
    assert.equal((await post('/api/promo/validate', { code: { x: 1 }, subtotal: 100 })).status, 400);
  });

  test('seeded welcome code is per-email limited at checkout', async () => {
    const prod = firstProduct();
    const payload = {
      customer: customer('promo.once@example.com'),
      items: [{ id: prod.id, quantity: 1 }], discountCode: 'BIENVENUE10'
    };
    assert.equal((await post('/api/orders', payload)).status, 201);
    assert.equal((await post('/api/orders', payload)).status, 400);
  });

  test('loyalty lookup requires auth/ownership, never auto-creates', async () => {
    assert.equal((await fetch(`${baseUrl}/api/loyalty/ESHOP-EU4821`)).status, 401);
    const beforeCount = db.prepare('SELECT count(*) AS c FROM loyalty_accounts').get().c;
    const { token } = await registerUser();
    const stranger = await fetch(`${baseUrl}/api/loyalty/someone-else@example.com`, {
      headers: { Authorization: `Bearer ${token}` }
    });
    assert.ok([403, 404].includes(stranger.status));
    const mine = await fetch(`${baseUrl}/api/loyalty/me`, { headers: { Authorization: `Bearer ${token}` } });
    assert.equal(mine.status, 200);
    const data = await mine.json();
    assert.equal(data.account.points, 0);
    assert.ok(data.account.email.includes('***'));
    const afterCount = db.prepare('SELECT count(*) AS c FROM loyalty_accounts').get().c;
    assert.equal(afterCount, beforeCount + 1, 'only the registration account was created');
  });

  test('loyalty claim: unauth 401, unverified 403, client pricing ignored', async () => {
    assert.equal((await post('/api/loyalty/claim', { rewardId: 'reward-5', pointsRequired: 1, code: 'HACK' })).status, 401);

    const unverified = await registerUser({ points: 500 });
    const blocked = await post('/api/loyalty/claim',
      { rewardId: 'reward-5' }, { Authorization: `Bearer ${unverified.token}` });
    assert.equal(blocked.status, 403);

    const verified = await registerUser({ verified: true, points: 150 });
    const tooExpensive = await post('/api/loyalty/claim',
      { rewardId: 'reward-20', pointsRequired: 1, code: 'HACKED20' },
      { Authorization: `Bearer ${verified.token}` });
    assert.equal(tooExpensive.status, 400);
    const ok = await post('/api/loyalty/claim',
      { rewardId: 'reward-5', pointsRequired: 1, code: 'HACKED5' },
      { Authorization: `Bearer ${verified.token}` });
    assert.equal(ok.status, 200);
    const data = await ok.json();
    assert.equal(data.points, 50, 'server deducted the real 100 points');
    assert.notEqual(data.code, 'HACKED5');
    const promo = db.prepare('SELECT owner_email, max_uses FROM promo_codes WHERE code = ?').get(data.code);
    assert.equal(promo.owner_email, verified.email);
    assert.equal(promo.max_uses, 1);
    const stolen = await post('/api/promo/validate',
      { code: data.code, subtotal: 100, email: 'thief@example.com' });
    assert.equal((await stolen.json()).valid, false);
  });

  test('newsletter double opt-in: no promo before confirmation, honest 503 unconfigured', async () => {
    const email = `news.${Date.now()}@example.com`;
    const res = await post('/api/newsletter', { email });
    // Email provider is unconfigured in this suite: honest 503, nothing
    // written, no promo code issued. Full confirm flow is covered in
    // features-auth.test.js with a mocked sender.
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.promoCode, undefined);
    assert.equal((await post('/api/newsletter', { email: 'invalid' })).status, 400);
  });
});

describe('5. Payment endpoints fail closed', () => {
  test('create-checkout-session validates input before Stripe config', async () => {
    const empty = await post('/api/payment/create-checkout-session', {
      customer: { email: 'buyer@example.com' }, items: []
    });
    assert.equal(empty.status, 400);
    const prod = firstProduct();
    const badEmail = await post('/api/payment/create-checkout-session', {
      customer: { email: 'not-an-email' }, items: [{ id: prod.id, quantity: 1 }]
    });
    assert.equal(badEmail.status, 400);
  });

  test('create-checkout-session honest 503 unconfigured, no order saved', async () => {
    const prod = firstProduct();
    const beforeCount = db.prepare('SELECT count(*) AS c FROM orders').get().c;
    const res = await post('/api/payment/create-checkout-session', {
      customer: customer('nostripe@example.com'), items: [{ id: prod.id, quantity: 1 }]
    });
    assert.equal(res.status, 503);
    assert.equal(db.prepare('SELECT count(*) AS c FROM orders').get().c, beforeCount);
  });

  test('create-intent rejects legacy amount; 503 unconfigured with items', async () => {
    assert.equal((await post('/api/payment/create-intent', { amount: 1, currency: 'eur' })).status, 400);
    const prod = firstProduct();
    const res = await post('/api/payment/create-intent', {
      customer: customer('intent@example.com'), items: [{ id: prod.id, quantity: 1 }]
    });
    assert.equal(res.status, 503);
    const data = await res.json();
    assert.equal(data.success, false);
    assert.equal(data.clientSecret, undefined);
  });

  test('confirm-intent simulation is gone (410)', async () => {
    const res = await post('/api/payment/confirm-intent', {
      paymentIntentId: 'pi_fake', otpCode: '123456', simulatedAppApproval: true
    });
    assert.equal(res.status, 410);
  });
});

describe('6. Stripe webhook verification', () => {
  async function pendingOrder(email) {
    const prod = firstProduct();
    const created = await (await post('/api/orders', {
      customer: customer(email), items: [{ id: prod.id, quantity: 1 }]
    })).json();
    return created.order;
  }

  const completedEvent = (order, overrides = {}) => ({
    type: 'checkout.session.completed',
    data: {
      object: {
        id: 'cs_test_123',
        client_reference_id: order.orderNumber,
        payment_status: 'paid',
        amount_total: Math.round(order.totalAmount * 100),
        currency: 'eur',
        metadata: { orderNumber: order.orderNumber },
        ...overrides
      }
    }
  });

  test('unsigned webhook rejected, order stays unpaid', async () => {
    const order = await pendingOrder('webhook.unsigned@example.com');
    assert.equal((await post('/api/payment/webhook', completedEvent(order))).status, 400);
    const row = db.prepare('SELECT payment_status FROM orders WHERE order_number = ?').get(order.orderNumber);
    assert.equal(row.payment_status, 'unpaid');
  });

  test('wrong-secret and stale signatures rejected', async () => {
    const order = await pendingOrder('webhook.badsig@example.com');
    assert.equal((await sendWebhook(completedEvent(order), { secret: 'whsec_wrong' })).status, 400);
    assert.equal((await sendWebhook(completedEvent(order), {
      timestamp: Math.floor(Date.now() / 1000) - 3600
    })).status, 400);
  });

  test('signed but unpaid/wrong amount/wrong currency do not mark paid', async () => {
    const order = await pendingOrder('webhook.mismatch@example.com');
    assert.equal((await sendWebhook(completedEvent(order, { payment_status: 'unpaid' }))).status, 200);
    assert.equal((await sendWebhook(completedEvent(order, { amount_total: 100 }))).status, 400);
    assert.equal((await sendWebhook(completedEvent(order, { currency: 'usd' }))).status, 400);
    const row = db.prepare('SELECT payment_status, status FROM orders WHERE order_number = ?').get(order.orderNumber);
    assert.equal(row.payment_status, 'unpaid');
    assert.equal(row.status, 'en_attente_de_paiement');
  });

  test('signed paid webhook marks paid once; redelivery idempotent; loyalty once', async () => {
    const { email } = await registerUser({ verified: true, points: 0 });
    const order = await pendingOrder(email);
    const productId = db.prepare('SELECT product_id FROM order_items WHERE order_number = ?')
      .get(order.orderNumber).product_id;
    const stockBefore = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId).stock;

    const res = await sendWebhook(completedEvent(order));
    assert.equal(res.status, 200);
    assert.equal((await res.json()).processed, true);
    const row = db.prepare('SELECT payment_status, status FROM orders WHERE order_number = ?').get(order.orderNumber);
    assert.equal(row.payment_status, 'paid');
    assert.equal(row.status, 'en_preparation');

    const again = await sendWebhook(completedEvent(order));
    assert.equal(again.status, 200);
    assert.equal((await again.json()).processed, false);

    const stockAfter = db.prepare('SELECT stock FROM products WHERE id = ?').get(productId).stock;
    assert.equal(stockAfter, stockBefore, 'reserved stock not decremented twice');
    const account = db.prepare('SELECT points FROM loyalty_accounts WHERE email = ?').get(email);
    assert.equal(account.points, Math.floor(order.totalAmount));
  });

  test('payment failure releases reservation and restores stock', async () => {
    const prod = firstProduct();
    const stockBefore = db.prepare('SELECT stock FROM products WHERE id = ?').get(prod.id).stock;
    const order = await pendingOrder('webhook.failed@example.com');
    assert.equal(db.prepare('SELECT stock FROM products WHERE id = ?').get(prod.id).stock, stockBefore - 1);
    const res = await sendWebhook({
      type: 'payment_intent.payment_failed',
      data: { object: { id: 'pi_fail', metadata: { orderNumber: order.orderNumber }, last_payment_error: { message: 'x' } } }
    });
    assert.equal(res.status, 200);
    assert.equal(db.prepare('SELECT status FROM orders WHERE order_number = ?').get(order.orderNumber).status, 'paiement_echoue');
    assert.equal(db.prepare('SELECT stock FROM products WHERE id = ?').get(prod.id).stock, stockBefore);
  });
});

describe('7. Returns cannot inflate refunds', () => {
  test('unknown items rejected, duplicates capped, server price, no fake label', async () => {
    const email = 'return.owner@example.com';
    const prod = firstProduct();
    const created = await (await post('/api/orders', {
      customer: customer(email), items: [{ id: prod.id, quantity: 1 }]
    })).json();
    const num = created.order.orderNumber;
    const pay = await sendWebhook({
      type: 'checkout.session.completed',
      data: {
        object: {
          id: 'cs_ret', client_reference_id: num, payment_status: 'paid',
          amount_total: Math.round(created.order.totalAmount * 100), currency: 'eur',
          metadata: { orderNumber: num }
        }
      }
    });
    assert.equal(pay.status, 200);

    const unknown = await post(`/api/orders/${num}/returns`, {
      email, reason: 'test', items: [{ productId: 'not-in-order', quantity: 99, price: 9999 }]
    });
    assert.equal(unknown.status, 400);

    const overQty = await post(`/api/orders/${num}/returns`, {
      email, reason: 'test',
      items: [
        { productId: prod.id, quantity: 99, price: 9999 },
        { productId: prod.id, quantity: 99, price: 9999 }
      ]
    });
    assert.equal(overQty.status, 400, 'returning more than ordered is rejected');
    const inflated = await post(`/api/orders/${num}/returns`, {
      email, reason: 'test', refundMode: 'store_credit_bonus',
      items: [{ productId: prod.id, quantity: 1, price: 9999 }]
    });
    assert.equal(inflated.status, 201);
    const data = await inflated.json();
    assert.equal(data.returnRequest.refundAmount, prod.price);
    assert.equal(data.returnRequest.warehouse, null);
    assert.equal(data.returnRequest.returnLabelBarcode, null);

    const duplicate = await post(`/api/orders/${num}/returns`, {
      email, reason: 'again', items: [{ productId: prod.id, quantity: 1 }]
    });
    assert.equal(duplicate.status, 409);
  });

  test('returns blocked on unpaid orders', async () => {
    const prod = firstProduct();
    const email = 'return.unpaid@example.com';
    const created = await (await post('/api/orders', {
      customer: customer(email), items: [{ id: prod.id, quantity: 1 }]
    })).json();
    const res = await post(`/api/orders/${created.order.orderNumber}/returns`, {
      email, reason: 'test', items: [{ productId: prod.id, quantity: 1 }]
    });
    assert.ok([400, 409].includes(res.status));
  });
});

describe('8. Reviews: real aggregates only', () => {
  test('zero reviews null rating; unverified by default; no email leak', async () => {
    const prod = db.prepare('SELECT id FROM products ORDER BY rowid LIMIT 1 OFFSET 5').get();
    const beforeData = await (await fetch(`${baseUrl}/api/products/${prod.id}/reviews`)).json();
    if (beforeData.stats.totalReviews === 0) {
      assert.equal(beforeData.stats.averageRating, null);
      assert.equal(beforeData.stats.recommendationRate, null);
    }
    // Unauthenticated submission without a verified paid order is refused;
    // authenticated/verified + moderation flow is covered in
    // features-commerce.test.js.
    const submit = await post(`/api/products/${prod.id}/reviews`, {
      authorName: 'Client', authorEmail: 'confidential@example.com', rating: 5,
      title: 'Bien', comment: 'Produit correct.'
    });
    assert.equal(submit.status, 403);
    const list = await (await fetch(`${baseUrl}/api/products/${prod.id}/reviews`)).json();
    for (const r of list.reviews) assert.equal(r.author_email, undefined);
    const product = await (await fetch(`${baseUrl}/api/products/${prod.id}`)).json();
    assert.equal(product.product.reviewsCount, list.stats.totalReviews);
  });

  test('catalogue API: 117 products, no invented social proof', async () => {
    const data = await (await fetch(`${baseUrl}/api/products?limit=200`)).json();
    assert.equal(data.total, 117);
    const invented = data.products.filter((p) => p.reviewsCount > 0 && p.rating > 0);
    assert.ok(invented.length <= 1, `invented social proof remains on ${invented.length} products`);
  });
});

describe('9. Phone OTP login via KYA SMS (mocked transport)', () => {
  let phoneCounter = 0;
  const freshPhone = () => `+336${String(10000000 + (++phoneCounter)).slice(-8)}`;
  const requestOtp = (phone, headers = {}) => post('/api/auth/phone/request-otp', { phone, lang: 'fr' }, headers);
  const verifyOtp = (phone, code, headers = {}) => post('/api/auth/phone/verify-otp', { phone, code }, headers);

  test('config reports configured; KYA request shape is the verified one', async () => {
    const cfg = await (await fetch(`${baseUrl}/api/auth/phone/config`)).json();
    assert.equal(cfg.smsConfigured, true);
    const phone = freshPhone();
    const before = smsSent.length;
    const res = await requestOtp(phone);
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.success, true);
    assert.equal(data.code, undefined, 'code never returned to client');
    assert.equal(smsSent.length, before + 1);
    const sent = smsSent[smsSent.length - 1];
    assert.equal(sent.url, 'https://route.kyasms.com/api/v3/sms/send');
    assert.equal(sent.options.headers.APIKEY, process.env.KYA_API_KEY);
    assert.match(sent.options.headers['User-Agent'], /EshopStore/);
    assert.equal(sent.body.from, 'ESHOPSTORE');
    assert.deepEqual(sent.body.to, [phone.slice(1)], 'recipient digits, no plus');
    assert.equal(sent.body.type, 'text');
    assert.match(sent.body.message, /EshopStore/);
    // Code hashed at rest, never stored in clear.
    const row = db.prepare('SELECT code_hash FROM phone_otps WHERE phone_e164 = ?').get(phone);
    assert.ok(row.code_hash && row.code_hash !== lastSmsCode());
    assert.equal(row.code_hash.length, 64);
  });

  test('happy path creates phone-only account, session cookie, /me works', async () => {
    const phone = freshPhone();
    assert.equal((await requestOtp(phone)).status, 200);
    const res = await verifyOtp(phone, lastSmsCode());
    assert.equal(res.status, 200);
    const setCookie = res.headers.get('set-cookie') || '';
    assert.match(setCookie, /eshop_session=/);
    assert.match(setCookie, /HttpOnly/i);
    const data = await res.json();
    assert.equal(data.created, true);
    assert.equal(data.user.phone, phone);
    assert.equal(data.user.phoneVerified, true);
    assert.equal(data.user.email, '');
    assert.equal(data.user.loyaltyPoints, 0);
    const me = await fetch(`${baseUrl}/api/auth/me`, { headers: { Authorization: `Bearer ${data.token}` } });
    assert.equal(me.status, 200);
    assert.equal((await me.json()).user.id, data.user.id);
    // Second login (after cooldown backdate) reuses the same account.
    db.prepare('UPDATE phone_otps SET created_at = ? WHERE phone_e164 = ?')
      .run(new Date(Date.now() - 120000).toISOString(), phone);
    assert.equal((await requestOtp(phone)).status, 200);
    const again = await (await verifyOtp(phone, lastSmsCode())).json();
    assert.equal(again.created, false);
    assert.equal(again.user.id, data.user.id);
  });

  test('wrong, reused and expired codes are rejected', async () => {
    const phone = freshPhone();
    await requestOtp(phone);
    const code = lastSmsCode();
    const wrong = code === '000000' ? '111111' : '000000';
    const badRes = await verifyOtp(phone, wrong);
    assert.equal(badRes.status, 400);
    assert.equal((await badRes.json()).attemptsRemaining, 4);
    assert.equal((await verifyOtp(phone, code)).status, 200);
    assert.equal((await verifyOtp(phone, code)).status, 400, 'single-use');

    const phone2 = freshPhone();
    await requestOtp(phone2);
    const code2 = lastSmsCode();
    db.prepare('UPDATE phone_otps SET expires_at = ? WHERE phone_e164 = ?')
      .run(new Date(Date.now() - 60000).toISOString(), phone2);
    assert.equal((await verifyOtp(phone2, code2)).status, 400, 'expired');
  });

  test('attempt cap locks the code even for the right answer', async () => {
    const phone = freshPhone();
    await requestOtp(phone);
    const code = lastSmsCode();
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      assert.equal((await verifyOtp(phone, wrong)).status, 400);
    }
    assert.equal((await verifyOtp(phone, code)).status, 400, 'locked after 5 attempts');
  });

  test('resend cooldown, then hourly per-phone cap', async () => {
    const phone = freshPhone();
    assert.equal((await requestOtp(phone)).status, 200);
    const cooled = await requestOtp(phone);
    assert.equal(cooled.status, 429);
    assert.ok((await cooled.json()).retryAfterSeconds > 0);
    // Backdate past cooldown repeatedly until the hourly cap (5) bites.
    for (let i = 0; i < 4; i++) {
      db.prepare('UPDATE phone_otps SET created_at = ? WHERE phone_e164 = ?')
      .run(new Date(Date.now() - 120000).toISOString(), phone);
      assert.equal((await requestOtp(phone)).status, 200);
    }
    db.prepare('UPDATE phone_otps SET created_at = ? WHERE phone_e164 = ?')
      .run(new Date(Date.now() - 120000).toISOString(), phone);
    assert.equal((await requestOtp(phone)).status, 429, 'hourly cap');
  });

  test('E.164 validation rejects national/garbage numbers, accepts 00 prefix', async () => {
    for (const bad of ['0612345678', '+0123456789', 'abc', '+33', 33612345678, null]) {
      assert.equal((await requestOtp(bad)).status, 400, String(bad));
    }
    const phone = freshPhone();
    assert.equal((await requestOtp(`00${phone.slice(1)}`)).status, 200);
    assert.equal((await verifyOtp(phone, lastSmsCode())).status, 200);
  });

  test('unconfigured KYA fails closed 503, no SMS attempted', async () => {
    const saved = process.env.KYA_API_KEY;
    delete process.env.KYA_API_KEY;
    try {
      const cfg = await (await fetch(`${baseUrl}/api/auth/phone/config`)).json();
      assert.equal(cfg.smsConfigured, false);
      const before = smsSent.length;
      const res = await requestOtp(freshPhone());
      assert.equal(res.status, 503);
      assert.equal((await res.json()).smsConfigured, false);
      assert.equal(smsSent.length, before, 'no send attempted');
    } finally {
      process.env.KYA_API_KEY = saved;
    }
  });

  test('KYA failure is honest 502 and the code is unusable', async () => {
    const phone = freshPhone();
    smsShouldFail = true;
    try {
      const res = await requestOtp(phone);
      assert.equal(res.status, 502);
    } finally {
      smsShouldFail = false;
    }
    assert.equal((await verifyOtp(phone, lastSmsCode())).status, 400);
  });

  test('logged-in linking binds phone; other account conflict 409', async () => {
    const owner = await registerUser();
    const phone = freshPhone();
    const auth = { Authorization: `Bearer ${owner.token}` };
    assert.equal((await requestOtp(phone, auth)).status, 200);
    const linked = await verifyOtp(phone, lastSmsCode(), auth);
    assert.equal(linked.status, 200);
    const linkedData = await linked.json();
    assert.equal(linkedData.user.id, owner.user.id);
    assert.equal(linkedData.user.phoneVerified, true);
    assert.equal(linkedData.user.email, owner.email);

    // Another logged-in account cannot take the bound number (no SMS sent).
    const stranger = await registerUser();
    const before = smsSent.length;
    const conflict = await requestOtp(phone, { Authorization: `Bearer ${stranger.token}` });
    assert.equal(conflict.status, 409);
    assert.equal(smsSent.length, before);

    // Anonymous OTP login now lands on the owner's account, not a new one.
    db.prepare('UPDATE phone_otps SET created_at = ? WHERE phone_e164 = ?')
      .run(new Date(Date.now() - 120000).toISOString(), phone);
    assert.equal((await requestOtp(phone)).status, 200);
    const login = await (await verifyOtp(phone, lastSmsCode())).json();
    assert.equal(login.user.id, owner.user.id);
    assert.equal(login.created, false);
  });

  test('profile phone edit clears verification; unchanged keeps it', async () => {
    const phone = freshPhone();
    await requestOtp(phone);
    const { token } = await (await verifyOtp(phone, lastSmsCode())).json();
    const put = (body) => fetch(`${baseUrl}/api/auth/profile`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(body)
    });
    const same = await (await put({ phone })).json();
    assert.equal(same.user.phoneVerified, true);
    const changed = await (await put({ phone: '+33699999999' })).json();
    assert.equal(changed.user.phoneVerified, false);
    assert.equal(changed.user.phone, '+33699999999');
  });
});

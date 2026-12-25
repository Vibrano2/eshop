import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Isolated environment BEFORE importing server modules: throwaway DB,
// runtime order-access secret, no email provider (reminders must fail
// closed), no Stripe. The app under test mounts the commerce routers
// exactly as the coordinator mounts them in server/index.js,
// including alerts at /api/alerts.
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eshop-features-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_FILE = path.join(tmpDir, 'test.db');
process.env.ORDER_ACCESS_SECRET = crypto.randomBytes(32).toString('hex');
delete process.env.VAT_RATE_PERCENT;
delete process.env.STRIPE_SECRET_KEY;
delete process.env.RESEND_API;
delete process.env.RESEND_API_KEY;
delete process.env.SMTP_HOST;
delete process.env.EMAIL_HOST;

const express = (await import('express')).default;
const { db, initDatabase } = await import('../db.js');
initDatabase();
const { syncCatalog } = await import('../services/catalogSync.js');
syncCatalog();

const { default: productsRouter } = await import('../routes/products.js');
const { default: reviewsRouter } = await import('../routes/reviews.js');
const { default: ordersRouter } = await import('../routes/orders.js');
const { default: adminRouter } = await import('../routes/admin.js');
const { default: promoRouter } = await import('../routes/promo.js');
const { default: alertsRouter } = await import('../routes/alerts.js');
const { createSession } = await import('../services/session.js');

const app = express();
app.use(express.json({ limit: '1mb' }));
app.use('/api/admin', adminRouter);
app.use('/api/products', productsRouter);
app.use('/api/products', reviewsRouter);
app.use('/api', reviewsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/promo', promoRouter);
app.use('/api/alerts', alertsRouter);

function makeUser(email, role) {
  const result = db.prepare(`
    INSERT INTO users (email, password_hash, salt, first_name, last_name, role, created_at, email_verified)
    VALUES (?, 'x', 'y', 'Test', 'User', ?, ?, 1)
  `).run(email, role, new Date().toISOString());
  const { token } = createSession(Number(result.lastInsertRowid));
  return { id: Number(result.lastInsertRowid), email, role, token };
}

const admin = makeUser('admin@features.example', 'admin');
const support = makeUser('support@features.example', 'support');
const customerUser = makeUser('customer@features.example', 'customer');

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
  try { db.close(); } catch { /* already closed */ }
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

const auth = (user) => ({ Authorization: `Bearer ${user.token}` });
const post = (url, body, headers = {}) => fetch(`${baseUrl}${url}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body)
});
const patch = (url, body, headers = {}) => fetch(`${baseUrl}${url}`, {
  method: 'PATCH',
  headers: { 'Content-Type': 'application/json', ...headers },
  body: JSON.stringify(body)
});
const get = (url, headers = {}) => fetch(`${baseUrl}${url}`, { headers });

function firstProduct() {
  const prod = db.prepare(
    'SELECT id, name, price, stock FROM products WHERE is_active = 1 ORDER BY rowid LIMIT 1'
  ).get();
  assert.ok(prod, 'catalogue seeded');
  return prod;
}

const customer = (email) => ({
  email, firstName: 'Paul', lastName: 'Bert', address: '15 Avenue Foch',
  postalCode: '75016', city: 'Paris', countryCode: 'FR'
});

async function createOrder(email, extra = {}) {
  const prod = firstProduct();
  const res = await post('/api/orders', {
    customer: customer(email),
    items: [{ id: prod.id, quantity: 1 }],
    ...extra
  });
  const data = await res.json();
  return { res, data, prod };
}

async function createPaidOrder(email) {
  const { res, data, prod } = await createOrder(email);
  assert.equal(res.status, 201);
  const orderNumber = data.order.orderNumber;
  db.prepare(
    "UPDATE orders SET payment_status = 'paid', status = 'en_preparation', paid_at = ? WHERE order_number = ?"
  ).run(new Date().toISOString(), orderNumber);
  return { orderNumber, accessToken: data.order.accessToken, prod };
}

describe('guest order security', () => {
  test('tracking requires email or token, generic 404 otherwise', async () => {
    const { orderNumber, accessToken } = await createPaidOrder('track@example.com');
    assert.ok(accessToken, 'access token issued at creation');

    const noCreds = await get(`/api/orders/${orderNumber}/track`);
    assert.equal(noCreds.status, 404);
    const noCredsBody = await noCreds.json();

    const wrongEmail = await get(`/api/orders/${orderNumber}/track?email=wrong@example.com`);
    assert.equal(wrongEmail.status, 404);
    assert.equal((await wrongEmail.json()).error, noCredsBody.error, 'same generic error');

    const unknown = await get('/api/orders/EU-000000/track?email=track@example.com');
    assert.equal(unknown.status, 404);
    assert.equal((await unknown.json()).error, noCredsBody.error);

    const byEmail = await get(`/api/orders/${orderNumber}/track?email=track@example.com`);
    assert.equal(byEmail.status, 200);
    assert.equal((await byEmail.json()).tracking.orderNumber, orderNumber);

    const byToken = await get(`/api/orders/${orderNumber}/track`, {
      'x-order-access-token': accessToken
    });
    assert.equal(byToken.status, 200);

    const summary = await get(`/api/orders/${orderNumber}/summary`, {
      'x-order-access-token': accessToken
    });
    assert.equal(summary.status, 200);
    const summaryBody = await summary.json();
    assert.equal(summaryBody.summary.orderNumber, orderNumber);
    assert.ok(Array.isArray(summaryBody.summary.returns));
  });

  test('invoice via POST body and header, wrong email blocked', async () => {
    const { orderNumber } = await createPaidOrder('invoice@example.com');
    const byBody = await post(`/api/orders/${orderNumber}/invoice.pdf`, {
      email: 'invoice@example.com'
    });
    assert.equal(byBody.status, 200);
    assert.match(byBody.headers.get('content-type') || '', /application\/pdf/);
    await byBody.arrayBuffer();

    const byHeader = await get(`/api/orders/${orderNumber}/invoice.pdf`, {
      'x-order-email': 'invoice@example.com'
    });
    assert.equal(byHeader.status, 200);
    await byHeader.arrayBuffer();

    const wrong = await post(`/api/orders/${orderNumber}/invoice.pdf`, {
      email: 'someone-else@example.com'
    });
    assert.equal(wrong.status, 403);
  });
});

describe('reviews moderation', () => {
  test('unauthenticated without verified order cannot submit; pending is not public; approve publishes; helpful dedupes', async () => {
    const prod = firstProduct();
    const anon = await post(`/api/products/${prod.id}/reviews`, {
      authorName: 'Anon', authorEmail: 'anon@example.com', rating: 5,
      title: 'Bien', comment: 'Produit correct.'
    });
    assert.equal(anon.status, 403);

    const submit = await post(`/api/products/${prod.id}/reviews`, {
      authorName: 'Client', rating: 4, title: 'Bien', comment: 'Produit correct.'
    }, auth(customerUser));
    assert.equal(submit.status, 201);
    const submitted = await submit.json();
    assert.equal(submitted.status, 'pending');
    assert.equal(submitted.review.is_verified_buyer, 0);
    const reviewId = submitted.review.id;

    const publicBefore = await (await get(`/api/products/${prod.id}/reviews`)).json();
    assert.ok(!publicBefore.reviews.some((r) => r.id === reviewId), 'pending not public');

    const pendingList = await (await get('/api/admin/reviews?status=pending', auth(support))).json();
    assert.ok(pendingList.reviews.some((r) => r.id === reviewId), 'support sees pending');

    const moderate = await patch(`/api/admin/reviews/${reviewId}/moderate`,
      { status: 'approved' }, auth(support));
    assert.equal(moderate.status, 200);

    const publicAfter = await (await get(`/api/products/${prod.id}/reviews`)).json();
    assert.ok(publicAfter.reviews.some((r) => r.id === reviewId), 'approved is public');
    assert.ok(publicAfter.stats.totalReviews >= 1);

    const vote1 = await (await post(`/api/reviews/${reviewId}/helpful`, {})).json();
    const vote2 = await (await post(`/api/reviews/${reviewId}/helpful`, {})).json();
    assert.equal(vote1.helpfulCount, 1);
    assert.equal(vote2.helpfulCount, 1, 'second vote deduped');
    assert.equal(vote2.alreadyVoted, true);
  });

  test('verified paid order guest can submit, marked verified, still pending', async () => {
    const { orderNumber, prod } = await createPaidOrder('buyer@example.com');
    const submit = await post(`/api/products/${prod.id}/reviews`, {
      authorName: 'Acheteur', authorEmail: 'buyer@example.com',
      orderNumber, rating: 5, title: 'Top', comment: 'Tres bien.'
    });
    assert.equal(submit.status, 201);
    const data = await submit.json();
    assert.equal(data.review.is_verified_buyer, 1);
    assert.equal(data.status, 'pending');
  });
});

describe('admin roles, audit, CRUD', () => {
  test('support is blocked from promo/product/customer access but can read orders', async () => {
    assert.equal((await get('/api/admin/orders', auth(support))).status, 200);
    assert.equal((await post('/api/admin/promos', {
      code: 'SUPPORT10', discountPercent: 10
    }, auth(support))).status, 403);
    assert.equal((await get('/api/admin/customers', auth(support))).status, 403);
    assert.equal((await get('/api/admin/subscribers', auth(support))).status, 403);
    assert.equal((await get('/api/admin/audit-log', auth(support))).status, 403);
    assert.equal((await get('/api/admin/orders')).status, 401);
  });

  test('promo CRUD with caps, audit log written', async () => {
    const create = await post('/api/admin/promos', {
      code: 'FEATURES10', discountPercent: 10, minAmount: 0,
      maxUses: 1, maxUsesPerEmail: 1, expiresAt: '2099-12-31'
    }, auth(admin));
    assert.equal(create.status, 201);

    const invalid = await post('/api/admin/promos', {
      code: 'BADPCT', discountPercent: 500
    }, auth(admin));
    assert.equal(invalid.status, 400);

    const first = await createOrder('promo.cap@example.com', { discountCode: 'FEATURES10' });
    assert.equal(first.res.status, 201);
    assert.ok(first.data.order.discountAmount > 0);
    const second = await createOrder('promo.cap2@example.com', { discountCode: 'FEATURES10' });
    assert.equal(second.res.status, 400, 'global cap enforced');

    const deactivate = await fetch(`${baseUrl}/api/admin/promos/FEATURES10`, {
      method: 'DELETE', headers: auth(admin)
    });
    assert.equal(deactivate.status, 200);

    const audit = await (await get('/api/admin/audit-log?limit=100', auth(admin))).json();
    assert.ok(audit.entries.some((e) => e.action === 'promo.create' && e.entityId === 'FEATURES10'));
    assert.ok(audit.entries.some((e) => e.action === 'review.moderate'));
  });

  test('product create, deactivate hides from public, customers hide hashes', async () => {
    const create = await post('/api/admin/products', {
      name: 'Café Électrique Test', category: 'maison', price: 49.9, stock: 5,
      image: '/products/test.jpg'
    }, auth(admin));
    assert.equal(create.status, 201);
    const product = (await create.json()).product;

    const list = await (await get('/api/products?limit=200')).json();
    assert.ok(list.products.some((p) => p.id === product.id));

    const del = await fetch(`${baseUrl}/api/admin/products/${product.id}`, {
      method: 'DELETE', headers: auth(admin)
    });
    assert.equal(del.status, 200);

    const listAfter = await (await get('/api/products?limit=200')).json();
    assert.ok(!listAfter.products.some((p) => p.id === product.id), 'inactive hidden');
    assert.equal((await get(`/api/products/${product.id}`)).status, 404);

    const customers = await (await get('/api/admin/customers?limit=100', auth(admin))).json();
    assert.ok(customers.customers.length >= 3);
    for (const c of customers.customers) {
      assert.equal(c.password_hash, undefined);
      assert.equal(c.passwordHash, undefined);
      assert.equal(c.salt, undefined);
    }
  });

  test('fulfilment sets carrier and tracking number', async () => {
    const { orderNumber } = await createPaidOrder('ship@example.com');
    const res = await patch(`/api/admin/orders/${orderNumber}/fulfilment`, {
      carrier: 'Colissimo Suivi', trackingNumber: '6A12345678901', status: 'Expédiée'
    }, auth(admin));
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.equal(data.order.trackingNumber, '6A12345678901');
    const track = await (await get(
      `/api/orders/${orderNumber}/track?email=ship@example.com`
    )).json();
    assert.equal(track.tracking.trackingNumber, '6A12345678901');
  });
});

describe('shipping, VAT, search', () => {
  test('shipping-info exposes zones, VAT and TTC note; rate change affects order fee', async () => {
    const info = await (await get('/api/products/shipping-info')).json();
    assert.equal(info.success, true);
    assert.equal(info.vatRatePercent, 20);
    assert.equal(info.pricesIncludeVat, true);
    assert.equal(info.deliveryEstimate, '5 to 9 business days');
    assert.ok(info.zones.some((z) => z.countryCode === 'FR' && z.method === 'standard'));

    const rates = await (await get('/api/admin/shipping-rates', auth(admin))).json();
    const frStandard = rates.rates.find((r) => r.countryCode === 'FR' && r.method === 'standard');
    assert.ok(frStandard);
    const originalFee = frStandard.fee;
    const originalThreshold = frStandard.freeThreshold;
    try {
      const update = await patch(`/api/admin/shipping-rates/${frStandard.id}`, {
        fee: 5.5, freeThreshold: null
      }, auth(admin));
      assert.equal(update.status, 200);
      const { res, data } = await createOrder('shipping.fee@example.com');
      assert.equal(res.status, 201);
      assert.equal(data.order.shippingFee, 5.5, 'order uses edited rate');
    } finally {
      await patch(`/api/admin/shipping-rates/${frStandard.id}`, {
        fee: originalFee, freeThreshold: originalThreshold
      }, auth(admin));
    }
  });

  test('accent-insensitive search and suggest; wildcards are literal', async () => {
    const create = await post('/api/admin/products', {
      name: 'Écouteurs Café Unique', category: 'tech', price: 29.9, stock: 3,
      image: '/products/test2.jpg'
    }, auth(admin));
    assert.equal(create.status, 201);
    const product = (await create.json()).product;
    try {
      const search = await (await get('/api/products?q=ecouteurs%20cafe&limit=200')).json();
      assert.ok(search.products.some((p) => p.id === product.id), 'accent search matches');

      const suggest = await (await get('/api/products/search/suggest?q=ecouteurs')).json();
      assert.ok(suggest.suggestions.some((s) => s.id === product.id));
      assert.ok(suggest.suggestions.length <= 8);

      const wildcard = await (await get('/api/products/search/suggest?q=%25')).json();
      assert.equal(wildcard.suggestions.length, 0, '% is literal, not a wildcard');

      const badSort = await get('/api/products?sort=bogus');
      assert.equal(badSort.status, 400);
    } finally {
      await fetch(`${baseUrl}/api/admin/products/${product.id}`, {
        method: 'DELETE', headers: auth(admin)
      });
    }
  });

  test('catalogue stays 117 active products', async () => {
    const list = await (await get('/api/products?limit=200')).json();
    assert.equal(list.total, 117);
  });
});

describe('alerts', () => {
  test('back-in-stock requires consent and dedupes', async () => {
    const prod = firstProduct();
    const noConsent = await post('/api/alerts/back-in-stock', {
      email: 'alert@example.com', productId: prod.id
    });
    assert.equal(noConsent.status, 400);

    const first = await post('/api/alerts/back-in-stock', {
      email: 'alert@example.com', productId: prod.id, consent: true
    });
    assert.equal(first.status, 200);
    assert.ok((await first.json()).unsubscribeToken);

    const second = await post('/api/alerts/back-in-stock', {
      email: 'alert@example.com', productId: prod.id, consent: true
    });
    assert.equal(second.status, 200);
    assert.equal((await second.json()).unsubscribeToken, undefined, 'generic duplicate response');

    const count = db.prepare(
      'SELECT COUNT(*) AS c FROM stock_alerts WHERE email = ? AND product_id = ?'
    ).get('alert@example.com', prod.id).c;
    assert.equal(count, 1);
  });

  test('abandoned cart requires consent, server pricing, own-token read, reminder fails closed', async () => {
    const prod = firstProduct();
    const noConsent = await post('/api/alerts/abandoned-cart', {
      email: 'cart@example.com', items: [{ id: prod.id, quantity: 2, price: 0.01 }]
    });
    assert.equal(noConsent.status, 400);

    const created = await post('/api/alerts/abandoned-cart', {
      email: 'cart@example.com', consent: true,
      items: [{ id: prod.id, quantity: 2, price: 0.01 }]
    });
    assert.equal(created.status, 201);
    const data = await created.json();
    assert.equal(data.cart.subtotal, Math.round(prod.price * 2 * 100) / 100, 'server priced');
    assert.ok(data.accessToken);

    const own = await get(`/api/alerts/abandoned-cart/${data.cart.id}`, {
      'x-cart-token': data.accessToken
    });
    assert.equal(own.status, 200);
    const stranger = await get(`/api/alerts/abandoned-cart/${data.cart.id}`, {
      'x-cart-token': 'wrong-token'
    });
    assert.equal(stranger.status, 404);

    const adminList = await (await get('/api/admin/abandoned-carts', auth(admin))).json();
    assert.ok(adminList.carts.some((c) => c.id === data.cart.id));

    const remind = await post(`/api/admin/abandoned-carts/${data.cart.id}/remind`, {}, auth(admin));
    assert.equal(remind.status, 503, 'email unconfigured fails closed');
    const row = db.prepare('SELECT reminded_at, status FROM abandoned_carts WHERE id = ?')
      .get(data.cart.id);
    assert.equal(row.reminded_at, null, 'not marked reminded');
    assert.equal(row.status, 'captured');

    const unsub = await post('/api/alerts/unsubscribe', { token: data.accessToken });
    assert.equal(unsub.status, 200);
    const after = db.prepare('SELECT status FROM abandoned_carts WHERE id = ?').get(data.cart.id);
    assert.equal(after.status, 'unsubscribed');
  });
});

describe('validation', () => {
  test('non-string inputs are 400, LIKE wildcards escaped in admin search', async () => {
    assert.equal((await post('/api/promo/validate', { code: { x: 1 }, subtotal: 100 })).status, 400);
    assert.equal((await post('/api/admin/promos', { code: 123, discountPercent: 10 }, auth(admin))).status, 400);
    const prod = firstProduct();
    assert.equal((await post(`/api/products/${prod.id}/reviews`, {
      authorName: { x: 1 }, rating: 5, comment: 'x'
    }, auth(customerUser))).status, 400);
    assert.equal((await get('/api/products?q=a&q=b')).status, 400);

    const wildcardOrders = await (await get('/api/admin/orders?q=%25', auth(admin))).json();
    assert.equal(wildcardOrders.orders.length, 0, '% does not match everything');
  });
});

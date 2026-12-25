import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Slice A features: password reset, account/GDPR, newsletter double
// opt-in. Isolated temp DB, email unconfigured first (honest 503s),
// then a captured test transport (no network, no real email/SMS).
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eshop-features-auth-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_FILE = path.join(tmpDir, 'test.db');
process.env.ADMIN_EMAIL = 'admin@test.example';
process.env.ADMIN_PASSWORD = crypto.randomBytes(18).toString('hex');
process.env.AUTH_RATE_MAX = '1000';
process.env.GENERAL_RATE_MAX = '10000';
delete process.env.RESEND_API;
delete process.env.RESEND_API_KEY;
delete process.env.SMTP_HOST;
delete process.env.EMAIL_HOST;
delete process.env.SMTP_USER;
delete process.env.EMAIL_USER;
delete process.env.TRUST_PROXY;

const express = (await import('express')).default;
const { default: app } = await import('../index.js');
const { default: accountRouter } = await import('../routes/account.js');
const { db } = await import('../db.js');
const { setEmailSenderForTests } = await import('../services/email.js');

// Mirror the coordinator mount: account router at /api/account.
const wrapper = express();
wrapper.use(express.json({ limit: '1mb' }));
wrapper.use('/api/account', accountRouter);
wrapper.use(app);

const sentEmails = [];
let server;
let baseUrl;

before(async () => {
  await new Promise((resolve) => {
    server = http.createServer(wrapper);
    server.listen(0, '127.0.0.1', () => {
      baseUrl = `http://127.0.0.1:${server.address().port}`;
      resolve();
    });
  });
});

after(async () => {
  setEmailSenderForTests(null);
  await new Promise((resolve) => server.close(resolve));
  try { db.close(); } catch {}
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

async function req(method, url, { body, token } = {}) {
  const res = await fetch(`${baseUrl}${url}`, {
    method,
    headers: {
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let data = {};
  try { data = JSON.parse(text); } catch { /* html or empty */ }
  return { status: res.status, data, text, headers: res.headers };
}
const post = (url, body, token) => req('POST', url, { body, token });
const get = (url, token) => req('GET', url, { token });
const put = (url, body, token) => req('PUT', url, { body, token });
const del = (url, body, token) => req('DELETE', url, { body, token });

let counter = 0;
async function registerUser() {
  counter += 1;
  const email = `feat.${Date.now()}.${counter}@example.com`;
  const password = crypto.randomBytes(12).toString('hex');
  const res = await post('/api/auth/register', {
    email, password, firstName: 'Feat', lastName: 'User'
  });
  assert.equal(res.status, 201, res.text);
  return { email, password, token: res.data.token, user: res.data.user };
}

function emailsTo(email, subjectPart) {
  return sentEmails.filter((m) => m.to === email && m.subject.includes(subjectPart));
}

test('validation: non-string fields are 400, account requires auth', async () => {
  assert.equal((await post('/api/auth/forgot-password', { email: { x: 1 } })).status, 400);
  assert.equal((await post('/api/auth/forgot-password', { email: 'not-an-email' })).status, 400);
  assert.equal((await post('/api/auth/reset-password', { token: 42, newPassword: 'long-enough-1' })).status, 400);
  assert.equal((await post('/api/auth/reset-password', { token: 'abc', newPassword: 'short' })).status, 400);
  assert.equal((await post('/api/newsletter', { email: ['a@example.com'] })).status, 400);
  assert.equal((await get('/api/account/addresses')).status, 401);
  assert.equal((await get('/api/account/export')).status, 401);
  assert.equal((await del('/api/account', {})).status, 401);
});

test('email unconfigured: forgot and newsletter fail closed 503, nothing written', async () => {
  const user = await registerUser();
  const known = await post('/api/auth/forgot-password', { email: user.email });
  const unknown = await post('/api/auth/forgot-password', { email: 'ghost@example.com' });
  assert.equal(known.status, 503);
  assert.equal(unknown.status, 503);
  assert.equal(known.data.error, unknown.data.error, 'same response, no enumeration');
  assert.equal(known.data.emailConfigured, false);

  const news = await post('/api/newsletter', { email: 'pending@example.com' });
  assert.equal(news.status, 503);
  assert.equal(news.data.emailConfigured, false);
  assert.equal(
    db.prepare('SELECT count(*) AS c FROM newsletter WHERE email = ?').get('pending@example.com').c,
    0,
    'no pending row without a way to confirm'
  );
});

test('forgot-password is generic, reset revokes sessions and is single-use', async () => {
  setEmailSenderForTests(async (mail) => { sentEmails.push(mail); });
  const user = await registerUser();

  const known = await post('/api/auth/forgot-password', { email: user.email });
  const unknown = await post('/api/auth/forgot-password', { email: 'ghost2@example.com' });
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.equal(known.data.message, unknown.data.message);
  assert.equal(emailsTo('ghost2@example.com', 'Réinitialisation').length, 0);

  const mails = emailsTo(user.email, 'Réinitialisation');
  assert.equal(mails.length, 1);
  const match = mails[0].text.match(/reset=([a-f0-9]{64})/);
  assert.ok(match, 'reset link carries token');
  const resetToken = match[1];
  const row = db.prepare('SELECT password_reset_token_hash FROM users WHERE email = ?').get(user.email);
  assert.ok(row.password_reset_token_hash);
  assert.notEqual(row.password_reset_token_hash, resetToken, 'only the hash is stored');

  assert.equal((await post('/api/auth/reset-password', {
    token: 'f'.repeat(64), newPassword: 'brand-new-password-1'
  })).status, 400);

  const newPassword = 'brand-new-password-1';
  const reset = await post('/api/auth/reset-password', { token: resetToken, newPassword });
  assert.equal(reset.status, 200, reset.text);

  // All prior sessions revoked, old password dead, new password works.
  assert.equal((await get('/api/auth/me', user.token)).status, 401);
  assert.equal((await post('/api/auth/login', { email: user.email, password: user.password })).status, 401);
  assert.equal((await post('/api/auth/login', { email: user.email, password: newPassword })).status, 200);

  // Single-use.
  assert.equal((await post('/api/auth/reset-password', {
    token: resetToken, newPassword: 'another-password-2'
  })).status, 400);
});

test('address book CRUD with ownership, default flip and cap', async () => {
  const a = await registerUser();
  const b = await registerUser();
  const addr = {
    label: 'Maison', fullName: 'Feat User', address: '1 rue Test',
    postalCode: '75001', city: 'Paris', countryCode: 'fr', phone: '+33600000000'
  };
  const created = await post('/api/account/addresses', addr, a.token);
  assert.equal(created.status, 201, created.text);
  assert.equal(created.data.address.isDefault, true, 'first address becomes default');
  assert.equal(created.data.address.countryCode, 'FR');
  const firstId = created.data.address.id;

  const second = await post('/api/account/addresses',
    { ...addr, label: 'Bureau', city: 'Lyon', isDefault: true }, a.token);
  assert.equal(second.status, 201);
  const list = await get('/api/account/addresses', a.token);
  assert.equal(list.data.addresses.length, 2);
  assert.equal(list.data.addresses[0].label, 'Bureau', 'default first');
  assert.equal(list.data.addresses.filter((x) => x.isDefault).length, 1);

  // Ownership: B cannot see, edit or delete A's address.
  assert.equal((await get('/api/account/addresses', b.token)).data.addresses.length, 0);
  assert.equal((await put(`/api/account/addresses/${firstId}`, { city: 'Nice' }, b.token)).status, 404);
  assert.equal((await del(`/api/account/addresses/${firstId}`, undefined, b.token)).status, 404);

  // Validation.
  assert.equal((await post('/api/account/addresses', { ...addr, city: 123 }, a.token)).status, 400);
  assert.equal((await post('/api/account/addresses', { ...addr, countryCode: 'FRA' }, a.token)).status, 400);
  assert.equal((await post('/api/account/addresses', { label: 'x' }, a.token)).status, 400);

  const updated = await put(`/api/account/addresses/${firstId}`, { city: 'Nantes' }, a.token);
  assert.equal(updated.status, 200);
  assert.equal(updated.data.address.city, 'Nantes');

  // Cap at 10.
  for (let i = list.data.addresses.length; i < 10; i++) {
    assert.equal((await post('/api/account/addresses', { ...addr, label: `A${i}` }, a.token)).status, 201);
  }
  assert.equal((await post('/api/account/addresses', addr, a.token)).status, 409);

  // Deleting the default promotes another address.
  const defaultId = (await get('/api/account/addresses', a.token)).data.addresses[0].id;
  const afterDelete = await del(`/api/account/addresses/${defaultId}`, undefined, a.token);
  assert.equal(afterDelete.status, 200);
  assert.equal(afterDelete.data.addresses.filter((x) => x.isDefault).length, 1);
});

test('consent preferences round-trip and validate booleans', async () => {
  const user = await registerUser();
  const initial = await get('/api/account/consent', user.token);
  assert.deepEqual(
    { m: initial.data.consent.marketingEmail, a: initial.data.consent.analytics },
    { m: false, a: false }
  );
  const updated = await put('/api/account/consent', { marketingEmail: true }, user.token);
  assert.equal(updated.data.consent.marketingEmail, true);
  assert.equal(updated.data.consent.analytics, false, 'partial update keeps the other flag');
  assert.equal((await put('/api/account/consent', { analytics: 'yes' }, user.token)).status, 400);
  assert.equal((await put('/api/account/consent', {}, user.token)).status, 400);
});

test('wishlist and compare persist, validate products and caps', async () => {
  const user = await registerUser();
  const ids = db.prepare('SELECT id FROM products ORDER BY rowid LIMIT 6').all().map((r) => r.id);
  assert.ok(ids.length >= 5, 'catalogue seeded');

  const putWish = await put('/api/account/wishlist', { productIds: [ids[0], ids[1], ids[0]] }, user.token);
  assert.equal(putWish.status, 200, putWish.text);
  assert.deepEqual(putWish.data.productIds, [ids[0], ids[1]], 'deduped');
  assert.deepEqual((await get('/api/account/wishlist', user.token)).data.productIds, [ids[0], ids[1]]);

  assert.equal((await put('/api/account/wishlist', { productIds: ['no-such-product'] }, user.token)).status, 400);
  assert.equal((await put('/api/account/wishlist', { productIds: [42] }, user.token)).status, 400);
  assert.equal((await put('/api/account/wishlist', { productIds: 'x' }, user.token)).status, 400);

  assert.equal((await put('/api/account/compare', { productIds: ids.slice(0, 4) }, user.token)).status, 200);
  assert.equal((await put('/api/account/compare', { productIds: ids.slice(0, 5) }, user.token)).status, 400, 'compare cap 4');
  assert.deepEqual((await get('/api/account/compare', user.token)).data.productIds, ids.slice(0, 4));
});

test('sessions list exposes hashed ids only, revoke works', async () => {
  const user = await registerUser();
  const second = await post('/api/auth/login', { email: user.email, password: user.password });
  assert.equal(second.status, 200);
  const secondToken = second.data.token;

  const list = await get('/api/account/sessions', user.token);
  assert.equal(list.status, 200);
  assert.ok(list.data.sessions.length >= 2);
  for (const s of list.data.sessions) assert.match(s.id, /^[a-f0-9]{16}$/);
  assert.ok(!list.text.includes(user.token) && !list.text.includes(secondToken), 'no raw tokens');
  const current = list.data.sessions.filter((s) => s.isCurrent);
  assert.equal(current.length, 1);
  const other = list.data.sessions.find((s) => !s.isCurrent);

  assert.equal((await del('/api/account/sessions/not-hex', undefined, user.token)).status, 400);
  assert.equal((await del(`/api/account/sessions/${'0'.repeat(16)}`, undefined, user.token)).status, 404);

  const revoked = await del(`/api/account/sessions/${other.id}`, undefined, user.token);
  assert.equal(revoked.status, 200);
  assert.equal(revoked.data.revokedCurrent, false);
  assert.equal((await get('/api/auth/me', secondToken)).status, 401, 'revoked session is dead');
  assert.equal((await get('/api/auth/me', user.token)).status, 200, 'current session survives');
});

test('GDPR export contains own data and no secrets', async () => {
  const user = await registerUser();
  const product = db.prepare('SELECT id, name FROM products ORDER BY rowid LIMIT 1').get();
  const orderNumber = `EXP-${Date.now()}`;
  db.prepare(`
    INSERT INTO orders (
      order_number, customer_email, customer_first_name, customer_last_name,
      shipping_address, postal_code, city, country_code, subtotal,
      discount_amount, shipping_fee, total_amount, carrier,
      estimated_delivery, status, tracking_steps_json, created_at,
      payment_status, user_id
    ) VALUES (?, ?, 'Feat', 'User', '1 rue Test', '75001', 'Paris', 'FR',
      100, 0, 0, 100, 'TestCarrier', '2027-01-01', 'en_preparation', '[]',
      datetime('now'), 'paid', ?)
  `).run(orderNumber, user.email, user.user.id);
  db.prepare(`
    INSERT INTO order_items (order_number, product_id, product_name, unit_price, quantity)
    VALUES (?, ?, ?, 100, 1)
  `).run(orderNumber, product.id, product.name);
  db.prepare(`
    INSERT INTO product_reviews (product_id, author_name, author_email, rating, comment, created_at)
    VALUES (?, 'Feat User', ?, 5, 'Très bien', datetime('now'))
  `).run(product.id, user.email);
  db.prepare(
    "INSERT INTO newsletter (email, promo_code, created_at) VALUES (?, NULL, datetime('now'))"
  ).run(user.email);
  await post('/api/account/addresses', {
    fullName: 'Feat User', address: '1 rue Test', postalCode: '75001', city: 'Paris'
  }, user.token);
  await put('/api/account/wishlist', { productIds: [product.id] }, user.token);

  const res = await get('/api/account/export', user.token);
  assert.equal(res.status, 200, res.text);
  assert.match(res.headers.get('content-disposition') || '', /attachment/);
  assert.equal(res.data.profile.email, user.email);
  assert.equal(res.data.orders.length, 1);
  assert.equal(res.data.orders[0].orderNumber, orderNumber);
  assert.equal(res.data.orders[0].items.length, 1);
  assert.equal(res.data.reviews.length, 1);
  assert.equal(res.data.addresses.length, 1);
  assert.deepEqual(res.data.wishlist, [product.id]);
  assert.equal(res.data.newsletter.status, 'confirmed', 'legacy row defaults to confirmed');
  assert.ok(res.data.loyalty && res.data.loyalty.referralCode);
  for (const secret of ['password_hash', 'passwordHash', 'salt', 'token_hash', 'confirm_token', user.token]) {
    assert.ok(!res.text.includes(secret), `export must not contain ${secret}`);
  }
});

test('newsletter double opt-in: pending, confirm mints promo, unsubscribe, resubscribe', async () => {
  const email = `news.${Date.now()}@example.com`;
  const first = await post('/api/newsletter', { email, source: 'footer' });
  assert.equal(first.status, 201, first.text);
  assert.equal(first.data.status, 'pending');
  assert.equal(first.data.promoCode, null, 'no promo before confirmation');
  const row = db.prepare('SELECT * FROM newsletter WHERE email = ?').get(email);
  assert.equal(row.status, 'pending');
  assert.equal(row.consent_source, 'footer');
  assert.ok(row.consent_at && row.confirm_token_hash);
  assert.equal(
    db.prepare("SELECT count(*) AS c FROM promo_codes WHERE owner_email = ? AND source = 'newsletter'")
      .get(email).c,
    0,
    'no promo row before confirmation'
  );

  const tokenOf = (mail) => mail.text.match(/confirm\?token=([a-f0-9]{64})/)[1];
  const firstToken = tokenOf(emailsTo(email, 'Confirmez')[0]);

  // Repeat signup while pending resends with a fresh token.
  const resent = await post('/api/newsletter', { email });
  assert.equal(resent.status, 200);
  assert.equal(resent.data.status, 'pending');
  const secondToken = tokenOf(emailsTo(email, 'Confirmez')[1]);
  assert.notEqual(firstToken, secondToken);
  assert.equal((await get(`/api/newsletter/confirm?token=${firstToken}`)).status, 400, 'old token dead');

  const confirmed = await get(`/api/newsletter/confirm?token=${secondToken}`);
  assert.equal(confirmed.status, 200, confirmed.text);
  assert.equal(confirmed.data.status, 'confirmed');
  assert.match(confirmed.data.promoCode, /^BIENVENUE-/);
  const promo = db.prepare('SELECT * FROM promo_codes WHERE code = ?').get(confirmed.data.promoCode);
  assert.equal(promo.owner_email, email);
  assert.equal(promo.max_uses, 1);
  assert.equal(promo.discount_percent, 10);

  const welcome = emailsTo(email, 'Bienvenue');
  assert.equal(welcome.length, 1);
  assert.ok(welcome[0].text.includes(confirmed.data.promoCode));
  const unsubToken = welcome[0].text.match(/unsubscribe\?token=([a-f0-9]{64})/)[1];

  // Confirm again: idempotent, same code, no second promo.
  const again = await get(`/api/newsletter/confirm?token=${secondToken}`);
  assert.equal(again.status, 200);
  assert.equal(again.data.alreadyConfirmed, true);
  assert.equal(again.data.promoCode, confirmed.data.promoCode);

  const unsub = await get(`/api/newsletter/unsubscribe?token=${unsubToken}`);
  assert.equal(unsub.status, 200);
  assert.equal(unsub.data.status, 'unsubscribed');
  assert.equal((await get(`/api/newsletter/unsubscribe?token=${unsubToken}`)).data.alreadyUnsubscribed, true);
  assert.equal((await get(`/api/newsletter/confirm?token=${secondToken}`)).status, 400);

  // Resubscribe goes through double opt-in again and reuses the unused code.
  const rejoin = await post('/api/newsletter', { email });
  assert.equal(rejoin.data.status, 'pending');
  const thirdToken = tokenOf(emailsTo(email, 'Confirmez')[2]);
  const reconfirmed = await post('/api/newsletter/confirm', { token: thirdToken });
  assert.equal(reconfirmed.status, 200);
  assert.equal(reconfirmed.data.promoCode, confirmed.data.promoCode, 'unused code reused, not duplicated');
});

test('delete account: password confirm, anonymizes orders, admin protected', async () => {
  const adminLogin = await post('/api/auth/login', {
    email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD
  });
  assert.equal(adminLogin.status, 200, adminLogin.text);
  assert.equal(
    (await del('/api/account', { password: process.env.ADMIN_PASSWORD }, adminLogin.data.token)).status,
    403,
    'admin cannot self-delete'
  );

  const user = await registerUser();
  const orderNumber = `DEL-${Date.now()}`;
  db.prepare(`
    INSERT INTO orders (
      order_number, customer_email, customer_first_name, customer_last_name,
      shipping_address, postal_code, city, country_code, subtotal,
      discount_amount, shipping_fee, total_amount, carrier,
      estimated_delivery, status, tracking_steps_json, created_at,
      payment_status, user_id
    ) VALUES (?, ?, 'Feat', 'User', '1 rue Test', '75001', 'Paris', 'FR',
      50, 0, 5, 55, 'TestCarrier', '2027-01-01', 'livree', '[]',
      datetime('now'), 'paid', ?)
  `).run(orderNumber, user.email, user.user.id);
  await post('/api/account/addresses', {
    fullName: 'Feat User', address: '1 rue Test', postalCode: '75001', city: 'Paris'
  }, user.token);

  assert.equal((await del('/api/account', {}, user.token)).status, 400, 'password required');
  assert.equal((await del('/api/account', { password: 'wrong-password' }, user.token)).status, 401);
  assert.equal((await del('/api/account', { password: 123 }, user.token)).status, 400);

  const deleted = await del('/api/account', { password: user.password }, user.token);
  assert.equal(deleted.status, 200, deleted.text);
  assert.equal(db.prepare('SELECT count(*) AS c FROM users WHERE id = ?').get(user.user.id).c, 0);
  assert.equal(db.prepare('SELECT count(*) AS c FROM sessions WHERE user_id = ?').get(user.user.id).c, 0);
  assert.equal(db.prepare('SELECT count(*) AS c FROM user_addresses WHERE user_id = ?').get(user.user.id).c, 0);
  const order = db.prepare('SELECT * FROM orders WHERE order_number = ?').get(orderNumber);
  assert.ok(order, 'financial record kept');
  assert.equal(order.total_amount, 55);
  assert.equal(order.customer_email, `deleted-${user.user.id}@anonymized.invalid`);
  assert.equal(order.shipping_address, '');
  assert.equal(order.user_id, null);
  assert.equal((await post('/api/auth/login', { email: user.email, password: user.password })).status, 401);
  assert.equal((await get('/api/auth/me', user.token)).status, 401);
});

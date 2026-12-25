// Frontend API client. Auth is server-only via the httpOnly `eshop_session`
// cookie: every request sends credentials:'include' and no token is ever
// stored client-side. Failures are propagated honestly — there are no
// local fake-success fallbacks (no invented reviews, promo codes, labels…).

import { PRODUCTS } from '../data/products';

const API_BASE = '/api';

async function parseJson(res) {
  return res.json().catch(() => ({}));
}

function apiError(data, status) {
  const err = new Error(data?.error || data?.message || `HTTP ${status}`);
  err.status = status;
  err.data = data;
  return err;
}

/** Core request helper: cookie credentials on every call. Throws on !ok. */
async function request(path, { method = 'GET', body, headers: extraHeaders } = {}) {
  const res = await fetch(`${API_BASE}${path}`, {
    method,
    credentials: 'include',
    headers: { ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(extraHeaders || {}) },
    body: body !== undefined ? JSON.stringify(body) : undefined
  });
  const data = await parseJson(res);
  if (!res.ok) throw apiError(data, res.status);
  return data;
}

/** Like request(), but returns {success:false,error,status} instead of throwing. */
async function requestResult(path, options) {
  try {
    return await request(path, options);
  } catch (err) {
    return { success: false, error: err.message, status: err.status || 0, ...(err.data || {}) };
  }
}

/**
 * Static-catalogue products carry no trustworthy rating/review/stock data:
 * zero the social-proof fields so the UI shows "no reviews yet" and generic
 * availability until the API supplies real aggregates.
 */
export function sanitizeStaticProduct(p) {
  if (!p) return p;
  return { ...p, rating: 0, reviewCount: 0, reviewsCount: 0, stock: null };
}

export async function apiFetchProducts(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.category && params.category !== 'all') query.set('category', params.category);
    if (params.subcategory) query.set('subcategory', params.subcategory);
    if (params.q) query.set('q', params.q);
    if (params.minPrice) query.set('minPrice', params.minPrice);
    if (params.maxPrice) query.set('maxPrice', params.maxPrice);
    if (params.sort) query.set('sort', params.sort);
    if (params.limit) query.set('limit', params.limit);
    const data = await request(`/products?${query.toString()}`);
    return data.products || PRODUCTS.map(sanitizeStaticProduct);
  } catch (err) {
    console.warn('[API] Products unavailable, showing static catalogue:', err.message);
    return PRODUCTS.map(sanitizeStaticProduct);
  }
}

export async function apiFetchProductById(id) {
  try {
    const data = await request(`/products/${encodeURIComponent(id)}`);
    return data.product;
  } catch (err) {
    console.warn('[API] Product unavailable, static lookup:', err.message);
    const found = PRODUCTS.find((p) => p.id === id);
    return found ? sanitizeStaticProduct(found) : null;
  }
}

const EMPTY_REVIEW_STATS = {
  averageRating: null,
  totalReviews: 0,
  distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
  recommendationRate: null
};

export async function apiFetchProductReviews(productId) {
  try {
    return await request(`/products/${encodeURIComponent(productId)}/reviews`);
  } catch (err) {
    console.warn('[API] Reviews unavailable:', err.message);
    return { success: false, reviews: [], stats: { ...EMPTY_REVIEW_STATS }, error: err.message };
  }
}

export async function apiSubmitProductReview(productId, reviewData) {
  return requestResult(`/products/${encodeURIComponent(productId)}/reviews`, {
    method: 'POST',
    body: reviewData
  });
}

export async function apiVoteReviewHelpful(reviewId) {
  return requestResult(`/reviews/${encodeURIComponent(reviewId)}/helpful`, { method: 'POST', body: {} });
}

export async function apiCreateOrder(orderPayload) {
  // Creates a PENDING unpaid order; payment must still be completed via Stripe.
  return requestResult('/orders', { method: 'POST', body: orderPayload });
}

export async function apiResendOrderEmail(orderNumber) {
  return requestResult(`/orders/${encodeURIComponent(orderNumber)}/resend-confirmation`, {
    method: 'POST',
    body: {}
  });
}

export function apiGetInvoicePdfUrl(orderNumber) {
  return `${API_BASE}/orders/${encodeURIComponent(orderNumber)}/invoice.pdf`;
}

export async function apiDownloadInvoicePdf(orderNumber, customerEmail = '', accessToken = '') {
  // Email/token travel in headers, never in the URL (logs/history).
  const headers = {};
  if (customerEmail) headers['x-order-email'] = customerEmail;
  if (accessToken) headers['x-order-access-token'] = accessToken;
  try {
    const res = await fetch(apiGetInvoicePdfUrl(orderNumber), { credentials: 'include', headers });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const blob = await res.blob();
    const blobUrl = window.URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `facture-FAC-${orderNumber}.pdf`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(blobUrl);
    return true;
  } catch (err) {
    console.warn('[API] Invoice PDF download failed:', err.message);
    return false;
  }
}

/** Stripe hosted Checkout. Payload should carry an idempotencyKey. */
export async function apiCreateCheckoutSession(payload) {
  return requestResult('/payment/create-checkout-session', { method: 'POST', body: payload });
}

export async function apiVerifyCheckoutSession(sessionId, orderNumber = '') {
  const query = new URLSearchParams({ sessionId });
  if (orderNumber) query.set('orderNumber', orderNumber);
  return requestResult(`/payment/verify-session?${query.toString()}`);
}

/**
 * Stripe PaymentIntent. Server prices the cart from `items`; never send an
 * amount or card number. Returns {success,clientSecret,paymentIntentId,
 * orderNumber,totalAmount} or an honest 503 when payments are unconfigured.
 */
export async function apiCreatePaymentIntent(payload) {
  const { amount, cardNumber, ...safePayload } = payload || {};
  return requestResult('/payment/create-intent', { method: 'POST', body: safePayload });
}

export async function apiFetchOrderTracking(orderNumber, { email = '', accessToken = '' } = {}) {
  try {
    const headers = {};
    if (email) headers['x-order-email'] = email;
    if (accessToken) headers['x-order-access-token'] = accessToken;
    const data = await request(`/orders/${encodeURIComponent(orderNumber)}/track`, { headers });
    return data.tracking || null;
  } catch (err) {
    console.warn('[API] Tracking unavailable:', err.message);
    return null;
  }
}

/** Server-persisted wishlist/compare for signed-in users (ownership server-side). */
export async function apiFetchSavedList(kind) {
  const data = await request(`/account/${kind}`);
  return data.items || data.productIds || [];
}
export async function apiSaveSavedList(kind, productIds) {
  return requestResult(`/account/${kind}`, { method: 'PUT', body: { productIds } });
}

/** Promo validation is server-only. Failure = honest error, no local discount. */
export async function apiValidatePromo(code, subtotal, email) {
  try {
    return await request('/promo/validate', {
      method: 'POST',
      body: { code, subtotal, ...(email ? { email } : {}) }
    });
  } catch (err) {
    return {
      valid: false,
      success: false,
      discountAmount: 0,
      isFreeShipping: false,
      code,
      status: err.status || 0,
      message: err.data?.message || err.message || 'Validation du code promo indisponible pour le moment.'
    };
  }
}

export async function apiSubscribeNewsletter(email) {
  return requestResult('/newsletter', { method: 'POST', body: { email } });
}

/** Own loyalty account (auth cookie + ownership enforced server-side). */
export async function apiFetchLoyalty(codeOrEmail) {
  try {
    const path = codeOrEmail ? `/loyalty/${encodeURIComponent(codeOrEmail)}` : '/loyalty/me';
    const data = await request(path);
    return data.account || data;
  } catch (err) {
    console.warn('[API] Loyalty unavailable:', err.message);
    return null;
  }
}

export async function apiFetchLoyaltyMe() {
  return apiFetchLoyalty(null);
}

/**
 * Claim a loyalty reward by id. Server checks auth, email verification and
 * balance, and generates the voucher code. Accepts a rewardId string or a
 * legacy payload object containing one; client-supplied code/points are dropped.
 */
export async function apiClaimLoyaltyReward(payload) {
  const rewardId = typeof payload === 'string' ? payload : payload?.rewardId || payload?.id;
  return requestResult('/loyalty/claim', { method: 'POST', body: { rewardId } });
}

// --------------------------------------------------------------------------
// Legal identity (server-configured; cached for the session)
// --------------------------------------------------------------------------

let legalCache = null;
let legalPromise = null;

export async function apiGetLegal() {
  if (legalCache) return legalCache;
  if (!legalPromise) {
    legalPromise = request('/legal')
      .then((data) => {
        legalCache = data;
        return data;
      })
      .catch((err) => {
        console.warn('[API] Legal info unavailable:', err.message);
        return { configured: false, returns: { configured: false } };
      })
      .finally(() => {
        legalPromise = null;
      });
  }
  return legalPromise;
}

// --------------------------------------------------------------------------
// Authentication & user profile (httpOnly cookie session; no stored token)
// --------------------------------------------------------------------------

function cacheUserProfile(user) {
  try {
    if (user) localStorage.setItem('eshop_user', JSON.stringify(user));
    else localStorage.removeItem('eshop_user');
  } catch {}
}

export async function apiLogin(email, password) {
  const data = await requestResult('/auth/login', { method: 'POST', body: { email, password } });
  if (data.success && data.user) cacheUserProfile(data.user);
  return data;
}

export async function apiRegister(userData) {
  const data = await requestResult('/auth/register', { method: 'POST', body: userData });
  if (data.success && data.user) cacheUserProfile(data.user);
  return data;
}

/** Session restore: the cookie is the only authority. Null clears any cache. */
export async function apiGetMe() {
  try {
    const data = await request('/auth/me');
    if (data.success && data.user) {
      cacheUserProfile(data.user);
      return data.user;
    }
    cacheUserProfile(null);
    return null;
  } catch {
    cacheUserProfile(null);
    return null;
  }
}

export async function apiLogout() {
  try {
    await request('/auth/logout', { method: 'POST', body: {} });
  } catch (err) {
    console.warn('[API] Logout failed:', err.message);
  } finally {
    cacheUserProfile(null);
  }
  return { success: true };
}

export async function apiResendVerification() {
  return requestResult('/auth/resend-verification', { method: 'POST', body: {} });
}

// Phone OTP login (KYA SMS server-side; honest 503 when unconfigured)
export async function apiPhoneOtpConfig() {
  try {
    const data = await request('/auth/phone/config');
    return { smsConfigured: Boolean(data.smsConfigured) };
  } catch {
    return { smsConfigured: false };
  }
}

export async function apiRequestPhoneOtp(phone, lang) {
  return requestResult('/auth/phone/request-otp', { method: 'POST', body: { phone, lang } });
}

export async function apiVerifyPhoneOtp(phone, code) {
  const data = await requestResult('/auth/phone/verify-otp', { method: 'POST', body: { phone, code } });
  if (data.success && data.user) cacheUserProfile(data.user);
  return data;
}

export async function apiGetUserOrders() {
  try {
    const data = await request('/auth/orders');
    return data.success ? data.orders || [] : [];
  } catch {
    return [];
  }
}

export async function apiUpdateProfile(profileData) {
  const data = await requestResult('/auth/profile', { method: 'PUT', body: profileData });
  if (data.success && data.user) cacheUserProfile(data.user);
  return data;
}

export async function apiChangePassword({ currentPassword, newPassword }) {
  return requestResult('/auth/password', {
    method: 'PUT',
    body: { currentPassword, newPassword }
  });
}

// --------------------------------------------------------------------------
// Admin back-office (cookie session + server-side role checks)
// --------------------------------------------------------------------------

export async function apiGetAdminStats() {
  try {
    const data = await request('/admin/stats');
    return data.stats;
  } catch {
    return null;
  }
}

export async function apiGetAdminOrders(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.status && params.status !== 'all') query.set('status', params.status);
    if (params.q) query.set('q', params.q);
    if (params.limit) query.set('limit', params.limit);
    const data = await request(`/admin/orders?${query.toString()}`);
    return data.orders || [];
  } catch {
    return [];
  }
}

export async function apiUpdateOrderStatus(orderNumber, payload) {
  return requestResult(`/admin/orders/${encodeURIComponent(orderNumber)}/status`, {
    method: 'PATCH',
    body: payload
  });
}

export async function apiGetAdminProducts(params = {}) {
  try {
    const query = new URLSearchParams();
    if (params.category && params.category !== 'all') query.set('category', params.category);
    if (params.q) query.set('q', params.q);
    if (params.stockFilter) query.set('stockFilter', params.stockFilter);
    const data = await request(`/admin/products?${query.toString()}`);
    return data.products || [];
  } catch {
    return [];
  }
}

export async function apiUpdateProductStock(productId, payload) {
  return requestResult(`/admin/products/${encodeURIComponent(productId)}/stock`, {
    method: 'PATCH',
    body: payload
  });
}

export async function apiGetAdminSubscribers() {
  try {
    const data = await request('/admin/subscribers');
    return data.subscribers || [];
  } catch {
    return [];
  }
}

export function exportToCsv(filename, rows, headers) {
  if (!rows || !rows.length) return;
  const separator = ';';
  const csvContent = [
    headers.map((h) => `"${h.label}"`).join(separator),
    ...rows.map((row) =>
      headers
        .map((h) => {
          const val = typeof h.key === 'function' ? h.key(row) : row[h.key];
          return `"${String(val ?? '').replace(/"/g, '""')}"`;
        })
        .join(separator)
    )
  ].join('\r\n');

  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

// --------------------------------------------------------------------------
// Returns (server decides warehouse/label; nothing is invented locally)
// --------------------------------------------------------------------------

export async function apiCreateReturnRequest(orderNumber, payload) {
  return requestResult(`/orders/${encodeURIComponent(orderNumber)}/returns`, {
    method: 'POST',
    body: payload
  });
}

export async function apiGetOrderReturns(orderNumber) {
  try {
    const data = await request(`/orders/${encodeURIComponent(orderNumber)}/returns`);
    return data.returns || [];
  } catch {
    return [];
  }
}

export async function apiGetUserReturns() {
  try {
    const data = await request('/auth/returns');
    return data.returns || [];
  } catch {
    return [];
  }
}

export async function apiGetAdminReturns(params = {}) {
  const query = new URLSearchParams();
  if (params.status && params.status !== 'all') query.set('status', params.status);
  if (params.q) query.set('q', params.q);
  try {
    const data = await request(`/admin/returns?${query.toString()}`);
    return data.returns || [];
  } catch {
    return [];
  }
}

export async function apiUpdateReturnStatus(rmaId, status) {
  return requestResult(`/admin/returns/${encodeURIComponent(rmaId)}/status`, {
    method: 'PATCH',
    body: { status }
  });
}

/**
 * Google Analytics 4 (GA4) integration, consent gated and fail closed.
 *
 * - No hardcoded measurement ID fallback: without VITE_GA_MEASUREMENT_ID at
 *   build time, analytics is fully disabled (no script, no events).
 * - The gtag.js script is only loaded after the visitor stored analytics
 *   consent (eshop_cookie_consent.analytics === true, set by CookieBanner).
 * - trackEvent() is a no-op unless both the ID and consent are present.
 */

// Empty string when unset: fail closed, never fall back to a baked-in ID.
export const GA_MEASUREMENT_ID =
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GA_MEASUREMENT_ID) || '';

const CONSENT_STORAGE_KEY = 'eshop_cookie_consent';
let gaLoaded = false;

export function hasAnalyticsConsent() {
  try {
    if (typeof window === 'undefined') return false;
    const saved = window.localStorage.getItem(CONSENT_STORAGE_KEY);
    if (!saved) return false;
    const parsed = JSON.parse(saved);
    return Boolean(parsed && typeof parsed === 'object' && parsed.analytics === true);
  } catch {
    return false;
  }
}

export function isAnalyticsEnabled() {
  return Boolean(GA_MEASUREMENT_ID) && hasAnalyticsConsent();
}

/**
 * Load gtag.js once, only when an ID is configured and consent is stored.
 * Safe to call repeatedly and on every route change; returns whether GA is on.
 * Coordinator note: CookieBanner should call initAnalytics() right after
 * saveConsent() so consent granted mid-session starts GA immediately instead
 * of on the next tracked event.
 */
export function initAnalytics() {
  if (typeof window === 'undefined' || typeof document === 'undefined') return false;
  if (!isAnalyticsEnabled()) return false;
  if (gaLoaded) return true;
  gaLoaded = true;

  window.dataLayer = window.dataLayer || [];
  if (typeof window.gtag !== 'function') {
    window.gtag = function gtag() {
      window.dataLayer.push(arguments);
    };
  }
  // Consent Mode v2: default denied, then grant analytics only (the stored
  // consent we just checked). Ad storage stays denied unless marketing
  // consent exists, which this module does not grant on its own.
  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied'
  });
  let marketing = false;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CONSENT_STORAGE_KEY) || '{}');
    marketing = parsed.marketing === true;
  } catch {}
  window.gtag('consent', 'update', {
    analytics_storage: 'granted',
    ad_storage: marketing ? 'granted' : 'denied',
    ad_user_data: marketing ? 'granted' : 'denied',
    ad_personalization: marketing ? 'granted' : 'denied'
  });
  window.gtag('js', new Date());
  window.gtag('config', GA_MEASUREMENT_ID, { anonymize_ip: true });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(GA_MEASUREMENT_ID)}`;
  document.head.appendChild(script);
  return true;
}

/**
 * Dispatch generic GA4 event safely. No-op without ID + consent.
 */
export function trackEvent(action, params = {}) {
  try {
    if (typeof window === 'undefined') return;
    if (!initAnalytics()) return;
    if (typeof window.gtag === 'function') {
      window.gtag('event', action, params);
    }
  } catch (err) {
    console.debug('[Analytics trackEvent error]:', err);
  }
}

/**
 * Track SPA Page Views
 */
export function trackPageView(pagePath, pageTitle) {
  if (typeof window === 'undefined') return;
  trackEvent('page_view', {
    page_path: pagePath || window.location.pathname,
    page_title: pageTitle || document.title,
    send_to: GA_MEASUREMENT_ID
  });
}

/**
 * Track Product Details View (view_item)
 */
export function trackViewItem(product) {
  if (!product) return;
  trackEvent('view_item', {
    currency: 'EUR',
    value: Number(product.price) || 0,
    items: [
      {
        item_id: String(product.id || product.slug || ''),
        item_name: product.name || '',
        item_category: product.category || 'Gadgets',
        price: Number(product.price) || 0,
        quantity: 1
      }
    ]
  });
}

/**
 * Track Add to Cart (add_to_cart)
 */
export function trackAddToCart(product, quantity = 1, variant = null) {
  if (!product) return;
  trackEvent('add_to_cart', {
    currency: 'EUR',
    value: (Number(product.price) || 0) * (Number(quantity) || 1),
    items: [
      {
        item_id: String(product.id || product.slug || ''),
        item_name: product.name || '',
        item_category: product.category || 'Gadgets',
        item_variant: variant?.size || variant?.color || undefined,
        price: Number(product.price) || 0,
        quantity: Number(quantity) || 1
      }
    ]
  });
}

/**
 * Track Remove from Cart (remove_from_cart)
 */
export function trackRemoveFromCart(product, quantity = 1) {
  if (!product) return;
  trackEvent('remove_from_cart', {
    currency: 'EUR',
    value: (Number(product.price) || 0) * (Number(quantity) || 1),
    items: [
      {
        item_id: String(product.id || product.slug || ''),
        item_name: product.name || '',
        item_category: product.category || 'Gadgets',
        price: Number(product.price) || 0,
        quantity: Number(quantity) || 1
      }
    ]
  });
}

/**
 * Track Begin Checkout (begin_checkout)
 */
export function trackBeginCheckout(items = [], totalValue = 0) {
  trackEvent('begin_checkout', {
    currency: 'EUR',
    value: Number(totalValue) || 0,
    items: items.map((item) => ({
      item_id: String(item.id || item.slug || ''),
      item_name: item.name || '',
      item_category: item.category || 'Gadgets',
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 1
    }))
  });
}

/**
 * Track Purchase (purchase)
 */
export function trackPurchase(order) {
  if (!order || !order.orderNumber) return;
  trackEvent('purchase', {
    transaction_id: String(order.orderNumber),
    value: Number(order.totalAmount) || 0,
    currency: order.currency || 'EUR',
    tax: Number(order.taxAmount) || 0,
    shipping: Number(order.shippingFee) || 0,
    coupon: order.discountCode || undefined,
    items: (order.items || []).map((item) => ({
      item_id: String(item.id || item.slug || ''),
      item_name: item.name || '',
      price: Number(item.price) || 0,
      quantity: Number(item.quantity) || 1
    }))
  });
}

/**
 * Google Analytics 4 (GA4) Integration & E-Commerce Event Service
 * Compliant with Google Tag Manager / gtag.js and Google Consent Mode v2
 */

export const GA_MEASUREMENT_ID = (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_GA_MEASUREMENT_ID) || 'G-GN043LN7C5';

/**
 * Dispatch generic GA4 event safely
 */
export function trackEvent(action, params = {}) {
  try {
    if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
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

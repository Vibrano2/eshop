/**
 * Centralized Product Catalog Utilities & Synchronized Derived Views
 * Ensures single source of truth across homepage and catalogue views.
 */

/**
 * Checks whether a product record is valid, active, and published.
 * Filters out archived, draft, unpublished, and malformed products.
 */
export function isEligibleProduct(product) {
  if (!product || typeof product !== 'object') return false;
  if (!product.id || typeof product.id !== 'string') return false;
  if (!product.name || typeof product.name !== 'string') return false;
  if (product.isArchived === true) return false;
  if (product.status && ['inactive', 'unpublished', 'draft', 'archived'].includes(String(product.status).toLowerCase())) {
    return false;
  }
  if (typeof product.price !== 'number' || product.price <= 0 || isNaN(product.price)) {
    return false;
  }
  return true;
}

/**
 * Extracts a normalized numeric timestamp for chronological sorting.
 * Respects createdAt and dateAdded fields. If neither is specified (e.g. newly pushed product),
 * assigns a runtime timestamp to prioritize newest additions.
 */
export function getProductTimestamp(product, catalogIndex = 0) {
  if (product) {
    if (product.createdAt) {
      const t = new Date(product.createdAt).getTime();
      if (!isNaN(t)) return t;
    }
    if (product.dateAdded) {
      const t = new Date(product.dateAdded).getTime();
      if (!isNaN(t)) return t;
    }
  }
  // When products have no explicit date, fallback to runtime timestamp + index
  return Date.now() + catalogIndex;
}

/**
 * Comparator to sort products strictly by addition date, newest first.
 * The `isNew` flag is strictly used for the badge display, not for sorting order.
 */
export function compareProductsByNewest(a, b, aIdx = 0, bIdx = 0) {
  const timeA = getProductTimestamp(a, aIdx);
  const timeB = getProductTimestamp(b, bIdx);
  if (timeB !== timeA) {
    return timeB - timeA;
  }
  return bIdx - aIdx;
}

/**
 * Derives the N newest arrivals for the homepage.
 * Automatically synchronizes with shared catalog changes.
 */
export function getDealOfTheWeek(products, excludeIds = []) {
  if (!Array.isArray(products)) return null;
  const excluded = new Set(excludeIds);
  const eligible = products.filter((p) => isEligibleProduct(p) && !excluded.has(p.id));
  const explicit = eligible.find((p) => p.isDealOfTheWeek === true && p.compareAtPrice && p.compareAtPrice > p.price);
  if (explicit) return explicit;
  return (
    eligible.find((p) => p.compareAtPrice && p.compareAtPrice > p.price) ||
    eligible[0] ||
    null
  );
}

export function getNewArrivals(products, limit = 4, excludeIds = []) {
  if (!Array.isArray(products)) return [];
  const excluded = new Set(excludeIds);
  const eligible = products.filter((p) => isEligibleProduct(p) && !excluded.has(p.id));
  const explicitNew = eligible.filter((p) => p.isNewArrival === true || p.isNew === true);
  if (explicitNew.length >= limit) {
    return explicitNew.slice(0, limit);
  }
  const seen = new Set(explicitNew.map((p) => p.id));
  const rest = [...eligible]
    .filter((p) => !seen.has(p.id))
    .sort((a, b) => compareProductsByNewest(a, b, products.indexOf(a), products.indexOf(b)));
  return [...explicitNew, ...rest].slice(0, limit);
}

/**
 * Derives featured products for the homepage.
 * Prioritizes products with isFeatured: true, then curated/bestseller flag fallbacks.
 */
export function getFeaturedProducts(products, limit = 8) {
  if (!Array.isArray(products)) return [];
  const eligible = products.filter(isEligibleProduct);
  const explicitlyFeatured = eligible.filter((p) => p.isFeatured === true);
  if (explicitlyFeatured.length >= limit) {
    return explicitlyFeatured.slice(0, limit);
  }
  const remaining = eligible.filter((p) => p.isFeatured !== true && (p.isCurated || p.isBestSeller));
  return [...explicitlyFeatured, ...remaining].slice(0, limit);
}

/**
 * Derives genuinely viewed products based on saved IDs.
 * Preserves reverse-chronological view order and eliminates hardcoded fallbacks.
 */
export function getRecentlyViewed(products, recentlyViewedIds = [], limit = 8) {
  if (!Array.isArray(products) || !Array.isArray(recentlyViewedIds) || recentlyViewedIds.length === 0) {
    return [];
  }
  const map = new Map(products.map((p) => [p.id, p]));
  const seen = new Set();
  const list = [];
  for (const id of recentlyViewedIds) {
    if (seen.has(id)) continue;
    seen.add(id);
    const prod = map.get(id);
    if (prod && isEligibleProduct(prod)) {
      list.push(prod);
      if (list.length >= limit) break;
    }
  }
  return list;
}

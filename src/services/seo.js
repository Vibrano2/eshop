/**
 * SEO & Schema.org JSON-LD Service for eshopstore.shop
 * Manages dynamic document title, meta tags, OpenGraph cards, Twitter cards,
 * and Google Search Rich Snippet JSON-LD.
 */

const DEFAULT_TITLE = "eshopstore.shop | Gadgets Pratiques du Quotidien | Livraison Rapide UE";
const DEFAULT_DESC = "Découvrez notre sélection de gadgets innovants et astucieux pour la maison, la voiture, les animaux et le voyage. Livraison suivie en Europe en 5 à 9 jours ouvrés.";
const DEFAULT_IMAGE = "https://eshopstore.shop/og-image.png";
const BASE_URL = "https://eshopstore.shop";

/**
 * Normalizes relative URLs into fully-qualified absolute URLs for Google Schema.org
 */
export function toAbsoluteUrl(pathOrUrl) {
  if (!pathOrUrl) return `${BASE_URL}/og-image.png`;
  if (pathOrUrl.startsWith('http://') || pathOrUrl.startsWith('https://')) {
    return pathOrUrl;
  }
  const cleanPath = pathOrUrl.startsWith('/') ? pathOrUrl : `/${pathOrUrl}`;
  return `${BASE_URL}${cleanPath}`;
}

/**
 * Update document head metadata (Title, Meta Description, OG, Twitter, Canonical)
 */
export const SUPPORTED_LANGS = ['fr', 'en', 'de', 'es'];
const OG_LOCALES = { fr: 'fr_FR', en: 'en_GB', de: 'de_DE', es: 'es_ES' };

export function updatePageSEO({
  title = DEFAULT_TITLE,
  description = DEFAULT_DESC,
  image = DEFAULT_IMAGE,
  url = BASE_URL,
  type = 'website',
  lang = null
} = {}) {
  if (typeof document === 'undefined') return;

  const absoluteImageUrl = toAbsoluteUrl(image);
  const absolutePageUrl = toAbsoluteUrl(url);

  // Title
  document.title = title;

  // Helper to set or create meta tag
  const setMeta = (attr, key, val) => {
    let el = document.querySelector(`meta[${attr}="${key}"]`);
    if (!el) {
      el = document.createElement('meta');
      el.setAttribute(attr, key);
      document.head.appendChild(el);
    }
    el.setAttribute('content', val);
  };

  // Standard Meta
  setMeta('name', 'description', description);

  // OpenGraph
  setMeta('property', 'og:title', title);
  setMeta('property', 'og:description', description);
  setMeta('property', 'og:image', absoluteImageUrl);
  setMeta('property', 'og:url', absolutePageUrl);
  setMeta('property', 'og:type', type);

  // Twitter
  setMeta('name', 'twitter:title', title);
  setMeta('name', 'twitter:description', description);
  setMeta('name', 'twitter:image', absoluteImageUrl);

  // Canonical
  let canonicalEl = document.querySelector('link[rel="canonical"]');
  if (!canonicalEl) {
    canonicalEl = document.createElement('link');
    canonicalEl.setAttribute('rel', 'canonical');
    document.head.appendChild(canonicalEl);
  }
  canonicalEl.setAttribute('href', absolutePageUrl);

  // hreflang alternates: same path with the app's ?lang= pattern, x-default
  // is the canonical path without a language parameter.
  let canonicalPath = '/';
  try {
    canonicalPath = new URL(absolutePageUrl).pathname || '/';
  } catch {}
  const basePath = canonicalPath === '/' ? '/' : canonicalPath.replace(/\/+$/, '');
  for (const code of [...SUPPORTED_LANGS, 'x-default']) {
    let altEl = document.querySelector(`link[rel="alternate"][hreflang="${code}"]`);
    if (!altEl) {
      altEl = document.createElement('link');
      altEl.setAttribute('rel', 'alternate');
      altEl.setAttribute('hreflang', code);
      document.head.appendChild(altEl);
    }
    altEl.setAttribute(
      'href',
      code === 'x-default' ? `${BASE_URL}${basePath}` : `${BASE_URL}${basePath}?lang=${code}`
    );
  }

  const activeLang = SUPPORTED_LANGS.includes(lang)
    ? lang
    : SUPPORTED_LANGS.includes(document.documentElement.lang)
      ? document.documentElement.lang
      : 'fr';
  setMeta('property', 'og:locale', OG_LOCALES[activeLang]);
}

/**
 * Inject or update Schema.org Product Rich Snippet JSON-LD
 * Complies with Google Search Product Rich Results guidelines (Pricing, Rating, Stock, Reviews)
 */
export function injectProductJsonLd(product, reviews = [], customUrl = null) {
  if (typeof document === 'undefined' || !product) return;

  const scriptId = 'schema-product-jsonld';
  let scriptEl = document.getElementById(scriptId);
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  const priceFormatted = Number(product.price || 0).toFixed(2);
  // Only real API aggregates may feed aggregateRating; static catalogue
  // ratings are zeroed, so zero/absent counts omit the block entirely.
  const reviewCount = Number(product.reviewCount || product.reviews_count || product.reviewsCount || 0);
  const ratingValue = reviewCount > 0 && Number(product.rating) > 0
    ? Number(product.rating).toFixed(1)
    : null;
  const productUrl = customUrl ? toAbsoluteUrl(customUrl) : `${BASE_URL}/${product.category || 'products'}?product=${product.id}`;

  const rawImages = [
    product.image,
    ...(Array.isArray(product.gallery) ? product.gallery : [])
  ].filter(Boolean);
  const absoluteImages = Array.from(new Set(rawImages.map(toAbsoluteUrl)));
  if (absoluteImages.length === 0) {
    absoluteImages.push(`${BASE_URL}/og-image.png`);
  }

  const schemaData = {
    "@context": "https://schema.org/",
    "@type": "Product",
    "name": product.name,
    "image": absoluteImages,
    "description": product.shortDescription || product.short_description || product.altText || product.name,
    "sku": product.sku || product.id,
    "mpn": product.sku || product.id,
    "brand": {
      "@type": "Brand",
      "name": product.brand || "EshopStore"
    },
    ...(product.category ? { "category": product.categoryLabel || product.category } : {}),
    "offers": {
      "@type": "Offer",
      "url": productUrl,
      "priceCurrency": "EUR",
      "price": priceFormatted,
      "itemCondition": "https://schema.org/NewCondition",
      ...(typeof product.stock === 'number'
        ? { "availability": product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock" }
        : {}),
      "seller": {
        "@type": "Organization",
        "name": "EshopStore"
      },
      "shippingDetails": {
        "@type": "OfferShippingDetails",
        "shippingDestination": {
          "@type": "DefinedRegion",
          "addressCountry": ["FR", "BE", "DE", "ES", "IT"]
        },
        "deliveryTime": {
          "@type": "ShippingDeliveryTime",
          "handlingTime": {
            "@type": "QuantitativeValue",
            "minValue": 0,
            "maxValue": 1,
            "unitCode": "DAY"
          },
          "transitTime": {
            "@type": "QuantitativeValue",
            "minValue": 5,
            "maxValue": 9,
            "unitCode": "DAY"
          }
        }
      },
      "hasMerchantReturnPolicy": {
        "@type": "MerchantReturnPolicy",
        "applicableCountry": "EU",
        "returnPolicyCategory": "https://schema.org/MerchantReturnFiniteReturnWindow",
        "merchantReturnDays": 14,
        "returnMethod": "https://schema.org/ReturnByMail"
      }
    },
    ...(ratingValue ? {
      "aggregateRating": {
        "@type": "AggregateRating",
        "ratingValue": ratingValue,
        "reviewCount": reviewCount,
        "bestRating": "5",
        "worstRating": "1"
      }
    } : {})
  };

  // Add individual reviews if available
  if (reviews && reviews.length > 0) {
    schemaData.review = reviews
      .filter((r) => Number(r.rating) > 0 && (r.comment || r.title))
      .slice(0, 5)
      .map((r) => ({
        "@type": "Review",
        "reviewRating": {
          "@type": "Rating",
          "ratingValue": String(r.rating),
          "bestRating": "5"
        },
        "author": {
          "@type": "Person",
          "name": r.author_name || "Client"
        },
        ...(r.created_at ? { "datePublished": r.created_at.split('T')[0] } : {}),
        "reviewBody": r.comment || r.title
      }));
  }

  scriptEl.textContent = JSON.stringify(schemaData, null, 2);
}

/**
 * Inject BreadcrumbList Schema.org JSON-LD
 */
export function injectBreadcrumbJsonLd(crumbs = []) {
  if (typeof document === 'undefined') return;
  if (!Array.isArray(crumbs) || crumbs.length === 0) {
    clearBreadcrumbJsonLd();
    return;
  }

  const scriptId = 'schema-breadcrumbs-jsonld';
  let scriptEl = document.getElementById(scriptId);
  if (!scriptEl) {
    scriptEl = document.createElement('script');
    scriptEl.id = scriptId;
    scriptEl.type = 'application/ld+json';
    document.head.appendChild(scriptEl);
  }

  const schemaData = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    "itemListElement": crumbs.map((c, idx) => ({
      "@type": "ListItem",
      "position": idx + 1,
      "name": c.name,
      "item": toAbsoluteUrl(c.url)
    }))
  };

  scriptEl.textContent = JSON.stringify(schemaData, null, 2);
}

/**
 * Remove product schema script element
 */
export function clearProductJsonLd() {
  if (typeof document === 'undefined') return;
  const prodEl = document.getElementById('schema-product-jsonld');
  if (prodEl) prodEl.remove();
}

/**
 * Remove breadcrumb schema script element
 */
export function clearBreadcrumbJsonLd() {
  if (typeof document === 'undefined') return;
  const breadcrumbEl = document.getElementById('schema-breadcrumbs-jsonld');
  if (breadcrumbEl) breadcrumbEl.remove();
}

/**
 * Reset document SEO back to default storefront metadata
 */
export function resetSEO() {
  clearProductJsonLd();
  clearBreadcrumbJsonLd();
  updatePageSEO();
}

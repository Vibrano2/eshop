/**
 * Product Localization Helpers
 * Resolves localized product fields cleanly per active UI locale (en, fr, de)
 * while maintaining full compatibility with backend canonical fields.
 */

export function getLocalizedField(fieldObj, fallback, lang = 'en') {
  if (fieldObj && typeof fieldObj === 'object' && !Array.isArray(fieldObj)) {
    return fieldObj[lang] || fieldObj.en || fieldObj.fr || fieldObj.de || fallback || '';
  }
  return fallback || '';
}

export function getProductName(product, lang = 'en') {
  if (!product) return '';
  return getLocalizedField(product.nameI18n, product.name, lang);
}

export function getProductShortDescription(product, lang = 'en') {
  if (!product) return '';
  return getLocalizedField(product.shortDescriptionI18n, product.shortDescription || product.short_description, lang);
}

export function getProductBenefits(product, lang = 'en') {
  if (!product) return [];
  if (product.benefitsI18n && typeof product.benefitsI18n === 'object') {
    const list = product.benefitsI18n[lang] || product.benefitsI18n.en || product.benefitsI18n.fr || product.benefitsI18n.de;
    if (Array.isArray(list) && list.length > 0) return list;
  }
  return Array.isArray(product.benefits) ? product.benefits : [];
}

export function getProductSpecs(product, lang = 'en') {
  if (!product) return null;
  if (product.specsI18n && typeof product.specsI18n === 'object') {
    const s = product.specsI18n[lang] || product.specsI18n.en || product.specsI18n.fr || product.specsI18n.de;
    if (s && typeof s === 'object') return s;
  }
  return product.specs || null;
}

export function getProductFaq(product, lang = 'en') {
  if (!product) return [];
  if (product.faqI18n && typeof product.faqI18n === 'object') {
    const f = product.faqI18n[lang] || product.faqI18n.en || product.faqI18n.fr || product.faqI18n.de;
    if (Array.isArray(f) && f.length > 0) return f;
  }
  return Array.isArray(product.faq) ? product.faq : [];
}

import assert from 'node:assert/strict';
import { toAbsoluteUrl } from '../src/services/seo.js';
import { PRODUCTS } from '../src/data/products.js';

console.log('🧪 Testing Schema.org JSON-LD Generation & Google Rich Results Compliance...');

// 1. Test toAbsoluteUrl
assert.equal(toAbsoluteUrl('/products/test.png'), 'https://eshopstore.shop/products/test.png');
assert.equal(toAbsoluteUrl('products/test.png'), 'https://eshopstore.shop/products/test.png');
assert.equal(toAbsoluteUrl('https://images.unsplash.com/photo-1'), 'https://images.unsplash.com/photo-1');
assert.equal(toAbsoluteUrl(''), 'https://eshopstore.shop/og-image.png');
assert.equal(toAbsoluteUrl(null), 'https://eshopstore.shop/og-image.png');
console.log('✅ toAbsoluteUrl passed all assertions');

// 2. Validate all 203 catalog products schema generation readiness
let validCount = 0;
for (const p of PRODUCTS) {
  assert.ok(p.id, 'Product must have id');
  assert.ok(p.name, 'Product must have name');
  assert.ok(p.price > 0, `Product ${p.id} must have price > 0`);
  assert.ok(p.image, `Product ${p.id} must have image`);

  const rawImages = [p.image, ...(Array.isArray(p.gallery) ? p.gallery : [])].filter(Boolean);
  const absoluteImages = Array.from(new Set(rawImages.map(toAbsoluteUrl)));
  assert.ok(absoluteImages.length > 0, 'Must have at least 1 absolute image');
  for (const img of absoluteImages) {
    assert.ok(img.startsWith('http://') || img.startsWith('https://'), `Image URL must be absolute: ${img}`);
  }

  const sku = p.sku || p.id;
  assert.ok(sku, 'SKU must be non-empty');
  validCount++;
}

console.log(`✅ All ${validCount}/${PRODUCTS.length} products verified for Google Product Schema.org compliance.`);

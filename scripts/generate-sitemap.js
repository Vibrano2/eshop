import fs from 'node:fs';
import path from 'node:path';
import { PRODUCTS } from '../src/data/products.js';
import { MAIN_CATEGORIES } from '../src/data/categories.js';

const DOMAIN = 'https://eshopstore.shop';
const SITEMAP_FILE = path.resolve(process.cwd(), 'public/sitemap.xml');

// Current date formatted as YYYY-MM-DD
const today = new Date().toISOString().split('T')[0];

function generateSitemapXml() {
  const urls = [];

  // 1. Homepage
  urls.push(`  <url>
    <loc>${DOMAIN}/</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>`);

  // 2. Main Shop / Catalogue Page
  urls.push(`  <url>
    <loc>${DOMAIN}/shop</loc>
    <lastmod>${today}</lastmod>
    <changefreq>daily</changefreq>
    <priority>0.9</priority>
  </url>`);

  // 3. Category Canonical Pages
  for (const cat of MAIN_CATEGORIES) {
    const catSlug = cat.slug || cat.id;
    urls.push(`  <url>
    <loc>${DOMAIN}/${catSlug}</loc>
    <lastmod>${today}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>`);
  }

  // 4. Active Products with Canonical URL & Image Sitemaps
  for (const prod of PRODUCTS) {
    if (prod.status === 'archived') continue;
    const prodSlug = prod.slug || prod.id;
    const prodTitle = (prod.name || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const prodImg = prod.image ? (prod.image.startsWith('http') ? prod.image : `${DOMAIN}${prod.image}`) : '';
    const imgLoc = prodImg.replace(/&/g, '&amp;');

    let imageBlock = '';
    if (prodImg) {
      imageBlock = `
    <image:image>
      <image:loc>${imgLoc}</image:loc>
      <image:title>${prodTitle}</image:title>
    </image:image>`;
    }

    // Product lastmod: use prod.createdAt if valid date or fallback to today
    let lastmod = today;
    if (prod.createdAt) {
      try {
        const d = new Date(prod.createdAt);
        if (!isNaN(d.getTime())) {
          lastmod = d.toISOString().split('T')[0];
        }
      } catch {}
    }

    urls.push(`  <url>
    <loc>${DOMAIN}/products/${prodSlug}</loc>
    <lastmod>${lastmod}</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.7</priority>${imageBlock}
  </url>`);
  }

  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"
        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">
${urls.join('\n\n')}
</urlset>
`;
}

const xml = generateSitemapXml();
fs.writeFileSync(SITEMAP_FILE, xml, 'utf8');

console.log(`✅ Production sitemap generated at: ${SITEMAP_FILE}`);
console.log(`   Total URLs: ${PRODUCTS.length + MAIN_CATEGORIES.length + 2}`);

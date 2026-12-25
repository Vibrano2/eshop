import { Router } from 'express';
import { db } from '../db.js';
import { getShippingInfo } from '../services/shippingTax.js';

const router = Router();

// Lazy migration: products.is_active (admin deactivate). Existing rows
// default to active; public listings exclude inactive products.
let ensuredActive = false;
export function ensureProductActiveColumn() {
  if (ensuredActive) return;
  const cols = db.prepare('PRAGMA table_info(products)').all();
  if (cols.length > 0 && !cols.some((col) => col.name === 'is_active')) {
    db.exec('ALTER TABLE products ADD COLUMN is_active INTEGER NOT NULL DEFAULT 1');
  }
  ensuredActive = true;
}
ensureProductActiveColumn();

// Lazy migration: review moderation status. Existing rows default to
// approved; new submissions are inserted as pending by reviews.js.
let ensuredReviewStatus = false;
function ensureReviewStatusColumn() {
  if (ensuredReviewStatus) return;
  const cols = db.prepare('PRAGMA table_info(product_reviews)').all();
  if (cols.length > 0 && !cols.some((col) => col.name === 'status')) {
    db.exec("ALTER TABLE product_reviews ADD COLUMN status TEXT NOT NULL DEFAULT 'approved'");
  }
  ensuredReviewStatus = true;
}
ensureReviewStatusColumn();

// Rating/reviewsCount always come from APPROVED real reviews only
// (0 when there are none), never from catalogue data. details_json is
// also stripped of any legacy invented social proof.
const PRODUCT_SELECT = `
  SELECT p.*,
         COALESCE(ROUND(AVG(r.rating), 1), 0) AS real_rating,
         COUNT(r.id) AS real_reviews_count
  FROM products p
  LEFT JOIN product_reviews r ON r.product_id = p.id AND r.status = 'approved'
`;

function formatProduct(row) {
  let details = {};
  try {
    details = JSON.parse(row.details_json || '{}');
  } catch { details = {}; }
  delete details.rating;
  delete details.reviewsCount;
  delete details.reviewCount;
  delete details.customerReviews;

  return {
    id: row.id,
    sku: row.sku,
    slug: row.slug || row.id,
    name: row.name,
    category: row.category,
    subcategory: row.subcategory,
    price: row.price,
    originalPrice: row.original_price,
    stock: row.stock,
    isActive: row.is_active === undefined ? true : Boolean(row.is_active),
    rating: row.real_reviews_count > 0 ? Number(row.real_rating) : 0,
    reviewsCount: Number(row.real_reviews_count) || 0,
    image: row.image,
    imageDisplayMode: row.image_display_mode,
    isBestSeller: Boolean(row.is_best_seller),
    isNew: Boolean(row.is_new),
    shortDescription: row.short_description,
    ...details
  };
}

// Accent-insensitive, case-insensitive normalization for search:
// "café" matches "cafe", "Écouteurs" matches "ecouteurs".
export function normalizeSearchText(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function matchesQuery(row, normalizedQuery) {
  if (!normalizedQuery) return true;
  const haystack = [
    row.name,
    row.category,
    row.subcategory,
    row.sku,
    row.slug,
    row.short_description
  ].map(normalizeSearchText).join(' ');
  // Every word must appear somewhere (AND semantics), wildcards in the
  // query are literal text here, never LIKE patterns.
  return normalizedQuery.split(/\s+/).filter(Boolean)
    .every((word) => haystack.includes(word));
}

const SORT_ALIASES = {
  popular: 'popular',
  featured: 'popular',
  'price-asc': 'price-asc',
  price_asc: 'price-asc',
  'price-desc': 'price-desc',
  price_desc: 'price-desc',
  rating: 'rating',
  new: 'new',
  newest: 'new'
};

function sortRows(rows, sort) {
  const curated = (row) => {
    try {
      return JSON.parse(row.details_json || '{}').isCurated === 1 ? 0 : 1;
    } catch { return 1; }
  };
  const sorted = [...rows];
  if (sort === 'price-asc') sorted.sort((a, b) => a.price - b.price);
  else if (sort === 'price-desc') sorted.sort((a, b) => b.price - a.price);
  else if (sort === 'rating') {
    sorted.sort((a, b) => (b.real_rating - a.real_rating)
      || (b.real_reviews_count - a.real_reviews_count));
  } else if (sort === 'new') {
    sorted.sort((a, b) => (b.is_new - a.is_new) || (b.rowid - a.rowid));
  } else {
    sorted.sort((a, b) => (curated(a) - curated(b))
      || (b.is_best_seller - a.is_best_seller)
      || (b.real_rating - a.real_rating)
      || (b.real_reviews_count - a.real_reviews_count));
  }
  return sorted;
}

function badQuery(res, message) {
  return res.status(400).json({ success: false, error: message });
}

// GET /api/products/shipping-info — zones, rates, delivery estimate,
// VAT rate and TTC note from the single shippingTax source.
router.get('/shipping-info', (req, res) => {
  try {
    return res.json({ success: true, ...getShippingInfo() });
  } catch (err) {
    console.error('Error fetching shipping info:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des informations de livraison.' });
  }
});

// GET /api/products/search/suggest?q= — top 8 accent-insensitive
// suggestions (id, slug, name, price, image) for active products.
router.get('/search/suggest', (req, res) => {
  try {
    const { q } = req.query;
    if (q !== undefined && typeof q !== 'string') {
      return badQuery(res, 'Recherche invalide.');
    }
    const normalized = normalizeSearchText(q || '');
    if (!normalized) return res.json({ success: true, suggestions: [] });
    const rows = db.prepare(`
      SELECT id, slug, name, category, subcategory, sku, short_description, price, image
      FROM products WHERE is_active = 1
    `).all();
    const suggestions = rows
      .filter((row) => matchesQuery(row, normalized))
      .slice(0, 8)
      .map((row) => ({
        id: row.id,
        slug: row.slug || row.id,
        name: row.name,
        price: Number(row.price),
        image: row.image
      }));
    return res.json({ success: true, suggestions });
  } catch (err) {
    console.error('Error fetching search suggestions:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la recherche.' });
  }
});

// GET /api/products
router.get('/', (req, res) => {
  try {
    const { category, subcategory, q, minPrice, maxPrice, sort = 'popular' } = req.query;
    for (const [name, value] of Object.entries({ category, subcategory, q, sort })) {
      if (value !== undefined && typeof value !== 'string') {
        return badQuery(res, `Paramètre ${name} invalide.`);
      }
    }
    const normalizedSort = SORT_ALIASES[String(sort).toLowerCase()];
    if (!normalizedSort) {
      return badQuery(res, 'Option de tri invalide.');
    }

    const conditions = ['p.is_active = 1'];
    const params = [];

    if (typeof category === 'string' && category && category !== 'all') {
      if (category === 'tech' || category === 'technologie') {
        conditions.push("(p.category = 'tech' OR p.category = 'technologie')");
      } else if (category === 'voyage-auto' || category === 'voyage' || category === 'auto') {
        conditions.push("(p.category = 'voyage-auto' OR p.category = 'voyage' OR p.category = 'auto')");
      } else {
        conditions.push('p.category = ?');
        params.push(category);
      }
    }
    if (typeof subcategory === 'string' && subcategory) {
      conditions.push('p.subcategory = ?');
      params.push(subcategory);
    }
    if (minPrice !== undefined) {
      if (!Number.isFinite(Number(minPrice)) || Number(minPrice) < 0) {
        return badQuery(res, 'Prix minimum invalide.');
      }
      conditions.push('p.price >= ?');
      params.push(Number(minPrice));
    }
    if (maxPrice !== undefined) {
      if (!Number.isFinite(Number(maxPrice)) || Number(maxPrice) < 0) {
        return badQuery(res, 'Prix maximum invalide.');
      }
      conditions.push('p.price <= ?');
      params.push(Number(maxPrice));
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const rows = db.prepare(
      `SELECT p.rowid AS rowid, p.*, COALESCE(ROUND(AVG(r.rating), 1), 0) AS real_rating,
              COUNT(r.id) AS real_reviews_count
       FROM products p
       LEFT JOIN product_reviews r ON r.product_id = p.id AND r.status = 'approved'
       ${whereClause} GROUP BY p.id`
    ).all(...params);

    const normalizedQuery = normalizeSearchText(q || '');
    const filtered = sortRows(
      rows.filter((row) => matchesQuery(row, normalizedQuery)),
      normalizedSort
    );
    const total = filtered.length;
    const parsedLimit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const parsedPage = Math.max(1, Number(req.query.page) || 1);
    const offset = (parsedPage - 1) * parsedLimit;

    return res.json({
      success: true,
      total,
      page: parsedPage,
      limit: parsedLimit,
      products: filtered.slice(offset, offset + parsedLimit).map(formatProduct)
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    return res.status(500).json({ success: false, error: 'Database query failed' });
  }
});

// GET /api/products/:id (also matches by slug or sku; inactive = 404)
router.get('/:id', (req, res) => {
  try {
    const cleanLookup = String(req.params.id || '').trim();
    const row = db.prepare(
      `${PRODUCT_SELECT} WHERE p.is_active = 1 AND (p.id = ? OR p.slug = ? OR p.sku = ?) GROUP BY p.id`
    ).get(cleanLookup, cleanLookup, cleanLookup);
    if (!row) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }
    const product = formatProduct(row);
    const relatedRows = db.prepare(
      `${PRODUCT_SELECT} WHERE p.is_active = 1 AND p.category = ? AND p.id != ? GROUP BY p.id LIMIT 4`
    ).all(row.category, row.id);
    product.relatedProducts = relatedRows.map(formatProduct);
    return res.json({ success: true, product });
  } catch (err) {
    console.error('Error fetching product by id:', err);
    return res.status(500).json({ success: false, error: 'Failed to retrieve product' });
  }
});

export default router;

import { Router } from 'express';
import { db } from '../db.js';

const router = Router();

// Rating/reviewsCount always come from the real product_reviews
// aggregate (0 when there are no reviews) — never from catalogue data.
// details_json is also stripped of any legacy invented social proof.
const PRODUCT_SELECT = `
  SELECT p.*,
         COALESCE(ROUND(AVG(r.rating), 1), 0) AS real_rating,
         COUNT(r.id) AS real_reviews_count
  FROM products p
  LEFT JOIN product_reviews r ON r.product_id = p.id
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

// GET /api/products
router.get('/', (req, res) => {
  try {
    const { category, subcategory, q, minPrice, maxPrice, sort = 'popular' } = req.query;
    const conditions = [];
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
    if (minPrice !== undefined && Number.isFinite(Number(minPrice))) {
      conditions.push('p.price >= ?');
      params.push(Number(minPrice));
    }
    if (maxPrice !== undefined && Number.isFinite(Number(maxPrice))) {
      conditions.push('p.price <= ?');
      params.push(Number(maxPrice));
    }
    if (typeof q === 'string' && q.trim()) {
      conditions.push(
        "(LOWER(p.name) LIKE ? ESCAPE '\\' OR LOWER(p.category) LIKE ? ESCAPE '\\' " +
        "OR LOWER(p.subcategory) LIKE ? ESCAPE '\\' OR LOWER(p.short_description) LIKE ? ESCAPE '\\')"
      );
      const term = `%${q.toLowerCase().trim().replace(/[\\%_]/g, '\\$&')}%`;
      params.push(term, term, term, term);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    let orderBy = "ORDER BY CASE WHEN json_extract(p.details_json, '$.isCurated') = 1 THEN 0 ELSE 1 END ASC, p.is_best_seller DESC, real_rating DESC, real_reviews_count DESC";
    if (sort === 'price-asc') orderBy = 'ORDER BY p.price ASC';
    if (sort === 'price-desc') orderBy = 'ORDER BY p.price DESC';
    if (sort === 'rating') orderBy = 'ORDER BY real_rating DESC, real_reviews_count DESC';
    if (sort === 'new') orderBy = 'ORDER BY p.is_new DESC, p.rowid DESC';

    const total = db.prepare(`SELECT COUNT(*) AS total FROM products p ${whereClause}`)
      .get(...params).total;
    const parsedLimit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
    const parsedPage = Math.max(1, Number(req.query.page) || 1);
    const offset = (parsedPage - 1) * parsedLimit;

    const rows = db.prepare(
      `${PRODUCT_SELECT} ${whereClause} GROUP BY p.id ${orderBy} LIMIT ? OFFSET ?`
    ).all(...params, parsedLimit, offset);

    res.json({
      success: true,
      total,
      page: parsedPage,
      limit: parsedLimit,
      products: rows.map(formatProduct)
    });
  } catch (err) {
    console.error('Error fetching products:', err);
    res.status(500).json({ success: false, error: 'Database query failed' });
  }
});

// GET /api/products/:id (also matches by slug or sku)
router.get('/:id', (req, res) => {
  try {
    const cleanLookup = String(req.params.id || '').trim();
    const row = db.prepare(
      `${PRODUCT_SELECT} WHERE p.id = ? OR p.slug = ? OR p.sku = ? GROUP BY p.id`
    ).get(cleanLookup, cleanLookup, cleanLookup);
    if (!row) {
      return res.status(404).json({ success: false, error: 'Product not found' });
    }
    const product = formatProduct(row);
    const relatedRows = db.prepare(
      `${PRODUCT_SELECT} WHERE p.category = ? AND p.id != ? GROUP BY p.id LIMIT 4`
    ).all(row.category, row.id);
    product.relatedProducts = relatedRows.map(formatProduct);
    return res.json({ success: true, product });
  } catch (err) {
    console.error('Error fetching product by id:', err);
    return res.status(500).json({ success: false, error: 'Failed to retrieve product' });
  }
});

export default router;

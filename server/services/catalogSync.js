import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDatabase, withTransaction } from '../db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Catalogue source of truth lives under server/data only, so the Docker
// image (which copies server/ but not src/) can boot and sync.
function readJsonCatalogue(fileName) {
  const jsonPath = path.resolve(__dirname, '../data', fileName);
  try {
    const parsed = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    console.warn(`[CatalogSync] Failed to read server/data/${fileName}:`, e.message);
    return [];
  }
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  return { salt, hash };
}

/**
 * Admin bootstrap from environment ONLY. Both ADMIN_EMAIL and
 * ADMIN_PASSWORD (>= 12 chars) are required; otherwise no admin is
 * created. If any admin already exists this is a no-op (rotating the
 * env password does not silently change the stored one).
 */
export function ensureEnvAdmin() {
  const email = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD || '';

  const adminCheck = db.prepare("SELECT COUNT(*) AS count FROM users WHERE role = 'admin'").get();
  if (adminCheck && adminCheck.count > 0) return { created: false, reason: 'admin_exists' };

  if (!email || !password) {
    console.warn('[CatalogSync] No admin account exists and ADMIN_EMAIL/ADMIN_PASSWORD are not both set; skipping admin bootstrap.');
    return { created: false, reason: 'env_missing' };
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    console.warn('[CatalogSync] ADMIN_EMAIL is not a valid email; skipping admin bootstrap.');
    return { created: false, reason: 'env_invalid' };
  }
  if (password.length < 12) {
    console.warn('[CatalogSync] ADMIN_PASSWORD must be at least 12 characters; skipping admin bootstrap.');
    return { created: false, reason: 'env_weak' };
  }

  const { salt, hash } = hashPassword(password);
  db.prepare(`
    INSERT INTO users (
      email, password_hash, salt, first_name, last_name, phone,
      shipping_address, postal_code, city, country_code, role,
      loyalty_code, created_at, email_verified
    ) VALUES (?, ?, ?, 'Admin', '', '', '', '', '', 'FR', 'admin', NULL, ?, 1)
    ON CONFLICT(email) DO NOTHING
  `).run(email, hash, salt, new Date().toISOString());
  console.log('[CatalogSync] Created admin account from ADMIN_EMAIL/ADMIN_PASSWORD environment variables.');
  return { created: true };
}

/**
 * Content-based catalogue sync, run on every boot:
 * - catalogue fields (name/price/...) always upserted, so edits propagate;
 * - live stock, rating and reviews_count are NEVER overwritten for
 *   existing products (new products get catalogue stock, rating 0);
 * - stale products are removed unless referenced by orders/reviews;
 * - seed promo codes upserted from server/data/promoCodes.json, and
 *   seed-source codes no longer listed are deactivated (loyalty /
 *   newsletter codes are never touched);
 * - admin bootstrap is env-only (see ensureEnvAdmin).
 */
export function syncCatalog({ force = false } = {}) {
  initDatabase();
  const productCols = db.prepare('PRAGMA table_info(products)').all();
  if (productCols.length > 0 && !productCols.some((col) => col.name === 'admin_managed')) {
    db.exec('ALTER TABLE products ADD COLUMN admin_managed INTEGER NOT NULL DEFAULT 0');
  }

  const productsList = readJsonCatalogue('products.json');
  const promosList = readJsonCatalogue('promoCodes.json');

  if (productsList.length === 0) {
    console.warn('[CatalogSync] server/data/products.json is empty or unreadable; skipping product sync.');
    ensureEnvAdmin();
    return { synced: false, count: 0, message: 'Catalogue file empty' };
  }

  // details_json must not carry invented social proof either: strip the
  // catalogue rating/reviewCount/customerReviews before storing.
  const upsertProduct = db.prepare(`
    INSERT INTO products (
      id, sku, slug, name, category, subcategory, price, original_price,
      stock, rating, reviews_count, image, image_display_mode,
      is_best_seller, is_new, short_description, details_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO UPDATE SET
      sku = excluded.sku,
      slug = excluded.slug,
      name = excluded.name,
      category = excluded.category,
      subcategory = excluded.subcategory,
      price = excluded.price,
      original_price = excluded.original_price,
      image = excluded.image,
      image_display_mode = excluded.image_display_mode,
      is_best_seller = excluded.is_best_seller,
      is_new = excluded.is_new,
      short_description = excluded.short_description,
      details_json = excluded.details_json
    WHERE products.admin_managed = 0
  `);

  const activeIds = [];
  withTransaction(() => {
    for (const p of productsList) {
      if (!p || !p.id || !p.name) continue;
      activeIds.push(p.id);
      const details = {
        shortDescription: p.shortDescription || '',
        shortDescriptionI18n: p.shortDescriptionI18n || null,
        shortName: p.shortName || p.name,
        nameI18n: p.nameI18n || null,
        categoryLabel: p.categoryLabel || p.category,
        categoryLabelI18n: p.categoryLabelI18n || null,
        badge: p.badge || null,
        isCurated: p.isCurated ?? false,
        isDealOfTheWeek: Boolean(p.isDealOfTheWeek),
        isNewArrival: Boolean(p.isNewArrival),
        curatedOrder: p.curatedOrder ?? 999,
        shippingEU: p.shippingEU || '5-9 business days',
        status: p.status || 'active',
        benefits: p.benefits || p.bulletPoints || [],
        benefitsI18n: p.benefitsI18n || null,
        specs: p.specs || p.specifications || {},
        specsI18n: p.specsI18n || null,
        faq: p.faq || [],
        faqI18n: p.faqI18n || null,
        gallery: p.gallery || [],
        compareAtPrice: p.compareAtPrice || p.originalPrice || null
      };

      upsertProduct.run(
        p.id,
        p.sku || `SKU-${String(p.id).toUpperCase()}`,
        p.slug || p.id,
        p.name,
        p.category || '',
        p.subcategory || '',
        Number(p.price) || 0,
        p.compareAtPrice ? Number(p.compareAtPrice) : (p.originalPrice ? Number(p.originalPrice) : null),
        p.stock !== undefined ? Number(p.stock) : 50,
        p.image || '',
        p.imageDisplayMode || 'contain',
        p.isBestSeller ? 1 : 0,
        p.isNew ? 1 : 0,
        p.shortDescription || '',
        JSON.stringify(details)
      );
    }

    // Remove stale products unless referenced by order items or reviews.
    if (activeIds.length > 0) {
      const placeholders = activeIds.map(() => '?').join(', ');
      db.prepare(`
        DELETE FROM products
        WHERE id NOT IN (${placeholders})
          AND COALESCE(admin_managed, 0) = 0
          AND id NOT IN (SELECT DISTINCT product_id FROM order_items)
          AND id NOT IN (SELECT DISTINCT product_id FROM product_reviews)
      `).run(...activeIds);
    }

    // Seed promo codes: upsert listed codes (preserving used_count),
    // deactivate seed-source codes that are no longer listed. Codes from
    // other sources (loyalty/newsletter) are never touched here.
    const upsertPromo = db.prepare(`
      INSERT INTO promo_codes (
        code, discount_percent, fixed_discount, min_amount, is_free_shipping,
        description, badge, is_active, max_uses, used_count,
        max_uses_per_email, expires_at, starts_at, owner_email, source
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, 0, ?, ?, ?, NULL, 'seed')
      ON CONFLICT(code) DO UPDATE SET
        discount_percent = excluded.discount_percent,
        fixed_discount = excluded.fixed_discount,
        min_amount = excluded.min_amount,
        is_free_shipping = excluded.is_free_shipping,
        description = excluded.description,
        badge = excluded.badge,
        is_active = 1,
        max_uses = excluded.max_uses,
        max_uses_per_email = excluded.max_uses_per_email,
        expires_at = excluded.expires_at,
        starts_at = excluded.starts_at,
        source = 'seed'
      WHERE promo_codes.source IS NULL OR promo_codes.source = 'seed'
    `);
    const seedCodes = [];
    for (const promo of promosList) {
      if (!promo || !promo.code) continue;
      const code = String(promo.code).trim().toUpperCase();
      seedCodes.push(code);
      upsertPromo.run(
        code,
        promo.discountPercent ?? null,
        promo.fixedDiscount ?? null,
        promo.minAmount ?? 0,
        promo.freeShipping ? 1 : 0,
        promo.description || '',
        promo.badge || '',
        promo.maxUses ?? null,
        promo.maxUsesPerEmail ?? null,
        promo.expiresAt ?? null,
        promo.startsAt ?? null
      );
    }
    if (seedCodes.length > 0) {
      const placeholders = seedCodes.map(() => '?').join(', ');
      db.prepare(`
        UPDATE promo_codes SET is_active = 0
        WHERE (source IS NULL OR source = 'seed') AND code NOT IN (${placeholders})
      `).run(...seedCodes);
    } else {
      db.prepare("UPDATE promo_codes SET is_active = 0 WHERE source IS NULL OR source = 'seed'").run();
    }
  });

  ensureEnvAdmin();

  console.log(`[CatalogSync] Synchronized ${activeIds.length} products and ${promosList.length} seed promo codes.`);
  return { synced: true, count: activeIds.length };
}

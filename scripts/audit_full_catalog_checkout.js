// Full catalog & checkout integrity audit (npm run test:catalog).
//
// SAFETY: this script force-syncs the catalogue and creates ~3 pending
// orders per product. It must NEVER run against a real database, so it
// forces a throwaway SQLite file under the OS temp dir BEFORE importing
// any server module (server/db.js opens DATABASE_FILE at import time).
// A DATABASE_FILE already pointing inside the temp dir (e.g. CI's
// runner.temp) is honoured; any other value is overridden with a warning.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tmpRoot = fs.realpathSync(os.tmpdir());
const requestedDb = process.env.DATABASE_FILE
  ? path.resolve(process.cwd(), process.env.DATABASE_FILE)
  : null;
const requestedIsTemp =
  requestedDb !== null &&
  (requestedDb === tmpRoot || requestedDb.startsWith(tmpRoot + path.sep));

let tempDir = null;
let dbPath;
if (requestedIsTemp) {
  dbPath = requestedDb;
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
} else {
  if (requestedDb) {
    console.warn(
      `⚠️  DATABASE_FILE=${requestedDb} is not under ${tmpRoot}; ` +
        'refusing to audit against it and using a throwaway DB instead.'
    );
  }
  tempDir = fs.mkdtempSync(path.join(tmpRoot, 'eshop-catalog-audit-'));
  dbPath = path.join(tempDir, 'eshop-audit.db');
}
process.env.DATABASE_FILE = dbPath;

// Dynamic imports only after DATABASE_FILE is pinned to the temp DB.
const { db, initDatabase } = await import('../server/db.js');
const { syncCatalog } = await import('../server/services/catalogSync.js');
const { buildAndSavePendingOrder } = await import('../server/routes/payment.js');

// Catalogue source of truth is the server JSON (117 products); no src/
// import, matching the runtime image which ships server/ + dist/ only.
const here = path.dirname(fileURLToPath(import.meta.url));
const PRODUCTS = JSON.parse(
  fs.readFileSync(path.join(here, '..', 'server', 'data', 'products.json'), 'utf8')
);

console.log('====================================================');
console.log('🏁 FULL CATALOG & CHECKOUT INTEGRITY AUDIT');
console.log(`   Throwaway DB: ${dbPath}`);
console.log('====================================================');

let successes = 0;
let failures = 0;
const issues = [];

try {
  initDatabase();
  // Force-sync is safe here only because the DB is throwaway (see header).
  syncCatalog({ force: true });

  console.log(`Auditing all ${PRODUCTS.length} products...`);

  for (let idx = 0; idx < PRODUCTS.length; idx++) {
    const p = PRODUCTS[idx];

    // 1. Verify Catalog Record Structure
    if (!p.id || typeof p.id !== 'string') {
      failures++;
      issues.push({ id: p.id, error: 'Missing or invalid id' });
      continue;
    }
    if (!p.sku) {
      failures++;
      issues.push({ id: p.id, error: 'Missing sku' });
      continue;
    }
    if (!p.slug) {
      failures++;
      issues.push({ id: p.id, error: 'Missing slug' });
      continue;
    }
    if (p.price === undefined || p.price <= 0) {
      failures++;
      issues.push({ id: p.id, error: `Invalid price: ${p.price}` });
      continue;
    }
    if (p.stock === undefined || p.stock <= 0) {
      failures++;
      issues.push({ id: p.id, error: `Invalid stock: ${p.stock}` });
      continue;
    }

    // 2. Verify Database Match
    const dbProd = db.prepare('SELECT id, sku, slug, name, price, stock FROM products WHERE id = ?').get(p.id);
    if (!dbProd) {
      failures++;
      issues.push({ id: p.id, error: 'Not found in SQLite database by ID' });
      continue;
    }
    if (dbProd.id !== p.id) {
      failures++;
      issues.push({ id: p.id, error: `ID mismatch: catalog=${p.id}, db=${dbProd.id}` });
      continue;
    }
    if (Number(dbProd.price) !== Number(p.price)) {
      failures++;
      issues.push({ id: p.id, error: `Price mismatch: catalog=${p.price}, db=${dbProd.price}` });
      continue;
    }

    // 3. Test Checkout Order Creation with Canonical ID.
    // A created order is pending/unpaid until a verified Stripe webhook
    // confirms payment; it must never come back confirmed/paid.
    try {
      const testOrder = buildAndSavePendingOrder({
        items: [{ id: p.id, quantity: 1 }],
        customer: { email: `buyer-${idx}@example.com`, firstName: 'Test', lastName: 'Auditor' }
      });

      if (!testOrder || !testOrder.orderNumber) {
        failures++;
        issues.push({ id: p.id, error: 'Failed to generate orderNumber' });
        continue;
      }

      const item = testOrder.validatedItems[0];
      if (item.id !== p.id) {
        failures++;
        issues.push({ id: p.id, error: `Order item ID ${item.id} != canonical ID ${p.id}` });
        continue;
      }

      const saved = db
        .prepare('SELECT status FROM orders WHERE order_number = ?')
        .get(testOrder.orderNumber);
      const status = String(saved?.status || '');
      if (!/attente|pending|unpaid/i.test(status) || /confirm|paid|payé|expédi/i.test(status)) {
        failures++;
        issues.push({
          id: p.id,
          error: `New order status "${status}" is not pending/unpaid`
        });
        continue;
      }
    } catch (err) {
      failures++;
      issues.push({ id: p.id, error: `Checkout validation threw: ${err.message}` });
      continue;
    }

    // 4. Test Checkout Order Creation with Slug Fallback
    if (p.slug && p.slug !== p.id) {
      try {
        const slugOrder = buildAndSavePendingOrder({
          items: [{ id: p.slug, quantity: 1 }],
          customer: { email: `slug-${idx}@example.com`, firstName: 'Slug', lastName: 'Test' }
        });
        if (slugOrder.validatedItems[0].id !== p.id) {
          failures++;
          issues.push({ id: p.id, error: `Slug lookup resolved to ${slugOrder.validatedItems[0].id} instead of ${p.id}` });
          continue;
        }
      } catch (err) {
        failures++;
        issues.push({ id: p.id, error: `Slug checkout validation threw: ${err.message}` });
        continue;
      }
    }

    // 5. Test Checkout Order Creation with SKU Fallback
    if (p.sku) {
      try {
        const skuOrder = buildAndSavePendingOrder({
          items: [{ id: p.sku, quantity: 1 }],
          customer: { email: `sku-${idx}@example.com`, firstName: 'Sku', lastName: 'Test' }
        });
        if (skuOrder.validatedItems[0].id !== p.id) {
          failures++;
          issues.push({ id: p.id, error: `SKU lookup resolved to ${skuOrder.validatedItems[0].id} instead of ${p.id}` });
          continue;
        }
      } catch (err) {
        failures++;
        issues.push({ id: p.id, error: `SKU checkout validation threw: ${err.message}` });
        continue;
      }
    }

    successes++;
  }
} finally {
  try {
    db.close();
  } catch {
    // Already closed / never opened; cleanup below still runs.
  }
  if (tempDir) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    console.log(`🧹 Removed throwaway DB directory: ${tempDir}`);
  }
}

console.log('====================================================');
console.log('✅ AUDIT RESULTS:');
console.log(`   Total Products Audited: ${PRODUCTS.length}`);
console.log(`   Successful Validations: ${successes}`);
console.log(`   Failed Validations:     ${failures}`);
console.log(`   Inconsistencies Found:  ${issues.length}`);
if (issues.length > 0) {
  console.log('Issues:', issues);
} else {
  console.log('🎉 100% of catalog products passed full inventory and checkout validation!');
}
console.log('====================================================');

// Non-zero exit on failure so CI actually gates on this audit.
process.exitCode = failures > 0 ? 1 : 0;

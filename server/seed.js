import { initDatabase } from './db.js';
import { syncCatalog } from './services/catalogSync.js';

/**
 * Safe, idempotent seed: syncs the catalogue and seed promo codes from
 * server/data/*.json and bootstraps an admin ONLY from the ADMIN_EMAIL /
 * ADMIN_PASSWORD environment variables (see catalogSync.ensureEnvAdmin).
 *
 * It never deletes live data, never creates demo users/orders/loyalty
 * accounts, and contains no hardcoded credentials. Safe to run repeatedly
 * against a production database: existing stock, ratings, orders and
 * promo usage counts are preserved.
 */
console.log('--- Seeding SQLite database (catalogue + seed promos + env admin) ---');
initDatabase();
const result = syncCatalog();
console.log(`--- Seeding completed: ${result.count} products synchronized ---`);

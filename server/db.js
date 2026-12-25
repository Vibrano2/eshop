import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DB_PATH = process.env.DATABASE_FILE
  ? path.resolve(process.cwd(), process.env.DATABASE_FILE)
  : path.join(__dirname, 'eshop.db');

const dbDir = path.dirname(DB_PATH);
if (!fs.existsSync(dbDir)) fs.mkdirSync(dbDir, { recursive: true });

export const db = new DatabaseSync(DB_PATH);

// WAL for concurrent readers, enforced FKs, busy timeout for write contention.
try { db.exec('PRAGMA journal_mode = WAL;'); } catch { /* in-memory/read-only */ }
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA busy_timeout = 5000;');

/**
 * Run fn inside BEGIN IMMEDIATE. node:sqlite is synchronous, so nothing in
 * this process interleaves inside fn. Do not nest transactions.
 */
export function withTransaction(fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (err) {
    try { db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
    throw err;
  }
}

function addColumnIfMissing(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all();
  if (cols.length === 0) return;
  if (!cols.some((col) => col.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS products (
      id TEXT PRIMARY KEY, sku TEXT, slug TEXT, name TEXT NOT NULL,
      category TEXT NOT NULL, subcategory TEXT, price REAL NOT NULL,
      original_price REAL, stock INTEGER DEFAULT 50,
      rating REAL DEFAULT 0, reviews_count INTEGER DEFAULT 0,
      image TEXT NOT NULL, image_display_mode TEXT DEFAULT 'contain',
      is_best_seller INTEGER DEFAULT 0, is_new INTEGER DEFAULT 0,
      short_description TEXT, details_json TEXT
    );
    CREATE TABLE IF NOT EXISTS orders (
      order_number TEXT PRIMARY KEY, customer_email TEXT NOT NULL,
      customer_first_name TEXT, customer_last_name TEXT,
      shipping_address TEXT NOT NULL, postal_code TEXT NOT NULL,
      city TEXT NOT NULL, country_code TEXT NOT NULL,
      subtotal REAL NOT NULL, discount_amount REAL DEFAULT 0,
      discount_code TEXT, shipping_fee REAL DEFAULT 0,
      total_amount REAL NOT NULL, carrier TEXT NOT NULL,
      estimated_delivery TEXT NOT NULL, status TEXT NOT NULL,
      tracking_steps_json TEXT NOT NULL, created_at TEXT NOT NULL,
      payment_status TEXT DEFAULT 'unpaid', stripe_session_id TEXT,
      stripe_payment_intent_id TEXT, stripe_checkout_url TEXT,
      paid_at TEXT, expires_at TEXT, stock_reserved INTEGER DEFAULT 0,
      idempotency_key TEXT, user_id INTEGER, referral_code TEXT
    );
    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT, order_number TEXT NOT NULL,
      product_id TEXT NOT NULL, product_name TEXT NOT NULL,
      product_image TEXT, variant TEXT, unit_price REAL NOT NULL,
      quantity INTEGER NOT NULL,
      FOREIGN KEY (order_number) REFERENCES orders (order_number)
    );
    CREATE TABLE IF NOT EXISTS loyalty_accounts (
      referral_code TEXT PRIMARY KEY, email TEXT,
      points INTEGER DEFAULT 0, referrals_count INTEGER DEFAULT 0,
      claimed_coupons_json TEXT DEFAULT '[]', created_at TEXT NOT NULL,
      user_id INTEGER
    );
    CREATE TABLE IF NOT EXISTS loyalty_history (
      id TEXT PRIMARY KEY, referral_code TEXT NOT NULL, label TEXT NOT NULL,
      points INTEGER NOT NULL, type TEXT NOT NULL, date TEXT NOT NULL,
      FOREIGN KEY (referral_code) REFERENCES loyalty_accounts (referral_code)
    );
    CREATE TABLE IF NOT EXISTS promo_codes (
      code TEXT PRIMARY KEY, discount_percent INTEGER, fixed_discount REAL,
      min_amount REAL, is_free_shipping INTEGER DEFAULT 0,
      description TEXT, badge TEXT, is_active INTEGER DEFAULT 1,
      max_uses INTEGER, used_count INTEGER DEFAULT 0,
      max_uses_per_email INTEGER, expires_at TEXT, starts_at TEXT,
      owner_email TEXT, source TEXT DEFAULT 'seed'
    );
    CREATE TABLE IF NOT EXISTS promo_redemptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT, code TEXT NOT NULL,
      order_number TEXT NOT NULL UNIQUE, email TEXT,
      status TEXT NOT NULL DEFAULT 'reserved'
        CHECK (status IN ('reserved', 'redeemed')),
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS newsletter (
      email TEXT PRIMARY KEY, promo_code TEXT, created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE,
      password_hash TEXT, salt TEXT,
      first_name TEXT DEFAULT '', last_name TEXT DEFAULT '',
      phone TEXT DEFAULT '', shipping_address TEXT DEFAULT '',
      postal_code TEXT DEFAULT '', city TEXT DEFAULT '',
      country_code TEXT DEFAULT 'FR', role TEXT DEFAULT 'customer',
      loyalty_code TEXT, created_at TEXT NOT NULL,
      email_verified INTEGER DEFAULT 0,
      email_verification_token_hash TEXT,
      email_verification_expires_at TEXT,
      phone_e164 TEXT, phone_verified INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS phone_otps (
      id INTEGER PRIMARY KEY AUTOINCREMENT, phone_e164 TEXT NOT NULL,
      code_hash TEXT NOT NULL, purpose TEXT NOT NULL DEFAULT 'login',
      user_id INTEGER, attempts INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'pending'
        CHECK (status IN ('pending', 'consumed', 'failed', 'expired', 'locked', 'superseded')),
      request_ip TEXT, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
      consumed_at TEXT
    );
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS product_reviews (
      id INTEGER PRIMARY KEY AUTOINCREMENT, product_id TEXT NOT NULL,
      author_name TEXT NOT NULL, author_email TEXT,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      title TEXT, comment TEXT NOT NULL,
      is_verified_buyer INTEGER DEFAULT 0, order_number TEXT,
      helpful_count INTEGER DEFAULT 0, country_code TEXT DEFAULT 'FR',
      photos_json TEXT DEFAULT '[]', created_at TEXT NOT NULL,
      FOREIGN KEY (product_id) REFERENCES products (id)
    );
    CREATE TABLE IF NOT EXISTS order_returns (
      id TEXT PRIMARY KEY, order_number TEXT NOT NULL,
      customer_email TEXT NOT NULL, customer_name TEXT NOT NULL,
      reason TEXT NOT NULL, details TEXT, items_json TEXT NOT NULL,
      refund_mode TEXT NOT NULL, return_label_barcode TEXT,
      status TEXT NOT NULL DEFAULT 'En attente de validation',
      refund_amount REAL NOT NULL, created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL, stripe_refund_id TEXT,
      refund_status TEXT DEFAULT 'pending',
      FOREIGN KEY (order_number) REFERENCES orders (order_number)
    );
  `);

  // Migrations for pre-existing databases (all idempotent).
  addColumnIfMissing('product_reviews', 'photos_json', "TEXT DEFAULT '[]'");
  addColumnIfMissing('products', 'slug', 'TEXT');
  addColumnIfMissing('orders', 'payment_status', "TEXT DEFAULT 'unpaid'");
  addColumnIfMissing('orders', 'stripe_session_id', 'TEXT');
  addColumnIfMissing('orders', 'stripe_payment_intent_id', 'TEXT');
  addColumnIfMissing('orders', 'stripe_checkout_url', 'TEXT');
  addColumnIfMissing('orders', 'paid_at', 'TEXT');
  addColumnIfMissing('orders', 'expires_at', 'TEXT');
  addColumnIfMissing('orders', 'stock_reserved', 'INTEGER DEFAULT 0');
  addColumnIfMissing('orders', 'idempotency_key', 'TEXT');
  addColumnIfMissing('orders', 'user_id', 'INTEGER');
  addColumnIfMissing('orders', 'referral_code', 'TEXT');
  addColumnIfMissing('promo_codes', 'max_uses', 'INTEGER');
  addColumnIfMissing('promo_codes', 'used_count', 'INTEGER DEFAULT 0');
  addColumnIfMissing('promo_codes', 'max_uses_per_email', 'INTEGER');
  addColumnIfMissing('promo_codes', 'expires_at', 'TEXT');
  addColumnIfMissing('promo_codes', 'starts_at', 'TEXT');
  addColumnIfMissing('promo_codes', 'owner_email', 'TEXT');
  addColumnIfMissing('promo_codes', 'source', "TEXT DEFAULT 'seed'");
  addColumnIfMissing('users', 'email_verified', 'INTEGER DEFAULT 0');
  addColumnIfMissing('users', 'email_verification_token_hash', 'TEXT');
  addColumnIfMissing('users', 'email_verification_expires_at', 'TEXT');
  addColumnIfMissing('users', 'phone_e164', 'TEXT');
  addColumnIfMissing('users', 'phone_verified', 'INTEGER DEFAULT 0');
  // Feature stack 2026-12-25 columns (also lazy-ensured by route modules
  // for DBs created before this; central here so fresh DBs are complete
  // before any router import order matters).
  addColumnIfMissing('products', 'is_active', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing('products', 'admin_managed', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing('product_reviews', 'status', "TEXT NOT NULL DEFAULT 'approved'");
  addColumnIfMissing('product_reviews', 'moderated_at', 'TEXT');
  addColumnIfMissing('product_reviews', 'moderated_by', 'TEXT');
  addColumnIfMissing('orders', 'tracking_number', 'TEXT');
  addColumnIfMissing('users', 'password_reset_token_hash', 'TEXT');
  addColumnIfMissing('users', 'password_reset_expires_at', 'TEXT');
  addColumnIfMissing('newsletter', 'status', "TEXT NOT NULL DEFAULT 'confirmed'");
  addColumnIfMissing('newsletter', 'confirm_token_hash', 'TEXT');
  addColumnIfMissing('newsletter', 'confirm_expires_at', 'TEXT');
  addColumnIfMissing('newsletter', 'unsubscribe_token_hash', 'TEXT');
  addColumnIfMissing('newsletter', 'consent_at', 'TEXT');
  addColumnIfMissing('newsletter', 'consent_source', 'TEXT');
  addColumnIfMissing('newsletter', 'confirmed_at', 'TEXT');
  addColumnIfMissing('newsletter', 'unsubscribed_at', 'TEXT');

  // Phone-OTP accounts have no email/password yet, so the legacy
  // NOT NULL constraints on users.email/password_hash/salt/first_name/
  // last_name must be relaxed. Rebuild once, preserving every row and
  // column; email stays UNIQUE (SQLite allows multiple NULLs).
  const userCols = db.prepare('PRAGMA table_info(users)').all();
  const emailCol = userCols.find((col) => col.name === 'email');
  if (emailCol && emailCol.notnull === 1) {
    const shared = [
      'id', 'email', 'password_hash', 'salt', 'first_name', 'last_name',
      'phone', 'shipping_address', 'postal_code', 'city', 'country_code',
      'role', 'loyalty_code', 'created_at', 'email_verified',
      'email_verification_token_hash', 'email_verification_expires_at',
      'phone_e164', 'phone_verified'
    ].filter((name) => userCols.some((col) => col.name === name));
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withTransaction(() => {
        db.exec(`
          CREATE TABLE users_new (
            id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT UNIQUE,
            password_hash TEXT, salt TEXT,
            first_name TEXT DEFAULT '', last_name TEXT DEFAULT '',
            phone TEXT DEFAULT '', shipping_address TEXT DEFAULT '',
            postal_code TEXT DEFAULT '', city TEXT DEFAULT '',
            country_code TEXT DEFAULT 'FR', role TEXT DEFAULT 'customer',
            loyalty_code TEXT, created_at TEXT NOT NULL,
            email_verified INTEGER DEFAULT 0,
            email_verification_token_hash TEXT,
            email_verification_expires_at TEXT,
            phone_e164 TEXT, phone_verified INTEGER DEFAULT 0
          );
          INSERT INTO users_new (${shared.join(', ')})
            SELECT ${shared.join(', ')} FROM users;
          DROP TABLE users;
          ALTER TABLE users_new RENAME TO users;
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }
  addColumnIfMissing('loyalty_accounts', 'user_id', 'INTEGER');
  addColumnIfMissing('order_returns', 'stripe_refund_id', 'TEXT');
  addColumnIfMissing('order_returns', 'refund_status', "TEXT DEFAULT 'pending'");

  // Legacy order_returns.return_label_barcode was NOT NULL; we no longer
  // fabricate barcodes, so rebuild once to make it nullable.
  const returnCols = db.prepare('PRAGMA table_info(order_returns)').all();
  const barcodeCol = returnCols.find((col) => col.name === 'return_label_barcode');
  if (barcodeCol && barcodeCol.notnull === 1) {
    db.exec('PRAGMA foreign_keys = OFF;');
    try {
      withTransaction(() => {
        db.exec(`
          CREATE TABLE order_returns_new (
            id TEXT PRIMARY KEY, order_number TEXT NOT NULL,
            customer_email TEXT NOT NULL, customer_name TEXT NOT NULL,
            reason TEXT NOT NULL, details TEXT, items_json TEXT NOT NULL,
            refund_mode TEXT NOT NULL, return_label_barcode TEXT,
            status TEXT NOT NULL DEFAULT 'En attente de validation',
            refund_amount REAL NOT NULL, created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL, stripe_refund_id TEXT,
            refund_status TEXT DEFAULT 'pending',
            FOREIGN KEY (order_number) REFERENCES orders (order_number)
          );
          INSERT INTO order_returns_new (
            id, order_number, customer_email, customer_name, reason, details,
            items_json, refund_mode, return_label_barcode, status,
            refund_amount, created_at, updated_at, stripe_refund_id, refund_status
          ) SELECT
            id, order_number, customer_email, customer_name, reason, details,
            items_json, refund_mode, return_label_barcode, status,
            refund_amount, created_at, updated_at, stripe_refund_id, refund_status
          FROM order_returns;
          DROP TABLE order_returns;
          ALTER TABLE order_returns_new RENAME TO order_returns;
        `);
      });
    } finally {
      db.exec('PRAGMA foreign_keys = ON;');
    }
  }

  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_products_slug ON products(slug);
    CREATE INDEX IF NOT EXISTS idx_products_sku ON products(sku);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_orders_idempotency_key
      ON orders(idempotency_key) WHERE idempotency_key IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_promo_redemptions_code_email
      ON promo_redemptions(code, email);
    CREATE INDEX IF NOT EXISTS idx_orders_status_expires
      ON orders(status, expires_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_e164
      ON users(phone_e164) WHERE phone_e164 IS NOT NULL;
    CREATE INDEX IF NOT EXISTS idx_phone_otps_phone_created
      ON phone_otps(phone_e164, created_at);
    CREATE INDEX IF NOT EXISTS idx_phone_otps_ip_created
      ON phone_otps(request_ip, created_at);
  `);
}

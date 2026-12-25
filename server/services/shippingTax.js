// Shipping zones/rates + VAT honesty.
//
// Single source for shipping fees. The seeded defaults reproduce the
// rates that orderBuilder previously hardcoded (standard 3.90 EUR,
// free from 40 EUR, priority 6.90 EUR) so seeding changes no price.
// Admins can edit rows in shipping_rates; quoteShipping() falls back
// to the same defaults when the table is empty or a zone is missing,
// so checkout never breaks on a missing rate row.
//
// Prices in the catalogue are TTC (VAT included). VAT_RATE_PERCENT
// (default 20) only describes the included rate; it never changes a
// price by itself.

import { db } from '../db.js';

export const DELIVERY_ESTIMATE = '5 to 9 business days';

const DEFAULT_RATES = [
  { zoneName: 'France', countryCode: 'FR', method: 'standard', fee: 3.9, freeThreshold: 40 },
  { zoneName: 'France', countryCode: 'FR', method: 'priority', fee: 6.9, freeThreshold: null },
  { zoneName: 'European Union', countryCode: '*', method: 'standard', fee: 3.9, freeThreshold: 40 },
  { zoneName: 'European Union', countryCode: '*', method: 'priority', fee: 6.9, freeThreshold: null }
];

let ensured = false;

export function ensureShippingTables() {
  if (ensured) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS shipping_rates (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      zone_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      method TEXT NOT NULL CHECK (method IN ('standard', 'priority')),
      fee REAL NOT NULL CHECK (fee >= 0),
      free_threshold REAL,
      delivery_estimate TEXT NOT NULL DEFAULT '5 to 9 business days',
      is_active INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      UNIQUE (country_code, method)
    );
  `);
  const count = db.prepare('SELECT COUNT(*) AS c FROM shipping_rates').get().c;
  if (count === 0) {
    const now = new Date().toISOString();
    const insert = db.prepare(`
      INSERT OR IGNORE INTO shipping_rates
        (zone_name, country_code, method, fee, free_threshold, delivery_estimate, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)
    `);
    for (const rate of DEFAULT_RATES) {
      insert.run(rate.zoneName, rate.countryCode, rate.method, rate.fee,
        rate.freeThreshold, DELIVERY_ESTIMATE, now, now);
    }
  }
  ensured = true;
}

export function getVatRatePercent() {
  const raw = Number(process.env.VAT_RATE_PERCENT);
  if (Number.isFinite(raw) && raw >= 0 && raw <= 40) return raw;
  return 20;
}

function normalizeMethod(method) {
  return String(method || 'standard').toLowerCase() === 'priority' ? 'priority' : 'standard';
}

function normalizeCountry(countryCode) {
  const code = typeof countryCode === 'string'
    ? countryCode.trim().toUpperCase().slice(0, 2)
    : '';
  return /^[A-Z]{2}$/.test(code) ? code : 'FR';
}

function defaultRate(countryCode, method) {
  return DEFAULT_RATES.find((r) => r.countryCode === countryCode && r.method === method)
    || DEFAULT_RATES.find((r) => r.countryCode === '*' && r.method === method);
}

export function listShippingRates({ activeOnly = false } = {}) {
  ensureShippingTables();
  const rows = db.prepare(`
    SELECT * FROM shipping_rates ${activeOnly ? 'WHERE is_active = 1' : ''}
    ORDER BY country_code ASC, method ASC
  `).all();
  return rows.map((row) => ({
    id: row.id,
    zoneName: row.zone_name,
    countryCode: row.country_code,
    method: row.method,
    fee: Number(row.fee),
    freeThreshold: row.free_threshold === null ? null : Number(row.free_threshold),
    deliveryEstimate: row.delivery_estimate,
    isActive: Boolean(row.is_active),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  }));
}

/**
 * Quote shipping for an order. Server-side only; client totals are
 * never trusted. A free-shipping promo waives the standard fee (the
 * previous behaviour); priority stays paid unless its own free
 * threshold is met.
 */
export function quoteShipping({ countryCode = 'FR', method = 'standard', subtotal = 0, isFreeShippingPromo = false } = {}) {
  ensureShippingTables();
  const country = normalizeCountry(countryCode);
  const normalizedMethod = normalizeMethod(method);
  const safeSubtotal = Number.isFinite(Number(subtotal)) ? Math.max(0, Number(subtotal)) : 0;

  let row = db.prepare(`
    SELECT * FROM shipping_rates
    WHERE is_active = 1 AND method = ? AND country_code = ?
  `).get(normalizedMethod, country);
  if (!row) {
    row = db.prepare(`
      SELECT * FROM shipping_rates
      WHERE is_active = 1 AND method = ? AND country_code = '*'
    `).get(normalizedMethod);
  }

  const fallback = defaultRate(country, normalizedMethod);
  const fee = row ? Number(row.fee) : fallback.fee;
  const freeThreshold = row
    ? (row.free_threshold === null ? null : Number(row.free_threshold))
    : fallback.freeThreshold;
  const deliveryEstimate = row ? row.delivery_estimate : DELIVERY_ESTIMATE;

  const freeByThreshold = freeThreshold !== null && safeSubtotal >= freeThreshold;
  const freeByPromo = normalizedMethod === 'standard' && Boolean(isFreeShippingPromo);
  const isFree = freeByThreshold || freeByPromo;

  return {
    fee: isFree ? 0 : Math.round(fee * 100) / 100,
    baseFee: Math.round(fee * 100) / 100,
    isFree,
    freeThreshold,
    method: normalizedMethod,
    countryCode: country,
    deliveryEstimate
  };
}

export function getShippingInfo() {
  const rates = listShippingRates({ activeOnly: true });
  return {
    deliveryEstimate: DELIVERY_ESTIMATE,
    vatRatePercent: getVatRatePercent(),
    pricesIncludeVat: true,
    currency: 'EUR',
    zones: rates
  };
}

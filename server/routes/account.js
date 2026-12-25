import { Router } from 'express';
import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { requireAuth, clearSessionCookie } from '../services/session.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';

// Account self-service: address book, GDPR export/delete, consent
// preferences, persisted wishlist/compare, session list/revoke.
//
// Coordinator mount: app.use('/api/account', accountRouter);
// requireAuth is applied inside this router to every route.
//
// Lazy additive migrations live here (not db.js): user_addresses,
// user_consents, user_saved_lists. Routers are imported before
// initDatabase runs, so ensureAccountTables retries per request until
// it succeeds; the tables are standalone (no FK to users) so creating
// them early is safe on existing databases.

const router = Router();

const MAX_ADDRESSES = 10;
const WISHLIST_CAP = 100;
const COMPARE_CAP = 4;

let accountTablesReady = false;
export function ensureAccountTables() {
  if (accountTablesReady) return true;
  try {
    db.exec(`
      CREATE TABLE IF NOT EXISTS user_addresses (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        label TEXT NOT NULL DEFAULT 'Adresse',
        full_name TEXT NOT NULL,
        address TEXT NOT NULL,
        postal_code TEXT NOT NULL,
        city TEXT NOT NULL,
        country_code TEXT NOT NULL DEFAULT 'FR',
        phone TEXT NOT NULL DEFAULT '',
        is_default INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_user_addresses_user ON user_addresses(user_id);
      CREATE TABLE IF NOT EXISTS user_consents (
        user_id INTEGER PRIMARY KEY,
        marketing_email INTEGER NOT NULL DEFAULT 0,
        analytics INTEGER NOT NULL DEFAULT 0,
        updated_at TEXT NOT NULL
      );
      CREATE TABLE IF NOT EXISTS user_saved_lists (
        user_id INTEGER NOT NULL,
        list_type TEXT NOT NULL CHECK (list_type IN ('wishlist', 'compare')),
        product_ids_json TEXT NOT NULL DEFAULT '[]',
        updated_at TEXT NOT NULL,
        PRIMARY KEY (user_id, list_type)
      );
    `);
    accountTablesReady = true;
    return true;
  } catch (err) {
    console.error('Account tables migration error:', err);
    return false;
  }
}

router.use((req, res, next) => {
  if (!ensureAccountTables()) {
    return res.status(503).json({ success: false, error: 'Compte indisponible pour le moment.' });
  }
  return next();
});
router.use(requireAuth);

// --- Validation helpers (non-string fields are 400, never 500) --------------

function bodyOf(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

/** Required string: trimmed value, or null when missing/not a string/empty. */
function requiredString(value, maxLength) {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim().slice(0, maxLength);
  return trimmed ? trimmed : null;
}

/** Optional string: '' when absent, null when present but not a string. */
function optionalString(value, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, maxLength);
}

function parseAddressBody(body, { partial = false } = {}) {
  const fields = {};
  const specs = [
    ['label', 'label', 60, false],
    ['fullName', 'full_name', 120, true],
    ['name', 'full_name', 120, true],
    ['address', 'address', 200, true],
    ['postalCode', 'postal_code', 20, true],
    ['city', 'city', 80, true],
    ['phone', 'phone', 30, false]
  ];
  for (const [field, column, maxLength, required] of specs) {
    if (body[field] === undefined) continue;
    if (column in fields) continue;
    const value = required && !partial
      ? requiredString(body[field], maxLength)
      : optionalString(body[field], maxLength);
    if (value === null || (required && !value)) return null;
    fields[column] = value;
  }
  if (!partial) {
    for (const column of ['full_name', 'address', 'postal_code', 'city']) {
      if (!fields[column]) return null;
    }
    if (!fields.label) fields.label = 'Adresse';
    if (fields.phone === undefined) fields.phone = '';
  }
  if (body.countryCode !== undefined || body.country !== undefined) {
    const raw = body.countryCode !== undefined ? body.countryCode : body.country;
    const value = typeof raw === 'string' ? raw.trim().toUpperCase() : null;
    if (!value || !/^[A-Z]{2}$/.test(value)) return null;
    fields.country_code = value;
  } else if (!partial) {
    fields.country_code = 'FR';
  }
  if (body.isDefault !== undefined) {
    if (typeof body.isDefault !== 'boolean') return null;
    fields.is_default = body.isDefault ? 1 : 0;
  } else if (!partial) {
    fields.is_default = 0;
  }
  return fields;
}

function addressOf(row) {
  return {
    id: row.id,
    label: row.label,
    fullName: row.full_name,
    name: row.full_name,
    address: row.address,
    postalCode: row.postal_code,
    city: row.city,
    countryCode: row.country_code,
    country: row.country_code,
    phone: row.phone || '',
    isDefault: Boolean(row.is_default),
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function listAddresses(userId) {
  return db.prepare(`
    SELECT * FROM user_addresses WHERE user_id = ?
    ORDER BY is_default DESC, id ASC
  `).all(userId).map(addressOf);
}

// --- Address book -----------------------------------------------------------

router.get('/addresses', (req, res) => {
  try {
    return res.json({ success: true, addresses: listAddresses(req.user.id), maxAddresses: MAX_ADDRESSES });
  } catch (err) {
    console.error('List addresses error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des adresses.' });
  }
});

router.post('/addresses', (req, res) => {
  try {
    const fields = parseAddressBody(bodyOf(req));
    if (!fields) {
      return res.status(400).json({ success: false, error: 'Adresse invalide : nom, adresse, code postal, ville et code pays (2 lettres) sont requis.' });
    }
    const count = db.prepare('SELECT count(*) AS c FROM user_addresses WHERE user_id = ?')
      .get(req.user.id).c;
    if (count >= MAX_ADDRESSES) {
      return res.status(409).json({ success: false, error: `Vous pouvez enregistrer au maximum ${MAX_ADDRESSES} adresses.` });
    }
    const nowIso = new Date().toISOString();
    const id = withTransaction(() => {
      if (fields.is_default || count === 0) {
        db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
        fields.is_default = 1;
      }
      const result = db.prepare(`
        INSERT INTO user_addresses (
          user_id, label, full_name, address, postal_code, city,
          country_code, phone, is_default, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        req.user.id, fields.label, fields.full_name, fields.address,
        fields.postal_code, fields.city, fields.country_code, fields.phone,
        fields.is_default, nowIso, nowIso
      );
      return Number(result.lastInsertRowid);
    });
    const row = db.prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(id, req.user.id);
    return res.status(201).json({ success: true, address: addressOf(row), addresses: listAddresses(req.user.id) });
  } catch (err) {
    console.error('Create address error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’ajout de l’adresse.' });
  }
});

router.put('/addresses/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, error: 'Adresse invalide.' });
    }
    const existing = db.prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(id, req.user.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Adresse introuvable.' });
    }
    const fields = parseAddressBody(bodyOf(req), { partial: true });
    if (!fields || Object.keys(fields).length === 0) {
      return res.status(400).json({ success: false, error: 'Adresse invalide.' });
    }
    withTransaction(() => {
      if (fields.is_default === 1) {
        db.prepare('UPDATE user_addresses SET is_default = 0 WHERE user_id = ?').run(req.user.id);
      }
      const assignments = Object.keys(fields).map((column) => `${column} = ?`);
      db.prepare(`
        UPDATE user_addresses SET ${assignments.join(', ')}, updated_at = ?
        WHERE id = ? AND user_id = ?
      `).run(...Object.values(fields), new Date().toISOString(), id, req.user.id);
    });
    const row = db.prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(id, req.user.id);
    return res.json({ success: true, address: addressOf(row), addresses: listAddresses(req.user.id) });
  } catch (err) {
    console.error('Update address error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour de l’adresse.' });
  }
});

router.delete('/addresses/:id', (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ success: false, error: 'Adresse invalide.' });
    }
    const existing = db.prepare('SELECT * FROM user_addresses WHERE id = ? AND user_id = ?')
      .get(id, req.user.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: 'Adresse introuvable.' });
    }
    withTransaction(() => {
      db.prepare('DELETE FROM user_addresses WHERE id = ? AND user_id = ?').run(id, req.user.id);
      if (existing.is_default) {
        const next = db.prepare(
          'SELECT id FROM user_addresses WHERE user_id = ? ORDER BY id ASC LIMIT 1'
        ).get(req.user.id);
        if (next) {
          db.prepare('UPDATE user_addresses SET is_default = 1 WHERE id = ?').run(next.id);
        }
      }
    });
    return res.json({ success: true, addresses: listAddresses(req.user.id) });
  } catch (err) {
    console.error('Delete address error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la suppression de l’adresse.' });
  }
});

// --- Consent preferences ------------------------------------------------------

function consentOf(userId) {
  const row = db.prepare('SELECT * FROM user_consents WHERE user_id = ?').get(userId);
  return {
    marketingEmail: row ? Boolean(row.marketing_email) : false,
    analytics: row ? Boolean(row.analytics) : false,
    updatedAt: row ? row.updated_at : null
  };
}

router.get('/consent', (req, res) => {
  try {
    return res.json({ success: true, consent: consentOf(req.user.id) });
  } catch (err) {
    console.error('Get consent error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des préférences.' });
  }
});

router.put('/consent', (req, res) => {
  try {
    const body = bodyOf(req);
    const current = consentOf(req.user.id);
    const next = { ...current };
    let touched = false;
    for (const [field, key] of [['marketingEmail', 'marketingEmail'], ['analytics', 'analytics']]) {
      if (body[field] === undefined) continue;
      if (typeof body[field] !== 'boolean') {
        return res.status(400).json({ success: false, error: `Préférence invalide : ${field} doit être vrai ou faux.` });
      }
      next[key] = body[field];
      touched = true;
    }
    if (!touched) {
      return res.status(400).json({ success: false, error: 'Aucune préférence à mettre à jour.' });
    }
    db.prepare(`
      INSERT INTO user_consents (user_id, marketing_email, analytics, updated_at)
      VALUES (?, ?, ?, ?)
      ON CONFLICT(user_id) DO UPDATE SET
        marketing_email = excluded.marketing_email,
        analytics = excluded.analytics,
        updated_at = excluded.updated_at
    `).run(req.user.id, next.marketingEmail ? 1 : 0, next.analytics ? 1 : 0, new Date().toISOString());
    return res.json({ success: true, consent: consentOf(req.user.id) });
  } catch (err) {
    console.error('Update consent error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour des préférences.' });
  }
});

// --- Persisted wishlist / compare --------------------------------------------

function savedListOf(userId, listType) {
  const row = db.prepare(
    'SELECT product_ids_json FROM user_saved_lists WHERE user_id = ? AND list_type = ?'
  ).get(userId, listType);
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.product_ids_json || '[]');
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

function savedListHandlers(listType, cap, label) {
  return {
    get(req, res) {
      try {
        const productIds = savedListOf(req.user.id, listType);
        return res.json({ success: true, productIds, [listType]: productIds, maxItems: cap });
      } catch (err) {
        console.error(`Get ${listType} error:`, err);
        return res.status(500).json({ success: false, error: `Erreur lors de la récupération de ${label}.` });
      }
    },
    put(req, res) {
      try {
        const body = bodyOf(req);
        const raw = body.productIds !== undefined ? body.productIds : body.ids;
        if (!Array.isArray(raw) || raw.some((id) => typeof id !== 'string' || !id.trim() || id.length > 128)) {
          return res.status(400).json({ success: false, error: 'Liste invalide : identifiants produits attendus.' });
        }
        const productIds = [...new Set(raw.map((id) => id.trim()))];
        if (productIds.length > cap) {
          return res.status(400).json({ success: false, error: `Maximum ${cap} produits dans ${label}.` });
        }
        if (productIds.length > 0) {
          const placeholders = productIds.map(() => '?').join(', ');
          const found = db.prepare(`SELECT id FROM products WHERE id IN (${placeholders})`)
            .all(...productIds).map((row) => row.id);
          const missing = productIds.filter((id) => !found.includes(id));
          if (missing.length > 0) {
            return res.status(400).json({
              success: false,
              error: 'Certains produits sont introuvables.',
              invalidProductIds: missing
            });
          }
        }
        db.prepare(`
          INSERT INTO user_saved_lists (user_id, list_type, product_ids_json, updated_at)
          VALUES (?, ?, ?, ?)
          ON CONFLICT(user_id, list_type) DO UPDATE SET
            product_ids_json = excluded.product_ids_json,
            updated_at = excluded.updated_at
        `).run(req.user.id, listType, JSON.stringify(productIds), new Date().toISOString());
        return res.json({ success: true, productIds, [listType]: productIds, maxItems: cap });
      } catch (err) {
        console.error(`Update ${listType} error:`, err);
        return res.status(500).json({ success: false, error: `Erreur lors de la mise à jour de ${label}.` });
      }
    }
  };
}

const wishlist = savedListHandlers('wishlist', WISHLIST_CAP, 'votre liste de favoris');
const compare = savedListHandlers('compare', COMPARE_CAP, 'votre comparateur');
router.get('/wishlist', wishlist.get);
router.put('/wishlist', wishlist.put);
router.get('/compare', compare.get);
router.put('/compare', compare.put);

// --- Sessions -----------------------------------------------------------------
// Session ids exposed to the client are a 16-char prefix of the stored
// token hash. Raw tokens and full hashes never leave the server.

function sessionIdOf(tokenHash) {
  return String(tokenHash).slice(0, 16);
}

router.get('/sessions', (req, res) => {
  try {
    const rows = db.prepare(`
      SELECT token, created_at, expires_at FROM sessions
      WHERE user_id = ? ORDER BY created_at DESC
    `).all(req.user.id);
    const now = Date.now();
    const sessions = rows
      .filter((row) => Date.parse(row.expires_at) > now)
      .map((row) => ({
        id: sessionIdOf(row.token),
        createdAt: row.created_at,
        expiresAt: row.expires_at,
        isCurrent: row.token === req.sessionTokenHash,
        current: row.token === req.sessionTokenHash
      }));
    return res.json({ success: true, sessions });
  } catch (err) {
    console.error('List sessions error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des sessions.' });
  }
});

router.delete('/sessions/:id', (req, res) => {
  try {
    const id = req.params.id;
    if (typeof id !== 'string' || !/^[a-f0-9]{16}$/.test(id)) {
      return res.status(400).json({ success: false, error: 'Session invalide.' });
    }
    const row = db.prepare(
      'SELECT token FROM sessions WHERE user_id = ? AND substr(token, 1, 16) = ?'
    ).get(req.user.id, id);
    if (!row) {
      return res.status(404).json({ success: false, error: 'Session introuvable.' });
    }
    db.prepare('DELETE FROM sessions WHERE token = ? AND user_id = ?').run(row.token, req.user.id);
    const revokedCurrent = row.token === req.sessionTokenHash;
    if (revokedCurrent) clearSessionCookie(res);
    return res.json({ success: true, revokedCurrent, message: 'Session révoquée.' });
  } catch (err) {
    console.error('Revoke session error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la révocation de la session.' });
  }
});

// --- GDPR export ----------------------------------------------------------------

function tableHasColumn(table, column) {
  try {
    return db.prepare(`PRAGMA table_info(${table})`).all().some((col) => col.name === column);
  } catch {
    return false;
  }
}

router.get('/export', (req, res) => {
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(401).json({ success: false, error: 'Utilisateur introuvable.' });
    const email = user.email || null;

    const orders = db.prepare(`
      SELECT * FROM orders
      WHERE user_id = ? OR (? IS NOT NULL AND customer_email = ?)
      ORDER BY created_at DESC
    `).all(user.id, email, email).map((order) => ({
      orderNumber: order.order_number,
      date: order.created_at,
      status: order.status,
      paymentStatus: order.payment_status,
      customerEmail: order.customer_email,
      customerFirstName: order.customer_first_name,
      customerLastName: order.customer_last_name,
      shippingAddress: order.shipping_address,
      postalCode: order.postal_code,
      city: order.city,
      countryCode: order.country_code,
      subtotal: order.subtotal,
      discountAmount: order.discount_amount,
      discountCode: order.discount_code,
      shippingFee: order.shipping_fee,
      totalAmount: order.total_amount,
      carrier: order.carrier,
      items: db.prepare(`
        SELECT product_id, product_name, variant, unit_price, quantity
        FROM order_items WHERE order_number = ?
      `).all(order.order_number)
    }));

    const returns = email ? db.prepare(`
      SELECT id, order_number, customer_email, customer_name, reason, details,
             items_json, refund_mode, status, refund_amount, created_at, updated_at
      FROM order_returns WHERE customer_email = ? ORDER BY created_at DESC
    `).all(email).map((ret) => {
      let items = [];
      try { items = JSON.parse(ret.items_json || '[]'); } catch { /* keep empty */ }
      const { items_json: _ignored, ...rest } = ret;
      return { ...rest, items };
    }) : [];

    const reviews = email ? db.prepare(`
      SELECT id, product_id, author_name, rating, title, comment,
             is_verified_buyer, helpful_count, country_code, created_at
      FROM product_reviews WHERE author_email = ? ORDER BY created_at DESC
    `).all(email) : [];

    const loyaltyAccount = db.prepare(
      'SELECT referral_code, points, referrals_count, claimed_coupons_json, created_at FROM loyalty_accounts WHERE user_id = ?'
    ).get(user.id);
    const loyaltyHistory = loyaltyAccount ? db.prepare(
      'SELECT id, label, points, type, date FROM loyalty_history WHERE referral_code = ? ORDER BY date DESC'
    ).all(loyaltyAccount.referral_code) : [];

    let newsletter = null;
    if (email && tableHasColumn('newsletter', 'email')) {
      const hasStatus = tableHasColumn('newsletter', 'status');
      const row = db.prepare('SELECT * FROM newsletter WHERE email = ?').get(email);
      if (row) {
        newsletter = {
          email: row.email,
          status: hasStatus ? (row.status || 'confirmed') : 'confirmed',
          consentAt: row.consent_at || null,
          consentSource: row.consent_source || null,
          confirmedAt: row.confirmed_at || null,
          unsubscribedAt: row.unsubscribed_at || null,
          subscribedAt: row.created_at
        };
      }
    }

    const payload = {
      exportedAt: new Date().toISOString(),
      profile: {
        id: user.id,
        email: user.email || '',
        firstName: user.first_name || '',
        lastName: user.last_name || '',
        phone: user.phone_e164 || user.phone || '',
        phoneVerified: Boolean(user.phone_verified),
        address: user.shipping_address || '',
        postalCode: user.postal_code || '',
        city: user.city || '',
        countryCode: user.country_code || 'FR',
        role: user.role,
        emailVerified: Boolean(user.email_verified),
        loyaltyCode: user.loyalty_code || null,
        createdAt: user.created_at
      },
      addresses: listAddresses(user.id),
      consent: consentOf(user.id),
      orders,
      returns,
      reviews,
      loyalty: loyaltyAccount
        ? {
            referralCode: loyaltyAccount.referral_code,
            points: loyaltyAccount.points,
            referralsCount: loyaltyAccount.referrals_count,
            history: loyaltyHistory
          }
        : null,
      wishlist: savedListOf(user.id, 'wishlist'),
      compare: savedListOf(user.id, 'compare'),
      newsletter
    };

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="mes-donnees-eshopstore.json"');
    return res.status(200).send(JSON.stringify(payload, null, 2));
  } catch (err) {
    console.error('Export account error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’export de vos données.' });
  }
});

// --- Account deletion -------------------------------------------------------------
// Orders keep their financial records (amounts, items, status) with all
// personal fields anonymized. Everything else personal is deleted.

function verifyPassword(password, salt, storedHash) {
  if (typeof password !== 'string' || typeof salt !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
}

router.delete('/', authRateLimiter, (req, res) => {
  try {
    const body = bodyOf(req);
    if (body.password !== undefined && typeof body.password !== 'string') {
      return res.status(400).json({ success: false, error: 'Mot de passe invalide.' });
    }
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) return res.status(401).json({ success: false, error: 'Utilisateur introuvable.' });
    if (user.role === 'admin') {
      return res.status(403).json({
        success: false,
        error: 'Un compte administrateur ne peut pas être supprimé depuis cette page.'
      });
    }
    if (user.password_hash) {
      if (!body.password) {
        return res.status(400).json({ success: false, error: 'Veuillez confirmer votre mot de passe pour supprimer le compte.' });
      }
      if (!verifyPassword(body.password, user.salt, user.password_hash)) {
        return res.status(401).json({ success: false, error: 'Mot de passe incorrect.' });
      }
    }

    const anonymizedEmail = `deleted-${user.id}@anonymized.invalid`;
    withTransaction(() => {
      // Anonymize orders and returns, keep financial records.
      db.prepare(`
        UPDATE orders
        SET customer_email = ?, customer_first_name = 'Compte',
            customer_last_name = 'supprimé', shipping_address = '',
            postal_code = '', city = '', user_id = NULL, referral_code = NULL
        WHERE user_id = ? OR (? IS NOT NULL AND customer_email = ?)
      `).run(anonymizedEmail, user.id, user.email, user.email);
      if (user.email) {
        db.prepare(`
          UPDATE order_returns
          SET customer_email = ?, customer_name = 'Compte supprimé'
          WHERE customer_email = ?
        `).run(anonymizedEmail, user.email);
        db.prepare(`
          UPDATE product_reviews
          SET author_name = 'Client supprimé', author_email = NULL
          WHERE author_email = ?
        `).run(user.email);
        db.prepare('DELETE FROM newsletter WHERE email = ?').run(user.email);
        db.prepare('UPDATE promo_codes SET owner_email = ? WHERE LOWER(owner_email) = ?')
          .run(anonymizedEmail, user.email.toLowerCase());
        db.prepare('UPDATE promo_redemptions SET email = ? WHERE LOWER(email) = ?')
          .run(anonymizedEmail, user.email.toLowerCase());
      }
      // Loyalty account and history.
      const loyalty = db.prepare('SELECT referral_code FROM loyalty_accounts WHERE user_id = ?')
        .get(user.id);
      if (loyalty) {
        db.prepare('DELETE FROM loyalty_history WHERE referral_code = ?').run(loyalty.referral_code);
        db.prepare('DELETE FROM loyalty_accounts WHERE referral_code = ?').run(loyalty.referral_code);
      }
      // Personal data owned by this account module and sessions/OTPs.
      db.prepare('DELETE FROM user_addresses WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM user_consents WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM user_saved_lists WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
      db.prepare('DELETE FROM phone_otps WHERE user_id = ?').run(user.id);
      if (user.phone_e164) {
        db.prepare('DELETE FROM phone_otps WHERE phone_e164 = ?').run(user.phone_e164);
      }
      db.prepare('DELETE FROM users WHERE id = ?').run(user.id);
    });

    clearSessionCookie(res);
    return res.json({
      success: true,
      message: 'Votre compte a été supprimé. Vos commandes sont conservées de façon anonymisée pour la comptabilité.'
    });
  } catch (err) {
    console.error('Delete account error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la suppression du compte.' });
  }
});

export default router;

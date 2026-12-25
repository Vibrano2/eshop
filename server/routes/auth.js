import { Router } from 'express';
import crypto from 'node:crypto';
import { db } from '../db.js';
import {
  authRateLimiter,
  otpRequestRateLimiter,
  otpVerifyRateLimiter
} from '../middleware/rateLimiter.js';
import {
  createSession,
  getSessionToken,
  getSessionUser,
  hashSessionToken,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  deleteSession,
  deleteUserSessions
} from '../services/session.js';
import { sendVerificationEmail, sendPasswordResetEmail, isEmailConfigured } from '../services/email.js';
import {
  normalizePhoneE164,
  countryCodeForPhone,
  isOtpConfigured,
  hashOtpCode,
  sendSms,
  otpMessage
} from '../services/kyaSms.js';

const router = Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const WELCOME_POINTS = 50;
const VERIFICATION_TTL_MS = 24 * 60 * 60 * 1000;

// Backwards-compatible name for the session middleware.
export const authenticateToken = requireAuth;

// --- Password hashing (scrypt, timing-safe verify) --------------------------

function hashPassword(password, salt = null) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(password, s, 64).toString('hex');
  return { salt: s, hash };
}

function verifyPassword(password, salt, storedHash) {
  if (typeof password !== 'string' || typeof salt !== 'string' || typeof storedHash !== 'string') {
    return false;
  }
  const hash = crypto.scryptSync(password, salt, 64).toString('hex');
  const bufA = Buffer.from(hash, 'hex');
  const bufB = Buffer.from(storedHash, 'hex');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Dummy credentials so login takes the same time whether or not the
// email is registered (no account-enumeration timing signal).
const DUMMY_CREDENTIALS = hashPassword(crypto.randomBytes(32).toString('hex'));

// --- Validation helpers -----------------------------------------------------

function bodyOf(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

/** Optional string field: '' when absent, null when present but not a string. */
function optionalString(value, maxLength) {
  if (value === undefined || value === null) return '';
  if (typeof value !== 'string') return null;
  return value.trim().slice(0, maxLength);
}

function validEmail(value) {
  return typeof value === 'string'
    && value.trim().length <= 254
    && EMAIL_REGEX.test(value.trim());
}

function validNewPassword(value) {
  return typeof value === 'string' && value.length >= 8 && value.length <= 256;
}

// --- Loyalty ----------------------------------------------------------------

function generateLoyaltyCode() {
  // Crypto-random, not enumerable: ESHOP-EU + 10 unambiguous characters.
  const alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (const byte of crypto.randomBytes(10)) {
    suffix += alphabet[byte % alphabet.length];
  }
  return `ESHOP-EU${suffix}`;
}

function freshLoyaltyCode() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const code = generateLoyaltyCode();
    if (!db.prepare('SELECT 1 FROM loyalty_accounts WHERE referral_code = ?').get(code)) {
      return code;
    }
  }
  throw new Error('Could not generate a unique loyalty code');
}

function loyaltyPointsFor(code) {
  if (!code) return 0;
  const account = db.prepare('SELECT points FROM loyalty_accounts WHERE referral_code = ?').get(code);
  return account ? account.points : 0;
}

/**
 * Ensure the user has their own loyalty account (created fresh with 0
 * points, never adopted from an existing account found by email).
 * Returns the referral code.
 */
function ensureOwnLoyaltyAccount(user) {
  if (user.loyalty_code) {
    const existing = db.prepare('SELECT referral_code FROM loyalty_accounts WHERE referral_code = ?')
      .get(user.loyalty_code);
    if (existing) return user.loyalty_code;
  }
  const code = freshLoyaltyCode();
  db.prepare(`
    INSERT INTO loyalty_accounts (referral_code, email, points, referrals_count, claimed_coupons_json, created_at, user_id)
    VALUES (?, ?, 0, 0, '[]', datetime('now'), ?)
  `).run(code, user.email, user.id);
  db.prepare('UPDATE users SET loyalty_code = ? WHERE id = ?').run(code, user.id);
  return code;
}

/** Credit the one-time welcome points; the unique history id makes it once-ever. */
function creditWelcomePointsOnce(user) {
  const code = ensureOwnLoyaltyAccount(user);
  const inserted = db.prepare(`
    INSERT OR IGNORE INTO loyalty_history (id, referral_code, label, points, type, date)
    VALUES (?, ?, 'Cadeau de bienvenue', ?, 'credit', date('now'))
  `).run(`welcome-${user.id}`, code, WELCOME_POINTS);
  if (inserted.changes > 0) {
    db.prepare('UPDATE loyalty_accounts SET points = points + ? WHERE referral_code = ?')
      .run(WELCOME_POINTS, code);
    return true;
  }
  return false;
}

// --- Email verification -----------------------------------------------------

function issueVerificationToken(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + VERIFICATION_TTL_MS).toISOString();
  db.prepare(`
    UPDATE users
    SET email_verification_token_hash = ?, email_verification_expires_at = ?
    WHERE id = ?
  `).run(hashSessionToken(token), expiresAt, userId);
  return token;
}

async function dispatchVerificationEmail(user) {
  const token = issueVerificationToken(user.id);
  return sendVerificationEmail({ email: user.email, firstName: user.first_name, token });
}

// --- Profile shape ----------------------------------------------------------

function profileOf(user, { includeOrdersCount = false } = {}) {
  const profile = {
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
    loyaltyCode: user.loyalty_code || null,
    loyaltyPoints: loyaltyPointsFor(user.loyalty_code),
    emailVerified: Boolean(user.email_verified)
  };
  if (includeOrdersCount) {
    const row = db.prepare('SELECT count(*) as count FROM orders WHERE customer_email = ?').get(user.email);
    profile.ordersCount = row ? row.count : 0;
  }
  return profile;
}

// POST /api/auth/register
router.post('/register', authRateLimiter, async (req, res) => {
  try {
    const body = bodyOf(req);
    const { email, password, firstName, lastName } = body;

    if (!validEmail(email)) {
      return res.status(400).json({ success: false, error: 'Adresse e-mail invalide.' });
    }
    if (!validNewPassword(password)) {
      return res.status(400).json({ success: false, error: 'Le mot de passe doit contenir entre 8 et 256 caractères.' });
    }
    const safeFirstName = optionalString(firstName, 60);
    const safeLastName = optionalString(lastName, 60);
    if (!safeFirstName || !safeLastName) {
      return res.status(400).json({ success: false, error: 'Le prénom et le nom sont requis.' });
    }
    const safePhone = optionalString(body.phone, 30);
    const safeAddress = optionalString(body.address ?? body.shippingAddress, 120);
    const safePostalCode = optionalString(body.postalCode, 20);
    const safeCity = optionalString(body.city, 60);
    const rawCountry = body.countryCode === undefined || body.countryCode === null || body.countryCode === ''
      ? 'FR'
      : body.countryCode;
    const safeCountryCode = typeof rawCountry === 'string' ? rawCountry.trim().toUpperCase() : null;
    if (safePhone === null || safeAddress === null || safePostalCode === null || safeCity === null
      || !safeCountryCode || !/^[A-Z]{2}$/.test(safeCountryCode)) {
      return res.status(400).json({ success: false, error: 'Certains champs du profil sont invalides.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      return res.status(409).json({ success: false, error: 'Cette adresse e-mail est déjà associée à un compte.' });
    }

    const { salt, hash } = hashPassword(password);
    // Always a fresh loyalty account with 0 points owned by this user.
    // An existing loyalty account with the same email is never adopted:
    // the email is unverified at this point. Welcome points are credited
    // only after email verification.
    const loyaltyCode = freshLoyaltyCode();

    let userId;
    db.exec('BEGIN IMMEDIATE;');
    try {
      const result = db.prepare(`
        INSERT INTO users (
          email, password_hash, salt, first_name, last_name, phone,
          shipping_address, postal_code, city, country_code, role, loyalty_code,
          email_verified, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'customer', ?, 0, datetime('now'))
      `).run(
        normalizedEmail, hash, salt, safeFirstName, safeLastName, safePhone,
        safeAddress, safePostalCode, safeCity, safeCountryCode, loyaltyCode
      );
      userId = Number(result.lastInsertRowid);
      db.prepare(`
        INSERT INTO loyalty_accounts (referral_code, email, points, referrals_count, claimed_coupons_json, created_at, user_id)
        VALUES (?, ?, 0, 0, '[]', datetime('now'), ?)
      `).run(loyaltyCode, normalizedEmail, userId);
      db.exec('COMMIT;');
    } catch (txErr) {
      try { db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
      throw txErr;
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const emailResult = await dispatchVerificationEmail(user);
    const { token } = createSession(userId);
    setSessionCookie(res, token);

    return res.status(201).json({
      success: true,
      token,
      user: profileOf(user),
      emailVerified: false,
      verificationEmailSent: emailResult.success,
      emailConfigured: emailResult.configured,
      message: emailResult.success
        ? 'Compte créé avec succès ! Vérifiez votre e-mail pour activer votre compte et recevoir vos 50 points de bienvenue.'
        : 'Compte créé avec succès ! L’e-mail de vérification n’a pas pu être envoyé (service e-mail non configuré ou indisponible) ; vous pourrez le renvoyer depuis votre compte.'
    });
  } catch (err) {
    console.error('Registration error:', err);
    return res.status(500).json({ success: false, error: 'Une erreur est survenue lors de l’inscription.' });
  }
});

// POST /api/auth/login
router.post('/login', authRateLimiter, (req, res) => {
  try {
    const { email, password } = bodyOf(req);
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password
      || password.length > 1024) {
      return res.status(400).json({ success: false, error: 'Veuillez saisir votre email et votre mot de passe.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);

    // Always run a scrypt verification, against dummy credentials when
    // the account does not exist, so timing does not reveal registration.
    const isValid = user
      ? verifyPassword(password, user.salt, user.password_hash)
      : verifyPassword(password, DUMMY_CREDENTIALS.salt, DUMMY_CREDENTIALS.hash);

    if (!user || !isValid) {
      return res.status(401).json({ success: false, error: 'Adresse email ou mot de passe incorrect.' });
    }

    const { token } = createSession(user.id);
    setSessionCookie(res, token);

    return res.json({
      success: true,
      token,
      user: profileOf(user, { includeOrdersCount: true }),
      emailVerified: Boolean(user.email_verified),
      message: `Ravi de vous revoir, ${user.first_name} !`
    });
  } catch (err) {
    console.error('Login error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la connexion.' });
  }
});

// GET|POST /api/auth/verify-email
function handleVerifyEmail(token, res) {
  if (typeof token !== 'string' || !token.trim()) {
    return res.status(400).json({ success: false, error: 'Jeton de vérification manquant.' });
  }
  const tokenHash = hashSessionToken(token.trim());
  const user = db.prepare(
    'SELECT * FROM users WHERE email_verification_token_hash = ?'
  ).get(tokenHash);
  if (!user) {
    return res.status(400).json({ success: false, error: 'Lien de vérification invalide ou déjà utilisé.' });
  }
  const expiresAtMs = Date.parse(user.email_verification_expires_at || '');
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    return res.status(400).json({
      success: false,
      error: 'Lien de vérification expiré. Demandez un nouvel e-mail de vérification depuis votre compte.'
    });
  }

  let welcomePointsCredited = false;
  db.exec('BEGIN IMMEDIATE;');
  try {
    db.prepare(`
      UPDATE users
      SET email_verified = 1,
          email_verification_token_hash = NULL,
          email_verification_expires_at = NULL
      WHERE id = ?
    `).run(user.id);
    welcomePointsCredited = creditWelcomePointsOnce(user);
    db.exec('COMMIT;');
  } catch (txErr) {
    try { db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
    throw txErr;
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
  return res.json({
    success: true,
    emailVerified: true,
    welcomePointsCredited,
    user: profileOf(updated),
    message: welcomePointsCredited
      ? 'Adresse e-mail vérifiée ! Vos 50 points de bienvenue ont été crédités.'
      : 'Adresse e-mail vérifiée !'
  });
}

router.get('/verify-email', (req, res) => {
  try {
    return handleVerifyEmail(req.query ? req.query.token : null, res);
  } catch (err) {
    console.error('Verify email error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification de l’e-mail.' });
  }
});

router.post('/verify-email', authRateLimiter, (req, res) => {
  try {
    return handleVerifyEmail(bodyOf(req).token, res);
  } catch (err) {
    console.error('Verify email error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification de l’e-mail.' });
  }
});

// POST /api/auth/resend-verification
router.post('/resend-verification', requireAuth, authRateLimiter, async (req, res) => {
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    if (!user) {
      return res.status(401).json({ success: false, error: 'Utilisateur introuvable.' });
    }
    if (!user.email) {
      return res.status(400).json({
        success: false,
        emailVerified: false,
        verificationEmailSent: false,
        emailConfigured: isEmailConfigured(),
        error: 'Aucune adresse e-mail sur ce compte. Ajoutez-en une depuis votre profil pour la vérifier.'
      });
    }
    if (user.email_verified) {
      return res.json({
        success: true,
        emailVerified: true,
        verificationEmailSent: false,
        emailConfigured: isEmailConfigured(),
        message: 'Votre adresse e-mail est déjà vérifiée.'
      });
    }
    const emailResult = await dispatchVerificationEmail(user);
    if (!emailResult.success) {
      return res.status(503).json({
        success: false,
        emailVerified: false,
        verificationEmailSent: false,
        emailConfigured: emailResult.configured,
        error: emailResult.configured
          ? 'L’e-mail de vérification n’a pas pu être envoyé. Réessayez plus tard.'
          : 'Service e-mail non configuré : l’e-mail de vérification ne peut pas être envoyé.'
      });
    }
    return res.json({
      success: true,
      emailVerified: false,
      verificationEmailSent: true,
      emailConfigured: true,
      message: 'E-mail de vérification envoyé. Il expire dans 24 heures.'
    });
  } catch (err) {
    console.error('Resend verification error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’envoi de l’e-mail de vérification.' });
  }
});

// GET /api/auth/me
router.get('/me', requireAuth, (req, res) => {
  try {
    return res.json({
      success: true,
      user: profileOf(req.user, { includeOrdersCount: true }),
      emailVerified: Boolean(req.user.email_verified)
    });
  } catch (err) {
    console.error('Me endpoint error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération du profil.' });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  try {
    deleteSession(getSessionToken(req));
    clearSessionCookie(res);
    return res.json({ success: true, message: 'Déconnexion réussie.' });
  } catch (err) {
    console.error('Logout error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la déconnexion.' });
  }
});

// GET /api/auth/orders
router.get('/orders', requireAuth, (req, res) => {
  try {
    const orders = db.prepare(`
      SELECT * FROM orders
      WHERE customer_email = ?
      ORDER BY created_at DESC
    `).all(req.user.email);

    const ordersWithItems = orders.map((order) => {
      const items = db.prepare('SELECT * FROM order_items WHERE order_number = ?').all(order.order_number);
      let trackingSteps = [];
      try {
        trackingSteps = JSON.parse(order.tracking_steps_json || '[]');
      } catch { /* keep empty */ }

      return {
        orderNumber: order.order_number,
        date: order.created_at,
        customerEmail: order.customer_email,
        customerFirstName: order.customer_first_name,
        customerLastName: order.customer_last_name,
        shippingAddress: order.shipping_address,
        postalCode: order.postal_code,
        city: order.city,
        countryCode: order.country_code,
        subtotal: order.subtotal,
        discountAmount: order.discount_amount,
        shippingFee: order.shipping_fee,
        totalAmount: order.total_amount,
        carrier: order.carrier,
        estimatedDelivery: order.estimated_delivery,
        status: order.status,
        trackingSteps,
        items
      };
    });

    return res.json({ success: true, orders: ordersWithItems });
  } catch (err) {
    console.error('Fetch user orders error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des commandes.' });
  }
});

// GET /api/auth/returns
router.get('/returns', requireAuth, (req, res) => {
  try {
    const returns = db.prepare(`
      SELECT * FROM order_returns
      WHERE customer_email = ?
      ORDER BY created_at DESC
    `).all(req.user.email);

    const parsedReturns = returns.map((ret) => {
      let items = [];
      try {
        items = JSON.parse(ret.items_json || '[]');
      } catch { /* keep empty */ }

      return {
        id: ret.id,
        orderNumber: ret.order_number,
        customerEmail: ret.customer_email,
        customerName: ret.customer_name,
        reason: ret.reason,
        details: ret.details,
        items,
        refundMode: ret.refund_mode,
        returnLabelBarcode: ret.return_label_barcode,
        status: ret.status,
        refundAmount: ret.refund_amount,
        createdAt: ret.created_at,
        updatedAt: ret.updated_at
      };
    });

    return res.json({ success: true, returns: parsedReturns });
  } catch (err) {
    console.error('Fetch user returns error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la récupération des retours.' });
  }
});

// PUT /api/auth/profile
router.put('/profile', requireAuth, async (req, res) => {
  try {
    const body = bodyOf(req);
    const updates = [];
    const values = [];

    const stringFields = [
      ['firstName', 'first_name', 60, true],
      ['lastName', 'last_name', 60, true],
      ['postalCode', 'postal_code', 20, false],
      ['city', 'city', 60, false]
    ];
    for (const [field, column, maxLength, required] of stringFields) {
      if (body[field] === undefined) continue;
      const value = optionalString(body[field], maxLength);
      if (value === null || (required && !value)) {
        return res.status(400).json({ success: false, error: `Champ invalide : ${field}.` });
      }
      updates.push(`${column} = ?`);
      values.push(value);
    }

    // Phone is a contact field here, never a verified identity: editing
    // it to anything other than the OTP-verified number clears the
    // verified binding. Re-binding requires the SMS OTP flow.
    if (body.phone !== undefined) {
      const value = optionalString(body.phone, 30);
      if (value === null) {
        return res.status(400).json({ success: false, error: 'Champ invalide : phone.' });
      }
      const normalized = normalizePhoneE164(value);
      if (normalized && req.user.phone_e164 && normalized === req.user.phone_e164) {
        updates.push('phone = ?');
        values.push(normalized);
      } else {
        updates.push('phone = ?', 'phone_e164 = NULL', 'phone_verified = 0');
        values.push(value);
      }
    }

    const addressValue = body.address !== undefined ? body.address : body.shippingAddress;
    if (addressValue !== undefined) {
      const value = optionalString(addressValue, 120);
      if (value === null) {
        return res.status(400).json({ success: false, error: 'Champ invalide : address.' });
      }
      updates.push('shipping_address = ?');
      values.push(value);
    }

    if (body.countryCode !== undefined) {
      const value = typeof body.countryCode === 'string' ? body.countryCode.trim().toUpperCase() : null;
      if (!value || !/^[A-Z]{2}$/.test(value)) {
        return res.status(400).json({ success: false, error: 'Code pays invalide.' });
      }
      updates.push('country_code = ?');
      values.push(value);
    }

    let emailChanged = false;
    if (body.email !== undefined) {
      if (!validEmail(body.email)) {
        return res.status(400).json({ success: false, error: 'Adresse e-mail invalide.' });
      }
      const normalizedEmail = body.email.trim().toLowerCase();
      if (normalizedEmail !== req.user.email) {
        const clash = db.prepare('SELECT id FROM users WHERE email = ? AND id <> ?')
          .get(normalizedEmail, req.user.id);
        if (clash) {
          return res.status(409).json({ success: false, error: 'Cette adresse e-mail est déjà associée à un compte.' });
        }
        emailChanged = true;
        updates.push('email = ?', 'email_verified = 0');
        values.push(normalizedEmail);
      }
    }

    if (updates.length > 0) {
      db.prepare(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`).run(...values, req.user.id);
    }

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);

    let verificationEmailSent = false;
    let emailConfigured = isEmailConfigured();
    if (emailChanged) {
      // Keep the user's own loyalty account in sync with the new email,
      // then restart the verification flow for the new address. Welcome
      // points are once-ever, so re-verifying cannot re-credit them.
      db.prepare('UPDATE loyalty_accounts SET email = ? WHERE user_id = ?')
        .run(updated.email, updated.id);
      const emailResult = await dispatchVerificationEmail(updated);
      verificationEmailSent = emailResult.success;
      emailConfigured = emailResult.configured;
    }

    return res.json({
      success: true,
      user: profileOf(updated, { includeOrdersCount: true }),
      emailVerified: Boolean(updated.email_verified),
      verificationEmailSent,
      emailConfigured,
      message: emailChanged
        ? 'Profil mis à jour. Vérifiez votre nouvelle adresse e-mail pour la confirmer.'
        : 'Profil mis à jour avec succès.'
    });
  } catch (err) {
    console.error('Update profile error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la mise à jour du profil.' });
  }
});

// PUT /api/auth/password
router.put('/password', requireAuth, authRateLimiter, (req, res) => {
  try {
    const { currentPassword, newPassword } = bodyOf(req);
    if (typeof currentPassword !== 'string' || !currentPassword || currentPassword.length > 1024) {
      return res.status(400).json({ success: false, error: 'Veuillez renseigner le mot de passe actuel et le nouveau mot de passe.' });
    }
    if (!validNewPassword(newPassword)) {
      return res.status(400).json({ success: false, error: 'Le nouveau mot de passe doit comporter entre 8 et 256 caractères.' });
    }

    const credentials = db.prepare('SELECT password_hash, salt FROM users WHERE id = ?').get(req.user.id);
    if (!credentials || !credentials.password_hash || !credentials.salt) {
      return res.status(400).json({ success: false, error: 'Impossible de vérifier les identifiants.' });
    }
    if (!verifyPassword(currentPassword, credentials.salt, credentials.password_hash)) {
      return res.status(401).json({ success: false, error: 'Le mot de passe actuel est incorrect.' });
    }

    const { salt: newSalt, hash: newHash } = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ?, salt = ? WHERE id = ?')
      .run(newHash, newSalt, req.user.id);

    // Revoke every other session; the current one stays valid.
    const currentHash = req.sessionTokenHash || hashSessionToken(getSessionToken(req));
    deleteUserSessions(req.user.id, currentHash);

    return res.json({
      success: true,
      message: 'Votre mot de passe a été modifié avec succès. Les autres sessions ont été déconnectées.'
    });
  } catch (err) {
    console.error('Change password error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors du changement de mot de passe.' });
  }
});

// --- Password reset (email link, hashed single-use token, 1h) -------------
//
// Lazy additive migration: the reset columns live here, not in db.js.
// ensureResetColumns retries per request until the users table exists
// (routers are imported before initDatabase runs).

const RESET_TTL_MS = 60 * 60 * 1000;
let resetColumnsReady = false;

export function ensureResetColumns() {
  if (resetColumnsReady) return true;
  try {
    const cols = db.prepare('PRAGMA table_info(users)').all();
    if (cols.length === 0) return false;
    for (const [column, definition] of [
      ['password_reset_token_hash', 'TEXT'],
      ['password_reset_expires_at', 'TEXT']
    ]) {
      if (!cols.some((col) => col.name === column)) {
        db.exec(`ALTER TABLE users ADD COLUMN ${column} ${definition}`);
      }
    }
    resetColumnsReady = true;
    return true;
  } catch (err) {
    console.error('Password reset migration error:', err);
    return false;
  }
}

const GENERIC_RESET_MESSAGE = 'Si un compte existe pour cette adresse e-mail, un lien de réinitialisation vient d’être envoyé. Il expire dans 1 heure.';

// POST /api/auth/forgot-password { email }
// Generic response: never reveals whether the account exists. The only
// non-generic outcome is 503 when email is unconfigured, which depends
// on server config only and is identical for every address.
router.post('/forgot-password', authRateLimiter, async (req, res) => {
  try {
    const { email } = bodyOf(req);
    if (!validEmail(email)) {
      return res.status(400).json({ success: false, error: 'Adresse e-mail invalide.' });
    }
    if (!isEmailConfigured()) {
      return res.status(503).json({
        success: false,
        emailConfigured: false,
        error: 'Service e-mail non configuré : la réinitialisation du mot de passe est indisponible pour le moment.'
      });
    }
    ensureResetColumns();
    const normalizedEmail = email.trim().toLowerCase();
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (user && user.password_hash && resetColumnsReady) {
      const token = crypto.randomBytes(32).toString('hex');
      db.prepare(`
        UPDATE users
        SET password_reset_token_hash = ?, password_reset_expires_at = ?
        WHERE id = ?
      `).run(hashSessionToken(token), new Date(Date.now() + RESET_TTL_MS).toISOString(), user.id);
      const sent = await sendPasswordResetEmail({ email: user.email, firstName: user.first_name, token });
      if (!sent.success) {
        // Logged server-side only: reporting it would enumerate accounts.
        console.error('Password reset email failed:', sent.error || 'unknown');
      }
    }
    return res.json({ success: true, emailConfigured: true, message: GENERIC_RESET_MESSAGE });
  } catch (err) {
    console.error('Forgot password error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la demande de réinitialisation.' });
  }
});

// POST /api/auth/reset-password { token, newPassword }
// Single-use: the token hash is cleared atomically with the password
// change, and every existing session is revoked.
router.post('/reset-password', authRateLimiter, (req, res) => {
  try {
    const { token, newPassword } = bodyOf(req);
    if (typeof token !== 'string' || !token.trim() || token.length > 256) {
      return res.status(400).json({ success: false, error: 'Lien de réinitialisation invalide ou expiré. Demandez un nouveau lien.' });
    }
    if (!validNewPassword(newPassword)) {
      return res.status(400).json({ success: false, error: 'Le nouveau mot de passe doit comporter entre 8 et 256 caractères.' });
    }
    ensureResetColumns();
    if (!resetColumnsReady) {
      return res.status(503).json({ success: false, error: 'Réinitialisation indisponible pour le moment.' });
    }
    const tokenHash = hashSessionToken(token.trim());
    const user = db.prepare(
      'SELECT id, password_reset_expires_at FROM users WHERE password_reset_token_hash = ?'
    ).get(tokenHash);
    const expiresAtMs = user ? Date.parse(user.password_reset_expires_at || '') : NaN;
    if (!user || !Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      return res.status(400).json({ success: false, error: 'Lien de réinitialisation invalide ou expiré. Demandez un nouveau lien.' });
    }
    const { salt, hash } = hashPassword(newPassword);
    db.exec('BEGIN IMMEDIATE;');
    try {
      const updated = db.prepare(`
        UPDATE users
        SET password_hash = ?, salt = ?,
            password_reset_token_hash = NULL, password_reset_expires_at = NULL
        WHERE id = ? AND password_reset_token_hash = ?
      `).run(hash, salt, user.id, tokenHash);
      if (updated.changes === 0) {
        db.exec('ROLLBACK;');
        return res.status(400).json({ success: false, error: 'Lien de réinitialisation invalide ou expiré. Demandez un nouveau lien.' });
      }
      deleteUserSessions(user.id);
      db.exec('COMMIT;');
    } catch (txErr) {
      try { db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
      throw txErr;
    }
    clearSessionCookie(res);
    return res.json({
      success: true,
      message: 'Votre mot de passe a été réinitialisé. Connectez-vous avec votre nouveau mot de passe.'
    });
  } catch (err) {
    console.error('Reset password error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la réinitialisation du mot de passe.' });
  }
});

// --- Phone OTP login / linking (KYA SMS only) ------------------------------
//
// Codes are 6 digits, HMAC-hashed at rest with OTP_PEPPER, expire in
// 10 minutes, single-use, max 5 attempts, 60s resend cooldown, max 5
// requests per phone per hour and 10 per IP per hour (plus the per-IP
// middleware limiters). Unconfigured KYA/pepper fails closed with 503 —
// no code is ever generated, logged, returned, or faked as sent.

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_MAX_PER_PHONE_HOUR = 5;
const OTP_MAX_PER_IP_HOUR = (() => {
  const parsed = Number.parseInt(process.env.OTP_IP_HOURLY_MAX || '', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 10;
})();
const OTP_LANGS = ['fr', 'en', 'de', 'es'];

function optionalSessionUser(req) {
  try {
    return getSessionUser(req);
  } catch {
    return null;
  }
}

function smsUnavailable(res) {
  return res.status(503).json({
    success: false,
    smsConfigured: false,
    error: 'Connexion par SMS indisponible : le service SMS n’est pas configuré. Utilisez votre adresse e-mail.'
  });
}

// GET /api/auth/phone/config — lets the UI show the honest unavailable
// state before the user types a number. No secrets, just a boolean.
router.get('/phone/config', (req, res) => {
  return res.json({ success: true, smsConfigured: isOtpConfigured() });
});

// POST /api/auth/phone/request-otp { phone, lang? }
// Anonymous: login (or create) by phone. Logged-in: link this phone to
// the current account after verification.
router.post('/phone/request-otp', otpRequestRateLimiter, async (req, res) => {
  try {
    const body = bodyOf(req);
    const phone = normalizePhoneE164(body.phone);
    if (!phone) {
      return res.status(400).json({
        success: false,
        error: 'Numéro de téléphone invalide. Utilisez le format international, par exemple +33 6 12 34 56 78.'
      });
    }
    if (!isOtpConfigured()) return smsUnavailable(res);

    const sessionUser = optionalSessionUser(req);
    if (sessionUser) {
      const bound = db.prepare('SELECT id FROM users WHERE phone_e164 = ?').get(phone);
      if (bound && Number(bound.id) !== Number(sessionUser.id)) {
        return res.status(409).json({
          success: false,
          error: 'Ce numéro est déjà associé à un autre compte.'
        });
      }
    }

    const now = Date.now();
    const hourAgo = new Date(now - 60 * 60 * 1000).toISOString();
    const perPhone = db.prepare(
      'SELECT count(*) AS c FROM phone_otps WHERE phone_e164 = ? AND created_at >= ?'
    ).get(phone, hourAgo).c;
    if (perPhone >= OTP_MAX_PER_PHONE_HOUR) {
      return res.status(429).json({
        success: false,
        error: 'Trop de codes demandés pour ce numéro. Réessayez dans une heure.',
        retryAfterSeconds: 3600
      });
    }
    const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
    const perIp = db.prepare(
      'SELECT count(*) AS c FROM phone_otps WHERE request_ip = ? AND created_at >= ?'
    ).get(ip, hourAgo).c;
    if (perIp >= OTP_MAX_PER_IP_HOUR) {
      return res.status(429).json({
        success: false,
        error: 'Trop de codes demandés. Réessayez dans une heure.',
        retryAfterSeconds: 3600
      });
    }

    const last = db.prepare(
      'SELECT created_at, status FROM phone_otps WHERE phone_e164 = ? ORDER BY id DESC LIMIT 1'
    ).get(phone);
    if (last && last.status !== 'failed') {
      const elapsed = now - Date.parse(last.created_at);
      if (Number.isFinite(elapsed) && elapsed < OTP_RESEND_COOLDOWN_MS) {
        const retryAfterSeconds = Math.ceil((OTP_RESEND_COOLDOWN_MS - elapsed) / 1000);
        res.setHeader('Retry-After', retryAfterSeconds);
        return res.status(429).json({
          success: false,
          error: 'Un code vient d’être envoyé. Patientez avant d’en demander un nouveau.',
          retryAfterSeconds
        });
      }
    }

    const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
    const codeHash = hashOtpCode(phone, code);
    if (!codeHash) return smsUnavailable(res);

    // Only the newest code can verify.
    db.prepare(
      "UPDATE phone_otps SET status = 'superseded' WHERE phone_e164 = ? AND status = 'pending'"
    ).run(phone);
    const inserted = db.prepare(`
      INSERT INTO phone_otps (
        phone_e164, code_hash, purpose, user_id, attempts, status,
        request_ip, created_at, expires_at
      ) VALUES (?, ?, ?, ?, 0, 'pending', ?, ?, ?)
    `).run(
      phone,
      codeHash,
      sessionUser ? 'link' : 'login',
      sessionUser ? sessionUser.id : null,
      ip,
      new Date(now).toISOString(),
      new Date(now + OTP_TTL_MS).toISOString()
    );
    const otpId = Number(inserted.lastInsertRowid);

    const lang = OTP_LANGS.includes(body.lang) ? body.lang : 'fr';
    const sent = await sendSms({ toE164: phone, message: otpMessage(code, lang) });
    if (!sent.success) {
      db.prepare("UPDATE phone_otps SET status = 'failed' WHERE id = ?").run(otpId);
      if (!sent.configured) return smsUnavailable(res);
      return res.status(502).json({
        success: false,
        smsConfigured: true,
        error: 'Le SMS n’a pas pu être envoyé. Vérifiez le numéro et réessayez.'
      });
    }

    return res.json({
      success: true,
      smsConfigured: true,
      expiresInSeconds: OTP_TTL_MS / 1000,
      resendAfterSeconds: OTP_RESEND_COOLDOWN_MS / 1000,
      message: 'Code envoyé par SMS. Il expire dans 10 minutes.'
    });
  } catch (err) {
    console.error('Phone OTP request error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’envoi du code SMS.' });
  }
});

// POST /api/auth/phone/verify-otp { phone, code }
// On success: log in the account bound to the phone, link it to the
// logged-in account, or create a phone-only account (email/password can
// be added later from the profile). Issues the same session cookie as
// email login.
router.post('/phone/verify-otp', otpVerifyRateLimiter, (req, res) => {
  try {
    const body = bodyOf(req);
    const phone = normalizePhoneE164(body.phone);
    const code = typeof body.code === 'string' ? body.code.trim() : '';
    if (!phone || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ success: false, error: 'Numéro ou code invalide.' });
    }
    if (!isOtpConfigured()) return smsUnavailable(res);

    const invalid = (status = 400, extra = {}) => res.status(status).json({
      success: false,
      error: 'Code invalide ou expiré. Demandez un nouveau code.',
      ...extra
    });

    const otp = db.prepare(
      "SELECT * FROM phone_otps WHERE phone_e164 = ? AND status = 'pending' ORDER BY id DESC LIMIT 1"
    ).get(phone);
    if (!otp) return invalid();

    if (Date.parse(otp.expires_at) <= Date.now()) {
      db.prepare("UPDATE phone_otps SET status = 'expired' WHERE id = ?").run(otp.id);
      return invalid();
    }
    if (otp.attempts >= OTP_MAX_ATTEMPTS) {
      db.prepare("UPDATE phone_otps SET status = 'locked' WHERE id = ?").run(otp.id);
      return invalid(429);
    }

    const expected = Buffer.from(otp.code_hash, 'hex');
    const candidate = Buffer.from(hashOtpCode(phone, code) || '', 'hex');
    const matches = expected.length === candidate.length
      && crypto.timingSafeEqual(expected, candidate);
    if (!matches) {
      const attempts = otp.attempts + 1;
      db.prepare('UPDATE phone_otps SET attempts = ?, status = ? WHERE id = ?')
        .run(attempts, attempts >= OTP_MAX_ATTEMPTS ? 'locked' : 'pending', otp.id);
      return invalid(400, { attemptsRemaining: Math.max(0, OTP_MAX_ATTEMPTS - attempts) });
    }

    const sessionUser = optionalSessionUser(req);
    // A code requested while logged in may only complete for that same
    // account; a login code completed while logged in links instead.
    if (otp.user_id && (!sessionUser || Number(sessionUser.id) !== Number(otp.user_id))) {
      return res.status(403).json({
        success: false,
        error: 'Ce code a été demandé depuis un autre compte. Demandez un nouveau code.'
      });
    }

    let userId = null;
    let created = false;
    let conflict = false;
    db.exec('BEGIN IMMEDIATE;');
    try {
      // Single-use: consume atomically, only from 'pending'.
      const consumed = db.prepare(
        "UPDATE phone_otps SET status = 'consumed', consumed_at = ? WHERE id = ? AND status = 'pending'"
      ).run(new Date().toISOString(), otp.id);
      if (consumed.changes === 0) {
        db.exec('ROLLBACK;');
        return invalid();
      }

      const bound = db.prepare('SELECT * FROM users WHERE phone_e164 = ?').get(phone);
      if (sessionUser) {
        if (bound && Number(bound.id) !== Number(sessionUser.id)) {
          conflict = true;
        } else {
          db.prepare(
            'UPDATE users SET phone = ?, phone_e164 = ?, phone_verified = 1 WHERE id = ?'
          ).run(phone, phone, sessionUser.id);
          userId = sessionUser.id;
        }
      } else if (bound) {
        db.prepare(
          'UPDATE users SET phone = ?, phone_verified = 1 WHERE id = ?'
        ).run(phone, bound.id);
        userId = bound.id;
      } else {
        // New phone-only account: no email/password yet (both nullable),
        // fresh loyalty account with 0 points. Welcome points still
        // require a verified email, as with email registration.
        const loyaltyCode = freshLoyaltyCode();
        const result = db.prepare(`
          INSERT INTO users (
            email, password_hash, salt, first_name, last_name, phone,
            shipping_address, postal_code, city, country_code, role,
            loyalty_code, email_verified, phone_e164, phone_verified, created_at
          ) VALUES (NULL, NULL, NULL, '', '', ?, '', '', '', ?, 'customer', ?, 0, ?, 1, datetime('now'))
        `).run(phone, countryCodeForPhone(phone), loyaltyCode, phone);
        userId = Number(result.lastInsertRowid);
        db.prepare(`
          INSERT INTO loyalty_accounts (referral_code, email, points, referrals_count, claimed_coupons_json, created_at, user_id)
          VALUES (?, NULL, 0, 0, '[]', datetime('now'), ?)
        `).run(loyaltyCode, userId);
        created = true;
      }
      db.exec('COMMIT;');
    } catch (txErr) {
      try { db.exec('ROLLBACK;'); } catch { /* already rolled back */ }
      if (txErr && /UNIQUE constraint failed/.test(String(txErr.message))) {
        return res.status(409).json({
          success: false,
          error: 'Ce numéro est déjà associé à un autre compte.'
        });
      }
      throw txErr;
    }

    if (conflict) {
      return res.status(409).json({
        success: false,
        error: 'Ce numéro est déjà associé à un autre compte.'
      });
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const { token } = createSession(userId);
    setSessionCookie(res, token);

    return res.json({
      success: true,
      token,
      created,
      user: profileOf(user, { includeOrdersCount: true }),
      emailVerified: Boolean(user.email_verified),
      phoneVerified: true,
      message: created
        ? 'Compte créé et numéro vérifié. Bienvenue !'
        : 'Numéro vérifié, connexion réussie.'
    });
  } catch (err) {
    console.error('Phone OTP verify error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification du code.' });
  }
});

export default router;

import { Router } from 'express';
import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { createUniquePromo, findUnusedOwnerPromo } from '../services/promo.js';
import { hashSessionToken } from '../services/session.js';
import {
  isEmailConfigured,
  sendNewsletterConfirmEmail,
  sendNewsletterWelcomeEmail,
  escapeHtml
} from '../services/email.js';
import { newsletterRateLimiter, authRateLimiter } from '../middleware/rateLimiter.js';

// Newsletter double opt-in.
//
// POST /api/newsletter creates (or refreshes) a PENDING subscription with
// a hashed confirm token (48h), a consent timestamp and source, and
// emails the confirmation link. No promo code exists before
// confirmation. Fail-closed: when email is unconfigured the endpoint
// returns an honest 503 and writes nothing.
//
// GET|POST /api/newsletter/confirm?token= confirms, then issues the
// unique owner-bound single-use -10% welcome code (90 days) and emails
// it with an unsubscribe link. GET|POST /api/newsletter/unsubscribe
// works without auth via the hashed unsubscribe token.
//
// Legacy rows predate double opt-in: the status column defaults to
// 'confirmed' for them, so existing subscribers keep working and a
// repeat signup returns their still-unused code, as before.

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CONFIRM_TTL_MS = 48 * 60 * 60 * 1000;

// Lazy additive migration (routers import before initDatabase runs, so
// retry per request until the newsletter table exists).
let newsletterColumnsReady = false;
export function ensureNewsletterColumns() {
  if (newsletterColumnsReady) return true;
  try {
    const cols = db.prepare('PRAGMA table_info(newsletter)').all();
    if (cols.length === 0) return false;
    const additions = [
      ['status', "TEXT DEFAULT 'confirmed'"],
      ['confirm_token_hash', 'TEXT'],
      ['confirm_expires_at', 'TEXT'],
      ['unsubscribe_token_hash', 'TEXT'],
      ['consent_at', 'TEXT'],
      ['consent_source', 'TEXT'],
      ['confirmed_at', 'TEXT'],
      ['unsubscribed_at', 'TEXT']
    ];
    for (const [column, definition] of additions) {
      if (!cols.some((col) => col.name === column)) {
        db.exec(`ALTER TABLE newsletter ADD COLUMN ${column} ${definition}`);
      }
    }
    newsletterColumnsReady = true;
    return true;
  } catch (err) {
    console.error('Newsletter migration error:', err);
    return false;
  }
}

router.use((req, res, next) => {
  ensureNewsletterColumns();
  next();
});

function bodyOf(req) {
  return req.body && typeof req.body === 'object' && !Array.isArray(req.body) ? req.body : {};
}

function newToken() {
  return crypto.randomBytes(32).toString('hex');
}

function wantsHtml(req) {
  const accept = req.headers && req.headers.accept;
  return typeof accept === 'string' && accept.includes('text/html');
}

function htmlPage(res, status, title, message) {
  return res.status(status).type('html').send(`<!DOCTYPE html>
<html lang="fr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)} - eshopstore.shop</title></head>
<body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
<div style="max-width:520px;margin:40px auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px 28px;">
<h1 style="margin:0 0 12px;font-size:20px;">${escapeHtml(title)}</h1>
<p style="margin:0 0 16px;font-size:14px;color:#475569;line-height:1.5;">${escapeHtml(message)}</p>
<p style="margin:0;"><a href="/" style="color:#2563eb;font-weight:700;text-decoration:none;">Retour à la boutique</a></p>
</div></body></html>`);
}

function respond(req, res, status, payload, htmlTitle) {
  if (wantsHtml(req)) {
    return htmlPage(res, status, htmlTitle, payload.message || payload.error || '');
  }
  return res.status(status).json(payload);
}

// POST /api/newsletter { email, source? }
router.post('/', newsletterRateLimiter, async (req, res) => {
  try {
    const body = bodyOf(req);
    const { email } = body;
    if (typeof email !== 'string' || email.trim().length > 254 || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ success: false, error: 'Adresse email invalide.' });
    }
    if (body.source !== undefined && body.source !== null && typeof body.source !== 'string') {
      return res.status(400).json({ success: false, error: 'Source invalide.' });
    }
    if (body.consent !== undefined && body.consent !== true) {
      return res.status(400).json({ success: false, error: 'Votre consentement est requis pour vous inscrire.' });
    }
    const normalized = email.trim().toLowerCase();
    const source = (typeof body.source === 'string' && body.source.trim())
      ? body.source.trim().slice(0, 40)
      : 'website';

    if (!newsletterColumnsReady) {
      return res.status(503).json({ success: false, error: 'Newsletter indisponible pour le moment.' });
    }

    const existing = db.prepare('SELECT * FROM newsletter WHERE email = ?').get(normalized);
    if (existing && existing.status === 'confirmed') {
      const unused = findUnusedOwnerPromo({ email: normalized, source: 'newsletter' });
      return res.json({
        success: true,
        status: 'confirmed',
        alreadySubscribed: true,
        promoCode: unused ? unused.code : null,
        message: unused
          ? `Vous êtes déjà inscrit ! Votre code de bienvenue personnel (-10%, usage unique) : ${unused.code}.`
          : 'Vous êtes déjà inscrit à la newsletter.'
      });
    }

    // Pending, unsubscribed, or new: (re)send a confirmation email.
    // Fail closed before writing anything when email is unconfigured.
    if (!isEmailConfigured()) {
      return res.status(503).json({
        success: false,
        emailConfigured: false,
        error: 'Service e-mail non configuré : l’inscription à la newsletter est indisponible pour le moment.'
      });
    }

    const token = newToken();
    const nowIso = new Date().toISOString();
    const expiresIso = new Date(Date.now() + CONFIRM_TTL_MS).toISOString();
    if (existing) {
      db.prepare(`
        UPDATE newsletter
        SET status = 'pending', confirm_token_hash = ?, confirm_expires_at = ?,
            consent_at = ?, consent_source = ?, unsubscribed_at = NULL
        WHERE email = ?
      `).run(hashSessionToken(token), expiresIso, nowIso, source, normalized);
    } else {
      db.prepare(`
        INSERT INTO newsletter (
          email, promo_code, created_at, status, confirm_token_hash,
          confirm_expires_at, consent_at, consent_source
        ) VALUES (?, NULL, ?, 'pending', ?, ?, ?, ?)
      `).run(normalized, nowIso, hashSessionToken(token), expiresIso, nowIso, source);
    }

    const sent = await sendNewsletterConfirmEmail({ email: normalized, token });
    if (!sent.success) {
      return res.status(502).json({
        success: false,
        status: 'pending',
        emailConfigured: sent.configured,
        error: 'L’e-mail de confirmation n’a pas pu être envoyé. Réessayez plus tard.'
      });
    }
    return res.status(existing ? 200 : 201).json({
      success: true,
      status: 'pending',
      promoCode: null,
      message: 'Presque terminé : cliquez sur le lien de confirmation envoyé à votre adresse e-mail (valable 48 heures). Votre code de bienvenue vous sera remis après confirmation.'
    });
  } catch (err) {
    console.error('Error subscribing to newsletter:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’inscription.' });
  }
});

// GET|POST /api/newsletter/confirm?token= (POST body { token } also accepted)
async function handleConfirm(req, res) {
  try {
    const rawToken = (req.query && req.query.token) || bodyOf(req).token;
    if (typeof rawToken !== 'string' || !rawToken.trim() || rawToken.length > 256) {
      return respond(req, res, 400,
        { success: false, error: 'Lien de confirmation invalide ou expiré.' },
        'Lien invalide');
    }
    if (!newsletterColumnsReady) {
      return respond(req, res, 503,
        { success: false, error: 'Newsletter indisponible pour le moment.' },
        'Indisponible');
    }
    const row = db.prepare('SELECT * FROM newsletter WHERE confirm_token_hash = ?')
      .get(hashSessionToken(rawToken.trim()));
    if (!row || row.status === 'unsubscribed') {
      return respond(req, res, 400,
        { success: false, error: 'Lien de confirmation invalide ou expiré. Réinscrivez-vous pour recevoir un nouveau lien.' },
        'Lien invalide');
    }
    if (row.status === 'confirmed') {
      const unused = findUnusedOwnerPromo({ email: row.email, source: 'newsletter' });
      return respond(req, res, 200, {
        success: true,
        status: 'confirmed',
        alreadyConfirmed: true,
        promoCode: unused ? unused.code : null,
        message: unused
          ? `Votre inscription est déjà confirmée. Votre code de bienvenue personnel (-10%, usage unique) : ${unused.code}.`
          : 'Votre inscription est déjà confirmée.'
      }, 'Inscription déjà confirmée');
    }
    const expiresAtMs = Date.parse(row.confirm_expires_at || '');
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
      return respond(req, res, 400,
        { success: false, error: 'Lien de confirmation expiré. Réinscrivez-vous pour recevoir un nouveau lien.' },
        'Lien expiré');
    }

    // Confirm + issue the welcome promo (reuse a still-unused one, for
    // example from a previous subscription, instead of minting a second).
    const unsubscribeToken = newToken();
    const promo = withTransaction(() => {
      let code = null;
      const unused = findUnusedOwnerPromo({ email: row.email, source: 'newsletter' });
      if (unused) {
        code = unused.code;
      } else {
        code = createUniquePromo({
          prefix: 'BIENVENUE',
          discountPercent: 10,
          minAmount: 0,
          ownerEmail: row.email,
          expiresDays: 90,
          source: 'newsletter',
          description: '-10% de bienvenue (code personnel, usage unique)',
          badge: '-10%'
        }).code;
      }
      db.prepare(`
        UPDATE newsletter
        SET status = 'confirmed', confirmed_at = ?, promo_code = ?,
            unsubscribe_token_hash = ?
        WHERE email = ? AND status = 'pending'
      `).run(new Date().toISOString(), code, hashSessionToken(unsubscribeToken), row.email);
      return code;
    });

    const welcome = await sendNewsletterWelcomeEmail({
      email: row.email,
      promoCode: promo,
      unsubscribeToken
    });
    return respond(req, res, 200, {
      success: true,
      status: 'confirmed',
      promoCode: promo,
      welcomeEmailSent: welcome.success,
      message: `Inscription confirmée ! Voici votre code de bienvenue personnel (-10%, usage unique, valable 90 jours) : ${promo}.`
    }, 'Inscription confirmée');
  } catch (err) {
    console.error('Error confirming newsletter:', err);
    return respond(req, res, 500,
      { success: false, error: 'Erreur lors de la confirmation.' },
      'Erreur');
  }
}

router.get('/confirm', authRateLimiter, handleConfirm);
router.post('/confirm', authRateLimiter, handleConfirm);

// GET|POST /api/newsletter/unsubscribe?token= (no auth, hashed token)
function handleUnsubscribe(req, res) {
  try {
    const rawToken = (req.query && req.query.token) || bodyOf(req).token;
    if (typeof rawToken !== 'string' || !rawToken.trim() || rawToken.length > 256) {
      return respond(req, res, 400,
        { success: false, error: 'Lien de désinscription invalide.' },
        'Lien invalide');
    }
    if (!newsletterColumnsReady) {
      return respond(req, res, 503,
        { success: false, error: 'Newsletter indisponible pour le moment.' },
        'Indisponible');
    }
    const row = db.prepare('SELECT * FROM newsletter WHERE unsubscribe_token_hash = ?')
      .get(hashSessionToken(rawToken.trim()));
    if (!row) {
      return respond(req, res, 400,
        { success: false, error: 'Lien de désinscription invalide.' },
        'Lien invalide');
    }
    if (row.status === 'unsubscribed') {
      return respond(req, res, 200, {
        success: true,
        status: 'unsubscribed',
        alreadyUnsubscribed: true,
        message: 'Vous êtes déjà désinscrit de la newsletter.'
      }, 'Déjà désinscrit');
    }
    db.prepare(`
      UPDATE newsletter
      SET status = 'unsubscribed', unsubscribed_at = ?, confirm_token_hash = NULL,
          confirm_expires_at = NULL
      WHERE email = ?
    `).run(new Date().toISOString(), row.email);
    return respond(req, res, 200, {
      success: true,
      status: 'unsubscribed',
      message: 'Vous êtes désinscrit de la newsletter. Vous ne recevrez plus nos e-mails.'
    }, 'Désinscription confirmée');
  } catch (err) {
    console.error('Error unsubscribing from newsletter:', err);
    return respond(req, res, 500,
      { success: false, error: 'Erreur lors de la désinscription.' },
      'Erreur');
  }
}

router.get('/unsubscribe', authRateLimiter, handleUnsubscribe);
router.post('/unsubscribe', authRateLimiter, handleUnsubscribe);

export default router;

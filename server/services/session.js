// Server-side sessions.
//
// The raw token is only ever held by the client (httpOnly cookie, or
// Authorization: Bearer for API clients). The database stores the
// SHA-256 hash of the token in sessions.token, so a database leak does
// not hand out usable session tokens. Sessions live 7 days.

import crypto from 'node:crypto';
import { db } from '../db.js';

export const SESSION_COOKIE_NAME = 'eshop_session';
export const SESSION_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

/** SHA-256 hex hash of a raw session token, or null for invalid input. */
export function hashSessionToken(token) {
  if (typeof token !== 'string' || !token) return null;
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Create a session for a user.
 * Returns { token, expiresAt } where token is the raw token to give the
 * client and expiresAt is an ISO timestamp 7 days out. Only the hash of
 * the token is stored.
 */
export function createSession(userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_MAX_AGE_MS).toISOString();
  db.prepare(`
    INSERT INTO sessions (token, user_id, created_at, expires_at)
    VALUES (?, ?, datetime('now'), ?)
  `).run(hashSessionToken(token), userId, expiresAt);
  return { token, expiresAt };
}

function parseCookies(req) {
  const header = req && req.headers ? req.headers.cookie : null;
  const cookies = {};
  if (typeof header !== 'string' || !header) return cookies;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    let value = part.slice(eq + 1).trim();
    try {
      value = decodeURIComponent(value);
    } catch {
      // Keep the raw value if it is not valid percent-encoding.
    }
    if (name && !(name in cookies)) cookies[name] = value;
  }
  return cookies;
}

/** Raw session token from the eshop_session cookie or Bearer header. */
export function getSessionToken(req) {
  if (!req || !req.headers) return null;
  const fromCookie = parseCookies(req)[SESSION_COOKIE_NAME];
  if (typeof fromCookie === 'string' && fromCookie) return fromCookie;
  const authHeader = req.headers.authorization;
  if (typeof authHeader === 'string' && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (token) return token;
  }
  return null;
}

/**
 * Resolve the authenticated user for a request, or null.
 * Reads the 'eshop_session' cookie first, then Authorization: Bearer.
 * Returns the user row (id, email, first_name, last_name, phone,
 * shipping_address, postal_code, city, country_code, role, loyalty_code,
 * email_verified, phone_e164, phone_verified, created_at).
 */
export function getSessionUser(req) {
  const token = getSessionToken(req);
  const tokenHash = hashSessionToken(token);
  if (!tokenHash) return null;

  const session = db.prepare(
    'SELECT token, user_id, expires_at FROM sessions WHERE token = ?'
  ).get(tokenHash);
  if (!session) return null;

  const expiresAtMs = Date.parse(session.expires_at);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
    return null;
  }

  const user = db.prepare(`
    SELECT id, email, first_name, last_name, phone, shipping_address,
           postal_code, city, country_code, role, loyalty_code,
           email_verified, phone_e164, phone_verified, created_at
    FROM users WHERE id = ?
  `).get(session.user_id);
  return user || null;
}

function cookieOptions() {
  return {
    httpOnly: true,
    sameSite: 'lax',
    path: '/',
    secure: process.env.NODE_ENV === 'production'
  };
}

/** Set the httpOnly session cookie (SameSite=Lax, Path=/, 7 days). */
export function setSessionCookie(res, token) {
  const options = { ...cookieOptions(), maxAge: SESSION_MAX_AGE_MS };
  if (res && typeof res.cookie === 'function') {
    res.cookie(SESSION_COOKIE_NAME, token, options);
    return;
  }
  const parts = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    `Max-Age=${Math.floor(SESSION_MAX_AGE_MS / 1000)}`
  ];
  if (options.secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

/** Clear the session cookie. */
export function clearSessionCookie(res) {
  const options = cookieOptions();
  if (res && typeof res.cookie === 'function') {
    res.cookie(SESSION_COOKIE_NAME, '', { ...options, maxAge: 0, expires: new Date(0) });
    return;
  }
  const parts = [
    `${SESSION_COOKIE_NAME}=`,
    'HttpOnly',
    'SameSite=Lax',
    'Path=/',
    'Max-Age=0',
    'Expires=Thu, 01 Jan 1970 00:00:00 GMT'
  ];
  if (options.secure) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

/** Express middleware: 401 unless a valid session is present; sets req.user. */
export function requireAuth(req, res, next) {
  try {
    const user = getSessionUser(req);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: 'Session expirée ou invalide. Veuillez vous reconnecter.'
      });
    }
    req.user = user;
    req.sessionToken = getSessionToken(req);
    req.sessionTokenHash = hashSessionToken(req.sessionToken);
    return next();
  } catch (err) {
    console.error('Auth verification error:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de la vérification de session.' });
  }
}

/** Delete one session by its raw token. */
export function deleteSession(token) {
  const tokenHash = hashSessionToken(token);
  if (!tokenHash) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(tokenHash);
}

/**
 * Delete all sessions of a user, optionally keeping the session whose
 * stored hash is exceptTokenHash (e.g. the current one on password change).
 */
export function deleteUserSessions(userId, exceptTokenHash) {
  if (exceptTokenHash) {
    db.prepare('DELETE FROM sessions WHERE user_id = ? AND token <> ?')
      .run(userId, exceptTokenHash);
  } else {
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
  }
}

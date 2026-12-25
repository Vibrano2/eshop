// Client error reports (POST /api/client-errors).
//
// Fail closed and privacy bounded:
// - Only stores truncated message/stack, the URL path (query stripped),
//   a coarse source tag and a truncated user agent. No cookies, no user id,
//   no request body beyond those fields.
// - Per-IP rate limit and payload caps; the table is pruned to the newest
//   1000 rows so a flood cannot grow the database without bound.
// - GET is admin-only (same session guard pattern as server/routes/admin.js).
//
// Mount (coordinator, server/index.js):
//   import clientErrorsRouter from './routes/clientErrors.js';
//   app.use('/api/client-errors', clientErrorsRouter);
// The router installs its own small JSON/text body parsers, so it also works
// with navigator.sendBeacon payloads.
import express, { Router } from 'express';
import { db } from '../db.js';
import { getSessionUser } from '../services/session.js';

const router = Router();

export const CLIENT_ERROR_LIMITS = {
  message: 500,
  stack: 4000,
  url: 300,
  userAgent: 300,
  maxRows: 1000,
  rateMax: 30,
  rateWindowMs: 10 * 60 * 1000
};

const ALLOWED_SOURCES = new Set(['window', 'unhandledrejection', 'react', 'manual']);

let tableReady = false;
function ensureTable() {
  if (tableReady) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS client_errors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      message TEXT NOT NULL,
      stack TEXT,
      url_path TEXT,
      source TEXT,
      user_agent TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);
  tableReady = true;
}

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? text.slice(0, max) : text;
}

/** Validate and sanitize a report payload. Returns { value } or { error }. */
export function validateClientErrorPayload(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Invalid payload.' };
  }
  if (typeof body.message !== 'string' || body.message.trim() === '') {
    return { error: 'message is required.' };
  }
  if (body.stack !== undefined && typeof body.stack !== 'string') {
    return { error: 'stack must be a string.' };
  }
  if (body.url !== undefined && typeof body.url !== 'string') {
    return { error: 'url must be a string.' };
  }
  if (body.source !== undefined && !ALLOWED_SOURCES.has(body.source)) {
    return { error: 'Unknown source.' };
  }
  // Path only: drop any query string or fragment a client may have sent.
  let urlPath = '/';
  if (typeof body.url === 'string' && body.url !== '') {
    const pathOnly = body.url.split(/[?#]/)[0];
    urlPath = pathOnly.startsWith('/') ? pathOnly : `/${pathOnly}`;
  }
  return {
    value: {
      message: truncate(body.message.trim(), CLIENT_ERROR_LIMITS.message),
      stack: body.stack ? truncate(body.stack, CLIENT_ERROR_LIMITS.stack) : null,
      urlPath: truncate(urlPath, CLIENT_ERROR_LIMITS.url),
      source: body.source || 'manual'
    }
  };
}

// Simple in-module per-IP rate limiter (single-process deployment).
const rateBuckets = new Map();
export function _resetClientErrorRateLimitForTests() {
  rateBuckets.clear();
}
function rateLimited(ip) {
  const now = Date.now();
  const bucket = (rateBuckets.get(ip) || []).filter(
    (ts) => now - ts < CLIENT_ERROR_LIMITS.rateWindowMs
  );
  if (bucket.length >= CLIENT_ERROR_LIMITS.rateMax) {
    rateBuckets.set(ip, bucket);
    return true;
  }
  bucket.push(now);
  rateBuckets.set(ip, bucket);
  return false;
}

// sendBeacon may arrive as text/plain depending on the Blob type; parse both.
router.use(express.json({ limit: '16kb' }));
router.use(express.text({ type: 'text/plain', limit: '16kb' }));

router.post('/', (req, res) => {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ success: false, error: 'Invalid JSON.' });
    }
  }
  const { value, error } = validateClientErrorPayload(body);
  if (error) return res.status(400).json({ success: false, error });
  if (rateLimited(req.ip || req.socket?.remoteAddress || 'unknown')) {
    return res.status(429).json({ success: false, error: 'Too many error reports.' });
  }
  try {
    ensureTable();
    db.prepare(
      'INSERT INTO client_errors (message, stack, url_path, source, user_agent) VALUES (?, ?, ?, ?, ?)'
    ).run(
      value.message,
      value.stack,
      value.urlPath,
      value.source,
      truncate(req.get('user-agent') || '', CLIENT_ERROR_LIMITS.userAgent) || null
    );
    db.prepare(
      `DELETE FROM client_errors WHERE id NOT IN (
         SELECT id FROM client_errors ORDER BY id DESC LIMIT ?
       )`
    ).run(CLIENT_ERROR_LIMITS.maxRows);
  } catch {
    // Never leak storage errors to anonymous reporters.
    return res.status(500).json({ success: false, error: 'Could not store report.' });
  }
  return res.status(202).json({ success: true });
});

router.get('/', (req, res) => {
  let user = null;
  try {
    user = getSessionUser(req);
  } catch {
    user = null;
  }
  if (!user) {
    return res.status(401).json({ success: false, error: 'Unauthorized.' });
  }
  if (user.role !== 'admin') {
    return res.status(403).json({ success: false, error: 'Admin access required.' });
  }
  ensureTable();
  const requested = Number(req.query.limit);
  const limit = Number.isFinite(requested)
    ? Math.min(Math.max(Math.trunc(requested), 1), 100)
    : 50;
  const rows = db
    .prepare(
      'SELECT id, message, stack, url_path, source, user_agent, created_at FROM client_errors ORDER BY id DESC LIMIT ?'
    )
    .all(limit);
  return res.json({ success: true, errors: rows });
});

export default router;

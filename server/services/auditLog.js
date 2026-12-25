// Admin audit log: every admin/support mutation is recorded with the
// actor, action, entity and a small JSON detail payload. Logging must
// never break the mutation it describes, so failures are swallowed
// after a console error.

import { db } from '../db.js';

let ensured = false;

export function ensureAuditLogTable() {
  if (ensured) return;
  db.exec(`
    CREATE TABLE IF NOT EXISTS audit_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      actor_user_id INTEGER,
      actor_email TEXT,
      actor_role TEXT,
      action TEXT NOT NULL,
      entity_type TEXT NOT NULL,
      entity_id TEXT,
      details_json TEXT NOT NULL DEFAULT '{}',
      ip TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_audit_log_created ON audit_log(created_at DESC);
    CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
  `);
  ensured = true;
}

export function logAdminAction(req, { action, entityType, entityId = null, details = {} } = {}) {
  try {
    ensureAuditLogTable();
    const user = (req && req.user) || {};
    db.prepare(`
      INSERT INTO audit_log
        (actor_user_id, actor_email, actor_role, action, entity_type, entity_id, details_json, ip, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      user.id ? Number(user.id) : null,
      typeof user.email === 'string' ? user.email : null,
      typeof user.role === 'string' ? user.role : null,
      String(action || 'unknown').slice(0, 80),
      String(entityType || 'unknown').slice(0, 40),
      entityId === null || entityId === undefined ? null : String(entityId).slice(0, 80),
      JSON.stringify(details && typeof details === 'object' ? details : {}).slice(0, 2000),
      req && (req.ip || (req.socket && req.socket.remoteAddress)) || null,
      new Date().toISOString()
    );
  } catch (err) {
    console.error('Audit log write failed:', err.message);
  }
}

export function listAuditLog({ limit = 50, offset = 0 } = {}) {
  ensureAuditLogTable();
  const safeLimit = Math.min(100, Math.max(1, Number(limit) || 50));
  const safeOffset = Math.max(0, Number(offset) || 0);
  const total = db.prepare('SELECT COUNT(*) AS c FROM audit_log').get().c;
  const rows = db.prepare(
    'SELECT * FROM audit_log ORDER BY id DESC LIMIT ? OFFSET ?'
  ).all(safeLimit, safeOffset);
  return {
    total,
    entries: rows.map((row) => {
      let details = {};
      try { details = JSON.parse(row.details_json || '{}'); } catch { details = {}; }
      return {
        id: row.id,
        actorUserId: row.actor_user_id,
        actorEmail: row.actor_email,
        actorRole: row.actor_role,
        action: row.action,
        entityType: row.entity_type,
        entityId: row.entity_id,
        details,
        ip: row.ip,
        createdAt: row.created_at
      };
    })
  };
}

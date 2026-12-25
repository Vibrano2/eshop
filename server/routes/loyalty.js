import { Router } from 'express';
import crypto from 'node:crypto';
import { db, withTransaction } from '../db.js';
import { getSessionUser } from '../services/session.js';
import { createUniquePromo } from '../services/promo.js';

const router = Router();

// Server-side reward table. Client-supplied points/codes are ignored.
const REWARDS = {
  'reward-5': { points: 100, fixedDiscount: 5, minAmount: 25, label: 'Bon fidélité de -5 €' },
  'reward-10': { points: 200, fixedDiscount: 10, minAmount: 40, label: 'Bon fidélité de -10 €' },
  'reward-20': { points: 350, fixedDiscount: 20, minAmount: 60, label: 'Bon fidélité de -20 €' }
};

function maskEmail(email) {
  if (!email || !email.includes('@')) return null;
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0]}***@${domain}`;
  return `${local[0]}***${local[local.length - 1]}@${domain}`;
}

function accountBelongsToUser(account, user) {
  if (!account || !user) return false;
  if (account.user_id && Number(account.user_id) === Number(user.id)) return true;
  if (user.loyalty_code && account.referral_code === user.loyalty_code) return true;
  if (account.email && user.email &&
      account.email.toLowerCase() === user.email.toLowerCase()) return true;
  return false;
}

function findOwnAccount(user) {
  if (user.loyalty_code) {
    const byCode = db.prepare('SELECT * FROM loyalty_accounts WHERE referral_code = ?')
      .get(user.loyalty_code);
    if (byCode && accountBelongsToUser(byCode, user)) return byCode;
  }
  const byUserId = db.prepare('SELECT * FROM loyalty_accounts WHERE user_id = ?').get(user.id);
  if (byUserId) return byUserId;
  if (user.email) {
    const byEmail = db.prepare('SELECT * FROM loyalty_accounts WHERE LOWER(email) = ?')
      .get(user.email.toLowerCase());
    if (byEmail && accountBelongsToUser(byEmail, user)) return byEmail;
  }
  return null;
}

function formatAccount(account) {
  const history = db.prepare(
    'SELECT * FROM loyalty_history WHERE referral_code = ? ORDER BY rowid DESC LIMIT 50'
  ).all(account.referral_code);
  let claimedCoupons = [];
  try { claimedCoupons = JSON.parse(account.claimed_coupons_json || '[]'); } catch { claimedCoupons = []; }
  return {
    referralCode: account.referral_code,
    email: maskEmail(account.email),
    points: account.points,
    referralsCount: account.referrals_count,
    claimedCoupons,
    history
  };
}

function requireUser(req, res) {
  let user = null;
  try { user = getSessionUser(req); } catch { user = null; }
  if (!user) {
    res.status(401).json({ success: false, error: 'Connexion requise pour accéder au compte fidélité.' });
    return null;
  }
  return user;
}

// GET /api/loyalty/me and GET /api/loyalty/ — own account only, never
// auto-created, no free points.
function handleOwnAccount(req, res) {
  const user = requireUser(req, res);
  if (!user) return undefined;
  const account = findOwnAccount(user);
  if (!account) {
    return res.status(404).json({ success: false, error: 'Compte fidélité introuvable.' });
  }
  return res.json({ success: true, account: formatAccount(account) });
}
router.get('/me', handleOwnAccount);
router.get('/', handleOwnAccount);

// GET /api/loyalty/:codeOrEmail — authenticated owner only.
router.get('/:codeOrEmail', (req, res) => {
  try {
    const user = requireUser(req, res);
    if (!user) return undefined;
    const rawParam = String(req.params.codeOrEmail || '').trim();
    if (!rawParam) {
      return res.status(400).json({ success: false, error: 'Identifiant fidélité manquant.' });
    }
    const lookup = rawParam.toLowerCase();
    const account = db.prepare(
      'SELECT * FROM loyalty_accounts WHERE LOWER(referral_code) = ? OR LOWER(email) = ?'
    ).get(lookup, lookup);
    if (!account) {
      return res.status(404).json({ success: false, error: 'Compte fidélité introuvable.' });
    }
    if (!accountBelongsToUser(account, user) && user.role !== 'admin') {
      return res.status(403).json({ success: false, error: 'Accès restreint à votre propre compte fidélité.' });
    }
    return res.json({ success: true, account: formatAccount(account) });
  } catch (err) {
    console.error('Error fetching loyalty account:', err);
    return res.status(500).json({ success: false, error: 'Erreur compte fidélité' });
  }
});

// POST /api/loyalty/claim { rewardId }
// Auth + verified email required; points are deducted atomically and a
// unique owner-bound single-use voucher is generated server-side.
router.post('/claim', (req, res) => {
  try {
    const user = requireUser(req, res);
    if (!user) return undefined;
    if (!user.email_verified) {
      return res.status(403).json({
        success: false,
        error: 'Veuillez vérifier votre adresse email avant d’échanger vos points.'
      });
    }
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const rewardId = typeof body.rewardId === 'string' ? body.rewardId.trim() : '';
    const reward = REWARDS[rewardId];
    if (!reward) {
      return res.status(400).json({ success: false, error: 'Récompense inconnue.' });
    }
    const account = findOwnAccount(user);
    if (!account) {
      return res.status(404).json({ success: false, error: 'Compte fidélité introuvable.' });
    }

    const outcome = withTransaction(() => {
      const deducted = db.prepare(
        'UPDATE loyalty_accounts SET points = points - ? WHERE referral_code = ? AND points >= ?'
      ).run(reward.points, account.referral_code, reward.points);
      if (deducted.changes === 0) return { insufficient: true };

      const promo = createUniquePromo({
        prefix: 'FIDELITE',
        fixedDiscount: reward.fixedDiscount,
        minAmount: reward.minAmount,
        ownerEmail: user.email,
        expiresDays: 90,
        source: 'loyalty',
        description: `${reward.label} (code personnel, usage unique)`,
        badge: `-${reward.fixedDiscount} €`
      });

      const fresh = db.prepare('SELECT * FROM loyalty_accounts WHERE referral_code = ?')
        .get(account.referral_code);
      let claimed = [];
      try { claimed = JSON.parse(fresh.claimed_coupons_json || '[]'); } catch { claimed = []; }
      if (!Array.isArray(claimed)) claimed = [];
      claimed.push(promo.code);
      db.prepare('UPDATE loyalty_accounts SET claimed_coupons_json = ? WHERE referral_code = ?')
        .run(JSON.stringify(claimed), account.referral_code);

      db.prepare(`
        INSERT INTO loyalty_history (id, referral_code, label, points, type, date)
        VALUES (?, ?, ?, ?, 'debit', date('now'))
      `).run(
        `claim-${crypto.randomBytes(8).toString('hex')}`,
        account.referral_code,
        reward.label,
        reward.points
      );

      return { code: promo.code, points: fresh.points, claimedCoupons: claimed };
    });

    if (outcome.insufficient) {
      return res.status(400).json({ success: false, error: 'Solde de points insuffisant.' });
    }
    return res.json({
      success: true,
      points: outcome.points,
      claimedCoupons: outcome.claimedCoupons,
      code: outcome.code,
      message: `Récompense débloquée : votre code personnel ${outcome.code} (usage unique, valable 90 jours).`
    });
  } catch (err) {
    console.error('Error claiming loyalty reward:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’échange de récompense' });
  }
});

export default router;

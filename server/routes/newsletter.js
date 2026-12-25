import { Router } from 'express';
import { db, withTransaction } from '../db.js';
import { createUniquePromo, findUnusedOwnerPromo } from '../services/promo.js';
import { newsletterRateLimiter } from '../middleware/rateLimiter.js';

const router = Router();
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// POST /api/newsletter
// Each subscriber gets a unique, owner-bound, single-use -10% code
// (90 days). Repeat signups return the still-unused code, or an honest
// already-subscribed response without minting a new one.
router.post('/', newsletterRateLimiter, (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { email } = body;
    if (typeof email !== 'string' || !EMAIL_REGEX.test(email.trim())) {
      return res.status(400).json({ success: false, error: 'Adresse email invalide.' });
    }
    const normalized = email.trim().toLowerCase().slice(0, 254);

    const existing = db.prepare('SELECT * FROM newsletter WHERE email = ?').get(normalized);
    if (existing) {
      const unused = findUnusedOwnerPromo({ email: normalized, source: 'newsletter' });
      if (unused) {
        return res.json({
          success: true,
          alreadySubscribed: true,
          promoCode: unused.code,
          message: `Vous êtes déjà inscrit ! Votre code de bienvenue personnel (-10%, usage unique) : ${unused.code}.`
        });
      }
      return res.json({
        success: true,
        alreadySubscribed: true,
        promoCode: null,
        message: 'Vous êtes déjà inscrit à la newsletter.'
      });
    }

    const promo = withTransaction(() => {
      const created = createUniquePromo({
        prefix: 'BIENVENUE',
        discountPercent: 10,
        minAmount: 0,
        ownerEmail: normalized,
        expiresDays: 90,
        source: 'newsletter',
        description: '-10% de bienvenue (code personnel, usage unique)',
        badge: '-10%'
      });
      db.prepare('INSERT INTO newsletter (email, promo_code, created_at) VALUES (?, ?, ?)')
        .run(normalized, created.code, new Date().toISOString());
      return created;
    });

    return res.status(201).json({
      success: true,
      promoCode: promo.code,
      message: `Inscription validée ! Voici votre code de bienvenue personnel (-10%, usage unique, valable 90 jours) : ${promo.code}.`
    });
  } catch (err) {
    console.error('Error subscribing to newsletter:', err);
    return res.status(500).json({ success: false, error: 'Erreur lors de l’inscription.' });
  }
});

export default router;

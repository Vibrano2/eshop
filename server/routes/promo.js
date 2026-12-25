import { Router } from 'express';
import { validatePromo } from '../services/promo.js';

const router = Router();

// Rate limit validation attempts per IP so codes cannot be enumerated.
const promoHits = new Map();
function promoRateLimiter(req, res, next) {
  const ip = req.ip || (req.socket && req.socket.remoteAddress) || 'unknown';
  const now = Date.now();
  let record = promoHits.get(ip);
  if (!record || now - record.startTime > 10 * 60 * 1000) {
    record = { count: 1, startTime: now };
    promoHits.set(ip, record);
  } else {
    record.count += 1;
  }
  if (record.count > 30) {
    return res.status(429).json({
      valid: false,
      discountAmount: 0,
      isFreeShipping: false,
      message: 'Trop de tentatives. Veuillez réessayer plus tard.'
    });
  }
  return next();
}

// POST /api/promo/validate
// Server-only validation. Preview mode: a per-email-limited code may be
// previewed without an email (the limit is enforced at checkout), but an
// owner-bound code requires the matching email even to preview. Invalid
// codes get a generic message that never advertises other codes.
router.post('/validate', promoRateLimiter, (req, res) => {
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const { code, subtotal = 0, email = '' } = body;

    if (typeof code !== 'string' || !code.trim()) {
      return res.status(400).json({
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        message: 'Veuillez saisir un code promo.'
      });
    }
    const parsedSubtotal = Number(subtotal);
    if (!Number.isFinite(parsedSubtotal) || parsedSubtotal < 0) {
      return res.status(400).json({
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        message: 'Montant du panier invalide.'
      });
    }
    if (email !== '' && email !== null && email !== undefined && typeof email !== 'string') {
      return res.status(400).json({
        valid: false,
        discountAmount: 0,
        isFreeShipping: false,
        message: 'Adresse email invalide.'
      });
    }

    const result = validatePromo({
      code,
      subtotal: parsedSubtotal,
      email: typeof email === 'string' ? email : '',
      preview: true
    });

    return res.json({
      valid: result.valid,
      discountAmount: result.discountAmount,
      isFreeShipping: result.isFreeShipping,
      code: result.code,
      description: result.valid ? result.description : null,
      requiresEmailAtCheckout: Boolean(result.requiresEmailAtCheckout),
      message: result.valid && result.requiresEmailAtCheckout
        ? `${result.message} (limite par client vérifiée à la commande)`
        : result.message
    });
  } catch (err) {
    console.error('Error validating promo code:', err);
    return res.status(500).json({ valid: false, error: 'Erreur lors de la validation du code promo.' });
  }
});

export default router;

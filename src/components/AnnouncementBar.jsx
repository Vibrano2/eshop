import React from 'react';
import { Truck } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { formatPrice } from '../utils/formatPrice';

export default function AnnouncementBar({ cartSubtotal = 0, onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const freeShippingThreshold = 40;
  const remaining = Math.max(0, freeShippingThreshold - cartSubtotal);

  let message = t.announcement?.freeShipping || 'Free tracked EU delivery on orders over €40 — 14-day easy returns';
  if (cartSubtotal > 0 && remaining > 0) {
    if (lang === 'fr') {
      message = `Plus que ${formatPrice(remaining)} pour profiter de la livraison suivie offerte`;
    } else if (lang === 'es') {
      message = `Añade ${formatPrice(remaining)} más para envío con seguimiento gratis`;
    } else if (lang === 'en') {
      message = `Add ${formatPrice(remaining)} more for free tracked EU delivery`;
    } else {
      message = `Noch ${formatPrice(remaining)} bis zum kostenlosen EU-Versand`;
    }
  } else if (cartSubtotal >= freeShippingThreshold) {
    if (lang === 'fr') {
      message = 'Livraison suivie UE offerte débloquée — Retours simples 14 jours';
    } else if (lang === 'es') {
      message = 'Envío europeo gratis desbloqueado — Devoluciones en 14 días';
    } else if (lang === 'en') {
      message = 'Free tracked EU delivery unlocked — 14-day easy returns';
    } else {
      message = 'Kostenloser EU-Versand freigeschaltet — 14 Tage Rückgaberecht';
    }
  }

  return (
    <div
      className="announcement-bar"
      onClick={onOpenReassurance}
      style={{ cursor: onOpenReassurance ? 'pointer' : 'default' }}
      title={t.nav?.guarantees || 'Shipping & Returns'}
    >
      <Truck size={14} style={{ flexShrink: 0, marginRight: '0.45rem' }} />
      <span className="announcement-text">{message}</span>
    </div>
  );
}

import React from 'react';
import { Truck, ChevronRight } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { formatPrice } from '../utils/formatPrice';

export default function AnnouncementBar({ cartSubtotal = 0, onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const freeShippingThreshold = 40;
  const remaining = Math.max(0, freeShippingThreshold - cartSubtotal);

  let message = t.announcement?.freeShipping || 'Free tracked EU delivery on orders over €40. 14-day easy returns';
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
      message = 'Livraison suivie UE offerte débloquée : Retours simples 14 jours';
    } else if (lang === 'es') {
      message = 'Envío europeo gratis desbloqueado. Devoluciones en 14 días';
    } else if (lang === 'en') {
      message = 'Free tracked EU delivery unlocked. 14-day easy returns';
    } else {
      message = 'Kostenloser EU-Versand freigeschaltet. 14 Tage Rückgaberecht';
    }
  }

  const content = (
    <>
      <Truck size={14} className="announcement-bar-icon" aria-hidden="true" />
      <span className="announcement-text announcement-text--compact">{message}</span>
      {onOpenReassurance && (
        <ChevronRight size={14} className="announcement-bar-chevron" aria-hidden="true" />
      )}
    </>
  );

  if (!onOpenReassurance) {
    return <div className="announcement-bar announcement-bar--compact">{content}</div>;
  }

  return (
    <button
      type="button"
      className="announcement-bar announcement-bar--compact announcement-bar--clickable"
      onClick={onOpenReassurance}
      title={t.nav?.guarantees || 'Shipping & Returns'}
      aria-label={`${message}. ${t.nav?.guarantees || 'Shipping & Returns'}`}
    >
      {content}
    </button>
  );
}

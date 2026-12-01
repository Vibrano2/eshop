import React, { useState, useEffect } from 'react';
import { Tag, Clock, ShoppingBag, ArrowRight, Check } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { formatPrice } from '../utils/formatPrice';
import { getCategoryById, getCategoryName } from '../data/categories';
import { getProductName, getProductShortDescription } from '../utils/localizeProduct';

function getTimeLeftUntilSundayMidnight() {
  const now = new Date();
  const end = new Date(now);
  const daysUntilSunday = (7 - now.getDay()) % 7;
  end.setDate(now.getDate() + (daysUntilSunday === 0 ? 7 : daysUntilSunday));
  end.setHours(23, 59, 59, 999);

  const diff = Math.max(0, end.getTime() - now.getTime());
  const days = Math.floor(diff / (1000 * 60 * 60 * 24));
  const hours = Math.floor((diff / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((diff / (1000 * 60)) % 60);
  const seconds = Math.floor((diff / 1000) % 60);

  return { days, hours, minutes, seconds };
}

export default function DealOfTheWeek({ product, onAddToCart, onOpenDetails, lang = 'de' }) {
  const [timeLeft, setTimeLeft] = useState(getTimeLeftUntilSundayMidnight);

  useEffect(() => {
    const id = setInterval(() => {
      setTimeLeft(getTimeLeftUntilSundayMidnight());
    }, 1000);
    return () => clearInterval(id);
  }, []);

  if (!product) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const ts = t.sections || {};
  const tp = t.product || {};

  const displayName = getProductName(product, lang);
  const displayDesc = getProductShortDescription(product, lang);
  const catObj = getCategoryById(product.category);
  const catLabel = catObj ? getCategoryName(catObj, lang) : product.categoryLabel;

  const discountPercent = product.compareAtPrice && product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;
  const savings = product.compareAtPrice && product.compareAtPrice > product.price
    ? product.compareAtPrice - product.price
    : 0;

  const unitLabels = lang === 'fr'
    ? { d: 'Jours', h: 'Heures', m: 'Min', s: 'Sec' }
    : lang === 'en'
      ? { d: 'Days', h: 'Hours', m: 'Min', s: 'Sec' }
      : { d: 'Tage', h: 'Std', m: 'Min', s: 'Sek' };

  return (
    <section className="section-pad" style={{ paddingTop: '1rem', paddingBottom: '2rem' }} aria-label={ts.dealOfWeekBadge || 'Deal of the Week'}>
      <div className="container">
        <div className="deal-week-card">
          <div
            className="deal-week-img-box"
            onClick={() => onOpenDetails?.(product)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpenDetails?.(product)}
          >
            <img src={product.image} alt={displayName} loading="lazy" />
          </div>

          <div>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem', background: '#fef3c7', color: '#b45309', padding: '0.3rem 0.75rem', borderRadius: '9999px', fontSize: '0.75rem', fontWeight: 700, marginBottom: '0.75rem' }}>
              <Tag size={13} />
              <span>{ts.dealOfWeekBadge || 'Deal of the Week'}</span>
              {discountPercent > 0 && <span>• -{discountPercent}%</span>}
            </div>

            <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#64748b', marginBottom: '0.25rem' }}>
              {catLabel}
            </div>

            <h2
              onClick={() => onOpenDetails?.(product)}
              style={{ margin: '0 0 0.65rem', fontSize: 'clamp(1.35rem, 2.5vw, 1.85rem)', fontWeight: 800, color: '#0f172a', cursor: 'pointer', lineHeight: 1.2 }}
            >
              {displayName}
            </h2>

            <p style={{ margin: '0 0 1rem', color: '#475569', fontSize: '0.95rem', lineHeight: 1.55 }}>
              {displayDesc}
            </p>

            <div style={{ display: 'flex', alignItems: 'baseline', gap: '0.75rem', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '1.75rem', fontWeight: 800, color: '#0f172a' }}>
                {formatPrice(product.price)}
              </span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <>
                  <span style={{ fontSize: '1.05rem', color: '#94a3b8', textDecoration: 'line-through' }}>
                    {formatPrice(product.compareAtPrice)}
                  </span>
                  <span style={{ fontSize: '0.8rem', fontWeight: 700, color: '#15803d', background: '#dcfce7', padding: '0.2rem 0.55rem', borderRadius: '6px' }}>
                    {ts.dealSave || 'Save'} {formatPrice(savings)}
                  </span>
                </>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginTop: '0.85rem', fontSize: '0.8rem', fontWeight: 600, color: '#475569' }}>
              <Clock size={14} color="#ea580c" />
              <span>{ts.dealEndsIn || 'Offer ends Sunday in'}</span>
            </div>

            <div className="deal-countdown-row" aria-label="Countdown">
              <div className="deal-countdown-unit">
                <strong>{String(timeLeft.days).padStart(2, '0')}</strong>
                <span>{unitLabels.d}</span>
              </div>
              <div className="deal-countdown-unit">
                <strong>{String(timeLeft.hours).padStart(2, '0')}</strong>
                <span>{unitLabels.h}</span>
              </div>
              <div className="deal-countdown-unit">
                <strong>{String(timeLeft.minutes).padStart(2, '0')}</strong>
                <span>{unitLabels.m}</span>
              </div>
              <div className="deal-countdown-unit">
                <strong>{String(timeLeft.seconds).padStart(2, '0')}</strong>
                <span>{unitLabels.s}</span>
              </div>
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onAddToCart?.(product, 1)}
              >
                <ShoppingBag size={17} />
                <span>{tp.addToCart || 'Add to Cart'}</span>
              </button>

              <button
                type="button"
                className="btn btn-outline"
                onClick={() => onOpenDetails?.(product)}
              >
                <span>{ts.dealCta || 'View Offer'}</span>
                <ArrowRight size={16} />
              </button>

              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.8rem', color: '#059669', fontWeight: 600 }}>
                <Check size={14} />
                {tp.deliveryEstimate || 'Delivered in 5 to 9 days'}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

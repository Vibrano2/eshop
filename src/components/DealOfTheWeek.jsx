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
    : lang === 'es'
      ? { d: 'Días', h: 'Horas', m: 'Min', s: 'Seg' }
      : lang === 'en'
        ? { d: 'Days', h: 'Hours', m: 'Min', s: 'Sec' }
        : { d: 'Tage', h: 'Std', m: 'Min', s: 'Sek' };

  return (
    <section className="deal-week-section-blue" aria-label={ts.dealOfWeekBadge || 'Deal of the Week'}>
      <div className="container">
        <div className="deal-week-card-inner">
          <div
            className="deal-week-img-box"
            onClick={() => onOpenDetails?.(product)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpenDetails?.(product)}
          >
            <img src={product.image} alt={displayName} loading="lazy" />
          </div>

          <div className="deal-week-content">
            <div className="deal-week-pill">
              <Tag size={13} />
              <span>{ts.dealOfWeekBadge || 'Deal of the Week'}</span>
              {discountPercent > 0 && <span>• -{discountPercent}%</span>}
            </div>

            <div className="deal-week-cat">
              {catLabel}
            </div>

            <h2
              className="deal-week-title"
              onClick={() => onOpenDetails?.(product)}
            >
              {displayName}
            </h2>

            <p className="deal-week-desc">
              {displayDesc}
            </p>

            <div className="deal-week-pricing">
              <span className="deal-week-price">{formatPrice(product.price)}</span>
              {product.compareAtPrice && product.compareAtPrice > product.price && (
                <>
                  <span className="deal-week-old-price">{formatPrice(product.compareAtPrice)}</span>
                  <span className="deal-week-save-chip">
                    {ts.dealSave || 'Save'} {formatPrice(savings)}
                  </span>
                </>
              )}
            </div>

            <div className="deal-countdown-caption">
              <Clock size={14} />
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

            <div className="deal-week-actions">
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
                className="deal-week-secondary-btn"
                onClick={() => onOpenDetails?.(product)}
              >
                <span>{ts.dealCta || 'View Offer'}</span>
                <ArrowRight size={16} />
              </button>

              <span className="deal-week-delivery-note">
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

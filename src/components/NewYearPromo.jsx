import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Sparkles, Timer } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { getProductName } from '../utils/localizeProduct';
import { formatPrice } from '../utils/formatPrice';

// New Year campaign end: 1 Jan 2027, 23:59 Europe/Berlin (CET, UTC+1).
// After this moment the whole section hides itself, so no expired
// promo stays on the homepage.
export const NEW_YEAR_PROMO_END = new Date('2027-01-01T23:59:59+01:00');

function useCountdown(target) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const diff = Math.max(0, target.getTime() - now);
  return {
    ended: diff <= 0,
    days: Math.floor(diff / 86400000),
    hours: Math.floor(diff / 3600000) % 24,
    minutes: Math.floor(diff / 60000) % 60,
    seconds: Math.floor(diff / 1000) % 60,
  };
}

// Festive confetti and firework bursts, pure SVG, no external images.
function Confetti() {
  const dots = [
    [60, 40, '#F59E0B'], [150, 90, '#DC2626'], [240, 30, '#38BDF8'], [340, 110, '#FBBF24'],
    [470, 45, '#F87171'], [590, 95, '#F59E0B'], [700, 35, '#7DD3FC'], [820, 105, '#FBBF24'],
    [930, 50, '#DC2626'], [1040, 90, '#38BDF8'], [1140, 40, '#F59E0B'], [110, 210, '#7DD3FC'],
    [300, 250, '#F87171'], [520, 230, '#FBBF24'], [760, 260, '#F59E0B'], [980, 220, '#F87171'],
    [1120, 250, '#FBBF24'], [430, 160, '#38BDF8'], [880, 170, '#F59E0B'],
  ];
  const bursts = [[180, 60], [640, 55], [1080, 70], [420, 270], [900, 280]];
  return (
    <svg className="ny-confetti" aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 1200 320">
      {dots.map(([cx, cy, fill], i) => (
        <circle key={i} cx={cx} cy={cy} r={i % 3 === 0 ? 5 : 3.5} fill={fill} opacity="0.85" />
      ))}
      {bursts.map(([cx, cy], i) => (
        <g key={`burst-${i}`} stroke="#FBBF24" strokeWidth="2.5" strokeLinecap="round" opacity="0.9">
          {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => {
            const rad = (deg * Math.PI) / 180;
            return (
              <line
                key={deg}
                x1={cx + Math.cos(rad) * 8}
                y1={cy + Math.sin(rad) * 8}
                x2={cx + Math.cos(rad) * 22}
                y2={cy + Math.sin(rad) * 22}
              />
            );
          })}
          <circle cx={cx} cy={cy} r="3" fill="#FDE68A" stroke="none" />
        </g>
      ))}
    </svg>
  );
}

export default function NewYearPromo({
  products = [],
  categories = [],
  lang = 'fr',
  onOpenProduct,
  onShopNow,
  onSelectCategory,
}) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;
  const ts = t.sections || {};
  const tp = t.product || {};
  const { ended, days, hours, minutes, seconds } = useCountdown(NEW_YEAR_PROMO_END);

  // Promo rail: one real product per category first, then fill, max 12.
  // Real catalogue prices only, no invented discounts or sold counts.
  const promoProducts = useMemo(() => {
    const seen = new Set();
    const picked = [];
    for (const p of products) {
      if (!seen.has(p.category)) {
        seen.add(p.category);
        picked.push(p);
      }
    }
    for (const p of products) {
      if (picked.length >= 12) break;
      if (!picked.includes(p)) picked.push(p);
    }
    return picked.slice(0, 12);
  }, [products]);

  if (ended) return null;

  const units = [
    { value: days, label: ts.nyDays },
    { value: hours, label: ts.nyHours },
    { value: minutes, label: ts.nyMinutes },
    { value: seconds, label: ts.nySeconds },
  ];

  return (
    <section className="ny-promo" aria-label={ts.nyTitle}>
      {/* Festive banner */}
      <div className="ny-banner">
        <Confetti />
        <div className="container ny-banner-inner">
          <div className="ny-badge">
            <Sparkles size={14} aria-hidden="true" />
            <span>{ts.nyBadge}</span>
          </div>
          <h2 className="ny-title">
            {ts.nyTitle} <span className="ny-title-year">2027</span>
          </h2>
          <p className="ny-subtitle">{ts.nySubtitle}</p>

          <div className="ny-countdown-label">
            <Timer size={16} aria-hidden="true" />
            <span>{ts.nyCountdownLabel}</span>
          </div>
          <div className="ny-countdown" role="timer" aria-label={ts.nyCountdownLabel}>
            {units.map((u) => (
              <div key={u.label} className="ny-countdown-unit">
                <div className="ny-countdown-value">{String(u.value).padStart(2, '0')}</div>
                <div className="ny-countdown-unit-label">{u.label}</div>
              </div>
            ))}
          </div>
          <p className="ny-ends">{ts.nyEnds}</p>
          <button type="button" className="ny-cta" onClick={() => onShopNow?.()}>
            <span>{ts.nyCta}</span>
            <ArrowRight size={16} aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Promo rail, AliExpress style, brand colours */}
      {promoProducts.length > 0 && (
        <div className="container ny-rail-wrap">
          <div className="ny-rail">
            <div className="ny-rail-head">
              <div className="ny-rail-head-text">
                <h3 className="ny-rail-title">{ts.nyRailTitle}</h3>
                <p className="ny-rail-subtitle">{ts.nyRailSubtitle}</p>
              </div>
              <button type="button" className="ny-view-all" onClick={() => onShopNow?.()}>
                <span>{ts.viewAll}</span>
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="ny-scroll-fade">
              <div className="ny-rail-scroll">
                {promoProducts.map((product) => {
                  const name = getProductName(product, lang);
                  const image = (product.gallery && product.gallery[1]) || product.image;
                  return (
                    <button
                      key={product.id}
                      type="button"
                      className="ny-card"
                      onClick={() => onOpenProduct?.(product)}
                      aria-label={name}
                    >
                      <span className="ny-card-img-wrap">
                        <img
                          src={image}
                          alt={name}
                          loading="lazy"
                          decoding="async"
                          width="150"
                          height="130"
                          className="ny-card-img"
                        />
                        <span className="ny-card-badge">{ts.nyDealBadge}</span>
                      </span>
                      <span className="ny-card-body">
                        <span className="ny-card-name">{name}</span>
                        <span className="ny-card-price">{formatPrice(product.price)}</span>
                        <span className="ny-card-stock">
                          {product.stock > 0 ? tp.inStock : tp.outOfStock}
                        </span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Category icon row */}
          <h3 className="ny-category-title">{ts.nyCategoryTitle}</h3>
          <div className="ny-scroll-fade ny-scroll-fade--light">
            <div className="ny-category-scroll">
              {categories.map((cat) => {
                const name = (cat.name && (cat.name[lang] || cat.name.fr)) || cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className="ny-category-card"
                    onClick={() => onSelectCategory?.(cat.id)}
                    aria-label={name}
                  >
                    <img
                      src={cat.image}
                      alt=""
                      loading="lazy"
                      decoding="async"
                      width="56"
                      height="56"
                      className="ny-category-img"
                    />
                    <span className="ny-category-name">{name}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

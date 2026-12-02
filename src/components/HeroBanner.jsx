import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';
import { PRODUCTS } from '../data/products';
import { TRANSLATIONS } from '../data/translations';
import { getProductName } from '../utils/localizeProduct';
import { formatPrice } from '../utils/formatPrice';

function renderAccentHeadline(title, lang) {
  const accentWords = {
    en: 'Europe',
    fr: 'Europe',
    de: 'europaweit',
    es: 'Europa'
  };
  const target = accentWords[lang] || 'Europe';
  const idx = title.indexOf(target);
  if (idx === -1) return title;
  return (
    <>
      {title.slice(0, idx)}
      <span className="hero-title-accent">{target}</span>
      {title.slice(idx + target.length)}
    </>
  );
}

export default function HeroBanner({ onShopNow, onExploreFeatured, onOpenProduct, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const th = t.hero || {};

  const collageProducts = useMemo(() => {
    const bestSellers = PRODUCTS.filter((p) => p.isBestSeller);
    return bestSellers.slice(0, 4);
  }, []);

  const rawTitle = th.title || 'Practical gadgets that make daily life easier. Delivered across Europe.';

  return (
    <section className="hero-banner-modern">
      <div className="container">
        <div className="hero-grid-modern">
          {/* Left Content Column */}
          <div className="hero-content-modern">
            <div className="hero-tag-modern">
              <span>{th.tag || 'Practical Everyday Essentials'}</span>
            </div>

            <h1 className="hero-title-modern">
              {renderAccentHeadline(rawTitle, lang)}
            </h1>

            <p className="hero-subtitle-modern">
              {th.subtitle}
            </p>

            <div className="hero-cta-group">
              <button
                type="button"
                className="btn-hero-primary"
                onClick={() => onShopNow?.()}
              >
                <span>{th.ctaShop || th.ctaPrimary || 'Shop Collections'}</span>
                <ArrowRight size={18} />
              </button>

              <button
                type="button"
                className="btn-hero-secondary"
                onClick={() => onExploreFeatured?.()}
              >
                {th.ctaFeatured || th.ctaSecondary || 'Explore Best Sellers'}
              </button>
            </div>
          </div>

          {/* Right Product Collage on Bright-Blue Gradient Circle */}
          <div className="hero-visual-modern">
            <div className="hero-collage-stage">
              <div className="hero-deco-shape-1" aria-hidden="true" />
              <div className="hero-deco-shape-2" aria-hidden="true" />
              <div className="hero-blue-circle" aria-hidden="true" />

              <div className="hero-collage-grid">
                {collageProducts.map((prod) => {
                  const name = getProductName(prod, lang);
                  return (
                    <button
                      key={prod.id}
                      type="button"
                      className="hero-collage-tile"
                      onClick={() => onOpenProduct?.(prod)}
                      title={name}
                    >
                      <div className="hero-collage-img-wrap">
                        <img
                          src={prod.image}
                          alt={name}
                          loading="eager"
                          decoding="async"
                        />
                      </div>
                      <div className="hero-collage-meta">
                        <span className="hero-collage-name">{name}</span>
                        <span className="hero-collage-price">{formatPrice(prod.price)}</span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

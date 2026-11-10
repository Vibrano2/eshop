import React from 'react';
import { ArrowRight, Truck, RotateCcw, ShieldCheck, Lock, Sparkles } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function HeroBanner({
  onExploreProducts,
  onExploreNewArrivals,
  onSelectProduct,
  lang = 'de'
}) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const th = t.hero || {};

  return (
    <section className="hero-section-modern">
      <div className="container">
        <div className="hero-grid-modern">
          {/* Left Column: Headline, Subheadline, CTAs, Trust Badges */}
          <div className="hero-content-modern">
            <div className="hero-tag-modern">
              <Sparkles size={14} color="#ea580c" />
              <span>{th.tag || 'Offizieller Store — Direkter EU-Versand'}</span>
            </div>

            <h1 className="hero-title-modern">
              {th.title || 'Praktische & innovative Produkte für Ihren Alltag.'}
            </h1>

            <p className="hero-description-modern">
              {th.subtitle || 'Sorgfältig ausgewählte Gadgets für Elektronik, Computer, Haushalt und Freizeit. Schneller Versand innerhalb der EU.'}
            </p>

            <div className="hero-actions-modern">
              <button
                className="btn btn-primary hero-btn-main"
                onClick={onExploreProducts}
              >
                <span>{th.ctaPrimary || 'Katalog entdecken'}</span>
                <ArrowRight size={18} />
              </button>

              <button
                className="btn btn-secondary hero-btn-sub"
                onClick={onExploreNewArrivals}
              >
                <span>{th.ctaSecondary || 'Neuheiten ansehen'}</span>
              </button>
            </div>

            {/* Required Trust Badges: Fast EU delivery, 14-day returns, 2-year warranty, secure payment */}
            <div className="hero-trust-badges-grid">
              <div className="hero-trust-badge-item">
                <Truck size={17} color="#ea580c" />
                <span>{th.trustDelivery || 'Schnelle EU-Lieferung'}</span>
              </div>
              <div className="hero-trust-badge-item">
                <RotateCcw size={17} color="#ea580c" />
                <span>{th.trustReturns || '14 Tage Rückgaberecht'}</span>
              </div>
              <div className="hero-trust-badge-item">
                <ShieldCheck size={17} color="#ea580c" />
                <span>{th.trustWarranty || '2 Jahre Garantie'}</span>
              </div>
              <div className="hero-trust-badge-item">
                <Lock size={17} color="#ea580c" />
                <span>{th.trustPayment || 'Sichere Zahlung'}</span>
              </div>
            </div>
          </div>

          {/* Right Column: Hero Visual Card with High Quality Featured Scene */}
          <div className="hero-visual-container">
            <div className="hero-featured-card">
              <div className="hero-image-wrap">
                <img
                  src="/products/batterie-externe-compacte-10000-hero-v2.jpg"
                  alt="Magnetic Wireless Power Bank 10000mAh"
                  className="hero-main-img"
                  loading="eager"
                  onError={(e) => {
                    e.currentTarget.src = 'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=800&q=80';
                  }}
                />
              </div>

              <div className="hero-card-floating-bar">
                <div className="floating-bar-info">
                  <span className="floating-title">{th.floatingTitle || 'Magnetische Powerbank 10000mAh'}</span>
                  <span className="floating-price">{th.floatingPrice || '29,90 € • Direkt ab EU-Lager'}</span>
                </div>

                <button
                  className="btn btn-sm btn-primary floating-cta"
                  onClick={() => onSelectProduct?.('batterie-externe-compacte-10000')}
                  aria-label={th.floatingCta || 'Ansehen'}
                >
                  {th.floatingCta || 'Ansehen'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

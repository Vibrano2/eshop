import React from 'react';
import { ArrowRight, Star } from 'lucide-react';
import { PRODUCTS } from '../data/products';
import { TRANSLATIONS } from '../data/translations';
import { getProductName } from '../utils/localizeProduct';
import { formatPrice } from '../utils/formatPrice';

export default function HeroBanner({ onShopNow, onExploreFeatured, onOpenProduct, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const th = t.hero || {};

  const featuredHeroProduct =
    PRODUCTS.find((p) => p.id === 'batterie-externe-compacte-10000') ||
    PRODUCTS.find((p) => p.isBestSeller) ||
    PRODUCTS[0];

  const heroTitleProduct = featuredHeroProduct ? getProductName(featuredHeroProduct, lang) : '';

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
              {th.title || 'Practical gadgets that make daily life easier. Delivered across Europe.'}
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

          {/* Right Product Showcase Column */}
          <div className="hero-visual-modern">
            <div
              className="hero-image-card"
              onClick={() => onOpenProduct && featuredHeroProduct && onOpenProduct(featuredHeroProduct)}
              style={{ cursor: onOpenProduct ? 'pointer' : 'default' }}
            >
              <img
                src={featuredHeroProduct?.image || '/products/batterie-externe-compacte-10000-hero-v2.jpg'}
                alt={heroTitleProduct}
                className="hero-product-img"
                width="480"
                height="480"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                onError={(e) => {
                  e.currentTarget.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';
                }}
              />

              <div className="hero-floating-card">
                <div className="floating-rating">
                  <Star size={14} fill="#f59e0b" color="#f59e0b" />
                  <span>{featuredHeroProduct?.rating?.toFixed(1) || '4.6'}</span>
                </div>
                <div className="floating-details">
                  <div className="floating-title">{heroTitleProduct}</div>
                  <div className="floating-price">
                    {formatPrice(featuredHeroProduct?.price || 29.9)} • {t.product?.deliveryEstimate || 'Delivered in 5 to 9 days'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

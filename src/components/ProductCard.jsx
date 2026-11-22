import React from 'react';
import { Star, ShoppingBag, Heart, ArrowLeftRight } from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';
import { getCategoryById, getCategoryName } from '../data/categories';

const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80';

export default function ProductCard({
  product,
  onOpenDetails,
  onAddToCart,
  isWishlisted,
  onToggleWishlist,
  isCompared = false,
  onToggleCompare,
  lang = 'de'
}) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;

  const catObj = getCategoryById(product.category);
  const localizedCatLabel = catObj ? getCategoryName(catObj, lang) : (product.categoryLabel || product.category);

  const discountPercent = product.compareAtPrice && product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;

  // Real badges only: discount or new arrival verified by data
  let badgeText = null;
  let badgeClass = 'badge-neutral';

  if (discountPercent > 0) {
    badgeText = `-${discountPercent}%`;
    badgeClass = 'badge-offer';
  } else if (product.isNew) {
    badgeText = t.product?.newBadge || 'Neu';
    badgeClass = 'badge-new';
  }

  // Real rating check: only show if supported by genuine reviewCount > 0
  const hasRealReviews = typeof product.reviewCount === 'number' && product.reviewCount > 0 && typeof product.rating === 'number' && product.rating > 0;

  return (
    <article className="product-card-standardized" aria-label={product.name}>
      {/* 1:1 Image Container */}
      <div
        className={`product-img-frame ${product.imageDisplayMode === 'cover' ? 'frame-cover' : 'frame-contain'}`}
        data-mode={product.imageDisplayMode === 'cover' ? 'cover' : 'contain'}
        onClick={() => onOpenDetails?.(product)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpenDetails?.(product)}
      >
        <picture style={{ display: 'contents' }}>
          {product.image && /\.(jpe?g|png)$/i.test(product.image) && (
            <source srcSet={product.image.replace(/\.(jpe?g|png)$/i, '.webp')} type="image/webp" />
          )}
          <img
            src={product.image}
            alt={product.altText || product.name}
            className={`product-img-element ${product.imageDisplayMode === 'cover' ? 'fit-cover' : 'fit-contain'}`}
            data-mode={product.imageDisplayMode === 'cover' ? 'cover' : 'contain'}
            style={product.imageScale && product.imageDisplayMode !== 'cover' ? { transform: `scale(${product.imageScale})` } : undefined}
            width="400"
            height="400"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              if (e.currentTarget.src !== FALLBACK_IMAGE) {
                e.currentTarget.src = FALLBACK_IMAGE;
              }
            }}
          />
        </picture>

        {/* Real data-driven badge */}
        {badgeText && (
          <span className={`product-card-badge ${badgeClass}`}>
            {badgeText}
          </span>
        )}

        {/* Wishlist Button */}
        <button
          className={`product-wishlist-btn ${isWishlisted ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist?.(product.id);
          }}
          title={isWishlisted ? (t.nav?.wishlist || 'Favorit') : (t.nav?.wishlist || 'Merken')}
          aria-label={isWishlisted ? 'Favorit' : 'Merken'}
        >
          <Heart size={16} fill={isWishlisted ? '#ef4444' : 'none'} color={isWishlisted ? '#ef4444' : '#64748b'} />
        </button>

        {/* Compare Button */}
        {onToggleCompare && (
          <button
            className={`product-compare-btn ${isCompared ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(product.id);
            }}
            title="Vergleichen"
            aria-label="Vergleichen"
          >
            <ArrowLeftRight size={15} color={isCompared ? '#ffffff' : '#64748b'} />
          </button>
        )}
      </div>

      {/* Card Body */}
      <div className="product-card-body">
        {/* Category Label */}
        <span className="product-card-category">
          {localizedCatLabel}
        </span>

        {/* Product Title */}
        <h3
          className="product-card-title"
          onClick={() => onOpenDetails?.(product)}
          title={product.name}
        >
          {product.name}
        </h3>

        {/* Real Rating only if supported by real reviews */}
        {hasRealReviews && (
          <div className="product-card-rating">
            <div className="stars-row">
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              <span className="rating-score">{product.rating.toFixed(1)}</span>
            </div>
            <span className="review-count">({product.reviewCount})</span>
          </div>
        )}

        {/* Pricing & Add to Cart */}
        <div className="product-card-footer">
          <div className="product-pricing-wrap">
            <span className="product-current-price">{formatPrice(product.price)}</span>
            {product.compareAtPrice && product.compareAtPrice > product.price && (
              <span className="product-old-price">
                {formatPrice(product.compareAtPrice)}
              </span>
            )}
          </div>

          <button
            className="product-quick-add-btn"
            onClick={() => onAddToCart?.(product)}
            title={t.product?.addToCart || 'In den Warenkorb'}
            aria-label={`${t.product?.addToCart || 'In den Warenkorb'}: ${product.name}`}
          >
            <ShoppingBag size={15} />
            <span className="btn-text">{t.product?.addToCart || 'Hinzufügen'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

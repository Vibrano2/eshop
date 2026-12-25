import React from 'react';
import { Star, ShoppingBag, Heart, ArrowLeftRight, Eye, Truck } from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';
import { getCategoryById, getCategoryName } from '../data/categories';
import { getProductName } from '../utils/localizeProduct';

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
  const tp = t.product || {};

  const displayName = getProductName(product, lang);
  const catObj = getCategoryById(product.category);
  const localizedCatLabel = catObj ? getCategoryName(catObj, lang) : (product.categoryLabel || product.category);

  const primaryImg = product.image || product.gallery?.[0] || FALLBACK_IMAGE;
  const secondaryImg = Array.isArray(product.gallery) && product.gallery.length > 1 && product.gallery[1] !== primaryImg
    ? product.gallery[1]
    : null;

  const discountPercent = product.compareAtPrice && product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;

  // Exact stock is only shown when it comes from the API (a number);
  // static catalogue stock is null and gets generic availability.
  const stockCount = typeof product.stock === 'number' ? product.stock : null;
  const isOutOfStock = stockCount !== null && stockCount <= 0;
  const isLowStock = stockCount !== null && stockCount > 0 && stockCount <= 10;

  // Strict 3-badge system: Sélection/Featured (--cta), Discounts (--success), NEW (--blue)
  let badgeText = null;
  let badgeClass = 'badge-new';

  if (discountPercent > 0) {
    badgeText = `-${discountPercent}%`;
    badgeClass = 'badge-offer';
  } else if (product.isBestSeller) {
    badgeText = tp.bestSeller || (lang === 'fr' ? 'Sélection' : lang === 'de' ? 'Auswahl' : lang === 'es' ? 'Selección' : 'Featured');
    badgeClass = 'badge-bestseller';
  } else if (product.isNew) {
    badgeText = tp.newBadge || 'New';
    badgeClass = 'badge-new';
  }

  const reviewCount = product.reviewCount ?? product.reviewsCount ?? product.reviews_count ?? 0;
  const hasReviews = reviewCount > 0 && typeof product.rating === 'number' && product.rating > 0;

  return (
    <article
      className={`product-card-standardized ${secondaryImg ? 'has-hover-swap' : ''}`}
      aria-label={displayName}
    >
      {/* 1:1 Clean Uniform Image Container */}
      <div
        className="product-img-frame frame-contain"
        data-mode="contain"
        onClick={() => onOpenDetails?.(product)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpenDetails?.(product)}
      >
        <picture style={{ display: 'contents' }}>
          {primaryImg && /\.(jpe?g|png)$/i.test(primaryImg) && (
            <source srcSet={primaryImg.replace(/\.(jpe?g|png)$/i, '.webp')} type="image/webp" />
          )}
          <img
            src={primaryImg}
            alt={displayName}
            className="product-img-element fit-contain product-img-primary"
            data-mode="contain"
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

        {secondaryImg && (
          <img
            src={secondaryImg}
            alt=""
            aria-hidden="true"
            className="product-img-element fit-contain product-img-secondary"
            width="400"
            height="400"
            loading="lazy"
            decoding="async"
            onError={(e) => {
              e.currentTarget.style.display = 'none';
            }}
          />
        )}

        {badgeText && (
          <span className={`product-card-badge ${badgeClass}`}>
            {badgeText}
          </span>
        )}

        {/* Action stack: Wishlist, Compare, Quick View */}
        <button
          type="button"
          className={`product-wishlist-btn ${isWishlisted ? 'active' : ''}`}
          onClick={(e) => {
            e.stopPropagation();
            onToggleWishlist?.(product.id);
          }}
          title={tp.wishlistLabel || t.nav?.wishlist || 'Wishlist'}
          aria-label={tp.wishlistLabel || t.nav?.wishlist || 'Wishlist'}
        >
          <Heart size={15} fill={isWishlisted ? '#ef4444' : 'none'} color={isWishlisted ? '#ef4444' : '#64748b'} />
        </button>

        {onToggleCompare && (
          <button
            type="button"
            className={`product-compare-btn ${isCompared ? 'active' : ''}`}
            onClick={(e) => {
              e.stopPropagation();
              onToggleCompare(product.id);
            }}
            title={tp.compareLabel || 'Compare'}
            aria-label={tp.compareLabel || 'Compare'}
          >
            <ArrowLeftRight size={14} color={isCompared ? '#ffffff' : '#64748b'} />
          </button>
        )}

        <button
          type="button"
          className="product-quickview-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenDetails?.(product);
          }}
          title={tp.quickView || 'Quick View'}
          aria-label={tp.quickView || 'Quick View'}
        >
          <Eye size={14} />
        </button>
      </div>

      {/* Card Body */}
      <div className="product-card-body">
        <span className="product-card-category">
          {localizedCatLabel}
        </span>

        <h3
          className="product-card-title"
          onClick={() => onOpenDetails?.(product)}
          title={displayName}
        >
          {displayName}
        </h3>

        {hasReviews ? (
          <div className="product-card-rating">
            <div className="stars-row">
              <Star size={13} fill="#f59e0b" color="#f59e0b" />
              <span className="rating-score">{product.rating.toFixed(1)}</span>
            </div>
            <span className="review-count">({reviewCount})</span>
          </div>
        ) : (
          <div className="product-card-rating">
            <span className="review-count">
              {lang === 'fr' ? 'Aucun avis pour le moment' : lang === 'de' ? 'Noch keine Bewertungen' : lang === 'es' ? 'Aún no hay opiniones' : 'No reviews yet'}
            </span>
          </div>
        )}

        {/* Stock & Delivery Info */}
        <div className="product-card-meta-row">
          <span className={`product-stock-pill ${isOutOfStock ? 'stock-out' : isLowStock ? 'stock-low' : 'stock-in'}`}>
            <span className="stock-dot" />
            {isOutOfStock
              ? (tp.outOfStock || 'Out of stock')
              : isLowStock
                ? (tp.lowStock || 'Low stock')
                : (tp.inStock || 'In stock')}
          </span>
          <span className="product-delivery-line">
            <Truck size={12} />
            {tp.deliveryEstimate || 'Delivered in 5 to 9 days'}
          </span>
        </div>

        {/* Pricing & Add to Cart */}
        <div className="product-card-footer">
          <div className="product-pricing-wrap">
            <span className={`product-current-price ${discountPercent > 0 ? 'is-sale' : ''}`}>
              {formatPrice(product.price)}
            </span>
            {discountPercent > 0 && (
              <div className="product-old-discount-row">
                <span className="product-old-price">{formatPrice(product.compareAtPrice)}</span>
                <span className="product-inline-discount">-{discountPercent}%</span>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={isOutOfStock}
            className="product-quick-add-btn"
            onClick={() => onAddToCart?.(product)}
            title={tp.addToCart || 'Add to Cart'}
            aria-label={`${tp.addToCart || 'Add to Cart'}: ${displayName}`}
          >
            <ShoppingBag size={15} />
            <span className="btn-text">{tp.addToCart || 'Add'}</span>
          </button>
        </div>
      </div>
    </article>
  );
}

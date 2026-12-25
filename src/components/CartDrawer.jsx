import React, { useState } from 'react';
import {
  X,
  Trash2,
  ArrowRight,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  Check,
  Gift
} from 'lucide-react';
import { PRODUCTS as RAW_PRODUCTS } from '../data/products';
import { sanitizeStaticProduct } from '../services/api';

import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';

const PRODUCTS = RAW_PRODUCTS.map(sanitizeStaticProduct);

export default function CartDrawer({
  isOpen,
  onClose,
  items = [],
  onUpdateQty,
  onRemoveItem,
  onAddToCart,
  discountCode,
  discountAmount = 0,
  isPromoFreeShipping = false,
  promoMessage = '',
  onApplyPromo,
  onRemovePromo,
  onProceedToCheckout,
  onOpenLoyalty,
  onOpenShop,
  lang = 'de'
}) {
  const [promoInput, setPromoInput] = useState('');
  const [promoBusy, setPromoBusy] = useState(false);
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tc = t.cartDrawer || {};
  const tCart = t.cart || {};

  const safeItems = Array.isArray(items) ? items : [];

  // Dynamic Contextual Upsell Recommendation (must run before conditional null return)
  const upsellProduct = React.useMemo(() => {
    // 1. Cross-sell pair if any in cart has explicit pair
    for (const item of safeItems) {
      if (item?.bundleWith) {
        const found = PRODUCTS.find((p) => p.id === item.bundleWith);
        if (found) return found;
      }
    }
    // 2. Fallbacks near the remaining shipping threshold or high-converting small items
    const fallbackIds = [
      'porte-cartes-aluminium-anti-rfid',
      'mini-poubelle-voiture-etanche',
      'bandeau-spa-velours',
      'etiquettes-bagages-cuir-lot2',
      'chiffons-microfibres-auto-lot3'
    ];
    for (const fid of fallbackIds) {
      if (!safeItems.some((i) => i?.id === fid)) {
        const found = PRODUCTS.find((p) => p.id === fid);
        if (found) return found;
      }
    }
    return PRODUCTS[0] || null;
  }, [safeItems]);

  if (!isOpen) return null;

  // Cart math (guarded against non-numeric or missing values)
  const subtotal = safeItems.reduce((acc, item) => acc + (Number(item?.price) || 0) * (Number(item?.quantity) || 1), 0);
  const FREE_SHIPPING_THRESHOLD = 40.0;
  const progressPercent = Math.min(100, Math.max(0, (subtotal / FREE_SHIPPING_THRESHOLD) * 100));
  const remainingForFree = Math.max(0, FREE_SHIPPING_THRESHOLD - subtotal);
  const isFreeDelivery = subtotal >= FREE_SHIPPING_THRESHOLD || isPromoFreeShipping;
  const standardShippingFee = isFreeDelivery ? 0 : 3.90;
  const finalTotal = Math.max(0, subtotal - (Number(discountAmount) || 0) + standardShippingFee);

  const isUpsellInCart = safeItems.some((i) => i.id === upsellProduct?.id);

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <div className="cart-drawer" onClick={(e) => e.stopPropagation()}>
        {/* Drawer Header */}
        <div className="drawer-header">
          <div className="drawer-title">
            <ShoppingBag size={20} color="#1e3a8a" />
            <span>{tc.title || tCart.title || 'Warenkorb'} ({safeItems.reduce((acc, i) => acc + (Number(i?.quantity) || 1), 0)})</span>
          </div>
          <button className="icon-btn" onClick={onClose} aria-label={t.nav?.close || 'Schließen'}>
            <X size={20} />
          </button>
        </div>

        {/* Drawer Body */}
        <div className="drawer-body cart-drawer-body-scroll" style={{ minHeight: 0, scrollPaddingBottom: '1.25rem', paddingBottom: '1.25rem' }}>
          {/* Interactive Free Shipping Tier Tracker */}
          {safeItems.length > 0 && (
            <div className={`shipping-progress-box cart-free-delivery-progress ${isFreeDelivery ? 'tier-unlocked' : ''}`} style={{ flexShrink: 0, minWidth: 0, boxSizing: 'border-box' }}>
              <div className="shipping-progress-text" style={{ flexWrap: 'wrap', gap: '0.35rem' }}>
                {isFreeDelivery ? (
                  <span className="shipping-unlocked-banner">
                    <Sparkles size={16} color="#059669" />
                    <strong>{tc.freeShippingUnlocked || 'Kostenloser EU-Versand freigeschaltet!'}</strong>
                  </span>
                ) : (
                  <span>
                    {tc.freeShippingPrefix || 'Noch'} <strong>{formatPrice(remainingForFree)}</strong> {tc.freeShippingSuffix || 'für kostenlosen Versand'}
                  </span>
                )}
                <span className="progress-percent-badge" style={{ flexShrink: 0 }}>{Math.round(progressPercent)}%</span>
              </div>

              <div className="progress-bar-bg">
                <div
                  className={`progress-bar-fill ${isFreeDelivery ? 'progress-fill-success' : ''}`}
                  style={{ width: `${progressPercent}%` }}
                />
              </div>

              {/* Milestone Markers */}
              <div className="shipping-milestones" style={{ flexWrap: 'wrap', gap: '0.35rem' }}>
                <span className="milestone-label">0 €</span>
                <span className={`milestone-label ${subtotal >= 20 ? 'passed' : ''}`}>20 €</span>
                <span className={`milestone-label ${isFreeDelivery ? 'passed' : ''}`}>
                  <Truck size={12} style={{ display: 'inline', marginRight: 2 }} /> 40 € ({tc.free || 'Kostenlos'})
                </span>
              </div>
            </div>
          )}

          {/* Cart Items List */}
          {safeItems.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3.5rem 1rem', color: '#64748b' }}>
              <div className="empty-cart-circle">
                <ShoppingBag size={42} color="#94a3b8" />
              </div>
              <p style={{ fontWeight: 700, fontSize: '1.125rem', color: '#0f172a', marginBottom: '0.5rem' }}>
                {tc.emptyTitle || tCart.empty || 'Ihr Warenkorb ist leer'}
              </p>
              <p style={{ fontSize: '0.875rem', color: '#64748b', marginBottom: '1.5rem', maxWidth: '280px', margin: '0 auto 1.5rem' }}>
                {tc.emptyDesc || 'Entdecken Sie unsere geprüften Artikel mit schnellem EU-Versand.'}
              </p>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => {
                  onClose();
                  if (typeof onOpenShop === 'function') {
                    onOpenShop('all');
                  }
                }}
              >
                {tc.exploreCatalog || tCart.continueShopping || 'Katalog durchstöbern'}
              </button>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', flexShrink: 0 }}>
              {safeItems.map((item) => (
                <div key={item.key || item.id} className="cart-item">
                  <img
                    src={item.image}
                    alt={item.altText || item.name}
                    className="cart-item-img"
                    onError={(e) => {
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80';
                    }}
                  />
                  <div className="cart-item-details">
                    <div className="cart-item-title">{item.name}</div>
                    {(item.selectedSize || item.selectedColor) && (
                      <div className="cart-item-variant">
                        {item.selectedSize && <span>{lang === 'fr' ? 'Taille' : lang === 'en' ? 'Size' : lang === 'es' ? 'Talla' : 'Größe'} : <strong>{item.selectedSize}</strong></span>}
                        {item.selectedSize && item.selectedColor && <span> • </span>}
                        {item.selectedColor && <span>{lang === 'fr' ? 'Couleur' : lang === 'en' ? 'Color' : lang === 'es' ? 'Color' : 'Farbe'} : <strong>{item.selectedColor}</strong></span>}
                      </div>
                    )}
                    <div className="cart-item-price">
                      {formatPrice((item.price * item.quantity))}
                    </div>
                    <div className="cart-item-actions">
                      <div className="qty-control">
                        <button
                          className="qty-btn"
                          onClick={() => onUpdateQty(item.key || item.id, item.quantity - 1)}
                          disabled={item.quantity <= 1}
                          aria-label="-"
                        >
                          -
                        </button>
                        <span className="qty-val">{item.quantity}</span>
                        <button
                          className="qty-btn"
                          onClick={() => onUpdateQty(item.key || item.id, item.quantity + 1)}
                          aria-label="+"
                        >
                          +
                        </button>
                      </div>

                      <button
                        className="remove-btn"
                        onClick={() => onRemoveItem(item.key || item.id)}
                        title={tc.remove || 'Entfernen'}
                        aria-label={tc.remove || 'Entfernen'}
                      >
                        <Trash2 size={14} />
                        <span>{tc.remove || 'Entfernen'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 1-Click Upsell Impulse Item with Free Shipping Catalyst */}
          {safeItems.length > 0 && !isUpsellInCart && upsellProduct && (
            <div className="cart-upsell-card cart-upsell-card-safe" style={{ flexShrink: 0, flexWrap: 'wrap', marginBottom: '0.25rem', boxSizing: 'border-box' }}>
              <img
                src={upsellProduct.image}
                alt={upsellProduct.name}
                className="cart-upsell-img"
              />
              <div className="cart-upsell-info" style={{ flex: '1 1 130px', minWidth: 0 }}>
                <div className="cart-upsell-header-badge">
                  {remainingForFree > 0 && remainingForFree <= 15 ? (
                    <span className="catalyst-badge">⚡ {tc.freeShippingSuffix || 'Artikel für kostenlosen Versand'}</span>
                  ) : (
                    <h5>{tc.upsellSpecial || 'SPEZIALANGEBOT'}</h5>
                  )}
                </div>
                <p>{upsellProduct.name}</p>
                <div style={{ fontSize: '0.8125rem', fontWeight: 700, color: '#c2410c' }}>
                  {formatPrice(upsellProduct.price)}
                </div>
              </div>
              <button
                className="btn btn-primary btn-sm"
                onClick={() => onAddToCart(upsellProduct, 1)}
                style={{ fontSize: '0.75rem', padding: '0.4rem 0.75rem', flexShrink: 0 }}
              >
                {tc.upsellAdd || '+ Hinzufügen'}
              </button>
            </div>
          )}
        </div>

        {/* Drawer Footer */}
        {safeItems.length > 0 && (
          <div className="drawer-footer">
            {/* Calculations Breakdown */}
            <div className="cart-summary-breakdown">
              <div className="cart-summary-row">
                <span>{tc.itemsSubtotal || tCart.subtotal || 'Zwischensumme'}</span>
                <span>{formatPrice(subtotal)}</span>
              </div>

              {discountAmount > 0 && (
                <div className="cart-summary-row promo-row">
                  <span>{lang === 'de' ? 'Rabatt' : lang === 'es' ? 'Descuento' : lang === 'en' ? 'Discount' : 'Remise'} ({discountCode})</span>
                  <span>-{formatPrice(discountAmount)}</span>
                </div>
              )}

              <div className="cart-summary-row">
                <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                  <Truck size={14} color="#667085" />
                  <span>{tc.shippingStandard || tCart.shipping || 'Standard EU Delivery'}</span>
                </span>
                <span>
                  {isFreeDelivery ? (
                    <span className="free-shipping-tag">
                      <span className="old-shipping-price">{formatPrice(3.9)}</span>
                      <strong>{tc.free || tCart.free || 'FREE'}</strong>
                    </span>
                  ) : (
                    formatPrice(standardShippingFee)
                  )}
                </span>
              </div>

              <div className="cart-summary-row total">
                <span>{tc.totalTtc || tCart.total || 'Total (incl. VAT)'}</span>
                <span>{formatPrice(finalTotal)}</span>
              </div>
            </div>

            {/* Promo code (validated server-side only) */}
            <div style={{ margin: '0.75rem 0' }}>
              {discountCode ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.8125rem' }}>
                  <span>
                    {lang === 'fr' ? 'Code appliqué :' : lang === 'de' ? 'Code angewendet:' : lang === 'es' ? 'Código aplicado:' : 'Code applied:'}{' '}
                    <strong>{discountCode}</strong>
                  </span>
                  <button type="button" onClick={onRemovePromo} style={{ background: 'none', border: 'none', color: '#b42318', cursor: 'pointer', fontSize: '0.8125rem', textDecoration: 'underline' }}>
                    {lang === 'fr' ? 'Retirer' : lang === 'de' ? 'Entfernen' : lang === 'es' ? 'Quitar' : 'Remove'}
                  </button>
                </div>
              ) : (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!promoInput.trim() || promoBusy) return;
                    setPromoBusy(true);
                    try {
                      await onApplyPromo?.(promoInput.trim());
                    } finally {
                      setPromoBusy(false);
                    }
                  }}
                  className="cart-promo-form"
                  style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}
                >
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder={lang === 'fr' ? 'Code promo personnel' : lang === 'de' ? 'Persönlicher Aktionscode' : lang === 'es' ? 'Código promocional personal' : 'Personal promo code'}
                    aria-label={lang === 'fr' ? 'Code promo' : 'Promo code'}
                    className="cart-promo-input"
                    style={{ flex: '1 1 140px', minWidth: 0, padding: '0.55rem 0.75rem', borderRadius: '8px', border: '1px solid #E4E9F2', fontSize: '0.8125rem', boxSizing: 'border-box' }}
                  />
                  <button
                    type="submit"
                    className="btn btn-outline btn-sm cart-promo-apply-btn"
                    disabled={promoBusy || !promoInput.trim()}
                    aria-disabled={promoBusy || !promoInput.trim()}
                    style={(promoBusy || !promoInput.trim())
                      ? { flexShrink: 0, background: '#e2e8f0', color: '#334155', borderColor: '#94a3b8', opacity: 1, cursor: 'not-allowed' }
                      : { flexShrink: 0 }}
                  >
                    {lang === 'fr' ? 'Appliquer' : lang === 'de' ? 'Anwenden' : lang === 'es' ? 'Aplicar' : 'Apply'}
                  </button>
                </form>
              )}
              {promoMessage && (
                <p role="status" style={{ fontSize: '0.78rem', color: discountCode ? '#067647' : '#b42318', margin: '0.4rem 0 0' }}>
                  {promoMessage}
                </p>
              )}
            </div>

            {/* Loyalty Points Preview */}
            <div
              className="cart-loyalty-earning-pill"
              onClick={onOpenLoyalty}
              style={{ cursor: onOpenLoyalty ? 'pointer' : 'default' }}
              title={t.loyalty?.headerBtn || 'Loyalty'}
            >
              <Gift size={14} color="#2272FF" />
              <span>
                {lang === 'de'
                  ? `+${Math.floor(finalTotal)} Treuepunkte werden nach bestätigter Zahlung gutgeschrieben.`
                  : lang === 'es'
                    ? `+${Math.floor(finalTotal)} puntos de fidelidad se acreditarán tras confirmar el pago.`
                    : lang === 'en'
                      ? `+${Math.floor(finalTotal)} loyalty points will be credited after payment confirmation.`
                      : `+${Math.floor(finalTotal)} points fidélité seront crédités après confirmation du paiement.`}
              </span>
            </div>

            {/* Checkout CTA */}
            <button
              className="btn btn-primary btn-block btn-lg checkout-cta-btn"
              style={{ flexWrap: 'wrap', whiteSpace: 'normal', minWidth: 0 }}
              onClick={onProceedToCheckout}
            >
              <ShieldCheck size={18} />
              <span>{tc.checkoutBtn || tCart.checkoutBtn || 'Sicher zur Kasse gehen'} • {formatPrice(finalTotal)}</span>
              <ArrowRight size={16} />
            </button>

            <div className="cart-trust-microcopy" style={{ flexWrap: 'wrap' }}>
              <span>{tc.sslPill || '🔒 256-Bit SSL-Zahlung'}</span>
              <span>•</span>
              <span>{lang === 'fr' ? 'Livraison 5 à 9 jours ouvrés' : lang === 'en' ? 'Delivery 5 to 9 business days' : lang === 'es' ? 'Entrega en 5 a 9 días laborables' : 'Lieferung 5 bis 9 Werktage'}</span>
              <span>•</span>
              <span>{tc.warrantyPill || '2 Jahre EU-Garantie'}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

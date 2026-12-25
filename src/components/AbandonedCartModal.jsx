import React, { useEffect } from 'react';
import { formatPrice } from '../utils/formatPrice';
import {
  X,
  ArrowRight,
  ShieldCheck,
  Truck,
  RotateCcw,
  ShoppingBag
} from 'lucide-react';

/**
 * Exit-intent cart reminder. No invented discount code, countdown or
 * reservation claim: it simply reminds the shopper of their cart.
 */
export default function AbandonedCartModal({
  isOpen,
  onClose,
  items = [],
  subtotal = 0,
  onApplyDiscountAndCheckout,
  onApplyDiscountAndStay
}) {
  useEffect(() => {
    if (!isOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen]);

  if (!isOpen || items.length === 0) return null;

  return (
    <div
      className="abandoned-cart-overlay animate-fade-in"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="abandoned-cart-title"
    >
      <div
        className="abandoned-cart-modal"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          className="abandoned-cart-close-btn"
          onClick={onClose}
          aria-label="Fermer"
        >
          <X size={20} />
        </button>

        <div className="abandoned-cart-content">
          <div className="abandoned-header-center">
            <div className="abandoned-gift-pill">
              <ShoppingBag size={16} />
              <span>Votre panier</span>
            </div>

            <h2 id="abandoned-cart-title" className="abandoned-cart-heading">
              Vous avez des articles dans votre panier
            </h2>

            <p className="abandoned-cart-sub">
              Souhaitez-vous finaliser votre commande ou continuer vos achats ?
              Si vous avez un code promo personnel (newsletter ou fidélité), il sera
              validé dans votre panier.
            </p>
          </div>

          <div className="abandoned-cart-preview-box">
            <div className="preview-items-row">
              {items.slice(0, 3).map((item) => (
                <div key={item.id} className="preview-item-thumb-box" title={item.name}>
                  <img
                    src={item.image}
                    alt={item.name}
                    className="preview-item-img"
                    onError={(e) => {
                      e.currentTarget.src =
                        'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&auto=format&fit=crop&q=80';
                    }}
                  />
                  {item.quantity > 1 && (
                    <span className="preview-qty-badge">x{item.quantity}</span>
                  )}
                </div>
              ))}
              {items.length > 3 && (
                <div className="preview-more-badge">
                  +{items.length - 3}
                </div>
              )}
            </div>

            <div className="preview-pricing-col">
              <div className="pricing-line total-line">
                <span className="pricing-label">Sous-total :</span>
                <span className="pricing-val new-total">{formatPrice(subtotal)}</span>
              </div>
            </div>
          </div>

          <div className="abandoned-actions-stack">
            <button
              type="button"
              className="btn btn-primary abandoned-primary-btn"
              onClick={() => onApplyDiscountAndCheckout?.()}
            >
              <span>Finaliser ma commande ({formatPrice(subtotal)})</span>
              <ArrowRight size={18} />
            </button>

            <button
              type="button"
              className="abandoned-secondary-btn"
              onClick={() => onApplyDiscountAndStay?.()}
            >
              <span>Continuer mes achats</span>
            </button>
          </div>

          <div className="abandoned-reassurance-row">
            <div className="reassurance-mini-pill">
              <Truck size={14} color="#059669" />
              <span>Livraison suivie 5–9 j ouvrés</span>
            </div>
            <div className="reassurance-mini-pill">
              <ShieldCheck size={14} color="#059669" />
              <span>Paiement sécurisé Stripe</span>
            </div>
            <div className="reassurance-mini-pill">
              <RotateCcw size={14} color="#059669" />
              <span>Rétractation 14 jours (UE)</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

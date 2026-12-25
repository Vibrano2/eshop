import React from 'react';
import { X, Heart, ShoppingBag, Trash2 } from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';
import { getCategoryById, getCategoryName } from '../data/categories';
import { getProductName } from '../utils/localizeProduct';

export default function WishlistModal({
  isOpen,
  onClose,
  items = [],
  onRemove,
  onAddToCart,
  onOpenDetails,
  lang = 'de'
}) {
  if (!isOpen) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const ts = t.sections || {};
  const tp = t.product || {};

  return (
    <div className="cart-drawer-overlay" onClick={onClose} style={{ zIndex: 9500 }}>
      <div
        className="cart-drawer"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={ts.wishlistTitle || (lang === 'fr' ? "Liste d'envies" : lang === 'en' ? 'Wishlist' : lang === 'es' ? 'Lista de favoritos' : 'Wunschliste')}
      >
        <div className="cart-drawer-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', minWidth: 0 }}>
            <Heart size={20} color="#ef4444" fill="#ef4444" />
            <h2 className="wishlist-modal-title" style={{ margin: 0, fontSize: '1.125rem', fontWeight: 700, minWidth: 0, overflowWrap: 'anywhere' }}>
              {`${ts.wishlistTitle || (lang === 'fr' ? "Liste d'envies" : lang === 'en' ? 'Wishlist' : lang === 'es' ? 'Lista de favoritos' : 'Wunschliste')} (${items.length})`}
            </h2>
          </div>
          <button
            type="button"
            className="cart-close-btn"
            onClick={onClose}
            aria-label={t.nav?.close || 'Close'}
          >
            <X size={20} />
          </button>
        </div>

        <div className="cart-drawer-items" style={{ padding: '1rem', overflowY: 'auto', flex: 1 }}>
          {items.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '3rem 1.25rem', color: '#64748b' }}>
              <Heart size={42} color="#cbd5e1" style={{ marginBottom: '0.75rem' }} />
              <h3 style={{ margin: '0 0 0.5rem', color: '#0f172a', fontSize: '1.05rem' }}>
                {ts.wishlistEmpty || (lang === 'fr' ? "Votre liste d'envies est vide." : lang === 'en' ? 'Your wishlist is currently empty.' : lang === 'es' ? 'Tu lista de favoritos está vacía.' : 'Ihre Wunschliste ist leer.')}
              </h3>
              <p style={{ margin: 0, fontSize: '0.875rem', lineHeight: 1.5 }}>
                {ts.wishlistEmptyDesc || (lang === 'fr' ? 'Enregistrez vos articles favoris pour les retrouver facilement.' : lang === 'en' ? 'Save favorite items to view or add them to cart anytime.' : lang === 'es' ? 'Guarda tus artículos favoritos para verlos o añadirlos al carrito.' : 'Speichern Sie Lieblingsartikel, um sie jederzeit anzusehen oder in den Warenkorb zu legen.')}
              </p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {items.map((item) => {
                const name = getProductName(item, lang);
                const catObj = getCategoryById(item.category);
                const catLabel = catObj ? getCategoryName(catObj, lang) : item.categoryLabel;
                return (
                  <div
                    key={item.id}
                    style={{
                      display: 'flex',
                      gap: '0.85rem',
                      padding: '0.75rem',
                      borderRadius: '16px',
                      border: '1px solid #E4E9F2',
                      background: '#FFFFFF',
                      alignItems: 'center'
                    }}
                  >
                    <img
                      src={item.image}
                      alt={name}
                      onClick={() => {
                        onClose();
                        onOpenDetails?.(item);
                      }}
                      style={{
                        width: 68,
                        height: 68,
                        objectFit: 'contain',
                        borderRadius: '10px',
                        background: '#F3F6FB',
                        padding: '6px',
                        cursor: 'pointer',
                        flexShrink: 0
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.72rem', color: '#667085', fontWeight: 600 }}>
                        {catLabel}
                      </div>
                      <div
                        onClick={() => {
                          onClose();
                          onOpenDetails?.(item);
                        }}
                        style={{
                          fontSize: '0.875rem',
                          fontWeight: 600,
                          color: '#1A1F2B',
                          cursor: 'pointer',
                          overflowWrap: 'anywhere',
                          whiteSpace: 'normal'
                        }}
                      >
                        {name}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginTop: '0.25rem' }}>
                        <span style={{ fontWeight: 700, color: item.compareAtPrice && item.compareAtPrice > item.price ? '#E8660A' : '#1A1F2B', fontSize: '0.925rem' }}>
                          {formatPrice(item.price)}
                        </span>
                        {item.compareAtPrice && item.compareAtPrice > item.price && (
                          <span style={{ fontSize: '0.78rem', color: '#667085', textDecoration: 'line-through' }}>
                            {formatPrice(item.compareAtPrice)}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.5rem', marginTop: '0.55rem' }}>
                        <button
                          type="button"
                          onClick={() => {
                            onAddToCart?.(item, 1);
                            onRemove?.(item.id);
                          }}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '0.35rem',
                            padding: '0.4rem 0.85rem',
                            borderRadius: '10px',
                            background: '#E8660A',
                            color: '#FFFFFF',
                            border: 'none',
                            fontSize: '0.75rem',
                            fontWeight: 700,
                            cursor: 'pointer'
                          }}
                        >
                          <ShoppingBag size={13} />
                          {ts.wishlistMoveToCart || tp.addToCart || 'Add to Cart'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemove?.(item.id)}
                          aria-label={ts.wishlistRemove || 'Remove'}
                          title={ts.wishlistRemove || 'Remove'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.4rem 0.55rem',
                            borderRadius: '10px',
                            background: '#EAF2FF',
                            color: '#2272FF',
                            border: '1px solid #E4E9F2',
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

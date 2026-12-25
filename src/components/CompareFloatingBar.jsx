import React, { useState, useMemo } from 'react';
import { ArrowLeftRight, X, ChevronDown, ChevronUp, Sparkles, Trash2 } from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import { getProductName } from '../utils/localizeProduct';

const MAX_COMPARE_ITEMS = 4;

const COMPARE_COPY = {
  fr: {
    minimizedLabel: 'Comparateur de produits minimisé',
    expandTitle: 'Agrandir la barre de comparaison',
    pillText: 'Comparateur',
    barLabel: 'Barre de comparaison de produits',
    title: 'Comparateur de produits',
    addOneMore: 'Ajoutez encore 1 article pour comparer',
    ready: (count) => `${count} articles prêts à être comparés`,
    minimizeTitle: 'Réduire temporairement la barre',
    minimizeLabel: 'Réduire le comparateur',
    removeTitle: (name) => `Retirer ${name} du comparateur`,
    removeLabel: (name) => `Retirer ${name}`,
    emptySlot: (num) => `Article ${num}`,
    compare: 'Comparer',
    openTitle: 'Ouvrir le comparateur complet',
    selectTitle: 'Sélectionnez au moins 2 articles',
    clear: 'Vider',
    clearTitle: 'Vider la sélection du comparateur'
  },
  en: {
    minimizedLabel: 'Minimized product comparison',
    expandTitle: 'Expand the comparison bar',
    pillText: 'Compare',
    barLabel: 'Product comparison bar',
    title: 'Product comparison',
    addOneMore: 'Add 1 more item to compare',
    ready: (count) => `${count} items ready to compare`,
    minimizeTitle: 'Temporarily minimize the bar',
    minimizeLabel: 'Minimize comparison',
    removeTitle: (name) => `Remove ${name} from comparison`,
    removeLabel: (name) => `Remove ${name}`,
    emptySlot: (num) => `Item ${num}`,
    compare: 'Compare',
    openTitle: 'Open the full comparison',
    selectTitle: 'Select at least 2 items',
    clear: 'Clear',
    clearTitle: 'Clear the comparison selection'
  },
  de: {
    minimizedLabel: 'Minimierter Produktvergleich',
    expandTitle: 'Vergleichsleiste erweitern',
    pillText: 'Vergleich',
    barLabel: 'Produktvergleichsleiste',
    title: 'Produktvergleich',
    addOneMore: 'Noch 1 Artikel zum Vergleichen hinzufügen',
    ready: (count) => `${count} Artikel bereit zum Vergleich`,
    minimizeTitle: 'Leiste vorübergehend minimieren',
    minimizeLabel: 'Vergleich minimieren',
    removeTitle: (name) => `${name} aus dem Vergleich entfernen`,
    removeLabel: (name) => `${name} entfernen`,
    emptySlot: (num) => `Artikel ${num}`,
    compare: 'Vergleichen',
    openTitle: 'Vollständigen Vergleich öffnen',
    selectTitle: 'Mindestens 2 Artikel auswählen',
    clear: 'Leeren',
    clearTitle: 'Vergleichsauswahl leeren'
  },
  es: {
    minimizedLabel: 'Comparador de productos minimizado',
    expandTitle: 'Ampliar la barra de comparación',
    pillText: 'Comparador',
    barLabel: 'Barra de comparación de productos',
    title: 'Comparador de productos',
    addOneMore: 'Añade 1 artículo más para comparar',
    ready: (count) => `${count} artículos listos para comparar`,
    minimizeTitle: 'Minimizar temporalmente la barra',
    minimizeLabel: 'Minimizar el comparador',
    removeTitle: (name) => `Quitar ${name} del comparador`,
    removeLabel: (name) => `Quitar ${name}`,
    emptySlot: (num) => `Artículo ${num}`,
    compare: 'Comparar',
    openTitle: 'Abrir el comparador completo',
    selectTitle: 'Selecciona al menos 2 artículos',
    clear: 'Vaciar',
    clearTitle: 'Vaciar la selección del comparador'
  }
};

export default function CompareFloatingBar({
  compareList = [],
  products = [],
  onOpenCompare,
  onRemoveItem,
  onClearAll,
  lang = 'fr'
}) {
  const copy = COMPARE_COPY[lang] || COMPARE_COPY.fr;
  const [isMinimized, setIsMinimized] = useState(false);

  // Map compared product IDs to product objects
  const comparedProducts = useMemo(() => {
    return compareList
      .map((id) => products.find((p) => p.id === id))
      .filter(Boolean);
  }, [compareList, products]);

  if (comparedProducts.length === 0) {
    return null;
  }

  const emptySlotsCount = Math.max(0, MAX_COMPARE_ITEMS - comparedProducts.length);
  const canCompare = comparedProducts.length >= 2;

  // Render minimized floating pill
  if (isMinimized) {
    return (
      <aside aria-label={copy.minimizedLabel} className="compare-minimized-pill-wrap">
        <button
          type="button"
          className="compare-minimized-pill"
          onClick={() => setIsMinimized(false)}
          title={copy.expandTitle}
          aria-expanded={false}
        >
          <ArrowLeftRight size={16} className="pill-icon" />
          <span className="pill-text">{copy.pillText}</span>
          <span className="pill-badge">{comparedProducts.length}/{MAX_COMPARE_ITEMS}</span>
          <ChevronUp size={15} />
        </button>
      </aside>
    );
  }

  return (
    <aside aria-label={copy.barLabel} className="compare-floating-bar-wrap animate-slide-up">
      <div className="container">
        <div className="compare-floating-bar">
          {/* Header / Info Column */}
          <div className="compare-bar-header">
            <div className="compare-title-row">
              <div className="compare-badge-icon">
                <ArrowLeftRight size={17} />
              </div>
              <div>
                <h4 className="compare-bar-title">{copy.title}</h4>
                <p className="compare-bar-sub">
                  {comparedProducts.length < 2
                    ? copy.addOneMore
                    : copy.ready(comparedProducts.length)}
                </p>
              </div>
            </div>

            <button
              type="button"
              className="compare-toggle-min-btn"
              onClick={() => setIsMinimized(true)}
              title={copy.minimizeTitle}
              aria-label={copy.minimizeLabel}
            >
              <ChevronDown size={18} />
            </button>
          </div>

          {/* Thumbnails Slots */}
          <div className="compare-slots-row compare-slots-row--mobile-shrink">
            {comparedProducts.map((product) => (
              <div key={product.id} className="compare-slot filled compare-slot--mobile-compact">
                <img
                  src={product.image}
                  alt={product.altText || getProductName(product, lang)}
                  className="compare-slot-thumb"
                  onError={(e) => {
                    e.currentTarget.src =
                      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&auto=format&fit=crop&q=80';
                  }}
                />
                <div className="compare-slot-info">
                  <span className="compare-slot-name" title={getProductName(product, lang)}>
                    {getProductName(product, lang)}
                  </span>
                  <span className="compare-slot-price">{formatPrice(product.price)}</span>
                </div>
                <button
                  type="button"
                  className="compare-slot-remove"
                  onClick={() => onRemoveItem(product.id)}
                  title={copy.removeTitle(getProductName(product, lang))}
                  aria-label={copy.removeLabel(getProductName(product, lang))}
                >
                  <X size={13} />
                </button>
              </div>
            ))}

            {/* Empty placeholders */}
            {Array.from({ length: emptySlotsCount }).map((_, idx) => (
              <div key={`empty-${idx}`} className="compare-slot empty compare-slot--mobile-compact">
                <span className="empty-plus">+</span>
                <span className="empty-text">{copy.emptySlot(comparedProducts.length + idx + 1)}</span>
              </div>
            ))}
          </div>

          {/* Action Buttons */}
          <div className="compare-bar-actions compare-bar-actions--mobile-wrap">
            <button
              type="button"
              className={`btn compare-submit-btn ${canCompare ? 'btn-primary' : 'disabled'}`}
              onClick={() => {
                if (canCompare) {
                  onOpenCompare();
                }
              }}
              disabled={!canCompare}
              title={canCompare ? copy.openTitle : copy.selectTitle}
            >
              <ArrowLeftRight size={16} />
              <span className="compare-submit-label">
                {copy.compare} ({comparedProducts.length}/{MAX_COMPARE_ITEMS})
              </span>
            </button>

            <button
              type="button"
              className="compare-clear-btn"
              onClick={onClearAll}
              title={copy.clearTitle}
            >
              <Trash2 size={14} />
              <span className="compare-clear-label">{copy.clear}</span>
            </button>
          </div>
        </div>
      </div>
    </aside>
  );
}

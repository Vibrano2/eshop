import React, { useState, useMemo, useEffect } from 'react';
import ProductCard from './ProductCard';
import {
  SlidersHorizontal,
  ArrowUpDown,
  X,
  RotateCcw,
  Package,
  ChevronLeft,
  ChevronRight,
  Search,
  Check
} from 'lucide-react';
import { MAIN_CATEGORIES, getCategoryById, getCategoryName, getSubcategoryName } from '../data/categories';
import { TRANSLATIONS } from '../data/translations';
import { updatePageSEO, injectBreadcrumbJsonLd, clearBreadcrumbJsonLd } from '../services/seo';
import { isEligibleProduct, compareProductsByNewest } from '../utils/productCatalog';

const PRODUCTS_PER_PAGE = 24;

export default function CataloguePage({
  products = [],
  initialCategory = 'all',
  initialSubcategory = null,
  initialSearch = '',
  initialSort = 'featured',
  onOpenDetails,
  onAddToCart,
  wishlist = [],
  onToggleWishlist,
  onNavigateHome,
  onSelectCategory,
  compareList = [],
  onToggleCompare,
  lang = 'de'
}) {
  const [selectedCategory, setSelectedCategory] = useState(initialCategory);
  const [selectedSubcategory, setSelectedSubcategory] = useState(initialSubcategory);
  const [searchQuery, setSearchQuery] = useState(initialSearch);
  const [selectedBrand, setSelectedBrand] = useState('all');
  const [sortBy, setSortBy] = useState(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlSort = urlParams.get('sort');
      if (urlSort && ['featured', 'price_asc', 'price_desc', 'newest'].includes(urlSort)) {
        return urlSort;
      }
    } catch {}
    return initialSort || 'featured';
  });
  const [priceFilter, setPriceFilter] = useState('all'); // all, under25, 25to50, 50to100, over100, custom
  const [minPrice, setMinPrice] = useState('');
  const [maxPrice, setMaxPrice] = useState('');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tc = t.catalogue || {};

  // Extract distinct available brands from products
  const availableBrands = useMemo(() => {
    const brandsSet = new Set();
    products.forEach((p) => {
      if (p.brand && typeof p.brand === 'string' && p.brand.trim()) {
        brandsSet.add(p.brand.trim());
      }
    });
    return Array.from(brandsSet).sort();
  }, [products]);

  // Sync props from outside
  useEffect(() => {
    setSelectedCategory(initialCategory);
    setCurrentPage(1);
  }, [initialCategory]);

  useEffect(() => {
    setSelectedSubcategory(initialSubcategory);
    setCurrentPage(1);
  }, [initialSubcategory]);

  useEffect(() => {
    setSearchQuery(initialSearch);
    setCurrentPage(1);
  }, [initialSearch]);

  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const urlSort = urlParams.get('sort');
      if (urlSort && ['featured', 'price_asc', 'price_desc', 'newest'].includes(urlSort)) {
        setSortBy(urlSort);
        return;
      }
    } catch {}
    if (initialSort) {
      setSortBy(initialSort);
    }
  }, [initialSort]);

  // Scroll to top when page or category changes
  useEffect(() => {
    try {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    } catch {
      window.scrollTo(0, 0);
    }
  }, [currentPage, selectedCategory, selectedSubcategory]);

  const currentCategoryData = useMemo(() => {
    return getCategoryById(selectedCategory);
  }, [selectedCategory]);

  // SEO & Breadcrumbs
  useEffect(() => {
    const catObj = getCategoryById(selectedCategory);
    const catName = catObj ? getCategoryName(catObj, lang) : (tc.allProducts || 'Katalog');
    const subName = selectedSubcategory ? ` • ${selectedSubcategory}` : '';
    const title = `${catName}${subName} — eshopstore.shop`;
    const desc = catObj?.description?.[lang] || catObj?.description?.de || catObj?.description?.fr || `Katalog ${catName}. Hochwertige Alltagsprodukte mit schnellem Versand direkt aus der EU.`;
    const canonicalUrl = catObj ? `https://eshopstore.shop/${catObj.slug}` : 'https://eshopstore.shop/shop';

    updatePageSEO({
      title,
      description: desc,
      url: canonicalUrl,
      type: 'website'
    });

    const homeLabel = t.nav?.home || (lang === 'fr' ? 'Accueil' : (lang === 'en' ? 'Home' : 'Startseite'));
    const shopLabel = t.nav?.shop || (lang === 'fr' ? 'Catalogue' : (lang === 'en' ? 'Catalog' : 'Shop'));

    injectBreadcrumbJsonLd([
      { name: homeLabel, url: '/' },
      ...(catObj
        ? [
            { name: shopLabel, url: '/shop' },
            { name: catName, url: `/${catObj.slug}` },
            ...(selectedSubcategory
              ? [{ name: selectedSubcategory, url: `/${catObj.slug}?sub=${encodeURIComponent(selectedSubcategory)}` }]
              : [])
          ]
        : [{ name: shopLabel, url: '/shop' }])
    ]);

    return () => {
      clearBreadcrumbJsonLd();
    };
  }, [selectedCategory, selectedSubcategory, lang, t, tc]);

  const resetAllFilters = () => {
    setSelectedCategory('all');
    setSelectedSubcategory(null);
    setSelectedBrand('all');
    setSearchQuery('');
    setSortBy('featured');
    setPriceFilter('all');
    setMinPrice('');
    setMaxPrice('');
    setInStockOnly(false);
    setCurrentPage(1);
  };

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (selectedCategory !== 'all') count++;
    if (selectedSubcategory) count++;
    if (selectedBrand !== 'all') count++;
    if (priceFilter !== 'all' && priceFilter !== 'custom') count++;
    if (minPrice !== '' || maxPrice !== '') count++;
    if (inStockOnly) count++;
    if (searchQuery.trim()) count++;
    return count;
  }, [selectedCategory, selectedSubcategory, selectedBrand, priceFilter, minPrice, maxPrice, inStockOnly, searchQuery]);

  // Main filter & sort logic
  const filteredProducts = useMemo(() => {
    return products
      .filter((product) => {
        // Eligibility check
        if (!isEligibleProduct(product)) {
          return false;
        }

        // Category filter
        if (selectedCategory !== 'all') {
          const catObj = getCategoryById(selectedCategory);
          const allowedSlugs = catObj ? [catObj.id, ...(catObj.aliases || [])] : [selectedCategory];
          if (!allowedSlugs.includes(product.category)) {
            return false;
          }
        }

        // Subcategory filter
        if (selectedSubcategory && product.subcategory !== selectedSubcategory) {
          return false;
        }

        // Brand filter
        if (selectedBrand !== 'all') {
          if (!product.brand || product.brand.toLowerCase() !== selectedBrand.toLowerCase()) {
            return false;
          }
        }

        // In-stock filter
        if (inStockOnly && (!product.stock || product.stock <= 0)) {
          return false;
        }

        // Preset Price Filter
        if (priceFilter === 'under25' && product.price >= 25) return false;
        if (priceFilter === '25to50' && (product.price < 25 || product.price > 50)) return false;
        if (priceFilter === '50to100' && (product.price < 50 || product.price > 100)) return false;
        if (priceFilter === 'over100' && product.price <= 100) return false;

        // Custom Price Range
        if (minPrice !== '' && !isNaN(Number(minPrice)) && product.price < Number(minPrice)) return false;
        if (maxPrice !== '' && !isNaN(Number(maxPrice)) && product.price > Number(maxPrice)) return false;

        // Search Query
        if (searchQuery.trim()) {
          const q = searchQuery.toLowerCase().trim();
          const matchesName = product.name?.toLowerCase().includes(q);
          const matchesDesc = (product.shortDescription || '').toLowerCase().includes(q);
          const matchesCat = (product.categoryLabel || product.category || '').toLowerCase().includes(q);
          const matchesSubcat = (product.subcategory || '').toLowerCase().includes(q);
          const matchesBrand = (product.brand || '').toLowerCase().includes(q);
          const matchesKeywords = product.keywords && product.keywords.some((k) => k.toLowerCase().includes(q));

          if (!matchesName && !matchesDesc && !matchesCat && !matchesSubcat && !matchesBrand && !matchesKeywords) {
            return false;
          }
        }

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'price_asc') return a.price - b.price;
        if (sortBy === 'price_desc') return b.price - a.price;
        if (sortBy === 'newest') return compareProductsByNewest(a, b, products.indexOf(a), products.indexOf(b));

        // Default 'featured'
        const aFeatured = a.isFeatured ? 1 : (a.isCurated ? 0.5 : 0);
        const bFeatured = b.isFeatured ? 1 : (b.isCurated ? 0.5 : 0);
        if (aFeatured !== bFeatured) return bFeatured - aFeatured;
        return (a.curatedOrder || 999) - (b.curatedOrder || 999);
      });
  }, [
    products,
    selectedCategory,
    selectedSubcategory,
    selectedBrand,
    inStockOnly,
    priceFilter,
    minPrice,
    maxPrice,
    searchQuery,
    sortBy
  ]);

  // Reset to page 1 whenever filter parameters change
  useEffect(() => {
    setCurrentPage(1);
  }, [selectedCategory, selectedSubcategory, selectedBrand, inStockOnly, priceFilter, minPrice, maxPrice, searchQuery, sortBy]);

  // Pagination calculation (24 products per page)
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PRODUCTS_PER_PAGE));
  const validCurrentPage = Math.min(Math.max(1, currentPage), totalPages);

  const paginatedProducts = useMemo(() => {
    const startIndex = (validCurrentPage - 1) * PRODUCTS_PER_PAGE;
    return filteredProducts.slice(startIndex, startIndex + PRODUCTS_PER_PAGE);
  }, [filteredProducts, validCurrentPage]);

  const startIndexDisplay = filteredProducts.length === 0 ? 0 : (validCurrentPage - 1) * PRODUCTS_PER_PAGE + 1;
  const endIndexDisplay = Math.min(validCurrentPage * PRODUCTS_PER_PAGE, filteredProducts.length);

  // Render Filter Sidebar / Drawer Content
  const renderFiltersContent = () => (
    <div className="catalogue-filters-inner">
      <div className="filter-header-desktop">
        <h3 className="filter-panel-title">{tc.filter || 'Filter'}</h3>
        {activeFilterCount > 0 && (
          <button onClick={resetAllFilters} className="filter-reset-link">
            <RotateCcw size={13} />
            <span>{tc.clearFilters || 'Zurücksetzen'} ({activeFilterCount})</span>
          </button>
        )}
      </div>

      {/* 1. Category Filter */}
      <div className="filter-group">
        <h4 className="filter-group-title">{tc.category || 'Kategorie'}</h4>
        <div className="filter-category-list">
          <button
            className={`filter-category-item ${selectedCategory === 'all' ? 'selected' : ''}`}
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSubcategory(null);
            }}
          >
            <span>{tc.allCategories || 'Alle Kategorien'}</span>
            <span className="filter-category-count">{products.length}</span>
          </button>

          {MAIN_CATEGORIES.map((cat) => {
            const count = products.filter((p) => {
              const allowed = [cat.id, ...(cat.aliases || [])];
              return allowed.includes(p.category);
            }).length;
            const isSelected = selectedCategory === cat.id;

            return (
              <button
                key={cat.id}
                className={`filter-category-item ${isSelected ? 'selected' : ''}`}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setSelectedSubcategory(null);
                }}
              >
                <span>{getCategoryName(cat, lang)}</span>
                <span className="filter-category-count">{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Subcategory Filter (Contextual if a category is selected) */}
      {currentCategoryData && currentCategoryData.subcategories && currentCategoryData.subcategories.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-title">{tc.subcategory || 'Unterkategorie'}</h4>
          <div className="filter-category-list subcategories-filter-list">
            <button
              className={`filter-category-item ${!selectedSubcategory ? 'selected' : ''}`}
              onClick={() => setSelectedSubcategory(null)}
            >
              <span>{tc.allSubcategories || 'Alle Unterkategorien'}</span>
            </button>
            {currentCategoryData.subcategories.map((sub) => {
              const count = products.filter(
                (p) => {
                  const allowed = [currentCategoryData.id, ...(currentCategoryData.aliases || [])];
                  return allowed.includes(p.category) && p.subcategory === sub.id;
                }
              ).length;
              const isSelected = selectedSubcategory === sub.id;

              return (
                <button
                  key={sub.id}
                  className={`filter-category-item subcat-btn ${isSelected ? 'selected' : ''}`}
                  onClick={() => setSelectedSubcategory(sub.id)}
                >
                  <span>{getSubcategoryName(sub, lang)}</span>
                  <span className="filter-category-count">{count}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. Price Filter */}
      <div className="filter-group">
        <h4 className="filter-group-title">{tc.price || 'Preisspanne'}</h4>
        <div className="filter-options-list">
          {[
            { id: 'all', label: tc.allPrices || 'Alle Preise' },
            { id: 'under25', label: '< 25 €' },
            { id: '25to50', label: '25 € - 50 €' },
            { id: '50to100', label: '50 € - 100 €' },
            { id: 'over100', label: '> 100 €' }
          ].map((opt) => (
            <label key={opt.id} className="filter-radio-label">
              <input
                type="radio"
                name="pricePreset"
                checked={priceFilter === opt.id && minPrice === '' && maxPrice === ''}
                onChange={() => {
                  setPriceFilter(opt.id);
                  setMinPrice('');
                  setMaxPrice('');
                }}
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        {/* Custom Min / Max Price Inputs */}
        <div className="custom-price-inputs" style={{ marginTop: '0.65rem', display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <input
            type="number"
            min="0"
            placeholder={tc.minPrice || 'Min €'}
            value={minPrice}
            onChange={(e) => {
              setMinPrice(e.target.value);
              setPriceFilter('custom');
            }}
            className="filter-price-input"
            style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: '1px solid #334155', background: '#1e293b', color: '#fff', fontSize: '0.85rem' }}
          />
          <span style={{ color: '#64748b' }}>-</span>
          <input
            type="number"
            min="0"
            placeholder={tc.maxPrice || 'Max €'}
            value={maxPrice}
            onChange={(e) => {
              setMaxPrice(e.target.value);
              setPriceFilter('custom');
            }}
            className="filter-price-input"
            style={{ width: '100%', padding: '0.4rem 0.5rem', borderRadius: '6px', border: '1px solid #334155', background: '#1e293b', color: '#fff', fontSize: '0.85rem' }}
          />
        </div>
      </div>

      {/* 4. Brand Filter */}
      {availableBrands.length > 0 && (
        <div className="filter-group">
          <h4 className="filter-group-title">{tc.brand || 'Marke'}</h4>
          <div className="filter-category-list" style={{ maxHeight: '180px', overflowY: 'auto' }}>
            <button
              className={`filter-category-item ${selectedBrand === 'all' ? 'selected' : ''}`}
              onClick={() => setSelectedBrand('all')}
            >
              <span>{tc.allBrands || 'Alle Marken'}</span>
            </button>
            {availableBrands.map((b) => (
              <button
                key={b}
                className={`filter-category-item ${selectedBrand.toLowerCase() === b.toLowerCase() ? 'selected' : ''}`}
                onClick={() => setSelectedBrand(b)}
              >
                <span>{b}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* 5. In-Stock Filter */}
      <div className="filter-group">
        <h4 className="filter-group-title">{tc.availability || 'Verfügbarkeit'}</h4>
        <label className="filter-checkbox-label" style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.85rem', color: '#cbd5e1' }}>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
          />
          <span>{tc.inStockOnly || 'Nur sofort lieferbar'}</span>
        </label>
      </div>
    </div>
  );

  return (
    <div className="catalogue-page">
      <div className="container">
        {/* Top Header Bar */}
        <div className="catalogue-top-bar">
          <div className="catalogue-top-title-wrap">
            <h1 className="catalogue-heading">
              {currentCategoryData ? getCategoryName(currentCategoryData, lang) : (tc.allProducts || 'Alle Produkte')}
            </h1>
            {selectedSubcategory && (
              <span className="catalogue-subheading-tag">
                {selectedSubcategory}
              </span>
            )}
          </div>

          <div className="catalogue-controls-row">
            {/* Search within catalogue */}
            <div className="catalogue-inline-search">
              <Search size={15} color="#94a3b8" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.nav?.searchPlaceholder || 'Im Katalog suchen...'}
                className="catalogue-search-input"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="catalogue-clear-search-btn"
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Sorting Select */}
            <div className="catalogue-sort-wrap">
              <ArrowUpDown size={15} color="#64748b" />
              <label htmlFor="catalogue-sort" className="sr-only">
                {tc.sortBy || 'Sortieren nach'}
              </label>
              <select
                id="catalogue-sort"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                className="catalogue-sort-select"
              >
                <option value="featured">{tc.sortFeatured || 'Empfohlen'}</option>
                <option value="price_asc">{tc.sortPriceAsc || 'Preis: aufsteigend'}</option>
                <option value="price_desc">{tc.sortPriceDesc || 'Preis: absteigend'}</option>
                <option value="newest">{tc.sortNewest || 'Neueste zuerst'}</option>
              </select>
            </div>

            {/* Mobile Filter Button */}
            <button
              className="catalogue-mobile-filter-btn"
              onClick={() => setIsMobileFilterOpen(true)}
              aria-label={tc.filter || 'Filter öffnen'}
            >
              <SlidersHorizontal size={16} />
              <span>{tc.filter || 'Filter'}</span>
              {activeFilterCount > 0 && (
                <span className="filter-badge-count">{activeFilterCount}</span>
              )}
            </button>
          </div>
        </div>

        {/* Quick Collection Pills for 7 Main Categories */}
        <div className="catalogue-collection-pills-bar" role="tablist" aria-label="Hauptkategorien">
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            className={`collection-pill-btn ${selectedCategory === 'all' ? 'active' : ''}`}
            onClick={() => {
              setSelectedCategory('all');
              setSelectedSubcategory(null);
              onSelectCategory?.('all');
            }}
          >
            {tc.allCategories || 'Alle'}
          </button>

          {MAIN_CATEGORIES.map((cat) => {
            const isPillActive =
              selectedCategory === cat.id ||
              (cat.aliases && cat.aliases.includes(selectedCategory));

            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={isPillActive}
                className={`collection-pill-btn ${isPillActive ? 'active' : ''}`}
                onClick={() => {
                  setSelectedCategory(cat.id);
                  setSelectedSubcategory(null);
                  onSelectCategory?.(cat.id);
                }}
              >
                {getCategoryName(cat, lang)}
              </button>
            );
          })}
        </div>

        {/* Layout: Sidebar Filters + Main Product Grid */}
        <div className="catalogue-layout">
          {/* Desktop Sidebar */}
          <aside className="catalogue-sidebar">
            {renderFiltersContent()}
          </aside>

          {/* Products Column */}
          <main className="catalogue-main">
            {/* Results Count & Active Filter Chips */}
            <div className="catalogue-results-header">
              <span className="results-count">
                {tc.showing || 'Zeige'} <strong>{startIndexDisplay} - {endIndexDisplay}</strong> {tc.of || 'von'} <strong>{filteredProducts.length}</strong> {tc.products || 'Produkten'}
              </span>
              {activeFilterCount > 0 && (
                <button onClick={resetAllFilters} className="clear-filters-btn">
                  {tc.clearFilters || 'Filter zurücksetzen'}
                </button>
              )}
            </div>

            {/* Active Chips */}
            {activeFilterCount > 0 && (
              <div className="catalogue-active-chips-bar">
                <span className="active-chips-label">{tc.filter || 'Filter'}:</span>
                <div className="active-chips-list">
                  {selectedCategory !== 'all' && (
                    <span className="filter-chip">
                      <strong>{currentCategoryData ? getCategoryName(currentCategoryData, lang) : selectedCategory}</strong>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedCategory('all');
                          setSelectedSubcategory(null);
                        }}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {selectedSubcategory && (
                    <span className="filter-chip">
                      <strong>{selectedSubcategory}</strong>
                      <button
                        type="button"
                        onClick={() => setSelectedSubcategory(null)}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {selectedBrand !== 'all' && (
                    <span className="filter-chip">
                      {tc.brand || 'Marke'}: <strong>{selectedBrand}</strong>
                      <button
                        type="button"
                        onClick={() => setSelectedBrand('all')}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {inStockOnly && (
                    <span className="filter-chip">
                      <strong>{tc.inStockOnly || 'Sofort lieferbar'}</strong>
                      <button
                        type="button"
                        onClick={() => setInStockOnly(false)}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  {searchQuery.trim() && (
                    <span className="filter-chip chip-highlight">
                      «{searchQuery}»
                      <button
                        type="button"
                        onClick={() => setSearchQuery('')}
                      >
                        ✕
                      </button>
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="clear-all-chips-btn"
                  >
                    {tc.clearFilters || 'Alle löschen'}
                  </button>
                </div>
              </div>
            )}

            {/* Product Grid (Responsive layout) */}
            {paginatedProducts.length > 0 ? (
              <>
                <div className="catalogue-products-grid">
                  {paginatedProducts.map((product) => (
                    <ProductCard
                      key={product.id}
                      product={product}
                      onOpenDetails={onOpenDetails}
                      onAddToCart={onAddToCart}
                      isWishlisted={Array.isArray(wishlist) && wishlist.includes(product.id)}
                      onToggleWishlist={onToggleWishlist}
                      isCompared={Array.isArray(compareList) && compareList.includes(product.id)}
                      onToggleCompare={onToggleCompare}
                      lang={lang}
                    />
                  ))}
                </div>

                {/* Pagination Controls (24 items per page) */}
                {totalPages > 1 && (
                  <nav className="catalogue-pagination-bar" aria-label="Katalog-Pagination">
                    <button
                      type="button"
                      className="pagination-btn pagination-prev"
                      disabled={validCurrentPage <= 1}
                      onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                      aria-label={tc.previous || 'Vorherige Seite'}
                    >
                      <ChevronLeft size={16} />
                      <span>{tc.previous || 'Zurück'}</span>
                    </button>

                    <div className="pagination-page-numbers">
                      {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => {
                        // Display sliding window of page numbers
                        if (
                          pageNum === 1 ||
                          pageNum === totalPages ||
                          (pageNum >= validCurrentPage - 2 && pageNum <= validCurrentPage + 2)
                        ) {
                          return (
                            <button
                              key={pageNum}
                              type="button"
                              className={`pagination-num-btn ${pageNum === validCurrentPage ? 'active' : ''}`}
                              onClick={() => setCurrentPage(pageNum)}
                              aria-current={pageNum === validCurrentPage ? 'page' : undefined}
                            >
                              {pageNum}
                            </button>
                          );
                        } else if (
                          (pageNum === validCurrentPage - 3 && pageNum > 1) ||
                          (pageNum === validCurrentPage + 3 && pageNum < totalPages)
                        ) {
                          return (
                            <span key={`ellipsis-${pageNum}`} className="pagination-ellipsis">
                              ...
                            </span>
                          );
                        }
                        return null;
                      })}
                    </div>

                    <button
                      type="button"
                      className="pagination-btn pagination-next"
                      disabled={validCurrentPage >= totalPages}
                      onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                      aria-label={tc.next || 'Nächste Seite'}
                    >
                      <span>{tc.next || 'Weiter'}</span>
                      <ChevronRight size={16} />
                    </button>
                  </nav>
                )}
              </>
            ) : (
              <div className="catalogue-empty-state">
                <Package size={52} className="empty-state-icon" />
                <h3>{tc.noProducts || 'Keine Produkte gefunden'}</h3>
                <p>{tc.noProductsDesc || 'Passen Sie Ihre Filterkriterien an, um weitere Artikel zu sehen.'}</p>
                <button onClick={resetAllFilters} className="btn btn-primary">
                  {tc.clearFilters || 'Filter zurücksetzen'}
                </button>
              </div>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Filter Drawer */}
      {isMobileFilterOpen && (
        <div
          className="mobile-filter-drawer-overlay"
          onClick={() => setIsMobileFilterOpen(false)}
        >
          <div className="mobile-filter-drawer" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-filter-header">
              <h3>{tc.filter || 'Filter'}</h3>
              <button
                className="close-drawer-btn"
                onClick={() => setIsMobileFilterOpen(false)}
                aria-label={tc.closeFilter || 'Schließen'}
              >
                <X size={20} />
              </button>
            </div>

            <div className="mobile-filter-body">{renderFiltersContent()}</div>

            <div className="mobile-filter-footer">
              <button
                className="btn btn-primary"
                style={{ width: '100%' }}
                onClick={() => setIsMobileFilterOpen(false)}
              >
                {filteredProducts.length} {tc.products || 'Produkte'} {tc.showing ? `(${tc.showing})` : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

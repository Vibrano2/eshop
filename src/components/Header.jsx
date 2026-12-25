import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Search,
  ShoppingBag,
  Heart,
  Menu,
  X,
  ShieldCheck,
  Package,
  ChevronDown,
  ChevronRight,
  Sparkles,
  Globe,
  Gift,
  User,
  UserCheck,
  LogOut,
  LayoutDashboard,
  Star,
  TrendingUp,
  Sun,
  Moon
} from 'lucide-react';
import { PRODUCTS as RAW_PRODUCTS } from '../data/products';
import { sanitizeStaticProduct } from '../services/api';

import { MAIN_CATEGORIES, getCategoryById, getCategoryName, getSubcategoryName } from '../data/categories';
import { TRANSLATIONS } from '../data/translations';
import { formatPrice } from '../utils/formatPrice';
import { getProductName, getProductShortDescription } from '../utils/localizeProduct';

const PRODUCTS = RAW_PRODUCTS.map(sanitizeStaticProduct);

export default function Header({
  cartCount,
  cartTotal,
  onOpenCart,
  wishlistCount,
  onOpenWishlist,
  searchQuery,
  setSearchQuery,
  onSelectCategory,
  onOpenTracking,
  onNavigateHome,
  onOpenReassurance,
  onOpenShop,
  activeView,
  selectedCategory,
  lang = 'de',
  setLang,
  onOpenAbout,
  onOpenLoyalty,
  loyaltyPoints = 0,
  currentUser = null,
  onOpenAuth,
  onLogout,
  onOpenAdmin,
  onOpenAccount,
  onOpenProduct,
  isDarkMode = false,
  onToggleDarkMode,
  onOpenSearch,
  onMobileMenuChange
}) {
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMobileSearchOpen, setIsMobileSearchOpen] = useState(false);
  const [isLangMenuOpen, setIsLangMenuOpen] = useState(false);
  const [isUserMenuOpen, setIsUserMenuOpen] = useState(false);
  const [expandedMobileCats, setExpandedMobileCats] = useState({});
  const [activeMegaMenu, setActiveMegaMenu] = useState(null);
  const searchContainerRef = useRef(null);
  const megaMenuTimeoutRef = useRef(null);
  const langMenuRef = useRef(null);
  const userMenuRef = useRef(null);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const currentLangObj = TRANSLATIONS[lang] || TRANSLATIONS.de;

  const menuLabel = lang === 'fr' ? 'Menu principal' : lang === 'de' ? 'Hauptmenü' : lang === 'es' ? 'Menú principal' : 'Main menu';
  const mainNavLabel = lang === 'fr' ? 'Navigation principale' : lang === 'de' ? 'Hauptnavigation' : lang === 'es' ? 'Navegación principal' : 'Main navigation';
  const closeLabel = lang === 'fr' ? 'Fermer' : lang === 'de' ? 'Schließen' : lang === 'es' ? 'Cerrar' : 'Close';
  const searchLabel = lang === 'fr' ? 'Rechercher' : lang === 'de' ? 'Suchen' : lang === 'es' ? 'Buscar' : 'Search';
  const shortSearchPlaceholder = lang === 'fr' ? 'Rechercher…' : lang === 'de' ? 'Suchen…' : lang === 'es' ? 'Buscar…' : 'Search…';
  const subcategoriesLabel = (catName) => (lang === 'fr'
    ? `Sous-catégories de ${catName}`
    : lang === 'de'
      ? `Unterkategorien für ${catName}`
      : lang === 'es'
        ? `Subcategorías de ${catName}`
        : `Subcategories for ${catName}`);

  // Let the parent suppress floating UI (chat) while the drawer is open.
  useEffect(() => {
    onMobileMenuChange?.(isMobileMenuOpen);
  }, [isMobileMenuOpen, onMobileMenuChange]);

  // Search filter across localized name, category, subcategory, keywords, shortDescription
  const suggestions = React.useMemo(() => {
    if (!searchQuery.trim() || searchQuery.length < 2) return [];
    const q = searchQuery.toLowerCase().trim();
    return PRODUCTS.filter((p) => {
      const locName = getProductName(p, lang).toLowerCase();
      const baseName = (p.name || '').toLowerCase();
      const catMatch = (p.categoryLabel || p.category || '').toLowerCase().includes(q);
      const subcatMatch = (p.subcategory || '').toLowerCase().includes(q);
      const descMatch = getProductShortDescription(p, lang).toLowerCase().includes(q);
      const keywordsMatch = p.keywords && p.keywords.some((k) => k.toLowerCase().includes(q));
      return locName.includes(q) || baseName.includes(q) || catMatch || subcatMatch || descMatch || keywordsMatch;
    }).slice(0, 6);
  }, [searchQuery, lang]);

  // Close suggestions & lang dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e) {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target)) {
        setShowSuggestions(false);
      }
      if (langMenuRef.current && !langMenuRef.current.contains(e.target)) {
        setIsLangMenuOpen(false);
      }
      if (userMenuRef.current && !userMenuRef.current.contains(e.target)) {
        setIsUserMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    setShowSuggestions(false);
    if (onOpenShop) {
      onOpenShop('all');
    }
  };

  const handleSelectSuggestion = (product) => {
    setShowSuggestions(false);
    if (onOpenProduct) {
      onOpenProduct(product);
    } else {
      setSearchQuery(product.name);
      if (onOpenShop) {
        onOpenShop(product.category);
      }
    }
  };

  const handleMouseEnterNav = (catId) => {
    if (megaMenuTimeoutRef.current) clearTimeout(megaMenuTimeoutRef.current);
    const cat = MAIN_CATEGORIES.find((c) => c.id === catId);
    if (cat && (cat.megaMenuGroups || cat.subcategories)) {
      setActiveMegaMenu(catId);
    } else {
      setActiveMegaMenu(null);
    }
  };

  const handleMouseLeaveNav = () => {
    megaMenuTimeoutRef.current = setTimeout(() => {
      setActiveMegaMenu(null);
    }, 150);
  };

  const toggleMobileCategory = (catId) => {
    setExpandedMobileCats((prev) => ({
      ...prev,
      [catId]: !prev[catId]
    }));
  };

  const modeCategory = MAIN_CATEGORIES.find((c) => c.id === 'mode');

  // Localized popular search trends
  const SEARCH_TRENDS = lang === 'fr'
    ? ['Air Fryer', 'Poils animaux', 'Rangement valise', 'Support voiture', 'Chargeur magnétique', 'Brosse visage']
    : lang === 'es'
      ? ['Freidora de aire', 'Pelo mascota', 'Cubos maleta', 'Soporte coche', 'Batería magnética', 'Rodillo facial']
      : lang === 'en'
        ? ['Air Fryer', 'Pet Hair', 'Packing Cubes', 'Car Organizer', 'Power Bank', 'Facial Roller']
        : ['Heißluftfritteuse', 'Tierhaare', 'Koffer Packwürfel', 'Auto-Organizer', 'Powerbank', 'Gesichtsroller'];

  const popularPicks = useMemo(() => {
    return PRODUCTS.filter((p) => p.isBestSeller).slice(0, 3);
  }, []);

  return (
    <header className="site-header-modern">
      {/* Primary Header Row */}
      <div className="container">
        <div className="header-primary-row">
          {/* Mobile Menu Button */}
          <button
            className="mobile-menu-trigger"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={menuLabel}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>

          {/* Brand Logo */}
          <button
            onClick={onNavigateHome}
            className="brand-logo-modern"
            title={lang === 'fr' ? "Retour à l'accueil" : lang === 'de' ? 'Zur Startseite' : lang === 'es' ? 'Volver al inicio' : 'Back to home'}
          >
            <img
              src="/logo.svg"
              alt="EshopStore Logo"
              className="brand-logo-img"
            />
            <span className="brand-text">
              Eshop<span className="brand-suffix">Store</span>
            </span>
          </button>

          {/* Desktop Search Bar with Live Suggestions */}
          <div className="header-search-wrap" ref={searchContainerRef}>
            <form onSubmit={handleSearchSubmit} className="search-form-modern">
              <Search size={18} className="search-icon-modern" />
              <input
                type="text"
                className="search-input-modern"
                placeholder={t.nav?.searchPlaceholder || 'Search practical gadgets...'}
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setShowSuggestions(true);
                }}
                onFocus={() => setShowSuggestions(true)}
                aria-label={t.nav?.searchPlaceholder || 'Search products'}
              />
              {searchQuery && (
                <button
                  type="button"
                  className="search-clear-btn"
                  onClick={() => {
                    setSearchQuery('');
                    setShowSuggestions(false);
                  }}
                  aria-label={lang === 'fr' ? 'Effacer la recherche' : lang === 'de' ? 'Suche löschen' : lang === 'es' ? 'Borrar búsqueda' : 'Clear search'}
                >
                  ✕
                </button>
              )}
            </form>

            {/* Live Autocomplete Dropdown */}
            {showSuggestions && (
              <div className="search-suggestions-dropdown">
                {/* Zero-state: Trends & Popular Picks */}
                {(!searchQuery || searchQuery.trim().length < 2) && (
                  <div className="search-suggestions-zero-state">
                    <div className="suggestions-section-header">
                      <TrendingUp size={14} className="trend-header-icon" />
                      <span>{t.nav?.searchTrends || 'Recherches tendances'}</span>
                    </div>
                    <div className="search-trends-chips">
                      {SEARCH_TRENDS.map((trend) => (
                        <button
                          key={trend}
                          type="button"
                          className="search-trend-chip"
                          onClick={() => {
                            setSearchQuery(trend);
                            setShowSuggestions(false);
                            if (onOpenShop) onOpenShop('all');
                          }}
                        >
                          <Search size={12} />
                          <span>{trend}</span>
                        </button>
                      ))}
                    </div>

                    <div className="suggestions-section-header" style={{ marginTop: '0.75rem' }}>
                      <Sparkles size={14} color="#f59e0b" />
                      <span>{t.nav?.popularPicks || 'Coups de cœur du moment'}</span>
                    </div>
                    <div className="search-popular-picks">
                      {popularPicks.map((pick) => {
                        const pickName = getProductName(pick, lang);
                        const pickCat = getCategoryName(getCategoryById(pick.category), lang);
                        return (
                          <div
                            key={pick.id}
                            className="suggestion-item suggestion-item-rich"
                            onClick={() => handleSelectSuggestion(pick)}
                          >
                            <img
                              src={pick.image}
                              alt={pickName}
                              className="suggestion-thumb"
                              onError={(e) => {
                                e.currentTarget.src =
                                  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&auto=format&fit=crop&q=80';
                              }}
                            />
                            <div className="suggestion-details">
                              <span className="suggestion-title">{pickName}</span>
                              <div className="suggestion-meta-row">
                                <span className="suggestion-category">{pickCat}</span>
                                {pick.reviewCount > 0 && pick.rating > 0 && (
                                  <span className="suggestion-rating">
                                    <Star size={11} fill="#f59e0b" color="#f59e0b" />
                                    <span>{pick.rating}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <span className="suggestion-price">{formatPrice(pick.price)}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Query with Results */}
                {searchQuery && searchQuery.trim().length >= 2 && suggestions.length > 0 && (
                  <>
                    <div className="suggestions-header">
                      <span>{t.nav?.popularPicks || 'Suggested Products'}</span>
                      <span className="suggestions-count-badge">{suggestions.length}</span>
                    </div>
                    <div className="suggestions-list">
                      {suggestions.map((item) => {
                        const itemName = getProductName(item, lang);
                        const itemCat = getCategoryName(getCategoryById(item.category), lang);
                        return (
                          <div
                            key={item.id}
                            className="suggestion-item suggestion-item-rich"
                            onClick={() => handleSelectSuggestion(item)}
                          >
                            <img
                              src={item.image}
                              alt={itemName}
                              className="suggestion-thumb"
                              onError={(e) => {
                                e.currentTarget.src =
                                  'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=100&auto=format&fit=crop&q=80';
                              }}
                            />
                            <div className="suggestion-details">
                              <span className="suggestion-title">{itemName}</span>
                              <div className="suggestion-meta-row">
                                <span className="suggestion-category">{itemCat}</span>
                                <span className="suggestion-stock-tag">{t.nav?.inStockEU || '✓ In stock'}</span>
                                {item.reviewCount > 0 && item.rating > 0 && (
                                  <span className="suggestion-rating">
                                    <Star size={11} fill="#f59e0b" color="#f59e0b" />
                                    <span>{item.rating}</span>
                                  </span>
                                )}
                              </div>
                            </div>
                            <div className="suggestion-price-col">
                              <span className="suggestion-price">{formatPrice(item.price)}</span>
                              {item.compareAtPrice && item.compareAtPrice > item.price && (
                                <span className="suggestion-old-price">{formatPrice(item.compareAtPrice)}</span>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                    <button
                      className="suggestion-see-all"
                      onClick={handleSearchSubmit}
                    >
                      {t.nav?.seeAllResults || 'Voir tous les résultats pour'} « {searchQuery} » ➔
                    </button>
                  </>
                )}

                {/* Query with No Results */}
                {searchQuery && searchQuery.trim().length >= 2 && suggestions.length === 0 && (
                  <div className="suggestions-no-results">
                    <p className="no-results-text">{t.nav?.noResults || 'Aucun produit direct pour'} « <strong>{searchQuery}</strong> »</p>
                    <div className="suggestions-section-header" style={{ marginTop: '0.5rem' }}>
                      <TrendingUp size={13} />
                      <span>{lang === 'fr' ? 'Essayez plutôt :' : lang === 'de' ? 'Versuchen Sie:' : lang === 'es' ? 'Prueba con:' : 'Try instead:'}</span>
                    </div>
                    <div className="search-trends-chips">
                      {SEARCH_TRENDS.slice(0, 4).map((trend) => (
                        <button
                          key={trend}
                          type="button"
                          className="search-trend-chip"
                          onClick={() => {
                            setSearchQuery(trend);
                            setShowSuggestions(false);
                            if (onOpenShop) onOpenShop('all');
                          }}
                        >
                          {trend}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Header Action Items (clean: Language, Account, Wishlist, Cart) */}
          <div className="header-actions-group">
            {/* Mobile search: visible without opening the menu. Uses the
                parent handler when provided, else expands a search row. */}
            <button
              type="button"
              className="header-mobile-search-btn"
              onClick={() => {
                if (onOpenSearch) onOpenSearch();
                else setIsMobileSearchOpen((prev) => !prev);
              }}
              title={searchLabel}
              aria-label={searchLabel}
              aria-expanded={onOpenSearch ? undefined : isMobileSearchOpen}
            >
              <Search size={20} />
            </button>

            {/* Mobile account for guests (logged-in users already have a
                mobile avatar button below). */}
            {!currentUser && (
              <button
                type="button"
                className="header-mobile-account-btn"
                onClick={() => onOpenAuth && onOpenAuth('login')}
                title={t.nav?.login || 'Sign In'}
                aria-label={t.nav?.login || 'Sign In'}
              >
                <User size={20} />
              </button>
            )}
            {/* Language Selector Dropdown */}
            <div className="header-lang-wrapper header-lang-wrapper--mobile-visible" ref={langMenuRef}>
              <button
                className="action-pill-lang"
                onClick={() => setIsLangMenuOpen((prev) => !prev)}
                title={t.nav?.language || 'Language'}
                aria-label={t.nav?.language || 'Language'}
                aria-expanded={isLangMenuOpen}
              >
                <Globe size={15} />
                <span className="pill-flag">{currentLangObj.flag}</span>
                <span className="pill-lang-code">{currentLangObj.code.toUpperCase()}</span>
                <ChevronDown size={12} className={`lang-chevron ${isLangMenuOpen ? 'open' : ''}`} />
              </button>
              {isLangMenuOpen && (
                <div className="header-lang-dropdown">
                  {Object.values(TRANSLATIONS).map((l) => (
                    <button
                      key={l.code}
                      className={`lang-option-btn ${lang === l.code ? 'active' : ''}`}
                      onClick={() => {
                        setLang?.(l.code);
                        setIsLangMenuOpen(false);
                      }}
                    >
                      <span className="lang-flag">{l.flag}</span>
                      <span className="lang-name">{l.label}</span>
                      {lang === l.code && <span className="lang-check">✓</span>}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* User Account / Login Action */}
            {currentUser ? (
              <div className="header-user-wrapper" ref={userMenuRef}>
                <button
                  className="action-pill-user header-desktop-control"
                  onClick={() => setIsUserMenuOpen((prev) => !prev)}
                  title={`${t.nav?.account || 'Account'} (${currentUser.firstName || ''})`}
                  aria-expanded={isUserMenuOpen}
                >
                  <div className="user-avatar-badge">
                    {currentUser.firstName ? currentUser.firstName.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <span className="user-name-text">{currentUser.firstName}</span>
                  <ChevronDown size={12} className={`lang-chevron ${isUserMenuOpen ? 'open' : ''}`} />
                </button>

                <button
                  className="header-user-mobile-btn"
                  onClick={() => (onOpenAccount ? onOpenAccount() : setIsMobileMenuOpen(true))}
                  title={t.nav?.account || 'Account'}
                  aria-label={t.nav?.account || 'Account'}
                >
                  <div className="user-avatar-badge mobile-avatar">
                    {currentUser.firstName ? currentUser.firstName.charAt(0).toUpperCase() : 'U'}
                  </div>
                </button>

                {isUserMenuOpen && (
                  <div className="header-user-dropdown">
                    <div className="user-dropdown-header">
                      <div className="user-dropdown-name">{currentUser.firstName} {currentUser.lastName}</div>
                      <div className="user-dropdown-email">{currentUser.email}</div>
                    </div>
                    <div className="user-dropdown-divider" />
                    <button
                      className="user-dropdown-item font-medium"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        if (onOpenAccount) onOpenAccount();
                      }}
                    >
                      <User size={16} color="#2563eb" />
                      <span>{t.nav?.account || 'Account'}</span>
                    </button>
                    <button
                      className="user-dropdown-item"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        if (onOpenAccount) onOpenAccount('orders');
                        else if (onOpenTracking) onOpenTracking();
                      }}
                    >
                      <Package size={16} />
                      <span>{t.nav?.orders || 'Orders'}</span>
                    </button>
                    <button
                      className="user-dropdown-item"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        if (onOpenLoyalty) onOpenLoyalty();
                      }}
                    >
                      <Gift size={16} color="#ec4899" />
                      <span>{t.nav?.loyalty || 'Loyalty'} ({currentUser.loyaltyPoints ?? 0})</span>
                    </button>
                    {currentUser.role === 'admin' && (
                      <button
                        className="user-dropdown-item admin-link"
                        onClick={() => {
                          setIsUserMenuOpen(false);
                          if (onOpenAdmin) onOpenAdmin();
                        }}
                      >
                        <LayoutDashboard size={16} color="#7c3aed" />
                        <span className="admin-text-highlight">Admin</span>
                      </button>
                    )}
                    <div className="user-dropdown-divider" />
                    <button
                      className="user-dropdown-item logout"
                      onClick={() => {
                        setIsUserMenuOpen(false);
                        if (onLogout) onLogout();
                      }}
                    >
                      <LogOut size={16} />
                      <span>{t.nav?.logout || 'Log Out'}</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <button
                className="header-icon-action header-desktop-control"
                onClick={() => onOpenAuth && onOpenAuth('login')}
                title={t.nav?.login || 'Sign In'}
                aria-label={t.nav?.login || 'Sign In'}
              >
                <User size={20} />
                <span className="action-text">{t.nav?.login || 'Sign In'}</span>
              </button>
            )}

            {/* Wishlist */}
            <button
              className="header-icon-action header-desktop-control"
              onClick={() => (onOpenWishlist ? onOpenWishlist() : onOpenShop?.('all'))}
              title={`${t.nav?.wishlist || 'Wishlist'} (${wishlistCount})`}
              aria-label={`${t.nav?.wishlist || 'Wishlist'} (${wishlistCount})`}
            >
              <Heart size={20} />
              {wishlistCount > 0 && (
                <span className="header-badge-count">{wishlistCount}</span>
              )}
            </button>

            {/* Cart Button - Mobile & Desktop */}
            <button
              className="header-cart-action"
              onClick={onOpenCart}
              title={t.nav?.cart || 'Cart'}
              aria-label={`${t.nav?.cart || 'Cart'} (${cartCount}), ${formatPrice(cartTotal)}`}
            >
              <div className="cart-icon-wrapper">
                <ShoppingBag size={18} />
                <span className="cart-badge-count">{cartCount}</span>
              </div>
              <div className="cart-total-info">
                <span className="cart-label">{t.nav?.cart || 'Cart'}</span>
                <span className="cart-amount">
                  {cartTotal > 0 ? formatPrice(cartTotal) : formatPrice(0)}
                </span>
              </div>
            </button>
          </div>
        </div>
      </div>

      {/* Expanded mobile search row (only when no onOpenSearch handler) */}
      {isMobileSearchOpen && !onOpenSearch && (
        <div className="container header-mobile-search-row">
          <form
            className="search-form-modern header-mobile-search-form"
            onSubmit={(e) => {
              handleSearchSubmit(e);
              setIsMobileSearchOpen(false);
            }}
          >
            <Search size={18} className="search-icon-modern" aria-hidden="true" />
            <input
              type="search"
              className="search-input-modern header-mobile-search-input"
              placeholder={shortSearchPlaceholder}
              value={searchQuery}
              autoFocus
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label={searchLabel}
            />
            {searchQuery && (
              <button
                type="button"
                className="search-clear-btn"
                onClick={() => setSearchQuery('')}
                aria-label={lang === 'fr' ? 'Effacer la recherche' : lang === 'de' ? 'Suche löschen' : lang === 'es' ? 'Borrar búsqueda' : 'Clear search'}
              >
                ✕
              </button>
            )}
          </form>
        </div>
      )}

      {/* Secondary Navigation Bar (Desktop) with 7 Main Categories & Dropdown Menus */}
      <nav
        className="header-secondary-nav"
        aria-label={mainNavLabel}
      >
        <div className="container">
          <ul className="secondary-nav-list">
            <li>
              <button
                className={`secondary-nav-link ${activeView === 'home' ? 'active' : ''}`}
                onClick={onNavigateHome}
              >
                {t.nav?.home || (lang === 'fr' ? 'Accueil' : lang === 'de' ? 'Startseite' : lang === 'es' ? 'Inicio' : 'Home')}
              </button>
            </li>

            <li>
              <button
                className={`secondary-nav-link ${activeView === 'shop' && (!selectedCategory || selectedCategory === 'all') ? 'active' : ''}`}
                onClick={() => onOpenShop('all')}
              >
                {t.nav?.shop || 'Shop'}
              </button>
            </li>

            {MAIN_CATEGORIES.map((cat) => {
              const catName = getCategoryName(cat, lang);
              const isActive = activeView === 'shop' && (selectedCategory === cat.id || (cat.aliases && cat.aliases.includes(selectedCategory)));
              const isOpen = activeMegaMenu === cat.id;

              return (
                <li
                  key={cat.id}
                  className="nav-category-dropdown-container"
                  onMouseEnter={() => setActiveMegaMenu(cat.id)}
                  onMouseLeave={() => setActiveMegaMenu(null)}
                >
                  <button
                    className={`secondary-nav-link ${isActive ? 'active' : ''}`}
                    onClick={() => {
                      setActiveMegaMenu(null);
                      onOpenShop(cat.id);
                    }}
                  >
                    <span>{catName}</span>
                    <ChevronDown size={12} className={`category-chevron ${isOpen ? 'open' : ''}`} />
                  </button>

                  {/* Clear Subcategory Dropdown Menu */}
                  {isOpen && cat.subcategories && cat.subcategories.length > 0 && (
                    <div className="category-subnav-dropdown">
                      <div className="category-dropdown-header">
                        <span className="dropdown-title">{catName}</span>
                        <button
                          className="dropdown-all-btn"
                          onClick={() => {
                            setActiveMegaMenu(null);
                            onOpenShop(cat.id);
                          }}
                        >
                          {t.sections?.viewAll || (lang === 'fr' ? 'Tout afficher' : lang === 'de' ? 'Alle anzeigen' : lang === 'es' ? 'Ver todo' : 'View all')} →
                        </button>
                      </div>
                      <div className="category-dropdown-grid">
                        {cat.subcategories.map((sub) => {
                          const subName = getSubcategoryName(sub, lang);
                          return (
                            <button
                              key={sub.id}
                              className="category-dropdown-item"
                              onClick={() => {
                                setActiveMegaMenu(null);
                                onOpenShop(cat.id, sub.id);
                              }}
                            >
                              <ChevronRight size={13} className="subcat-arrow" />
                              <span>{subName}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </li>
              );
            })}

            {/* About / Contact */}
            <li>
              <button
                className="secondary-nav-link"
                onClick={onOpenAbout}
              >
                {t.nav?.about || (lang === 'fr' ? 'À propos' : lang === 'de' ? 'Über uns' : lang === 'es' ? 'Nosotros' : 'About')}
              </button>
            </li>
          </ul>
        </div>
      </nav>

      {/* Mobile Menu Drawer with Expandable Categories */}
      {isMobileMenuOpen && (
        <div className="mobile-nav-drawer" onClick={() => setIsMobileMenuOpen(false)}>
          <div className="mobile-nav-panel" onClick={(e) => e.stopPropagation()}>
            <div className="mobile-nav-header">
              <span className="mobile-nav-title">{t.nav?.menu || 'Menu'}</span>
              <button
                type="button"
                className="close-drawer-btn mobile-drawer-close-btn"
                onClick={() => setIsMobileMenuOpen(false)}
                aria-label={t.nav?.close || closeLabel}
              >
                <X size={20} />
              </button>
            </div>

            <div className="mobile-nav-body">
              {/* Mobile Search */}
              <div className="mobile-search-section">
                <form
                  onSubmit={(e) => {
                    handleSearchSubmit(e);
                    setIsMobileMenuOpen(false);
                  }}
                >
                  <div className="search-input-wrapper">
                    <Search size={16} className="search-icon" />
                    <input
                      type="search"
                      className="search-input mobile-drawer-search-input"
                      placeholder={shortSearchPlaceholder}
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      aria-label={searchLabel}
                    />
                  </div>
                </form>
              </div>

              {/* Customer Section */}
              <div className="mobile-nav-section-title">{t.nav?.account || 'Account'}</div>
              <div className="mobile-user-section">
                {currentUser ? (
                  <div className="mobile-user-card">
                    <div className="mobile-user-header">
                      <div className="user-avatar-badge large">
                        {currentUser.firstName ? currentUser.firstName.charAt(0).toUpperCase() : 'U'}
                      </div>
                      <div className="mobile-user-info">
                        <div className="mobile-user-name">{currentUser.firstName} {currentUser.lastName}</div>
                        <div className="mobile-user-email">{currentUser.email}</div>
                      </div>
                    </div>
                    <div className="mobile-user-actions">
                      <button
                        className="mobile-user-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onOpenAccount) onOpenAccount();
                        }}
                      >
                        <User size={15} color="#2563eb" />
                        <span>{t.nav?.account || 'Account'}</span>
                      </button>
                      <button
                        className="mobile-user-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onOpenWishlist) onOpenWishlist();
                        }}
                      >
                        <Heart size={15} color="#ef4444" />
                        <span>{t.nav?.wishlist || 'Wishlist'} ({wishlistCount})</span>
                      </button>
                      <button
                        className="mobile-user-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onOpenTracking) onOpenTracking();
                        }}
                      >
                        <Package size={15} />
                        <span>{t.nav?.tracking || 'Track Order'}</span>
                      </button>
                      {currentUser.role === 'admin' && (
                        <button
                          className="mobile-user-btn admin"
                          onClick={() => {
                            setIsMobileMenuOpen(false);
                            if (onOpenAdmin) onOpenAdmin();
                          }}
                        >
                          <LayoutDashboard size={15} color="#7c3aed" />
                          <span>Admin</span>
                        </button>
                      )}
                      <button
                        className="mobile-user-btn logout"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onLogout) onLogout();
                        }}
                      >
                        <LogOut size={15} />
                        <span>{t.nav?.logout || 'Log Out'}</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <div className="mobile-guest-card">
                    <button
                      className="mobile-auth-btn"
                      onClick={() => {
                        setIsMobileMenuOpen(false);
                        if (onOpenAuth) onOpenAuth('login');
                      }}
                    >
                      <User size={18} />
                      <span>{t.nav?.login || 'Sign In'}</span>
                    </button>
                    <div className="mobile-user-actions mobile-user-actions--spaced">
                      <button
                        className="mobile-user-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onOpenWishlist) onOpenWishlist();
                        }}
                      >
                        <Heart size={15} color="#ef4444" />
                        <span>{t.nav?.wishlist || 'Wishlist'} ({wishlistCount})</span>
                      </button>
                      <button
                        className="mobile-user-btn"
                        onClick={() => {
                          setIsMobileMenuOpen(false);
                          if (onOpenTracking) onOpenTracking();
                        }}
                      >
                        <Package size={15} />
                        <span>{t.nav?.tracking || 'Track Order'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Category Navigation with Expandable Subcategories */}
              <div className="mobile-nav-section-title">{t.nav?.allCategories || (lang === 'fr' ? 'Catégories' : lang === 'de' ? 'Kategorien' : lang === 'es' ? 'Categorías' : 'Categories')}</div>
              <ul className="mobile-nav-links">
                <li>
                  <button
                    onClick={() => {
                      onNavigateHome();
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    {t.nav?.home || (lang === 'fr' ? 'Accueil' : lang === 'de' ? 'Startseite' : lang === 'es' ? 'Inicio' : 'Home')}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => {
                      onOpenShop('all');
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    {t.nav?.shop || (lang === 'fr' ? 'Tous les produits' : lang === 'de' ? 'Alle Produkte' : lang === 'es' ? 'Todos los productos' : 'All products')}
                  </button>
                </li>
              </ul>

              {/* Expandable Categories Accordion */}
              <div className="mobile-category-accordion">
                {MAIN_CATEGORIES.map((cat) => {
                  const catName = getCategoryName(cat, lang);
                  const isExpanded = !!expandedMobileCats[cat.id];

                  return (
                    <div key={cat.id} className="mobile-accordion-item">
                      <div className="mobile-accordion-header">
                        <button
                          className="mobile-accordion-title"
                          onClick={() => {
                            onOpenShop(cat.id);
                            setIsMobileMenuOpen(false);
                          }}
                        >
                          {catName}
                        </button>
                        {cat.subcategories && cat.subcategories.length > 0 && (
                          <button
                            type="button"
                            className="mobile-accordion-toggle"
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedMobileCats((prev) => ({
                                ...prev,
                                [cat.id]: !prev[cat.id]
                              }));
                            }}
                            aria-label={subcategoriesLabel(catName)}
                            aria-expanded={isExpanded}
                          >
                            <ChevronDown
                              size={16}
                              className={`accordion-chevron ${isExpanded ? 'rotated' : ''}`}
                            />
                          </button>
                        )}
                      </div>

                      {isExpanded && cat.subcategories && (
                        <div className="mobile-accordion-body">
                          {cat.subcategories.map((sub) => {
                            const subName = getSubcategoryName(sub, lang);
                            return (
                              <button
                                key={sub.id}
                                className="mobile-accordion-sub-item"
                                onClick={() => {
                                  onOpenShop(cat.id, sub.id);
                                  setIsMobileMenuOpen(false);
                                }}
                              >
                                <ChevronRight size={13} className="sub-icon" />
                                <span>{subName}</span>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="mobile-nav-about-wrap">
                <ul className="mobile-nav-links">
                  <li>
                    <button
                      onClick={() => {
                        onOpenAbout?.();
                        setIsMobileMenuOpen(false);
                      }}
                    >
                      {t.nav?.about || (lang === 'fr' ? 'À propos' : lang === 'de' ? 'Über uns' : lang === 'es' ? 'Nosotros' : 'About')}
                    </button>
                  </li>
                </ul>
              </div>

              {/* Mobile Language Switcher */}
              <div className="mobile-nav-section-title">{t.nav?.language || 'Language'}</div>
              <div className="mobile-lang-row">
                {Object.values(TRANSLATIONS).map((l) => (
                  <button
                    key={l.code}
                    className={`mobile-lang-pill ${lang === l.code ? 'active' : ''}`}
                    onClick={() => {
                      setLang?.(l.code);
                    }}
                  >
                    <span>{l.flag}</span>
                    <span>{l.code.toUpperCase()}</span>
                  </button>
                ))}
              </div>

              {/* Assistance & Guarantees */}
              <div className="mobile-nav-section-title">{t.nav?.guarantees || 'Shipping & Returns'}</div>
              <ul className="mobile-nav-links">
                <li>
                  <button
                    onClick={() => {
                      onOpenTracking();
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    <Package size={16} style={{ marginRight: 8 }} />
                    {t.nav?.tracking || 'Track Order'}
                  </button>
                </li>
                <li>
                  <button
                    onClick={() => {
                      onOpenReassurance();
                      setIsMobileMenuOpen(false);
                    }}
                  >
                    <ShieldCheck size={16} style={{ marginRight: 8, color: '#10b981' }} />
                    {t.nav?.guarantees || 'EU Consumer Guarantees'}
                  </button>
                </li>
              </ul>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}

import React, { useState, useEffect, useMemo, useRef, useCallback, lazy, Suspense } from 'react';
import AnnouncementBar from './components/AnnouncementBar';
import Header from './components/Header';
import HeroBanner from './components/HeroBanner';
import NewYearPromo from './components/NewYearPromo';
import TrustBar from './components/TrustBar';
import CategoryCard from './components/CategoryCard';
import SectionHeader from './components/SectionHeader';
import ProductCard from './components/ProductCard';
import HowOrderingWorks from './components/HowOrderingWorks';
import NewsletterSection from './components/NewsletterSection';
import Footer from './components/Footer';

// Safe lazy loader that automatically refreshes once when a chunk update/404 occurs
function lazyWithRetry(componentImport) {
  return lazy(async () => {
    try {
      return await componentImport();
    } catch (error) {
      try {
        const retryKey = 'eshop_chunk_retry_timestamp';
        const lastRetry = Number(sessionStorage.getItem(retryKey) || 0);
        const now = Date.now();
        if (now - lastRetry > 10000) {
          sessionStorage.setItem(retryKey, String(now));
          window.location.reload();
          return { default: () => null };
        }
      } catch {}
      throw error;
    }
  });
}

// Dedicated Views & Modals (CataloguePage is eager for fast, fail-safe navigation)
import CataloguePage from './components/CataloguePage';
const AdminDashboard = lazyWithRetry(() => import('./components/AdminDashboard'));
const AccountPage = lazyWithRetry(() => import('./components/AccountPage'));
const OrderTracking = lazyWithRetry(() => import('./components/OrderTracking'));
const LegalPagesModal = lazyWithRetry(() => import('./components/LegalPagesModal'));
const ReassuranceModal = lazyWithRetry(() => import('./components/ReassuranceModal'));
const AboutModal = lazyWithRetry(() => import('./components/AboutModal'));
const LoyaltyModal = lazyWithRetry(() => import('./components/LoyaltyModal'));
const ProductCompareModal = lazyWithRetry(() => import('./components/ProductCompareModal'));
const AbandonedCartModal = lazyWithRetry(() => import('./components/AbandonedCartModal'));
const CheckoutModal = lazyWithRetry(() => import('./components/CheckoutModal'));
const AuthModal = lazyWithRetry(() => import('./components/AuthModal'));

// Eager Modals & Core Widgets
import ProductDetailModal from './components/ProductDetailModal';
import CartDrawer from './components/CartDrawer';
import WishlistModal from './components/WishlistModal';
import DealOfTheWeek from './components/DealOfTheWeek';
import ChatWidget from './components/ChatWidget';
import CompareFloatingBar from './components/CompareFloatingBar';
import CookieBanner from './components/CookieBanner';

// Services & API
import { apiGetMe, apiLogout, apiVerifyCheckoutSession, apiValidatePromo, apiClaimLoyaltyReward, apiFetchLoyaltyMe, apiResendVerification, sanitizeStaticProduct, apiFetchSavedList, apiSaveSavedList } from './services/api';
import { injectBreadcrumbJsonLd, clearBreadcrumbJsonLd } from './services/seo';
import {
  trackPageView,
  trackViewItem,
  trackAddToCart,
  trackRemoveFromCart,
  trackBeginCheckout,
  trackPurchase
} from './services/analytics';

// Data
import { PRODUCTS } from './data/products';
import { MAIN_CATEGORIES, getCategoryById, getCategoryName } from './data/categories';
import { TRANSLATIONS } from './data/translations';
import { INITIAL_LOYALTY_STATE } from './data/loyalty';
import {
  isEligibleProduct,
  getNewArrivals,
  getFeaturedProducts,
  getDealOfTheWeek,
  getRecentlyViewed
} from './utils/productCatalog';

// Static catalogue has no trustworthy rating/review/stock data: strip those
// fields for display (real aggregates come from the products API).
const CATALOG_PRODUCTS = PRODUCTS.map(sanitizeStaticProduct);

const VALID_CATEGORY_SLUGS = [
  'pet-care',
  'car-travel',
  'home-kitchen',
  'beauty-personal-care',
  'sports-fitness',
  'smart-accessories',
  'organizers-storage',
  // Legacy / alias category routes
  'electronics-accessories',
  'computers-gaming',
  'travel-automotive',
  'sports-outdoor',
  'fashion-accessories',
  'tech',
  'technologie',
  'maison',
  'cuisine',
  'beaute',
  'voyage-auto',
  'voyage',
  'auto',
  'mode',
  'animaux',
  'sport',
  'securite',
  'accessoires',
  'rangement'
];

const isAdminPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'admin' || clean === 'admin/dashboard' || clean === 'dashboard/admin';
};

const isProductsPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'products' || clean === 'shop' || clean === 'catalogue' || clean === 'catalog';
};

const isCheckoutPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'checkout' || clean === 'payment' || clean === 'paiement' || clean === 'kasse' || clean === 'checkout/payment' || clean === 'order-success' || clean === 'checkout/success';
};

const isCartPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'cart' || clean === 'panier' || clean === 'warenkorb';
};

const isTrackingPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'tracking' || clean === 'order-tracking' || clean === 'suivi' || clean === 'sendungsverfolgung';
};

const LEGAL_PATH_MAP = {
  'cgv': 'cgv',
  'terms': 'cgv',
  'conditions': 'cgv',
  'agb': 'cgv',
  'mentions': 'mentions',
  'mentions-legales': 'mentions',
  'legal': 'mentions',
  'impressum': 'mentions',
  'contact': 'mentions',
  'aide': 'mentions',
  'hilfe': 'mentions',
  'confidentialite': 'rgpd',
  'privacy': 'rgpd',
  'rgpd': 'rgpd',
  'datenschutz': 'rgpd',
  'retours': 'retractation',
  'returns': 'retractation',
  'retractation': 'retractation',
  'widerruf': 'retractation',
  'shipping': 'shipping',
  'livraison': 'shipping',
  'versand': 'shipping',
  'faq': 'faq'
};

const isWishlistPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'wishlist' || clean === 'favoris' || clean === 'wunschliste';
};

const isLegalPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return Boolean(LEGAL_PATH_MAP[clean]);
};

const isAboutPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  return clean === 'about' || clean === 'a-propos' || clean === 'ueber-uns' || clean === 'histoire';
};

const findProductFromPath = (pathname) => {
  const clean = (pathname || '').replace(/^\/+|\/+$/g, '').toLowerCase();
  let slug = clean;
  if (clean.startsWith('products/') && clean !== 'products') {
    slug = clean.slice('products/'.length);
  } else if (clean.startsWith('product/')) {
    slug = clean.slice('product/'.length);
  }
  return CATALOG_PRODUCTS.find((p) => (p.slug && p.slug.toLowerCase() === slug) || (p.id && p.id.toLowerCase() === slug)) || null;
};

// Safe cart migration & hydration helper against authoritative PRODUCTS catalog
const hydrateAndMigrateCart = (rawList) => {
  if (!Array.isArray(rawList) || rawList.length === 0) return [];
  const idMap = new Map(CATALOG_PRODUCTS.map((p) => [p.id, p]));
  const slugMap = new Map(CATALOG_PRODUCTS.filter((p) => p.slug).map((p) => [p.slug, p]));
  const skuMap = new Map(CATALOG_PRODUCTS.filter((p) => p.sku).map((p) => [p.sku, p]));

  const migrated = [];
  for (const item of rawList) {
    if (!item) continue;
    const lookupKey = String(item.id || item.key || '').trim();
    const canonicalProd = idMap.get(lookupKey) || slugMap.get(lookupKey) || skuMap.get(lookupKey);

    if (canonicalProd) {
      const qty = Math.max(1, Math.min(99, parseInt(item.quantity, 10) || 1));
      // Static catalogue stock is not live data; server validates at checkout.
      const clampedQty = qty;

      const itemKey = item.selectedSize || item.selectedColor
        ? `${canonicalProd.id}-${item.selectedSize || ''}-${item.selectedColor || ''}`
        : canonicalProd.id;

      migrated.push({
        key: itemKey,
        id: canonicalProd.id, // Authoritative canonical identifier
        sku: canonicalProd.sku,
        slug: canonicalProd.slug,
        name: canonicalProd.name,
        price: canonicalProd.price,
        image: canonicalProd.image || item.image || '',
        selectedSize: item.selectedSize || null,
        selectedColor: item.selectedColor || null,
        quantity: clampedQty
      });
    }
  }
  return migrated;
};

const SUPPORTED_LANGS = ['de', 'en', 'fr', 'es'];

export default function App() {
  // Navigation / View state initialized from URL pathname if present
  const [activeView, setActiveView] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (!path || path === 'home') {
      return 'home';
    }
    if (isAdminPath(path)) {
      // Server session (/api/auth/me) decides admin access after restore.
      return 'home';
    }
    if (path === 'account' || path === 'mon-compte') {
      return 'account';
    }
    if (VALID_CATEGORY_SLUGS.includes(path) || isProductsPath(path)) {
      return 'shop';
    }
    if (isCheckoutPath(path) || isCartPath(path) || isTrackingPath(path) || isLegalPath(path) || isAboutPath(path) || isWishlistPath(path) || findProductFromPath(path)) {
      return 'home';
    }
    return '404';
  });

  const [selectedCategory, setSelectedCategory] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (VALID_CATEGORY_SLUGS.includes(path)) {
      return path;
    }
    return 'all';
  });

  const [selectedSubcategory, setSelectedSubcategory] = useState(null);
  const [searchQuery, setSearchQuery] = useState(() => {
    try { return new URLSearchParams(window.location.search).get('q') || ''; } catch { return ''; }
  });
  const [catalogueInitialSort, setCatalogueInitialSort] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const s = params.get('sort');
      if (s && ['featured', 'newest', 'price_asc', 'price_desc'].includes(s)) {
        return s;
      }
    } catch {}
    return 'featured';
  });

  // Multi-Language State: respect explicit manual choice or auto-detect from browser
  const [currentLang, setCurrentLang] = useState(() => {
    try {
      const urlLang = new URLSearchParams(window.location.search).get('lang')?.toLowerCase().split(/[-_]/)[0];
      if (urlLang && SUPPORTED_LANGS.includes(urlLang)) {
        return urlLang;
      }
      const isManual = localStorage.getItem('eshop_lang_manual') === '1';
      const saved = localStorage.getItem('eshop_lang');
      if (isManual && saved && SUPPORTED_LANGS.includes(saved)) {
        return saved;
      }
    } catch {}
    return 'fr';
  });

  const handleSelectLang = (nextLang) => {
    if (!SUPPORTED_LANGS.includes(nextLang)) return;
    setCurrentLang(nextLang);
    try {
      localStorage.setItem('eshop_lang', nextLang);
      localStorage.setItem('eshop_lang_manual', '1');
    } catch {}
  };

  useEffect(() => {
    try {
      document.documentElement.lang = currentLang;
    } catch {}
  }, [currentLang]);


  // Recently Viewed Products Tracking (persisted across sessions)
  const [recentlyViewedIds, setRecentlyViewedIds] = useState(() => {
    try {
      const saved = localStorage.getItem('eshop_recently_viewed');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const handleTrackRecentlyViewed = (productId) => {
    if (!productId) return;
    setRecentlyViewedIds((prev) => {
      const filtered = prev.filter((id) => id !== productId);
      const updated = [productId, ...filtered].slice(0, 10);
      try {
        localStorage.setItem('eshop_recently_viewed', JSON.stringify(updated));
      } catch {}
      return updated;
    });
  };

  // Global Theme: Dark / Light Mode with localStorage & system preference
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const savedTheme = localStorage.getItem('eshop_theme');
    if (savedTheme) {
      return savedTheme === 'dark';
    }
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  });

  useEffect(() => {
    const theme = isDarkMode ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', theme);
    document.body.classList.toggle('dark-theme', isDarkMode);
    localStorage.setItem('eshop_theme', theme);
  }, [isDarkMode]);

  const handleToggleDarkMode = () => {
    setIsDarkMode((prev) => !prev);
  };

  // Authenticated User State persisted across page refresh
  // Session authority is the server cookie only; the cached profile in
  // localStorage never resurrects a session on its own.
  const [currentUser, setCurrentUser] = useState(null);
  const [verifyResendMsg, setVerifyResendMsg] = useState('');

  // Cart state persisted in localStorage with safe catalog migration
  const [cartItems, setCartItems] = useState(() => {
    try {
      const saved = localStorage.getItem('eshop_cart');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      const migrated = hydrateAndMigrateCart(parsed);
      if (JSON.stringify(migrated) !== saved) {
        localStorage.setItem('eshop_cart', JSON.stringify(migrated));
      }
      return migrated;
    } catch {
      return [];
    }
  });

  // Wishlist state persisted in localStorage
  const [wishlist, setWishlist] = useState(() => {
    try {
      const saved = localStorage.getItem('eshop_wishlist');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Direct Product Selection Modal
  const [selectedProduct, setSelectedProduct] = useState(() => {
    return findProductFromPath(window.location.pathname);
  });

  // Modals & Drawers States initialized with URL routing support
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return isCheckoutPath(path);
  });
  const [checkoutInitialStep, setCheckoutInitialStep] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return (path === 'payment' || path === 'paiement' || path === 'checkout/payment') ? 2 : 1;
  });
  const [isCartOpen, setIsCartOpen] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return isCartPath(path);
  });
  const [isTrackingOpen, setIsTrackingOpen] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return isTrackingPath(path);
  });
  const [trackingOrderNumber, setTrackingOrderNumber] = useState(null);
  const [isLegalOpen, setIsLegalOpen] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return isLegalPath(path);
  });
  const [legalTab, setLegalTab] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return LEGAL_PATH_MAP[path] || 'cgv';
  });
  const [isAboutOpen, setIsAboutOpen] = useState(() => {
    const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    return isAboutPath(path);
  });
  const [isReassuranceOpen, setIsReassuranceOpen] = useState(false);
  const [isWishlistOpen, setIsWishlistOpen] = useState(() => isWishlistPath(window.location.pathname));
  const [isLoyaltyOpen, setIsLoyaltyOpen] = useState(false);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(() => {
    try { return new URLSearchParams(window.location.search).has('reset'); } catch { return false; }
  });
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState('login');
  const [accountInitialTab, setAccountInitialTab] = useState('orders');

  // Ref to track underlying page URL before opening modal overlays
  const previousUrlRef = useRef(
    isCheckoutPath(window.location.pathname) ||
    isCartPath(window.location.pathname) ||
    isTrackingPath(window.location.pathname) ||
    isLegalPath(window.location.pathname) ||
    isAboutPath(window.location.pathname) ||
    findProductFromPath(window.location.pathname)
      ? '/'
      : window.location.pathname + window.location.search
  );

  // Keep localStorage synchronized whenever currentUser changes
  useEffect(() => {
    try {
      if (currentUser) {
        localStorage.setItem('eshop_user', JSON.stringify(currentUser));
      } else {
        localStorage.removeItem('eshop_user');
      }
    } catch (err) {
      console.warn('Failed to sync user storage:', err);
    }
  }, [currentUser]);

  // Synchronize browser history / URL with view state & enforce route protection
  useEffect(() => {
    const handlePopState = () => {
      const path = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();

      // 1. Checkout & Payment Overlay Routing
      if (isCheckoutPath(path)) {
        const isPay = path === 'payment' || path === 'paiement' || path === 'checkout/payment';
        setCheckoutInitialStep(isPay ? 2 : 1);
        setIsCheckoutOpen(true);
        setIsCartOpen(false);
        setIsTrackingOpen(false);
        setIsLegalOpen(false);
        setIsAboutOpen(false);
        return;
      } else {
        setIsCheckoutOpen(false);
      }

      // 2. Cart Drawer Overlay Routing
      if (isCartPath(path)) {
        setIsCartOpen(true);
        setIsTrackingOpen(false);
        setIsLegalOpen(false);
        setIsAboutOpen(false);
        return;
      } else {
        setIsCartOpen(false);
      }

      // 3. Tracking Modal Routing
      if (isTrackingPath(path)) {
        setIsTrackingOpen(true);
        setIsLegalOpen(false);
        setIsAboutOpen(false);
        return;
      } else {
        setIsTrackingOpen(false);
      }

      // 4. Legal / FAQ Modal Routing
      if (isLegalPath(path)) {
        setLegalTab(LEGAL_PATH_MAP[path] || 'cgv');
        setIsLegalOpen(true);
        setIsAboutOpen(false);
        return;
      } else {
        setIsLegalOpen(false);
      }

      // 5. About Modal Routing
      if (isAboutPath(path)) {
        setIsAboutOpen(true);
        return;
      } else {
        setIsAboutOpen(false);
      }

      // 6. Direct Product Modal Routing
      const matchedProd = findProductFromPath(path);
      if (matchedProd) {
        setSelectedProduct(matchedProd);
        return;
      } else {
        setSelectedProduct(null);
      }

      // 7. Core Views Routing
      if (isAdminPath(path)) {
        if ((currentUser?.role === 'admin' || currentUser?.role === 'support')) {
          setActiveView('admin');
        } else {
          setActiveView('home');
          if (window.location.pathname !== '/') {
            window.history.replaceState({}, '', '/');
          }
        }
      } else if (path === 'account' || path === 'mon-compte') {
        setActiveView('account');
      } else if (isProductsPath(path)) {
        setActiveView('shop');
        setSelectedCategory('all');
        setSelectedSubcategory(null);
        try {
          const params = new URLSearchParams(window.location.search);
          const s = params.get('sort');
          if (s) setCatalogueInitialSort(s);
        } catch {}
      } else if (VALID_CATEGORY_SLUGS.includes(path)) {
        setActiveView('shop');
        setSelectedCategory(path);
        setSelectedSubcategory(null);
      } else if (path === '' || path === 'home') {
        setActiveView('home');
        setSelectedCategory('all');
        setSelectedSubcategory(null);
      } else {
        setActiveView('404');
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [currentUser]);

  // Synchronize dynamic SEO metadata (Page Title, Meta Description, Canonical URL)
  useEffect(() => {
    const DOMAIN = 'https://eshopstore.shop';
    const currentPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();

    let title = 'eshopstore.shop — Gadgets Pratiques du Quotidien | Livraison Rapide UE';
    let description = 'Découvrez notre sélection de gadgets innovants et astucieux pour la maison, la voiture, les animaux et le voyage. Expédition rapide depuis l\'Union Européenne en 2 à 5 jours.';
    let canonical = `${DOMAIN}/`;

    if (isCheckoutOpen || isCheckoutPath(currentPath)) {
      const isPay = currentPath === 'payment' || currentPath === 'paiement' || currentPath === 'checkout/payment' || checkoutInitialStep === 2;
      title = isPay
        ? (currentLang === 'fr' ? 'Paiement Sécurisé avec Stripe — eshopstore.shop' : currentLang === 'en' ? 'Secure Payment with Stripe — eshopstore.shop' : 'Sichere Bezahlung mit Stripe — eshopstore.shop')
        : (currentLang === 'fr' ? 'Paiement Sécurisé — eshopstore.shop' : currentLang === 'en' ? 'Secure Checkout — eshopstore.shop' : 'Sichere Kasse — eshopstore.shop');
      description = 'Finalisez votre commande en toute sécurité avec garantie européenne 2 ans, paiement chiffré SSL 256 bits et livraison express.';
      canonical = `${DOMAIN}/${isPay ? 'payment' : 'checkout'}`;
      clearBreadcrumbJsonLd();
    } else if (isCartOpen || isCartPath(currentPath)) {
      title = currentLang === 'fr' ? 'Mon Panier — eshopstore.shop' : currentLang === 'en' ? 'Shopping Cart — eshopstore.shop' : 'Warenkorb — eshopstore.shop';
      description = 'Vérifiez les articles dans votre panier et profitez de la livraison offerte dès 40€ d\'achats.';
      canonical = `${DOMAIN}/cart`;
      clearBreadcrumbJsonLd();
    } else if (isTrackingOpen || isTrackingPath(currentPath)) {
      title = currentLang === 'fr' ? 'Suivi de Commande en Direct — eshopstore.shop' : currentLang === 'en' ? 'Live Order Tracking — eshopstore.shop' : 'Live-Sendungsverfolgung — eshopstore.shop';
      description = 'Suivez l\'expédition et la livraison de votre commande en direct.';
      canonical = `${DOMAIN}/order-tracking`;
      clearBreadcrumbJsonLd();
    } else if (selectedProduct) {
      title = `${selectedProduct.name} — eshopstore.shop`;
      description = selectedProduct.shortDescription || selectedProduct.name;
      canonical = `${DOMAIN}/products/${selectedProduct.slug || selectedProduct.id}`;
    } else if (activeView === 'home') {
      title = 'eshopstore.shop — Practical Everyday Gadgets | Tracked EU Delivery';
      description = 'Practical everyday gadgets for Pet Care, Car & Travel, Home & Kitchen, Beauty, Sports & Storage. Tracked EU delivery in 5 to 9 business days.';
      canonical = `${DOMAIN}/`;
      clearBreadcrumbJsonLd();
    } else if (activeView === 'shop') {
      if (selectedCategory && selectedCategory !== 'all') {
        const catObj = getCategoryById(selectedCategory);
        const catName = catObj ? getCategoryName(catObj, currentLang) : selectedCategory;
        title = `${catName} — Gadgets & Accessoires | eshopstore.shop`;
        description = catObj?.description?.[currentLang] || catObj?.description?.en || `Explore ${catName} essentials with tracked 5 to 9 business day EU delivery.`;
        canonical = `${DOMAIN}/${catObj?.slug || selectedCategory}`;
      } else {
        title = 'All Collections — Practical Everyday Gadgets | eshopstore.shop';
        description = 'Explore all 7 collections with tracked European delivery in 5 to 9 business days.';
        canonical = `${DOMAIN}/shop`;
      }
    } else if (activeView === 'account') {
      title = 'Mon Compte Client — eshopstore.shop';
      description = 'Gérez vos commandes, vos informations personnelles et vos points de fidélité sur eshopstore.shop.';
      canonical = `${DOMAIN}/account`;
      const homeLabel = currentLang === 'fr' ? 'Accueil' : (currentLang === 'en' ? 'Home' : 'Startseite');
      const accountLabel = currentLang === 'fr' ? 'Mon Compte' : (currentLang === 'en' ? 'Account' : 'Mein Konto');
      injectBreadcrumbJsonLd([
        { name: homeLabel, url: '/' },
        { name: accountLabel, url: '/account' }
      ]);
    } else if (activeView === 'admin') {
      title = 'Administration — eshopstore.shop';
      description = 'Tableau de bord administrateur sécurisé eshopstore.shop.';
      canonical = `${DOMAIN}/admin`;
      clearBreadcrumbJsonLd();
    } else if (activeView === '404') {
      title = 'Page Introuvable (404) — eshopstore.shop';
      description = 'La page que vous recherchez n\'existe pas ou a été déplacée. Retrouvez tous nos gadgets pratiques sur notre catalogue officiel.';
      canonical = `${DOMAIN}/`;
      clearBreadcrumbJsonLd();
    }

    // 1. Update Document Title
    document.title = title;

    // 2. Update Meta Description
    let metaDesc = document.querySelector('meta[name="description"]');
    if (!metaDesc) {
      metaDesc = document.createElement('meta');
      metaDesc.setAttribute('name', 'description');
      document.head.appendChild(metaDesc);
    }
    metaDesc.setAttribute('content', description);

    // 3. Update Canonical Tag
    let linkCanonical = document.querySelector('link[rel="canonical"]');
    if (!linkCanonical) {
      linkCanonical = document.createElement('link');
      linkCanonical.setAttribute('rel', 'canonical');
      document.head.appendChild(linkCanonical);
    }
    linkCanonical.setAttribute('href', canonical);

    // 4. Track SPA Page View in GA4
    trackPageView(window.location.pathname, title);
  }, [activeView, selectedCategory, currentLang, selectedProduct, isCheckoutOpen, isCartOpen, isTrackingOpen, checkoutInitialStep]);

  // Handle return redirect from Stripe Checkout or Payment Element
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentStatus = params.get('payment_status');
    const sessionId = params.get('session_id') || params.get('payment_intent');
    const orderNumber = params.get('order_number') || localStorage.getItem('eshop_pending_order');

    if ((paymentStatus === 'success' || params.get('redirect_status') === 'succeeded') && sessionId) {
      apiVerifyCheckoutSession(sessionId, orderNumber).then((res) => {
        if (res && res.success && res.paid) {
          // Empty cart upon successful Stripe payment
          setCartItems([]);
          localStorage.removeItem('eshop_cart');
          localStorage.removeItem('eshop_pending_order');
          
          // Open tracking modal with confirmed order
          const confirmedOrder = res.order?.order_number || orderNumber;
          if (confirmedOrder) {
            setTrackingOrderNumber(confirmedOrder);
            setIsTrackingOpen(true);
            trackPurchase({
              orderNumber: confirmedOrder,
              totalAmount: res.order?.total_amount || res.order?.totalAmount,
              currency: 'EUR',
              items: res.order?.items || []
            });
          }
        }
        window.history.replaceState({}, document.title, window.location.pathname);
      }).catch((err) => {
        console.warn('Verify session error:', err);
        window.history.replaceState({}, document.title, window.location.pathname);
      });
    } else if (paymentStatus === 'cancelled') {
      window.history.replaceState({}, document.title, window.location.pathname);
    }
  }, []);

  // Product Comparison State (Max 4 items, persisted)
  const [compareList, setCompareList] = useState(() => {
    try {
      const saved = localStorage.getItem('eshop_compare');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });
  const [isCompareModalOpen, setIsCompareModalOpen] = useState(false);
  const [compareToastMsg, setCompareToastMsg] = useState(null);

  useEffect(() => {
    try {
      localStorage.setItem('eshop_compare', JSON.stringify(compareList));
    } catch (e) {
      console.warn('Failed to save compareList', e);
    }
  }, [compareList]);

  const compareCopy = {
    fr: { product: 'Produit', removed: 'retiré du comparateur', added: 'ajouté au comparateur', limit: "Limite atteinte : vous pouvez comparer jusqu'à 4 produits simultanément.", cleared: 'Le comparateur a été vidé', cart: 'ajouté au panier !' },
    en: { product: 'Product', removed: 'removed from comparison', added: 'added to comparison', limit: 'Limit reached: you can compare up to 4 products at once.', cleared: 'Comparison cleared', cart: 'added to cart!' },
    de: { product: 'Produkt', removed: 'aus dem Vergleich entfernt', added: 'zum Vergleich hinzugefügt', limit: 'Limit erreicht: Sie können bis zu 4 Produkte gleichzeitig vergleichen.', cleared: 'Vergleich geleert', cart: 'in den Warenkorb gelegt!' },
    es: { product: 'Producto', removed: 'eliminado de la comparación', added: 'añadido a la comparación', limit: 'Límite alcanzado: puedes comparar hasta 4 productos a la vez.', cleared: 'Comparación vaciada', cart: 'añadido al carrito!' }
  }[currentLang] || {};
  const showCompareToast = (msg) => {
    setCompareToastMsg(msg);
    setTimeout(() => {
      setCompareToastMsg((current) => (current === msg ? null : current));
    }, 3200);
  };

  const handleToggleCompare = (productId) => {
    setCompareList((prev) => {
      if (prev.includes(productId)) {
        const prod = CATALOG_PRODUCTS.find((p) => p.id === productId);
        showCompareToast(`« ${prod?.name || compareCopy.product} » ${compareCopy.removed}`);
        return prev.filter((id) => id !== productId);
      }
      if (prev.length >= 4) {
        showCompareToast(compareCopy.limit);
        return prev;
      }
      const prod = CATALOG_PRODUCTS.find((p) => p.id === productId);
      showCompareToast(`« ${prod?.name || compareCopy.product} » ${compareCopy.added} (${prev.length + 1}/4)`);
      return [...prev, productId];
    });
  };

  const handleRemoveCompareItem = (productId) => {
    setCompareList((prev) => prev.filter((id) => id !== productId));
  };

  const handleClearCompare = () => {
    setCompareList([]);
    showCompareToast(compareCopy.cleared);
  };

  // Abandoned Cart Recovery (Exit-Intent)
  const [isAbandonedCartOpen, setIsAbandonedCartOpen] = useState(false);

  useEffect(() => {
    let hasTriggered = false;
    try {
      hasTriggered = sessionStorage.getItem('eshop_exit_intent_dismissed') === 'true';
    } catch {
      hasTriggered = false;
    }

    const handleMouseLeave = (e) => {
      // Trigger when cursor leaves through the top boundary of the window
      if (
        e.clientY <= 12 &&
        !hasTriggered &&
        cartItems.length > 0 &&
        !isCheckoutOpen &&
        !isAbandonedCartOpen
      ) {
        hasTriggered = true;
        try {
          sessionStorage.setItem('eshop_exit_intent_dismissed', 'true');
        } catch (err) {
          console.warn('Could not save exit intent state', err);
        }
        setIsAbandonedCartOpen(true);
      }
    };

    document.addEventListener('mouseleave', handleMouseLeave);
    return () => document.removeEventListener('mouseleave', handleMouseLeave);
  }, [cartItems.length, isCheckoutOpen, isAbandonedCartOpen]);

  const handleApplyDiscountAndCheckout = () => {
    setIsAbandonedCartOpen(false);
    setIsCheckoutOpen(true);
  };

  const handleApplyDiscountAndStay = () => {
    setIsAbandonedCartOpen(false);
  };



  // Restore session from the server cookie only (single auth authority).
  useEffect(() => {
    let isMounted = true;
    apiGetMe()
      .then((user) => {
        if (!isMounted) return;
        if (user) {
          setCurrentUser(user);
          setLoyaltyState((prev) => ({
            ...prev,
            points: user.loyaltyPoints ?? 0,
            referralCode: user.loyaltyCode || ''
          }));
          if ((user.role === 'admin' || user.role === 'support') && isAdminPath(window.location.pathname)) {
            setActiveView('admin');
          }
          apiFetchLoyaltyMe().then((account) => {
            if (!isMounted || !account) return;
            setLoyaltyState((prev) => ({
              ...prev,
              points: account.points ?? account.loyaltyPoints ?? prev.points,
              referralCode: account.referralCode || account.code || account.loyaltyCode || prev.referralCode,
              claimedCoupons: account.claimedCoupons || prev.claimedCoupons || [],
              referralsCount: account.referralsCount ?? prev.referralsCount,
              history: account.history || prev.history
            }));
          });
        } else {
          setCurrentUser(null);
          setLoyaltyState(INITIAL_LOYALTY_STATE);
        }
      })
      .catch((err) => console.warn('Could not restore session:', err));
    return () => { isMounted = false; };
  }, []);

  // Strict route protection: If current view or URL is admin but user is not admin, kick out immediately
  useEffect(() => {
    if (isAdminPath(window.location.pathname) || activeView === 'admin') {
      if (!currentUser || currentUser.role !== 'admin' && currentUser.role !== 'support') {
        setActiveView('home');
        if (window.location.pathname !== '/') {
          window.history.replaceState({}, '', '/');
        }
      }
    }
  }, [currentUser, activeView]);

  const handleOpenAuth = (mode = 'login') => {
    setAuthModalMode(mode);
    setIsAuthModalOpen(true);
  };

  const handleAuthSuccess = (user) => {
    setCurrentUser(user);
    try {
      localStorage.setItem('eshop_user', JSON.stringify(user));
    } catch {}
    setLoyaltyState((prev) => ({
      ...prev,
      points: user?.loyaltyPoints ?? 0,
      referralCode: user?.loyaltyCode || ''
    }));
    apiFetchLoyaltyMe().then((account) => {
      if (!account) return;
      setLoyaltyState((prev) => ({
        ...prev,
        points: account.points ?? account.loyaltyPoints ?? prev.points,
        referralCode: account.referralCode || account.code || account.loyaltyCode || prev.referralCode,
        claimedCoupons: account.claimedCoupons || prev.claimedCoupons || [],
        referralsCount: account.referralsCount ?? prev.referralsCount,
        history: account.history || prev.history
      }));
    });
  };

  const handleLogout = async () => {
    await apiLogout();
    setCurrentUser(null);
    try {
      localStorage.removeItem('eshop_user');
      localStorage.removeItem('eshop_loyalty');
    } catch {}
    setLoyaltyState(INITIAL_LOYALTY_STATE);
    if (activeView === 'admin' || activeView === 'account') {
      handleNavigateHome();
    }
  };

  // Loyalty & Referral Program State persisted in localStorage
  const [loyaltyState, setLoyaltyState] = useState(INITIAL_LOYALTY_STATE);

  const handleClaimReward = async (reward) => {
    if (!currentUser) {
      return { success: false, status: 401, error: 'Connectez-vous pour échanger vos points.' };
    }
    if (!currentUser.emailVerified) {
      return { success: false, status: 403, error: 'Vérifiez votre adresse e-mail pour échanger vos points.' };
    }
    const res = await apiClaimLoyaltyReward(reward.id);
    if (!res.success) {
      return {
        success: false,
        status: res.status,
        error: res.status === 401
          ? 'Connectez-vous pour échanger vos points.'
          : res.status === 403
            ? 'Vérifiez votre adresse e-mail pour échanger vos points.'
            : (res.error || "L'échange n'a pas pu être effectué.")
      };
    }
    const voucherCode = res.code || null;
    setLoyaltyState((prev) => ({
      ...prev,
      points: res.points ?? prev.points,
      claimedCoupons: res.claimedCoupons || [...(prev.claimedCoupons || []), ...(voucherCode ? [voucherCode] : [])],
      history: [
        {
          id: `claim-${Date.now()}`,
          date: new Date().toLocaleDateString('fr-FR'),
          label: `Échange : ${reward.title[currentLang] || reward.title.fr}`,
          points: reward.pointsRequired,
          type: 'debit'
        },
        ...prev.history
      ]
    }));
    if (voucherCode) {
      await handleApplyPromo(voucherCode);
    }
    return { success: true, code: voucherCode, points: res.points };
  };

  // Promo code in cart & checkout
  const [discountCode, setDiscountCode] = useState('');
  const [discountAmount, setDiscountAmount] = useState(0);
  const [isPromoFreeShipping, setIsPromoFreeShipping] = useState(false);
  const [promoMessage, setPromoMessage] = useState('');

  // Cart totals
  const cartSubtotal = useMemo(() => {
    return cartItems.reduce((acc, i) => acc + i.price * i.quantity, 0);
  }, [cartItems]);

  const totalCartCount = useMemo(() => {
    return cartItems.reduce((acc, i) => acc + i.quantity, 0);
  }, [cartItems]);

  // Sync cart to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('eshop_cart', JSON.stringify(cartItems));
    } catch (err) {
      console.error(err);
    }
  }, [cartItems]);

  // Sync wishlist to localStorage
  useEffect(() => {
    try {
      localStorage.setItem('eshop_wishlist', JSON.stringify(wishlist));
    } catch (err) {
      console.error(err);
    }
  }, [wishlist]);

  // Re-validate the applied promo server-side when the cart subtotal changes
  useEffect(() => {
    if (!discountCode) return undefined;
    let cancelled = false;
    apiValidatePromo(discountCode, cartSubtotal, currentUser?.email).then((res) => {
      if (cancelled) return;
      if (res.valid) {
        setDiscountAmount(res.discountAmount || 0);
        setIsPromoFreeShipping(Boolean(res.isFreeShipping));
        setPromoMessage(res.message || '');
      } else {
        setDiscountCode('');
        setDiscountAmount(0);
        setIsPromoFreeShipping(false);
        setPromoMessage(res.message || '');
      }
    });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartSubtotal]);

  // Server persistence for wishlist/compare when signed in: merge local
  // and server lists once per login, then push changes (debounced by the
  // effect itself; failures keep local state, never fake success).
  const savedListSyncRef = useRef(null);
  useEffect(() => {
    if (!currentUser?.id) { savedListSyncRef.current = null; return; }
    if (savedListSyncRef.current === currentUser.id) return;
    savedListSyncRef.current = currentUser.id;
    (async () => {
      try {
        const [serverWishlist, serverCompare] = await Promise.all([
          apiFetchSavedList('wishlist'), apiFetchSavedList('compare')
        ]);
        setWishlist((local) => [...new Set([...(serverWishlist || []), ...local])].slice(0, 100));
        setCompareList((local) => [...new Set([...(serverCompare || []), ...local])].slice(0, 4));
      } catch { /* offline or session expired: local lists remain */ }
    })();
  }, [currentUser?.id]);
  useEffect(() => {
    if (!currentUser?.id || savedListSyncRef.current !== currentUser.id) return;
    const timer = setTimeout(() => {
      apiSaveSavedList('wishlist', wishlist).catch(() => {});
      apiSaveSavedList('compare', compareList).catch(() => {});
    }, 600);
    return () => clearTimeout(timer);
  }, [wishlist, compareList, currentUser?.id]);

  // Cart operations with variant support and canonical ID resolution
  const handleAddToCart = (product, quantity = 1, variant = null) => {
    if (!product) return;
    const safeQty = Math.max(1, parseInt(quantity, 10) || 1);
    // Resolve canonical product from authoritative catalog
    const canonicalProd = CATALOG_PRODUCTS.find((p) => p.id === product.id || p.slug === product.id || p.sku === product.id) || product;
    const itemKey = variant && (variant.size || variant.color)
      ? `${canonicalProd.id}-${variant.size || ''}-${variant.color || ''}`
      : canonicalProd.id;

    trackAddToCart(canonicalProd, safeQty, variant);

    setCartItems((prev) => {
      const list = Array.isArray(prev) ? prev : [];
      const existingIndex = list.findIndex((item) => item.key === itemKey || (item.id === canonicalProd.id && !variant && !item.selectedSize));
      if (existingIndex > -1) {
        return list.map((item, idx) =>
          idx === existingIndex
            ? { ...item, quantity: (Number(item.quantity) || 1) + safeQty }
            : item
        );
      }
      return [
        ...list,
        {
          key: itemKey,
          id: canonicalProd.id, // Permanent canonical ID
          sku: canonicalProd.sku,
          slug: canonicalProd.slug,
          name: canonicalProd.name,
          price: Number(canonicalProd.price) || 0,
          image: canonicalProd.image || product.image || '',
          selectedSize: variant?.size || null,
          selectedColor: variant?.color || null,
          quantity: safeQty
        }
      ];
    });
    setIsCartOpen(true);
  };

  const handleUpdateCartQty = (keyOrId, newQty) => {
    if (newQty < 1) return;
    setCartItems((prev) =>
      prev.map((item) =>
        (item.key === keyOrId || item.id === keyOrId) ? { ...item, quantity: newQty } : item
      )
    );
  };

  const handleRemoveFromCart = (keyOrId) => {
    const itemToRemove = cartItems.find((item) => item.key === keyOrId || item.id === keyOrId);
    if (itemToRemove) {
      trackRemoveFromCart(itemToRemove, itemToRemove.quantity || 1);
    }
    setCartItems((prev) => prev.filter((item) => item.key !== keyOrId && item.id !== keyOrId));
  };

  const handleToggleWishlist = (productId) => {
    setWishlist((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  };

  const handleApplyPromo = async (code, email) => {
    const trimmed = String(code || '').trim();
    if (!trimmed) return { valid: false, message: '' };
    const res = await apiValidatePromo(trimmed, cartSubtotal, email || currentUser?.email);
    if (res.valid) {
      setDiscountCode(res.code || trimmed);
      setDiscountAmount(res.discountAmount || 0);
      setIsPromoFreeShipping(Boolean(res.isFreeShipping));
      setPromoMessage(res.message || '');
    } else {
      setDiscountAmount(0);
      setIsPromoFreeShipping(false);
      setPromoMessage(res.message || 'Code promo invalide.');
    }
    return res;
  };

  const handleRemovePromo = () => {
    setDiscountCode('');
    setDiscountAmount(0);
    setIsPromoFreeShipping(false);
    setPromoMessage('');
  };

  // Comprehensive URL-synchronized modal and overlay navigation helpers
  const handleOpenCheckout = (step = 1) => {
    const cur = window.location.pathname + window.location.search;
    if (!isCheckoutPath(cur)) {
      previousUrlRef.current = cur;
    }
    setCheckoutInitialStep(step);
    setIsCartOpen(false);
    setIsTrackingOpen(false);
    setIsLegalOpen(false);
    setIsAboutOpen(false);
    setSelectedProduct(null);
    setIsCheckoutOpen(true);
    trackBeginCheckout(cartItems, finalCheckoutAmount);
    const targetUrl = step === 2 ? '/payment' : '/checkout';
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ modal: 'checkout', step }, '', targetUrl);
    }
  };

  const handleCloseCheckout = () => {
    setIsCheckoutOpen(false);
    const cur = window.location.pathname;
    if (isCheckoutPath(cur)) {
      const restore = previousUrlRef.current && !isCheckoutPath(previousUrlRef.current)
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  const handleCheckoutStepChange = (step) => {
    const currentPath = window.location.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
    if (step === 2 && currentPath !== 'payment') {
      window.history.pushState({ modal: 'checkout', step: 2 }, '', '/payment');
    } else if (step === 1 && currentPath !== 'checkout') {
      window.history.pushState({ modal: 'checkout', step: 1 }, '', '/checkout');
    } else if (step === 3 && currentPath !== 'order-success') {
      window.history.pushState({ modal: 'checkout', step: 3 }, '', '/order-success');
    }
  };

  const handleOpenCart = () => {
    const cur = window.location.pathname + window.location.search;
    if (!isCartPath(cur)) {
      previousUrlRef.current = cur;
    }
    setIsCheckoutOpen(false);
    setIsTrackingOpen(false);
    setIsLegalOpen(false);
    setIsAboutOpen(false);
    setSelectedProduct(null);
    setIsCartOpen(true);
    if (window.location.pathname !== '/cart') {
      window.history.pushState({ modal: 'cart' }, '', '/cart');
    }
  };

  const handleCloseCart = () => {
    setIsCartOpen(false);
    if (isCartPath(window.location.pathname)) {
      const restore = previousUrlRef.current && !isCartPath(previousUrlRef.current)
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  const handleOpenTracking = (orderNum = null) => {
    const cur = window.location.pathname + window.location.search;
    if (!isTrackingPath(cur)) {
      previousUrlRef.current = cur;
    }
    if (orderNum) setTrackingOrderNumber(orderNum);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    setIsLegalOpen(false);
    setIsAboutOpen(false);
    setSelectedProduct(null);
    setIsTrackingOpen(true);
    if (window.location.pathname !== '/order-tracking') {
      window.history.pushState({ modal: 'tracking' }, '', '/order-tracking');
    }
  };

  const handleCloseTracking = () => {
    setIsTrackingOpen(false);
    setTrackingOrderNumber(null);
    if (isTrackingPath(window.location.pathname)) {
      const restore = previousUrlRef.current && !isTrackingPath(previousUrlRef.current)
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  const handleOpenLegal = (tab = 'cgv') => {
    const cur = window.location.pathname + window.location.search;
    if (!isLegalPath(cur)) {
      previousUrlRef.current = cur;
    }
    setLegalTab(tab);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    setIsTrackingOpen(false);
    setIsAboutOpen(false);
    setSelectedProduct(null);
    setIsLegalOpen(true);
    const targetUrl = `/${tab}`;
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ modal: 'legal', tab }, '', targetUrl);
    }
  };

  const handleCloseLegal = () => {
    setIsLegalOpen(false);
    if (isLegalPath(window.location.pathname)) {
      const restore = previousUrlRef.current && !isLegalPath(previousUrlRef.current)
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  const handleOpenAbout = () => {
    const cur = window.location.pathname + window.location.search;
    if (!isAboutPath(cur)) {
      previousUrlRef.current = cur;
    }
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    setIsTrackingOpen(false);
    setIsLegalOpen(false);
    setSelectedProduct(null);
    setIsAboutOpen(true);
    if (window.location.pathname !== '/about') {
      window.history.pushState({ modal: 'about' }, '', '/about');
    }
  };

  const handleCloseAbout = () => {
    setIsAboutOpen(false);
    if (isAboutPath(window.location.pathname)) {
      const restore = previousUrlRef.current && !isAboutPath(previousUrlRef.current)
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  const handleOpenProduct = (product) => {
    if (!product) return;
    const cur = window.location.pathname + window.location.search;
    if (!cur.startsWith('/products/') && !cur.startsWith('/product/')) {
      previousUrlRef.current = cur;
    }
    handleTrackRecentlyViewed(product.id);
    setIsCheckoutOpen(false);
    setIsCartOpen(false);
    setIsTrackingOpen(false);
    setIsLegalOpen(false);
    setIsAboutOpen(false);
    setSelectedProduct(product);
    trackViewItem(product);
    const targetUrl = `/products/${product.slug || product.id}`;
    if (window.location.pathname !== targetUrl) {
      window.history.pushState({ modal: 'product', id: product.id }, '', targetUrl);
    }
  };

  const handleCloseProduct = () => {
    setSelectedProduct(null);
    const cur = window.location.pathname;
    if (cur.startsWith('/products/') || cur.startsWith('/product/')) {
      const restore = previousUrlRef.current && !previousUrlRef.current.startsWith('/products/')
        ? previousUrlRef.current
        : '/';
      window.history.pushState({}, '', restore);
    }
  };

  // Direct checkout handler (Buy Now button from PDP)
  const handleDirectCheckout = (product, quantity = 1, variant = null) => {
    handleAddToCart(product, quantity, variant);
    handleCloseProduct();
    handleOpenCheckout(1);
  };

  // Only invoked after payment is verified paid (Stripe). Loyalty points are
  // credited server-side; refresh the profile instead of inventing a balance.
  const handleOrderSuccess = (order) => {
    if (order) {
      trackPurchase(order);
    }
    apiGetMe().then((user) => {
      if (user) {
        setCurrentUser(user);
        setLoyaltyState((prev) => ({
          ...prev,
          points: user.loyaltyPoints ?? prev.points,
          referralCode: user.loyaltyCode || prev.referralCode
        }));
      }
    });
    setCartItems([]);
    setDiscountCode('');
    setDiscountAmount(0);
    setIsPromoFreeShipping(false);
    setPromoMessage('');
  };

  const isFreeShipping = cartSubtotal >= 40.0 || isPromoFreeShipping || cartSubtotal === 0;
  const shippingFee = isFreeShipping ? 0.0 : 3.90;
  const finalCheckoutAmount = Math.max(0, cartSubtotal - discountAmount + shippingFee);

  const handleOpenTrackingWithOrder = (orderNum) => {
    handleCloseCheckout();
    handleOpenTracking(orderNum);
  };

  // View Navigation Helpers with Browser URL Sync & Instant Scroll-To-Top
  const scrollToPageTop = () => {
    try {
      const prevBehavior = document.documentElement.style.scrollBehavior;
      document.documentElement.style.scrollBehavior = 'auto';
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
      document.documentElement.scrollTop = 0;
      document.body.scrollTop = 0;
      setTimeout(() => {
        window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
        document.documentElement.scrollTop = 0;
        document.body.scrollTop = 0;
        document.documentElement.style.scrollBehavior = prevBehavior;
      }, 40);
    } catch {
      window.scrollTo(0, 0);
    }
  };

  // Guarantee every page view starts from the very top on navigation
  useEffect(() => {
    scrollToPageTop();
  }, [activeView, selectedCategory, selectedSubcategory]);

  const handleOpenShop = (category = 'all', subcategory = null, sort = 'featured') => {
    setSelectedCategory(category);
    setSelectedSubcategory(subcategory);
    setCatalogueInitialSort(sort || 'featured');
    setActiveView('shop');

    const sortQuery = sort && sort !== 'featured' ? `?sort=${sort}` : '';
    const targetUrl = category === 'all'
      ? `/products${sortQuery}`
      : `/${category}${sortQuery}`;

    if (window.location.pathname + window.location.search !== targetUrl) {
      window.history.pushState({ category, subcategory, sort }, '', targetUrl);
    }

    scrollToPageTop();
  };

  const handleNavigateHome = () => {
    setActiveView('home');
    setSelectedCategory('all');
    setSelectedSubcategory(null);
    setSearchQuery('');

    if (window.location.pathname !== '/') {
      window.history.pushState({}, '', '/');
    }

    scrollToPageTop();
  };

  const handleOpenAdmin = () => {
    if (!currentUser || currentUser.role !== 'admin' && currentUser.role !== 'support') {
      return;
    }
    setActiveView('admin');
    if (window.location.pathname !== '/admin') {
      window.history.pushState({}, '', '/admin');
    }
    scrollToPageTop();
  };

  const handleOpenAccount = (tab = 'orders') => {
    setAccountInitialTab(tab);
    setActiveView('account');
    if (window.location.pathname !== '/account') {
      window.history.pushState({}, '', '/account');
    }
    scrollToPageTop();
  };

  // Keep recently viewed synchronized whenever a product detail view is opened
  useEffect(() => {
    if (selectedProduct?.id) {
      handleTrackRecentlyViewed(selectedProduct.id);
    }
  }, [selectedProduct?.id]);

  // =========================================================================
  // Homepage Synchronized Product Slices (Zero overlap between Best Sellers, Deal, New Arrivals)
  // =========================================================================
  const featuredProducts = getFeaturedProducts(CATALOG_PRODUCTS, 8);
  const bestSellerIds = featuredProducts.map((p) => p.id);

  const dealProduct = getDealOfTheWeek(CATALOG_PRODUCTS, bestSellerIds);
  const excludedFromNew = dealProduct ? [...bestSellerIds, dealProduct.id] : bestSellerIds;

  const newArrivals = getNewArrivals(CATALOG_PRODUCTS, 4, excludedFromNew);

  const recentlyViewedProducts = getRecentlyViewed(CATALOG_PRODUCTS, recentlyViewedIds, 8);
  const wishlistProducts = useMemo(
    () => CATALOG_PRODUCTS.filter((p) => wishlist.includes(p.id)),
    [wishlist]
  );

  const renderProductCard = (product) => (
    <ProductCard
      key={product.id}
      product={product}
      onOpenDetails={handleOpenProduct}
      onAddToCart={(p) => handleAddToCart(p, 1)}
      isWishlisted={wishlist.includes(product.id)}
      onToggleWishlist={handleToggleWishlist}
      isCompared={compareList.includes(product.id)}
      onToggleCompare={handleToggleCompare}
      lang={currentLang}
    />
  );

  const t = TRANSLATIONS[currentLang] || TRANSLATIONS.de;
  const ts = t.sections || {};

  return (
    <div className="app-layout">
      <a className="skip-link" href="#main-content">
        {currentLang === 'en' ? 'Skip to content' : currentLang === 'de' ? 'Zum Inhalt springen' : currentLang === 'es' ? 'Saltar al contenido' : 'Aller au contenu'}
      </a>
      {/* Top EU Shipping & Free Delivery Announcement Bar */}
      <AnnouncementBar
        cartSubtotal={cartSubtotal}
        onOpenReassurance={() => setIsReassuranceOpen(true)}
        lang={currentLang}
      />

      {/* 1. Header (Primary & Secondary Nav, Autocomplete Search, Mobile Menu) */}
      <Header
        cartCount={totalCartCount}
        cartTotal={cartSubtotal}
        onOpenCart={handleOpenCart}
        wishlistCount={wishlist.length}
        onOpenWishlist={() => setIsWishlistOpen(true)}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onSelectCategory={handleOpenShop}
        onOpenShop={handleOpenShop}
        onOpenProduct={handleOpenProduct}
        onOpenTracking={() => handleOpenTracking()}
        onOpenReassurance={() => setIsReassuranceOpen(true)}
        onOpenAbout={handleOpenAbout}
        onOpenLoyalty={() => setIsLoyaltyOpen(true)}
        loyaltyPoints={loyaltyState.points}
        onNavigateHome={handleNavigateHome}
        activeView={activeView}
        selectedCategory={selectedCategory}
        lang={currentLang}
        setLang={handleSelectLang}
        currentUser={currentUser}
        onOpenAuth={handleOpenAuth}
        onLogout={handleLogout}
        onOpenAdmin={handleOpenAdmin}
        onOpenAccount={handleOpenAccount}
        onMobileMenuChange={setIsMobileMenuOpen}
        isDarkMode={isDarkMode}
        onToggleDarkMode={handleToggleDarkMode}
      />

      {currentUser && !currentUser.emailVerified && (
        <div className="container" role="status" style={{ marginTop: '0.75rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.75rem', alignItems: 'center', justifyContent: 'space-between', background: '#fff7ed', border: '1px solid #fed7aa', borderRadius: '10px', padding: '0.75rem 1rem', color: '#7c2d12', fontSize: '0.875rem' }}>
            <span>
              {currentLang === 'de'
                ? 'Bitte bestätigen Sie Ihre E-Mail-Adresse, um Punkte einzulösen und alle Kontofunktionen zu nutzen.'
                : currentLang === 'es'
                  ? 'Verifica tu dirección de correo electrónico para canjear puntos y usar todas las funciones de tu cuenta.'
                  : currentLang === 'en'
                    ? 'Please verify your email address to redeem loyalty points and use all account features.'
                    : 'Vérifiez votre adresse e-mail pour échanger vos points de fidélité et utiliser toutes les fonctions de votre compte.'}
              {verifyResendMsg ? ` ${verifyResendMsg}` : ''}
            </span>
            <button
              type="button"
              onClick={async () => {
                const res = await apiResendVerification();
                setVerifyResendMsg(res.success
                  ? (currentLang === 'fr' ? 'E-mail de vérification renvoyé.' : 'Verification email resent.')
                  : (res.error || 'Envoi impossible pour le moment.'));
              }}
              style={{ background: '#ea580c', color: '#fff', border: 'none', borderRadius: '8px', padding: '0.45rem 0.9rem', fontWeight: 600, cursor: 'pointer' }}
            >
              {currentLang === 'de' ? 'E-Mail erneut senden' : currentLang === 'es' ? 'Reenviar correo' : currentLang === 'en' ? 'Resend verification email' : "Renvoyer l'e-mail de vérification"}
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main id="main-content">
        {activeView === 'admin' ? (
          /* ========================================================
             EXECUTIVE ADMIN BACK-OFFICE VIEW (/admin)
             ======================================================== */
          <Suspense fallback={<div className="container" style={{ padding: '6rem 1rem', textAlign: 'center', color: '#64748b' }}>Chargement du panneau d'administration...</div>}>
            <AdminDashboard
              onNavigateHome={handleNavigateHome}
              currentUser={currentUser}
              onAuthSuccess={handleAuthSuccess}
              onLogout={handleLogout}
              onOpenTrackingWithOrder={handleOpenTrackingWithOrder}
            />
          </Suspense>
        ) : activeView === 'account' ? (
          /* ========================================================
             CUSTOMER MY ACCOUNT VIEW (/account, /mon-compte)
             ======================================================== */
          <Suspense fallback={<div className="container" style={{ padding: '6rem 1rem', textAlign: 'center', color: '#64748b' }}>{currentLang === 'fr' ? 'Chargement de votre compte...' : currentLang === 'en' ? 'Loading your account...' : 'Konto wird geladen...'}</div>}>
            <AccountPage
              currentUser={currentUser}
              onUpdateUser={(updated) => setCurrentUser(updated)}
              onLogout={handleLogout}
              onNavigateHome={handleNavigateHome}
              onOpenShop={handleOpenShop}
              onOpenTrackingWithOrder={handleOpenTrackingWithOrder}
              onOpenLoyalty={() => setIsLoyaltyOpen(true)}
              onAddToCart={handleAddToCart}
              onOpenAuth={handleOpenAuth}
              initialTab={accountInitialTab}
              lang={currentLang}
            />
          </Suspense>
        ) : activeView === 'shop' ? (
          /* ========================================================
             DEDICATED CATALOGUE / CATEGORY VIEW (/shop, /mode, ...)
             ======================================================== */
          <CataloguePage
            products={CATALOG_PRODUCTS}
            initialCategory={selectedCategory}
            initialSubcategory={selectedSubcategory}
            initialSearch={searchQuery}
            initialSort={catalogueInitialSort}
            onOpenDetails={handleOpenProduct}
            onAddToCart={(p, qty, variant) => handleAddToCart(p, qty, variant)}
            wishlist={wishlist}
            onToggleWishlist={handleToggleWishlist}
            onNavigateHome={handleNavigateHome}
            onSelectCategory={handleOpenShop}
            compareList={compareList}
            onToggleCompare={handleToggleCompare}
            lang={currentLang}
          />
        ) : activeView === '404' ? (
          /* ========================================================
             CUSTOM 404 NOT FOUND VIEW
             ======================================================== */
          <div className="container" style={{ minHeight: '65vh', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '4rem 1rem' }}>
            <div style={{ fontSize: '4.5rem', fontWeight: '900', color: '#2563eb', lineHeight: 1, marginBottom: '1rem' }}>
              {t.notFound?.code || '404'}
            </div>
            <h1 style={{ fontSize: '1.8rem', fontWeight: '800', color: 'var(--text-primary, #0f172a)', marginBottom: '0.75rem' }}>
              {t.notFound?.title || (currentLang === 'fr' ? 'Page introuvable' : currentLang === 'en' ? 'Page Not Found' : 'Seite nicht gefunden')}
            </h1>
            <p style={{ maxWidth: '480px', color: 'var(--text-secondary, #64748b)', fontSize: '1rem', marginBottom: '2rem', lineHeight: 1.6 }}>
              {t.notFound?.desc || (currentLang === 'fr'
                ? "Désolé, la page que vous recherchez n'existe pas ou a été déplacée. Retrouvez tous nos gadgets pratiques sur notre catalogue officiel."
                : currentLang === 'en'
                ? 'Sorry, the page you are looking for does not exist or has been moved. Discover all our practical products in our catalog.'
                : 'Die aufgerufene Seite existiert leider nicht oder wurde verschoben. Entdecken Sie unser Sortiment im Katalog.')}
            </p>
            <div style={{ display: 'flex', gap: '1rem', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button
                type="button"
                onClick={handleNavigateHome}
                className="btn btn-primary"
                style={{ padding: '0.85rem 1.75rem', fontSize: '0.95rem' }}
              >
                {t.notFound?.backHome || (currentLang === 'fr' ? "Retour à l'accueil" : currentLang === 'en' ? 'Back to Home' : 'Zurück zur Startseite')}
              </button>
              <button
                type="button"
                onClick={() => handleOpenShop('all')}
                className="btn btn-outline"
                style={{ padding: '0.85rem 1.75rem', fontSize: '0.95rem' }}
              >
                {t.notFound?.exploreCatalog || (currentLang === 'fr' ? 'Explorer le catalogue' : currentLang === 'en' ? 'Explore Catalog' : 'Katalog entdecken')}
              </button>
            </div>
          </div>
        ) : (
          /* ========================================================
             EXACT HOMEPAGE HIERARCHY (Sections 14, 15, 16, 17)
             ======================================================== */
          <>
            {/* 0. New Year promo (auto-hides after 1 Jan 2027 23:59 Berlin) */}
            <NewYearPromo
              products={CATALOG_PRODUCTS}
              categories={MAIN_CATEGORIES}
              lang={currentLang}
              onOpenProduct={handleOpenProduct}
              onShopNow={() => handleOpenShop('all')}
              onSelectCategory={(catId) => handleOpenShop(catId)}
            />

            {/* 1. Hero Banner */}
            <HeroBanner
              onShopNow={() => handleOpenShop('all')}
              onExploreFeatured={() => {
                const el = document.getElementById('best-sellers-section');
                if (el) el.scrollIntoView({ behavior: 'smooth' });
                else handleOpenShop('all');
              }}
              onOpenProduct={handleOpenProduct}
              lang={currentLang}
            />

            {/* 2. Trust Strip (Shown ONCE directly below Hero) */}
            <TrustBar
              onOpenReassurance={() => setIsReassuranceOpen(true)}
              onOpenLegalTab={handleOpenLegal}
              lang={currentLang}
            />

            {/* 3. Shop by Category (7 consistent collections) */}
            <section className="homepage-section category-discovery-section section-bg-light">
              <div className="container">
                <SectionHeader
                  title={ts.shopByCategory || 'Shop by Category'}
                  subtitle={ts.shopByCategorySub || 'Explore practical gadgets across 7 collections.'}
                  actionText={ts.viewAll || 'View all'}
                  onAction={() => handleOpenShop('all')}
                />

                <div className="category-grid-modern seven-categories-grid">
                  {MAIN_CATEGORIES.map((cat) => (
                    <CategoryCard
                      key={cat.id}
                      category={cat}
                      onSelect={(catId) => handleOpenShop(catId)}
                      lang={currentLang}
                    />
                  ))}
                  <CategoryCard
                    key="all"
                    category={{
                      id: 'all',
                      name: {
                        en: 'All Products',
                        fr: 'Tous les produits',
                        de: 'Alle Produkte',
                        es: 'Todos los productos',
                      },
                      image: '/products/tapis-yoga-antiderapant-tpe.jpg',
                    }}
                    onSelect={() => handleOpenShop('all')}
                    lang={currentLang}
                  />
                </div>
              </div>
            </section>

            {/* 4. Featured selection (8 curated non-overlapping gadgets) */}
            <section className="homepage-section section-bg-surface" id="best-sellers-section">
              <div className="container">
                <SectionHeader
                  title={ts.featuredProducts || 'Sélection'}
                  subtitle={ts.featuredProductsSub || 'Une sélection de gadgets pratiques du quotidien.'}
                  actionText={ts.viewAll || 'View all'}
                  onAction={() => handleOpenShop('all')}
                />

                <div className="products-grid-standardized">
                  {featuredProducts.map(renderProductCard)}
                </div>
              </div>
            </section>

            {/* 5. Deal of the Week (Solid --blue block with white text + --cta button) */}
            {dealProduct && (
              <DealOfTheWeek
                product={dealProduct}
                onAddToCart={(p, qty) => handleAddToCart(p, qty)}
                onOpenDetails={handleOpenProduct}
                lang={currentLang}
              />
            )}

            {/* 6. New Arrivals (4 distinct additions) */}
            <section className="homepage-section section-bg-soft">
              <div className="container">
                <SectionHeader
                  title={ts.newArrivals || 'New Arrivals'}
                  subtitle={ts.newArrivalsSub || 'Fresh practical additions for pets, car, home & travel.'}
                  actionText={ts.viewAll || 'View all'}
                  onAction={() => handleOpenShop('all', null, 'newest')}
                />

                <div className="products-grid-standardized">
                  {newArrivals.map(renderProductCard)}
                </div>
              </div>
            </section>

            {/* Recently Viewed (Genuinely viewed products only, hidden if no history) */}
            {recentlyViewedProducts.length > 0 && (
              <section className="homepage-section section-bg-surface" id="recently-viewed-section">
                <div className="container">
                  <SectionHeader
                    title={ts.recentlyViewed || 'Recently Viewed'}
                    subtitle={ts.recentlyViewedSub || 'Items you recently explored.'}
                    actionText={ts.viewAll || 'View all'}
                    onAction={() => handleOpenShop('all')}
                  />

                  <div className="products-grid-standardized">
                    {recentlyViewedProducts.map(renderProductCard)}
                  </div>
                </div>
              </section>
            )}

            {/* 7. How Ordering Works (4-step transparent row) */}
            <HowOrderingWorks lang={currentLang} />

            {/* 9. Newsletter with GDPR Consent */}
            <NewsletterSection onOpenLegal={handleOpenLegal} lang={currentLang} />
          </>
        )}
      </main>

      {/* Footer (5-column Brand & Navigation structure) */}
      <Footer
        onOpenLegal={handleOpenLegal}
        onOpenTracking={() => handleOpenTracking()}
        onSelectCategory={(catId) => handleOpenShop(catId)}
        onOpenAbout={handleOpenAbout}
        onOpenReassurance={() => setIsReassuranceOpen(true)}
        lang={currentLang}
      />

      {/* Slide-In Cart Drawer */}
      <CartDrawer
        isOpen={isCartOpen}
        onClose={handleCloseCart}
        items={cartItems}
        onUpdateQty={handleUpdateCartQty}
        onRemoveItem={handleRemoveFromCart}
        onAddToCart={handleAddToCart}
        discountCode={discountCode}
        discountAmount={discountAmount}
        isPromoFreeShipping={isPromoFreeShipping}
        promoMessage={promoMessage}
        onApplyPromo={handleApplyPromo}
        onRemovePromo={handleRemovePromo}
        onOpenLoyalty={() => setIsLoyaltyOpen(true)}
        onOpenShop={(catId) => handleOpenShop(catId || 'all')}
        lang={currentLang}
        onProceedToCheckout={() => {
          setIsCartOpen(false);
          handleOpenCheckout(1);
        }}
      />

      {/* Product Detail Modal */}
      <ProductDetailModal
        product={selectedProduct}
        onClose={handleCloseProduct}
        onAddToCart={(prod, qty, variant) => {
          handleAddToCart(prod, qty, variant);
          handleCloseProduct();
        }}
        onDirectCheckout={handleDirectCheckout}
        onOpenReassurance={() => setIsReassuranceOpen(true)}
        isCompared={selectedProduct ? compareList.includes(selectedProduct.id) : false}
        onToggleCompare={handleToggleCompare}
        onOpenCompare={() => {
          handleCloseProduct();
          setIsCompareModalOpen(true);
        }}
        lang={currentLang}
      />

      {/* 3-Step Checkout Modal */}
      {isCheckoutOpen && (
        <Suspense fallback={null}>
          <CheckoutModal
            isOpen={isCheckoutOpen}
            onClose={handleCloseCheckout}
            initialStep={checkoutInitialStep}
            onStepChange={handleCheckoutStepChange}
            items={cartItems}
            subtotal={cartSubtotal}
            shippingFee={shippingFee}
            isFreeShipping={isFreeShipping}
            totalAmount={finalCheckoutAmount}
            discountCode={discountCode}
            discountAmount={discountAmount}
            onApplyPromo={handleApplyPromo}
            onRemovePromo={handleRemovePromo}
            onOrderSuccess={handleOrderSuccess}
            onOpenTracking={handleOpenTrackingWithOrder}
            currentUser={currentUser}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* Order Tracking Modal */}
      {isTrackingOpen && (
        <Suspense fallback={null}>
          <OrderTracking
            isOpen={isTrackingOpen}
            initialOrderNumber={trackingOrderNumber}
            onClose={handleCloseTracking}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* Legal & Compliance Modal */}
      {isLegalOpen && (
        <Suspense fallback={null}>
          <LegalPagesModal
            isOpen={isLegalOpen}
            initialTab={legalTab}
            onClose={handleCloseLegal}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* Wishlist Drawer Modal */}
      <WishlistModal
        isOpen={isWishlistOpen}
        onClose={() => setIsWishlistOpen(false)}
        items={wishlistProducts}
        onRemove={handleToggleWishlist}
        onAddToCart={(prod, qty) => handleAddToCart(prod, qty)}
        onOpenDetails={handleOpenProduct}
        lang={currentLang}
      />

      {/* Engagements & Garanties UE Popup Modal */}
      {isReassuranceOpen && (
        <Suspense fallback={null}>
          <ReassuranceModal
            isOpen={isReassuranceOpen}
            onClose={() => setIsReassuranceOpen(false)}
            onOpenLegal={(tab) => {
              handleOpenLegal(tab);
            }}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* About & Brand Story Modal */}
      {isAboutOpen && (
        <Suspense fallback={null}>
          <AboutModal
            isOpen={isAboutOpen}
            onClose={handleCloseAbout}
            lang={currentLang}
            onOpenShop={handleOpenShop}
            onOpenReassurance={() => setIsReassuranceOpen(true)}
          />
        </Suspense>
      )}

      {/* Loyalty & Referral Modal */}
      {isLoyaltyOpen && (
        <Suspense fallback={null}>
          <LoyaltyModal
            isOpen={isLoyaltyOpen}
            onClose={() => setIsLoyaltyOpen(false)}
            loyaltyState={loyaltyState}
            onClaimReward={handleClaimReward}
            onApplyPromoCode={(c) => handleApplyPromo(c)}
            currentUser={currentUser}
            onOpenAuth={() => { setIsLoyaltyOpen(false); handleOpenAuth('login'); }}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* Authentication & Customer Account Modal */}
      {isAuthModalOpen && (
        <Suspense fallback={null}>
          <AuthModal
            isOpen={isAuthModalOpen}
            onClose={() => setIsAuthModalOpen(false)}
            initialMode={authModalMode}
            onAuthSuccess={handleAuthSuccess}
            onOpenLoyalty={() => {
              setIsAuthModalOpen(false);
              setIsLoyaltyOpen(true);
            }}
            lang={currentLang}
          />
        </Suspense>
      )}

      {/* Automated Support Chatbot Widget */}
      <ChatWidget
        lang={currentLang}
        isCheckoutOpen={isCheckoutOpen}
        isSuppressed={Boolean(selectedProduct || isCartOpen || isCheckoutOpen || isAuthModalOpen || isLegalOpen || isTrackingOpen || isCompareModalOpen || isWishlistOpen || isLoyaltyOpen || isAboutOpen || isReassuranceOpen || isAbandonedCartOpen || isMobileMenuOpen)}
        onOpenTracking={() => setIsTrackingOpen(true)}
        onOpenShop={handleOpenShop}
        onOpenReassurance={() => setIsReassuranceOpen(true)}
      />

      {/* Floating Product Comparison Bar */}
      <CompareFloatingBar
        lang={currentLang}
        compareList={compareList}
        products={CATALOG_PRODUCTS}
        onOpenCompare={() => setIsCompareModalOpen(true)}
        onRemoveItem={handleRemoveCompareItem}
        onClearAll={handleClearCompare}
      />

      {/* Full Side-by-Side Product Comparison Modal */}
      {isCompareModalOpen && (
        <Suspense fallback={null}>
          <ProductCompareModal
            isOpen={isCompareModalOpen}
            onClose={() => setIsCompareModalOpen(false)}
            compareList={compareList}
            products={CATALOG_PRODUCTS}
            onAddToCart={(prod) => {
              handleAddToCart(prod, 1);
              showCompareToast(`« ${prod.name} » ${compareCopy.cart}`);
            }}
            onRemoveItem={handleRemoveCompareItem}
            onClearAll={handleClearCompare}
            onOpenDetails={(prod) => {
              setIsCompareModalOpen(false);
              setSelectedProduct(prod);
            }}
          />
        </Suspense>
      )}

      {/* Floating Compare Action Toast */}
      {compareToastMsg && (
        <div className="compare-toast-notification animate-fade-in" role="status">
          <span>{compareToastMsg}</span>
        </div>
      )}

      {/* Abandoned Cart Exit-Intent Modal */}
      {isAbandonedCartOpen && (
        <Suspense fallback={null}>
          <AbandonedCartModal
            isOpen={isAbandonedCartOpen}
            onClose={() => setIsAbandonedCartOpen(false)}
            items={cartItems}
            subtotal={cartSubtotal}
            onApplyDiscountAndCheckout={handleApplyDiscountAndCheckout}
            onApplyDiscountAndStay={handleApplyDiscountAndStay}
          />
        </Suspense>
      )}

      {/* EU GDPR Cookie Consent Banner & Privacy Center */}
      <CookieBanner
        onOpenPrivacyPolicy={() => handleOpenLegal('rgpd')}
        lang={currentLang}
      />
    </div>
  );
}

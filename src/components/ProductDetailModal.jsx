import React, { useState, useEffect } from 'react';
import {
  X,
  Star,
  Truck,
  ShieldCheck,
  RotateCcw,
  Check,
  ShoppingBag,
  Zap,
  ChevronDown,
  ChevronUp,
  Plus,
  ThumbsUp,
  CheckCircle2,
  MessageSquare,
  AlertCircle,
  Loader2,
  Edit3,
  ArrowLeftRight,
  Camera,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  Maximize2,
  Trash2
} from 'lucide-react';
import { PRODUCTS as RAW_PRODUCTS } from '../data/products';
import { sanitizeStaticProduct } from '../services/api';

import { getCategoryById, getCategoryName } from '../data/categories';
import { apiFetchProductReviews, apiSubmitProductReview, apiVoteReviewHelpful } from '../services/api';
import { updatePageSEO, injectProductJsonLd, injectBreadcrumbJsonLd, clearProductJsonLd, clearBreadcrumbJsonLd } from '../services/seo';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';
import {
  getProductName,
  getProductShortDescription,
  getProductBenefits,
  getLocalizedSpecEntries,
  getProductFaq
} from '../utils/localizeProduct';

const PRODUCTS = RAW_PRODUCTS.map(sanitizeStaticProduct);

// Local strings for review moderation and back-in-stock alerts.
const LOCAL_COMMERCE = {
  fr: {
    pending: 'Merci. Votre avis est en attente de modération et sera visible après validation.',
    outOfStock: 'Produit épuisé pour le moment.',
    alertTitle: 'Prévenez-moi quand il revient',
    alertEmail: 'Votre email',
    alertConsent: 'J’accepte de recevoir un email quand ce produit revient en stock.',
    alertButton: 'Créer l’alerte',
    alertDone: 'Si ce produit est épuisé, nous vous préviendrons par email dès son retour en stock.',
    alertError: 'Impossible de créer l’alerte. Vérifiez votre email et réessayez.'
  },
  en: {
    pending: 'Thank you. Your review is awaiting moderation and will be visible after approval.',
    outOfStock: 'This product is currently out of stock.',
    alertTitle: 'Notify me when it is back',
    alertEmail: 'Your email',
    alertConsent: 'I agree to receive an email when this product is back in stock.',
    alertButton: 'Create alert',
    alertDone: 'If this product is out of stock, we will email you as soon as it returns.',
    alertError: 'Could not create the alert. Check your email and try again.'
  },
  de: {
    pending: 'Danke. Ihre Bewertung wartet auf Moderation und wird nach Freigabe sichtbar.',
    outOfStock: 'Dieses Produkt ist derzeit ausverkauft.',
    alertTitle: 'Benachrichtigen, wenn wieder verfügbar',
    alertEmail: 'Ihre E-Mail',
    alertConsent: 'Ich möchte eine E-Mail erhalten, wenn dieses Produkt wieder verfügbar ist.',
    alertButton: 'Alarm erstellen',
    alertDone: 'Wenn dieses Produkt ausverkauft ist, informieren wir Sie per E-Mail, sobald es zurück ist.',
    alertError: 'Alarm konnte nicht erstellt werden. Prüfen Sie Ihre E-Mail und versuchen Sie es erneut.'
  },
  es: {
    pending: 'Gracias. Tu reseña está pendiente de moderación y será visible tras su aprobación.',
    outOfStock: 'Este producto está agotado por el momento.',
    alertTitle: 'Avísame cuando vuelva',
    alertEmail: 'Tu email',
    alertConsent: 'Acepto recibir un email cuando este producto vuelva a estar en stock.',
    alertButton: 'Crear alerta',
    alertDone: 'Si este producto está agotado, te avisaremos por email en cuanto vuelva.',
    alertError: 'No se pudo crear la alerta. Comprueba tu email e inténtalo de nuevo.'
  }
};

/**
 * Compresses an image file in the browser using HTML5 Canvas
 * Resizes to max 900px maintaining aspect ratio, JPEG quality 0.82
 */
function compressImageFile(file) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type || !file.type.startsWith('image/')) {
      return reject(new Error('Fichier image invalide'));
    }
    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onload = (event) => {
      const img = new Image();
      img.src = event.target.result;
      img.onload = () => {
        const maxDimension = 900;
        let width = img.width;
        let height = img.height;
        if (width > height) {
          if (width > maxDimension) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          }
        } else {
          if (height > maxDimension) {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        resolve(dataUrl);
      };
      img.onerror = (err) => reject(err);
    };
    reader.onerror = (err) => reject(err);
  });
}

export default function ProductDetailModal({
  product,
  onClose,
  onAddToCart,
  onDirectCheckout,
  onOpenAnotherProduct,
  onOpenReassurance,
  isCompared = false,
  onToggleCompare,
  onOpenCompare,
  lang = 'fr'
}) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;
  const tpd = t.productDetail || {};
  const tp = t.product || {};

  const [selectedImage, setSelectedImage] = useState(product?.gallery?.[0] || product?.image || '');
  const [quantity, setQuantity] = useState(1);
  const [openFaqIndex, setOpenFaqIndex] = useState(0);
  const scrollContentRef = React.useRef(null);

  React.useEffect(() => {
    if (product?.id && scrollContentRef.current) {
      scrollContentRef.current.scrollTop = 0;
    }
  }, [product?.id]);

  const galleryList = React.useMemo(() => {
    if (product?.gallery && product.gallery.length > 0) {
      return product.gallery;
    }
    return product?.image ? [product.image] : [];
  }, [product]);

  const currentGalleryIndex = Math.max(0, galleryList.indexOf(selectedImage));

  const handlePrevImage = () => {
    if (galleryList.length <= 1) return;
    const newIdx = (currentGalleryIndex - 1 + galleryList.length) % galleryList.length;
    setSelectedImage(galleryList[newIdx]);
  };

  const handleNextImage = () => {
    if (galleryList.length <= 1) return;
    const newIdx = (currentGalleryIndex + 1) % galleryList.length;
    setSelectedImage(galleryList[newIdx]);
  };

  const [touchStartX, setTouchStartX] = useState(null);

  const handleTouchStart = (e) => {
    if (e.touches && e.touches.length > 0) {
      setTouchStartX(e.touches[0].clientX);
    }
  };

  const handleTouchEnd = (e) => {
    if (touchStartX === null) return;
    if (e.changedTouches && e.changedTouches.length > 0) {
      const touchEndX = e.changedTouches[0].clientX;
      const diffX = touchStartX - touchEndX;
      if (Math.abs(diffX) > 40) {
        if (diffX > 0) {
          handleNextImage();
        } else {
          handlePrevImage();
        }
      }
    }
    setTouchStartX(null);
  };

  // Variant selection states
  const [selectedSize, setSelectedSize] = useState(product?.defaultSize || product?.sizes?.[0] || null);
  const [selectedColor, setSelectedColor] = useState(
    product?.defaultColor || product?.colors?.[0]?.name || null
  );

  // Reset image and variants when product changes
  useEffect(() => {
    if (!product) return;
    setSelectedImage(product.gallery?.[0] || product.image || '');
    setSelectedSize(product.defaultSize || product.sizes?.[0] || null);
    setSelectedColor(product.defaultColor || product.colors?.[0]?.name || null);
    setQuantity(1);
  }, [product]);

  // Reviews state
  const [reviews, setReviews] = useState([]);
  const [reviewStats, setReviewStats] = useState({
    averageRating: null,
    totalReviews: 0,
    distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
    recommendationRate: null
  });
  const [isLoadingReviews, setIsLoadingReviews] = useState(false);
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [votedHelpfulIds, setVotedHelpfulIds] = useState(new Set());
  const [filterOnlyWithPhotos, setFilterOnlyWithPhotos] = useState(false);
  const [lightboxIndex, setLightboxIndex] = useState(null);

  // New review form with photos
  const [reviewForm, setReviewForm] = useState({
    rating: 5,
    authorName: '',
    authorEmail: '',
    orderNumber: '',
    title: '',
    comment: ''
  });
  const [reviewPhotos, setReviewPhotos] = useState([]);
  const [isCompressingPhoto, setIsCompressingPhoto] = useState(false);
  const [hoverRating, setHoverRating] = useState(0);
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);
  const [reviewSuccessMsg, setReviewSuccessMsg] = useState('');
  const [reviewErrorMsg, setReviewErrorMsg] = useState('');
  const [stockAlertEmail, setStockAlertEmail] = useState('');
  const [stockAlertConsent, setStockAlertConsent] = useState(false);
  const [stockAlertMsg, setStockAlertMsg] = useState('');
  const [stockAlertError, setStockAlertError] = useState('');
  const [stockAlertSubmitting, setStockAlertSubmitting] = useState(false);

  // Extract all customer photos across reviews
  const allCustomerPhotos = React.useMemo(() => {
    const list = [];
    reviews.forEach((r) => {
      const photos = Array.isArray(r.photos)
        ? r.photos
        : (() => {
          try {
            return JSON.parse(r.photos_json || '[]');
          } catch {
            return [];
          }
        })();
      if (Array.isArray(photos) && photos.length > 0) {
        photos.forEach((photoUrl, pIdx) => {
          list.push({
            url: photoUrl,
            author: r.author_name,
            rating: r.rating,
            title: r.title,
            comment: r.comment,
            date: r.created_at,
            isVerified: Boolean(r.is_verified_buyer),
            reviewId: r.id,
            photoIndex: pIdx
          });
        });
      }
    });
    return list;
  }, [reviews]);

  // Handle ESC or Arrow keys to close or navigate Lightbox
  useEffect(() => {
    if (lightboxIndex === null) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setLightboxIndex(null);
      } else if (e.key === 'ArrowRight' && allCustomerPhotos.length > 1) {
        setLightboxIndex((prev) => (prev + 1) % allCustomerPhotos.length);
      } else if (e.key === 'ArrowLeft' && allCustomerPhotos.length > 1) {
        setLightboxIndex((prev) => (prev - 1 + allCustomerPhotos.length) % allCustomerPhotos.length);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxIndex, allCustomerPhotos.length]);

  // Handle real photo uploads with auto compression
  const handlePhotoUpload = async (e) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = 3 - reviewPhotos.length;
    if (remainingSlots <= 0) {
      setReviewErrorMsg(tpd.maxPhotosError || 'Vous pouvez ajouter jusqu’à 3 photos au maximum.');
      return;
    }
    setIsCompressingPhoto(true);
    setReviewErrorMsg('');
    try {
      const filesToProcess = files.slice(0, remainingSlots);
      const compressedUrls = await Promise.all(filesToProcess.map(compressImageFile));
      setReviewPhotos((prev) => [...prev, ...compressedUrls].slice(0, 3));
    } catch (err) {
      console.warn('Image compression error:', err);
      setReviewErrorMsg(tpd.photoError || 'Erreur lors du traitement de votre photo.');
    } finally {
      setIsCompressingPhoto(false);
      if (e.target) e.target.value = '';
    }
  };

  const handleRemoveReviewPhoto = (indexToRemove) => {
    setReviewPhotos((prev) => prev.filter((_, idx) => idx !== indexToRemove));
  };

  // Fetch reviews when product changes
  useEffect(() => {
    if (!product?.id) return;
    setReviews([]);
    setReviewStats({
      averageRating: null,
      totalReviews: 0,
      distribution: { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 },
      recommendationRate: null
    });
    setIsLoadingReviews(true);
    apiFetchProductReviews(product.id)
      .then((data) => {
        if (data) {
          setReviews(data.reviews || []);
          if (data.stats) {
            setReviewStats(data.stats);
          }
        }
      })
      .catch((err) => console.warn('Reviews fetch error:', err))
      .finally(() => setIsLoadingReviews(false));
  }, [product?.id]);

  // Synchronize dynamic SEO, OpenGraph and Schema.org Product Rich Snippet
  useEffect(() => {
    if (!product) return;
    const catObj = getCategoryById(product.category);
    const catName = catObj ? getCategoryName(catObj, lang) : (product.categoryLabel || 'Products');
    const catSlug = catObj?.slug || product.category || 'products';

    const localizedName = getProductName(product, lang);
    const localizedDesc = getProductShortDescription(product, lang);
    const priceFormatted = Number(product.price || 0).toFixed(2);
    const title = `${localizedName} • ${priceFormatted} € | eshopstore.shop`;
    const desc = localizedDesc || `${localizedName} — ${priceFormatted} €. Tracked EU delivery in 5 to 9 business days and 14-day returns.`;
    const img = product.image;
    const url = `https://eshopstore.shop/products/${product.slug || product.id}`;

    updatePageSEO({
      title,
      description: desc,
      image: img,
      url,
      type: 'product'
    });

    injectProductJsonLd(product, reviews, url);

    const homeLabel = t.nav?.home || 'Accueil';
    injectBreadcrumbJsonLd([
      { name: homeLabel, url: '/' },
      { name: catName, url: `/${catSlug}` },
      { name: localizedName, url: `/products/${product.slug || product.id}` }
    ]);

    return () => {
      clearProductJsonLd();
      clearBreadcrumbJsonLd();
    };
  }, [product, reviews, lang]);

  if (!product) return null;

  const catObj = getCategoryById(product.category);

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    setReviewErrorMsg('');
    setReviewSuccessMsg('');

    if (!reviewForm.authorName.trim() || !reviewForm.comment.trim()) {
      setReviewErrorMsg(tpd.nameCommentRequired || 'Veuillez renseigner votre nom et votre commentaire.');
      return;
    }

    setIsSubmittingReview(true);
    try {
      const payload = {
        ...reviewForm,
        photos: reviewPhotos
      };
      const res = await apiSubmitProductReview(product.id, payload);
      if (res && res.success) {
        const localCommerce = LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr;
        const isPending = res.status === 'pending' || res.review?.status === 'pending';
        setReviewSuccessMsg(isPending
          ? localCommerce.pending
          : (res.message || tpd.reviewSaved || 'Votre avis a été enregistré.'));
        if (res.review && !isPending) {
          setReviews((prev) => [res.review, ...prev]);
        }
        if (res.stats) {
          setReviewStats(res.stats);
        }
        setReviewForm({
          rating: 5,
          authorName: '',
          authorEmail: '',
          orderNumber: '',
          title: '',
          comment: ''
        });
        setReviewPhotos([]);
        setTimeout(() => {
          setShowReviewForm(false);
          setReviewSuccessMsg('');
        }, 3500);
      } else {
        setReviewErrorMsg(res?.error || tpd.reviewPublishError || 'Erreur lors de la publication.');
      }
    } catch (err) {
      setReviewErrorMsg(tpd.reviewNetworkError || 'Erreur réseau lors de la publication.');
    } finally {
      setIsSubmittingReview(false);
    }
  };

  const handleVoteHelpful = async (reviewId) => {
    if (votedHelpfulIds.has(reviewId)) return;
    setVotedHelpfulIds((prev) => new Set([...prev, reviewId]));
    try {
      const res = await apiVoteReviewHelpful(reviewId);
      if (res && res.success) {
        setReviews((prev) =>
          prev.map((r) =>
            r.id === reviewId ? { ...r, helpful_count: res.helpfulCount } : r
          )
        );
      }
    } catch (err) {
      console.warn('Helpful vote error:', err);
    }
  };

  // Bundle product resolution if any
  const bundleProduct = product.bundleWith
    ? PRODUCTS.find((p) => p.id === product.bundleWith)
    : null;

  const discountPercent = product.compareAtPrice && product.compareAtPrice > product.price
    ? Math.round(((product.compareAtPrice - product.price) / product.compareAtPrice) * 100)
    : 0;
  const hasReviews = reviewStats.totalReviews > 0 && reviewStats.averageRating != null;
  const displayBadge = product.badge === 'Best Seller'
    ? (tp.bestSeller || 'Sélection')
    : product.badge === 'New'
      ? (tp.newBadge || 'Nouveau')
      : null;

  const handleStockAlert = async (e) => {
    e.preventDefault();
    const localCommerce = LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr;
    setStockAlertMsg('');
    setStockAlertError('');
    setStockAlertSubmitting(true);
    try {
      const res = await fetch('/api/alerts/back-in-stock', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: stockAlertEmail.trim(),
          productId: product.id,
          consent: stockAlertConsent
        })
      });
      const data = await res.json().catch(() => null);
      if (res.ok && data && data.success) {
        setStockAlertMsg(data.message || localCommerce.alertDone);
        setStockAlertEmail('');
        setStockAlertConsent(false);
      } else {
        setStockAlertError((data && data.error) || localCommerce.alertError);
      }
    } catch {
      setStockAlertError(localCommerce.alertError);
    } finally {
      setStockAlertSubmitting(false);
    }
  };

  const handleAddToCartWithVariants = () => {
    const variantInfo = {
      size: selectedSize,
      color: selectedColor
    };
    onAddToCart(product, quantity, variantInfo);
  };

  const handleDirectCheckoutWithVariants = () => {
    const variantInfo = {
      size: selectedSize,
      color: selectedColor
    };
    onDirectCheckout(product, quantity, variantInfo);
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="product-detail-modal" onClick={(e) => e.stopPropagation()}>
        {/* Close Button */}
        <button type="button" className="modal-close-btn modal-close-solid" onClick={onClose} aria-label={tpd.close || 'Fermer'} title={tpd.close || 'Fermer'}>
          <X size={20} />
        </button>

        <div className="modal-scroll-content" ref={scrollContentRef}>
          <div className="pdp-grid">
            {/* Gallery Column */}
            <div className="pdp-gallery">
              <div
                className="pdp-main-image-wrap"
                onTouchStart={handleTouchStart}
                onTouchEnd={handleTouchEnd}
              >
                <picture style={{ display: 'contents' }}>
                  {selectedImage && /\.(jpe?g|png)$/i.test(selectedImage) && (
                    <source srcSet={selectedImage.replace(/\.(jpe?g|png)$/i, '.webp')} type="image/webp" />
                  )}
                  <img
                    src={selectedImage}
                    alt={getProductName(product, lang)}
                    className="pdp-main-image"
                    onError={(e) => {
                      e.currentTarget.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80';
                    }}
                  />
                </picture>

                {galleryList.length > 1 && (
                  <>
                    <button
                      type="button"
                      className="pdp-nav-btn prev"
                      onClick={(e) => {
                        e.stopPropagation();
                        handlePrevImage();
                      }}
                      aria-label={tpd.previousImage || 'Image précédente'}
                      title={tpd.previousImage || 'Image précédente'}
                    >
                      <ChevronLeft size={20} />
                    </button>
                    <button
                      type="button"
                      className="pdp-nav-btn next"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleNextImage();
                      }}
                      aria-label={tpd.nextImage || 'Image suivante'}
                      title={tpd.nextImage || 'Image suivante'}
                    >
                      <ChevronRight size={20} />
                    </button>
                    <div className="pdp-gallery-counter">
                      {currentGalleryIndex + 1} / {galleryList.length}
                    </div>
                  </>
                )}
              </div>

              {galleryList.length > 1 && (
                <div className="pdp-dots" aria-hidden="true">
                  {galleryList.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className={`pdp-dot ${selectedImage === img ? 'active' : ''}`}
                      onClick={() => setSelectedImage(img)}
                      aria-label={`${tpd.goToPhoto || 'Aller à l’image'} ${idx + 1}`}
                    />
                  ))}
                </div>
              )}

              {galleryList.length > 1 && (
                <div className="pdp-thumbs" role="tablist" aria-label={tpd.galleryLabel || 'Galerie photos du produit'}>
                  {galleryList.map((img, idx) => (
                    <button
                      key={idx}
                      type="button"
                      role="tab"
                      aria-selected={selectedImage === img}
                      className={`pdp-thumb-btn ${selectedImage === img ? 'active' : ''}`}
                      onClick={() => setSelectedImage(img)}
                      title={`${tpd.showPhoto || 'Afficher la photo'} ${idx + 1}`}
                    >
                      <picture style={{ display: 'contents' }}>
                        {img && /\.(jpe?g|png)$/i.test(img) && (
                          <source srcSet={img.replace(/\.(jpe?g|png)$/i, '.webp')} type="image/webp" />
                        )}
                        <img
                          src={img}
                          alt={`${getProductName(product, lang)} ${idx + 1}`}
                          className="pdp-thumb-img"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                        />
                      </picture>
                    </button>
                  ))}
                </div>
              )}

              {/* EU Stock Reassurance Micro-banner */}
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.6rem',
                  padding: '0.75rem',
                  backgroundColor: '#ecfdf5',
                  borderRadius: '10px',
                  border: '1px solid #a7f3d0',
                  color: '#065f46',
                  fontSize: '0.8125rem',
                  fontWeight: 600
                }}
              >
                <Truck size={16} />
                <span>
                  {tpd.trackedDeliveryNote || 'Livraison suivie en Europe (5 à 9 jours ouvrés)'}
                </span>
              </div>
            </div>

            {/* Details Column */}
            <div className="pdp-details">
              {/* Category & Badges */}
              <div className="pdp-category-row" style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '0.5rem', flexWrap: 'wrap' }}>
                <span className="pdp-category-tag pdp-category-pill-oneline">
                  {catObj ? getCategoryName(catObj, lang) : (product.categoryLabel || product.category)}
                </span>
                {hasReviews ? (
                  <div className="product-rating">
                    <Star size={14} className="stars-icon" />
                    <span style={{ fontWeight: 700 }}>{Number(reviewStats.averageRating).toFixed(1)}</span>
                    <span>({reviewStats.totalReviews} {tp.reviews || 'reviews'})</span>
                  </div>
                ) : (
                  <span className="pdp-no-reviews-compact" style={{ fontSize: '0.8125rem', color: '#64748b' }}>
                    {tpd.noReviewsYet || tp.noReviewsYet || 'Aucun avis pour le moment'}
                  </span>
                )}
                {displayBadge && (
                  <span className="product-badge" style={{ position: 'static' }}>
                    {displayBadge}
                  </span>
                )}
              </div>

              <h2 className="pdp-title pdp-title-clamp">{getProductName(product, lang)}</h2>

              {/* Pricing */}
              <div className="pdp-price-box" style={{ flexWrap: 'wrap', alignItems: 'baseline', gap: '0.5rem' }}>
                <span className="pdp-current-price">{formatPrice(product.price)}</span>
                {product.compareAtPrice && product.compareAtPrice > product.price && (
                  <>
                    <span className="pdp-old-price">{formatPrice(product.compareAtPrice)}</span>
                    <span className="pdp-save-badge">{tpd.saveBadge || 'Économisez'} {discountPercent}%</span>
                  </>
                )}
                <span style={{ fontSize: '0.8125rem', color: '#667085', fontWeight: 500 }}>
                  {tpd.vatShippingNote || 'TTC (TVA incluse) • Livraison offerte dès 40 €'}
                </span>
              </div>

              {/* Short Description */}
              <p style={{ fontSize: '0.9375rem', color: '#475569', marginBottom: '1.25rem', lineHeight: 1.5 }}>
                {getProductShortDescription(product, lang)}
              </p>

              {/* FASHION VARIANTS: Colors & Sizes */}
              {product.colors && product.colors.length > 0 && (
                <div className="pdp-variant-block">
                  <div className="pdp-variant-header">
                    <span className="pdp-variant-label">{tpd.color || 'Couleur :'}</span>
                    <span className="pdp-variant-chosen">{selectedColor}</span>
                  </div>
                  <div className="pdp-color-swatches">
                    {product.colors.map((c, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`pdp-color-swatch ${selectedColor === c.name ? 'active' : ''}`}
                        style={{ backgroundColor: c.hex }}
                        onClick={() => setSelectedColor(c.name)}
                        title={c.name}
                        aria-label={`Color ${c.name}`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {product.sizes && product.sizes.length > 0 && (
                <div className="pdp-variant-block">
                  <div className="pdp-variant-header">
                    <span className="pdp-variant-label">{tpd.size || 'Taille :'}</span>
                    <span className="pdp-variant-chosen">{selectedSize}</span>
                  </div>
                  <div className="pdp-size-chips">
                    {product.sizes.map((s, i) => (
                      <button
                        key={i}
                        type="button"
                        className={`pdp-size-chip ${selectedSize === s ? 'active' : ''}`}
                        onClick={() => setSelectedSize(s)}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Bullet Benefits */}
              {getProductBenefits(product, lang).length > 0 && (
                <ul className="pdp-benefits-list">
                  {getProductBenefits(product, lang).map((b, i) => (
                    <li key={i} className="pdp-benefit-item">
                      <Check size={16} className="pdp-check-icon" />
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              )}

              {/* Quantity & Actions */}
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginBottom: '1.5rem', marginTop: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
                  <span style={{ fontSize: '0.875rem', fontWeight: 600 }}>{tpd.quantity || 'Quantité :'}</span>
                  <div className="qty-control">
                    <button
                      className="qty-btn"
                      onClick={() => setQuantity(Math.max(1, quantity - 1))}
                      aria-label="-"
                    >
                      -
                    </button>
                    <span className="qty-val">{quantity}</span>
                    <button
                      className="qty-btn"
                      onClick={() => setQuantity(quantity + 1)}
                      aria-label="+"
                    >
                      +
                    </button>
                  </div>
                </div>

                <div className="pdp-actions-grid">
                  <button
                    className="btn btn-primary"
                    onClick={handleAddToCartWithVariants}
                  >
                    <ShoppingBag size={18} />
                    <span>{tpd.addToCart || tp.addToCart || 'Ajouter au panier'}</span>
                  </button>

                  <button
                    className="btn btn-secondary pdp-btn-buy"
                    onClick={handleDirectCheckoutWithVariants}
                  >
                    <Zap size={18} color="#fbbf24" />
                    <span>{tpd.buyNow || tp.buyNow || 'Acheter maintenant'}</span>
                  </button>
                </div>

                {product.stock === 0 && (
                  <form
                    onSubmit={handleStockAlert}
                    style={{
                      display: 'flex', flexDirection: 'column', gap: '0.5rem',
                      border: '1px solid #e2e8f0', borderRadius: '10px',
                      padding: '0.85rem', boxSizing: 'border-box', minWidth: 0
                    }}
                  >
                    <strong style={{ fontSize: '0.875rem' }}>
                      {(LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr).outOfStock}
                    </strong>
                    <span style={{ fontSize: '0.8125rem', color: '#475569' }}>
                      {(LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr).alertTitle}
                    </span>
                    <input
                      type="email"
                      required
                      autoComplete="email"
                      placeholder={(LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr).alertEmail}
                      className="form-input"
                      style={{ width: '100%', minWidth: 0, minHeight: 44, boxSizing: 'border-box' }}
                      value={stockAlertEmail}
                      onChange={(e) => setStockAlertEmail(e.target.value)}
                    />
                    <label style={{ display: 'flex', gap: '0.5rem', alignItems: 'flex-start', fontSize: '0.8125rem', color: '#475569', minHeight: 44 }}>
                      <input
                        type="checkbox"
                        required
                        checked={stockAlertConsent}
                        onChange={(e) => setStockAlertConsent(e.target.checked)}
                        style={{ width: 20, height: 20, flexShrink: 0, marginTop: 2 }}
                      />
                      <span>{(LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr).alertConsent}</span>
                    </label>
                    {stockAlertMsg && (
                      <p style={{ fontSize: '0.8125rem', color: '#065f46', margin: 0 }}>{stockAlertMsg}</p>
                    )}
                    {stockAlertError && (
                      <p style={{ fontSize: '0.8125rem', color: '#b91c1c', margin: 0 }}>{stockAlertError}</p>
                    )}
                    <button
                      type="submit"
                      className="btn btn-secondary"
                      disabled={stockAlertSubmitting}
                      style={{ minHeight: 44, width: '100%' }}
                    >
                      {(LOCAL_COMMERCE[lang] || LOCAL_COMMERCE.fr).alertButton}
                    </button>
                  </form>
                )}

                {onToggleCompare && (
                  <div className="pdp-compare-action-wrap">
                    <button
                      type="button"
                      className={`pdp-compare-action-btn ${isCompared ? 'active' : ''}`}
                      onClick={() => onToggleCompare(product.id)}
                    >
                      <ArrowLeftRight size={16} />
                      <span>{isCompared ? (tpd.compareRemove || 'Retirer du comparateur') : (tpd.compareAdd || 'Ajouter au comparateur')}</span>
                    </button>
                    {isCompared && onOpenCompare && (
                      <button
                        type="button"
                        className="pdp-compare-view-link"
                        onClick={onOpenCompare}
                      >
                        {tpd.openCompare || 'Ouvrir le comparateur ➔'}
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Micro-Reassurance Icons */}
              <div
                onClick={onOpenReassurance}
                title={t.nav?.guarantees || 'Garanties'}
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '0.5rem',
                  padding: '0.75rem',
                  backgroundColor: '#f8fafc',
                  borderRadius: '8px',
                  border: '1px solid #e2e8f0',
                  textAlign: 'center',
                  fontSize: '0.75rem',
                  color: '#475569',
                  marginBottom: '1.5rem',
                  cursor: onOpenReassurance ? 'pointer' : 'default',
                  transition: 'background-color 150ms ease'
                }}
              >
                <div>
                  <Truck size={16} style={{ margin: '0 auto 2px', color: '#1e3a8a' }} />
                  <div style={{ fontWeight: 600 }}>{tpd.expressEU || 'Livré en 5 à 9 jours ouvrés'}</div>
                </div>
                <div>
                  <ShieldCheck size={16} style={{ margin: '0 auto 2px', color: '#10b981' }} />
                  <div style={{ fontWeight: 600 }}>{tpd.warranty2y || 'Garantie 2 ans'}</div>
                </div>
                <div>
                  <RotateCcw size={16} style={{ margin: '0 auto 2px', color: '#ea580c' }} />
                  <div style={{ fontWeight: 600 }}>{tpd.returns14d || 'Retours 14 jours'}</div>
                </div>
              </div>

              {/* Specs Table */}
              {(() => {
                const specEntries = getLocalizedSpecEntries(
                  product,
                  lang,
                  catObj ? getCategoryName(catObj, lang) : (product.categoryLabel || product.category)
                );
                if (specEntries.length === 0) return null;
                return (
                  <div style={{ marginBottom: '1.5rem' }}>
                    <h4 style={{ fontSize: '0.875rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                      {tpd.specsTitle || 'Caractéristiques'}
                    </h4>
                    <table className="pdp-specs-table" style={{ width: '100%', fontSize: '0.8125rem', borderCollapse: 'collapse' }}>
                      <tbody>
                        {specEntries.map(([key, val]) => (
                          <tr key={key} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td className="pdp-spec-key" style={{ padding: '0.4rem 0', color: '#64748b', fontWeight: 500, width: '40%' }}>
                              {key}
                            </td>
                            <td className="pdp-spec-value" style={{ padding: '0.4rem 0', fontWeight: 600, color: '#1e293b' }}>
                              {val}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })()}

              {/* Accordion FAQ */}
              {getProductFaq(product, lang).length > 0 && (
                <div style={{ marginBottom: '1.5rem' }}>
                  <h4 style={{ fontSize: '0.875rem', fontWeight: 700, marginBottom: '0.5rem' }}>
                    {tpd.faqTitle || 'Questions fréquentes'}
                  </h4>
                  {getProductFaq(product, lang).map((item, idx) => {
                    const isOpen = openFaqIndex === idx;
                    return (
                      <div key={idx} className="accordion-item">
                        <button
                          className="accordion-trigger"
                          onClick={() => setOpenFaqIndex(isOpen ? -1 : idx)}
                        >
                          <span>{item.q}</span>
                          {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                        </button>
                        {isOpen && <div className="accordion-content">{item.a}</div>}
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Verified Customer Reviews Section */}
              <div className="pdp-reviews-section" style={{
                marginTop: '1.5rem',
                marginBottom: '1.5rem',
                padding: '1.25rem',
                backgroundColor: '#f8fafc',
                borderRadius: '12px',
                border: '1px solid #e2e8f0'
              }}>
                {/* Header with aggregate score & action */}
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '0.25rem' }}>
                      <h4 style={{ fontSize: '1rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                        {tpd.reviewsTitle || 'Avis clients vérifiés'}
                      </h4>
                      <span style={{ fontSize: '0.75rem', background: '#ecfdf5', color: '#059669', padding: '0.15rem 0.5rem', borderRadius: '9999px', fontWeight: 700 }}>
                        ✓ EU
                      </span>
                    </div>
                    <p style={{ fontSize: '0.8125rem', color: '#667085', margin: 0 }}>
                      {tpd.reviewsIntro || 'Avis publiés directement par nos acheteurs.'}
                    </p>
                  </div>

                  <button
                    type="button"
                    className="btn btn-outline btn-sm"
                    onClick={() => setShowReviewForm((prev) => !prev)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '0.4rem',
                      fontSize: '0.8125rem',
                      borderColor: '#2272FF',
                      color: '#2272FF',
                      background: '#ffffff',
                      fontWeight: 600
                    }}
                  >
                    <Edit3 size={14} />
                    <span>{showReviewForm ? (t.nav?.close || 'Fermer') : (tpd.writeReview || 'Donner mon avis')}</span>
                  </button>
                </div>

                {/* Overall Score & Rating Breakdown Grid (only with real reviews) */}
                {hasReviews ? (
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'minmax(110px, 1fr) 2fr',
                  gap: '1rem',
                  alignItems: 'center',
                  padding: '1rem',
                  background: '#ffffff',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  marginBottom: '1.25rem'
                }}>
                  <div style={{ textAlign: 'center' }}>
                    <div style={{ fontSize: '2.25rem', fontWeight: 900, color: '#1e3a8a', lineHeight: 1 }}>
                      {Number(reviewStats.averageRating).toFixed(1)}
                    </div>
                    {(
                      <div style={{ display: 'flex', justifyContent: 'center', gap: '2px', margin: '0.35rem 0' }}>
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            size={16}
                            fill={star <= Math.round(reviewStats.averageRating) ? '#f59e0b' : 'none'}
                            color="#f59e0b"
                          />
                        ))}
                      </div>
                    )}
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>
                      {`${reviewStats.totalReviews} ${tp.reviews || 'avis'}`}
                    </div>
                  </div>

                  {/* Distribution Bars */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                    {[5, 4, 3, 2, 1].map((starNum) => {
                      const count = reviewStats.distribution?.[starNum] || 0;
                      const pct = reviewStats.totalReviews > 0
                        ? Math.round((count / reviewStats.totalReviews) * 100)
                        : 0;
                      return (
                        <div key={starNum} style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.75rem' }}>
                          <span style={{ width: '22px', textAlign: 'right', fontWeight: 600, color: '#475569' }}>
                            {starNum}★
                          </span>
                          <div style={{ flex: 1, height: '6px', background: '#f1f5f9', borderRadius: '9999px', overflow: 'hidden' }}>
                            <div style={{ width: `${pct}%`, height: '100%', background: '#f59e0b', borderRadius: '9999px' }} />
                          </div>
                          <span style={{ width: '28px', color: '#94a3b8', fontSize: '0.7rem' }}>
                            {pct}%
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
                ) : (
                  !isLoadingReviews && (
                    <p className="pdp-no-reviews-compact" style={{ fontSize: '0.875rem', color: '#64748b', margin: '0 0 1rem' }}>
                      {tpd.noReviewsForItem || 'Aucun avis pour cet article pour le moment.'}
                    </p>
                  )
                )}

                {/* Interactive Review Submission Form */}
                {showReviewForm && (
                  <form onSubmit={handleSubmitReview} style={{
                    background: '#ffffff',
                    border: '1px solid #bfdbfe',
                    borderRadius: '10px',
                    padding: '1.25rem',
                    marginBottom: '1.25rem'
                  }}>
                    <h5 style={{ fontSize: '0.9375rem', fontWeight: 800, color: '#1e3a8a', marginBottom: '0.75rem' }}>
                      {tpd.shareExperience || 'Partager votre retour d’expérience'}
                    </h5>

                    {/* Star Picker */}
                    <div style={{ marginBottom: '1rem' }}>
                      <label style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.35rem', color: '#334155' }}>
                        {tpd.yourRating || 'Votre note globale * :'}
                      </label>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                        {[1, 2, 3, 4, 5].map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => setReviewForm((f) => ({ ...f, rating: s }))}
                            onMouseEnter={() => setHoverRating(s)}
                            onMouseLeave={() => setHoverRating(0)}
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '2px',
                              lineHeight: 1
                            }}
                            title={`${s} ${tpd.starsOf5 || 'étoiles sur 5'}`}
                          >
                            <Star
                              size={24}
                              fill={(hoverRating || reviewForm.rating) >= s ? '#f59e0b' : 'none'}
                              color="#f59e0b"
                              strokeWidth={1.5}
                            />
                          </button>
                        ))}
                        <span style={{ fontSize: '0.8125rem', fontWeight: 700, marginLeft: '0.5rem', color: '#f59e0b' }}>
                          {(hoverRating || reviewForm.rating)} / 5
                        </span>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '0.75rem', marginBottom: '0.75rem' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', color: '#475569' }}>
                          {tpd.nameLabel || 'Votre nom ou prénom * :'}
                        </label>
                        <input
                          type="text"
                          required
                          placeholder={tpd.namePlaceholder || 'Ex : Sophie M.'}
                          className="form-input"
                          value={reviewForm.authorName}
                          onChange={(e) => setReviewForm({ ...reviewForm, authorName: e.target.value })}
                          style={{ fontSize: '0.8125rem', padding: '0.5rem 0.75rem' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', color: '#475569' }}>
                          {tpd.emailLabel || 'Adresse e-mail (non publiée) :'}
                        </label>
                        <input
                          type="email"
                          placeholder="sophie@example.com"
                          className="form-input"
                          value={reviewForm.authorEmail}
                          onChange={(e) => setReviewForm({ ...reviewForm, authorEmail: e.target.value })}
                          style={{ fontSize: '0.8125rem', padding: '0.5rem 0.75rem' }}
                        />
                      </div>

                      <div>
                        <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', color: '#475569' }}>
                          {tpd.orderLabel || 'N° de commande (optionnel) :'}
                        </label>
                        <input
                          type="text"
                          placeholder="EU-184150"
                          className="form-input"
                          value={reviewForm.orderNumber}
                          onChange={(e) => setReviewForm({ ...reviewForm, orderNumber: e.target.value })}
                          style={{ fontSize: '0.8125rem', padding: '0.5rem 0.75rem' }}
                        />
                      </div>
                    </div>

                    <div style={{ marginBottom: '0.75rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', color: '#475569' }}>
                        {tpd.reviewTitleLabel || 'Titre de votre avis :'}
                      </label>
                      <input
                        type="text"
                        placeholder={tpd.titlePlaceholder || 'Ex : Confort exceptionnel et expédition rapide !'}
                        className="form-input"
                        value={reviewForm.title}
                        onChange={(e) => setReviewForm({ ...reviewForm, title: e.target.value })}
                        style={{ fontSize: '0.8125rem', padding: '0.5rem 0.75rem' }}
                      />
                    </div>

                    <div style={{ marginBottom: '0.75rem' }}>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: '0.25rem', color: '#475569' }}>
                        {tpd.commentLabel || 'Votre commentaire détaillé * :'}
                      </label>
                      <textarea
                        required
                        rows={3}
                        placeholder={tpd.commentPlaceholder || 'Décrivez votre expérience d’utilisation...'}
                        className="form-input"
                        value={reviewForm.comment}
                        onChange={(e) => setReviewForm({ ...reviewForm, comment: e.target.value })}
                        style={{ fontSize: '0.8125rem', padding: '0.5rem 0.75rem', width: '100%' }}
                      />
                    </div>

                    {/* Customer Real Photo Upload Dropzone */}
                    <div style={{ marginBottom: '1rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.35rem' }}>
                        <label style={{ fontSize: '0.75rem', fontWeight: 600, color: '#475569', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                          <Camera size={14} color="#2563eb" />
                          <span>{tpd.photosLabel || 'Photos réelles du produit (max 3) :'}</span>
                        </label>
                        <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                          {reviewPhotos.length} / 3
                        </span>
                      </div>

                      {/* Dropzone & Selector */}
                      {reviewPhotos.length < 3 && (
                        <label
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: '0.85rem 1rem',
                            border: '1.5px dashed #cbd5e1',
                            borderRadius: '8px',
                            background: '#f8fafc',
                            cursor: isCompressingPhoto ? 'wait' : 'pointer',
                            transition: 'all 0.2s ease',
                            marginBottom: reviewPhotos.length > 0 ? '0.5rem' : 0
                          }}
                          className="customer-photo-dropzone"
                        >
                          <input
                            type="file"
                            accept="image/*"
                            multiple
                            disabled={isCompressingPhoto}
                            onChange={handlePhotoUpload}
                            style={{ display: 'none' }}
                          />
                          {isCompressingPhoto ? (
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#2563eb', fontSize: '0.75rem', fontWeight: 600 }}>
                              <Loader2 size={15} className="spin-icon" />
                              <span>{tpd.compressingPhoto || 'Optimisation de la photo...'}</span>
                            </div>
                          ) : (
                            <>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#334155', fontSize: '0.75rem', fontWeight: 600 }}>
                                <Camera size={16} color="#2563eb" />
                                <span>{tpd.addPhotos || 'Ajouter des photos de votre produit reçu'}</span>
                              </div>
                              <span style={{ fontSize: '0.6875rem', color: '#94a3b8', marginTop: '0.2rem' }}>
                                {tpd.addPhotosHint || 'Déballage, produit en situation. Compression automatique.'}
                              </span>
                            </>
                          )}
                        </label>
                      )}

                      {/* Thumbnail Previews */}
                      {reviewPhotos.length > 0 && (
                        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                          {reviewPhotos.map((imgUrl, pIdx) => (
                            <div
                              key={pIdx}
                              style={{
                                position: 'relative',
                                width: '64px',
                                height: '64px',
                                borderRadius: '8px',
                                overflow: 'hidden',
                                border: '1px solid #cbd5e1',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.08)'
                              }}
                            >
                              <img
                                src={imgUrl}
                                alt={`${tpd.photoPreview || 'Aperçu photo'} ${pIdx + 1}`}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveReviewPhoto(pIdx)}
                                title={tpd.removePhoto || 'Supprimer cette photo'} aria-label={tpd.removePhoto || 'Supprimer cette photo'}
                                style={{
                                  position: 'absolute',
                                  top: '2px',
                                  right: '2px',
                                  width: '20px',
                                  height: '20px',
                                  borderRadius: '50%',
                                  background: 'rgba(15, 23, 42, 0.75)',
                                  color: '#ffffff',
                                  border: 'none',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  cursor: 'pointer',
                                  padding: 0
                                }}
                              >
                                <X size={12} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    {reviewErrorMsg && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#ef4444', fontSize: '0.8125rem', marginBottom: '0.75rem' }}>
                        <AlertCircle size={14} />
                        <span>{reviewErrorMsg}</span>
                      </div>
                    )}

                    {reviewSuccessMsg && (
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', color: '#059669', fontSize: '0.8125rem', marginBottom: '0.75rem' }}>
                        <CheckCircle2 size={14} />
                        <span>{reviewSuccessMsg}</span>
                      </div>
                    )}

                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.5rem' }}>
                      <button
                        type="button"
                        className="btn btn-outline btn-sm"
                        onClick={() => setShowReviewForm(false)}
                      >
                        {tpd.cancel || 'Annuler'}
                      </button>
                      <button
                        type="submit"
                        disabled={isSubmittingReview}
                        className="btn btn-primary btn-sm"
                        style={{ display: 'inline-flex', alignItems: 'center', gap: '0.4rem' }}
                      >
                        {isSubmittingReview ? (
                          <>
                            <Loader2 size={14} className="spin-icon" />
                            <span>{tpd.publishing || 'Publication...'}</span>
                          </>
                        ) : (
                          <>
                            <CheckCircle2 size={14} />
                            <span>{tpd.publishReview || 'Publier mon avis'}</span>
                          </>
                        )}
                      </button>
                    </div>
                  </form>
                )}

                {/* Customer Photos Gallery Carousel Banner */}
                {allCustomerPhotos.length > 0 && (
                  <div style={{
                    marginBottom: '1.25rem',
                    background: '#f8fafc',
                    border: '1px solid #e2e8f0',
                    borderRadius: '12px',
                    padding: '0.875rem 1rem'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.6rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                        <Camera size={16} color="#2563eb" />
                        <span style={{ fontSize: '0.8125rem', fontWeight: 800, color: '#1e293b' }}>
                          {tpd.customerPhotos || 'Photos de nos clients'} ({allCustomerPhotos.length})
                        </span>
                      </div>
                      <span style={{ fontSize: '0.6875rem', color: '#64748b' }}>
                        {tpd.clickToEnlarge || 'Toucher pour agrandir'}
                      </span>
                    </div>

                    <div
                      style={{
                        display: 'flex',
                        gap: '0.6rem',
                        overflowX: 'auto',
                        paddingBottom: '0.25rem',
                        scrollbarWidth: 'thin'
                      }}
                      className="customer-photos-strip"
                    >
                      {allCustomerPhotos.map((photoItem, idx) => (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setLightboxIndex(idx)}
                          style={{
                            flex: '0 0 74px',
                            height: '74px',
                            borderRadius: '8px',
                            overflow: 'hidden',
                            border: '1px solid #cbd5e1',
                            padding: 0,
                            position: 'relative',
                            cursor: 'pointer',
                            background: '#0f172a'
                          }}
                          title={`${tpd.enlargePhoto || 'Agrandir la photo client'} : ${photoItem.author}`}
                          className="customer-photo-thumb-btn"
                        >
                          <img
                            src={photoItem.url}
                            alt={`${tpd.photoBy || 'Photo de'} ${photoItem.author}`}
                            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                          />
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Filter and Count Bar (only when there are reviews) */}
                {reviews.length > 0 && (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '0.5rem',
                  marginBottom: '0.875rem'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                    <button
                      type="button"
                      onClick={() => setFilterOnlyWithPhotos(false)}
                      style={{
                        padding: '0.35rem 0.75rem',
                        borderRadius: '9999px',
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        border: '1px solid',
                        borderColor: !filterOnlyWithPhotos ? '#2563eb' : '#cbd5e1',
                        background: !filterOnlyWithPhotos ? '#eff6ff' : '#ffffff',
                        color: !filterOnlyWithPhotos ? '#1d4ed8' : '#64748b',
                        cursor: 'pointer',
                        transition: 'all 0.15s'
                      }}
                    >
                      {tpd.allReviews || 'Tous les avis'} ({reviews.length})
                    </button>
                    {allCustomerPhotos.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setFilterOnlyWithPhotos(true)}
                        style={{
                          padding: '0.35rem 0.75rem',
                          borderRadius: '9999px',
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          border: '1px solid',
                          borderColor: filterOnlyWithPhotos ? '#2563eb' : '#cbd5e1',
                          background: filterOnlyWithPhotos ? '#eff6ff' : '#ffffff',
                          color: filterOnlyWithPhotos ? '#1d4ed8' : '#64748b',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '0.35rem',
                          transition: 'all 0.15s'
                        }}
                      >
                        <Camera size={13} />
                        <span>{tpd.withPhotos || 'Avec photos'} ({reviews.filter(r => (Array.isArray(r.photos) ? r.photos.length : (JSON.parse(r.photos_json || '[]')).length) > 0).length})</span>
                      </button>
                    )}
                  </div>
                </div>
                )}

                {/* Reviews List */}
                {isLoadingReviews ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem', color: '#64748b' }}>
                    <Loader2 size={24} className="spin-icon" style={{ margin: '0 auto 0.5rem' }} />
                    <span style={{ fontSize: '0.8125rem' }}>
                      {tpd.loadingReviews || 'Chargement des avis...'}
                    </span>
                  </div>
                ) : (filterOnlyWithPhotos ? reviews.filter(r => (Array.isArray(r.photos) ? r.photos.length : (JSON.parse(r.photos_json || '[]')).length) > 0) : reviews).length === 0 ? (
                  filterOnlyWithPhotos ? (
                  <div style={{ textAlign: 'center', padding: '1.5rem', background: '#ffffff', borderRadius: '10px', color: '#64748b' }}>
                    <MessageSquare size={28} style={{ margin: '0 auto 0.5rem', color: '#94a3b8' }} />
                    <p style={{ margin: 0, fontSize: '0.875rem' }}>
                      {filterOnlyWithPhotos
                        ? (tpd.noPhotoReviews || 'Aucun avis avec photo pour le moment.')
                        : (tpd.noReviewsForItem || 'Aucun avis pour cet article pour le moment.')}
                    </p>
                  </div>
                  ) : null
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                    {(filterOnlyWithPhotos ? reviews.filter(r => (Array.isArray(r.photos) ? r.photos.length : (JSON.parse(r.photos_json || '[]')).length) > 0) : reviews).map((rev) => {
                      const dateLocale = lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB';
                      const revDate = rev.created_at
                        ? new Date(rev.created_at).toLocaleDateString(dateLocale, { day: 'numeric', month: 'short', year: 'numeric' })
                        : '';

                      const hasVoted = votedHelpfulIds.has(rev.id);

                      const revPhotos = Array.isArray(rev.photos)
                        ? rev.photos
                        : (() => {
                          try {
                            return JSON.parse(rev.photos_json || '[]');
                          } catch {
                            return [];
                          }
                        })();

                      return (
                        <div
                          key={rev.id}
                          style={{
                            background: '#ffffff',
                            borderRadius: '10px',
                            padding: '1rem',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                          }}
                        >
                          {/* Review Header */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.4rem' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                              <div style={{
                                width: '32px',
                                height: '32px',
                                borderRadius: '50%',
                                background: '#eff6ff',
                                color: '#2563eb',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: 700,
                                fontSize: '0.8125rem'
                              }}>
                                {(rev.author_name || 'U').charAt(0).toUpperCase()}
                              </div>
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                                  <strong style={{ fontSize: '0.875rem', color: '#0f172a' }}>{rev.author_name}</strong>
                                  {Boolean(rev.is_verified_buyer) && (
                                    <span style={{ fontSize: '0.6875rem', background: '#ecfdf5', color: '#059669', padding: '0.1rem 0.4rem', borderRadius: '4px', fontWeight: 600 }}>
                                      ✓ {tpd.verifiedPurchase || 'Achat vérifié UE'}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '0.6875rem', color: '#94a3b8' }}>
                                  {tpd.postedOn || 'Avis posté le'} {revDate}
                                </div>
                              </div>
                            </div>

                            {/* Star Rating */}
                            <div style={{ display: 'flex', gap: '2px' }}>
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  size={14}
                                  fill={star <= rev.rating ? '#f59e0b' : 'none'}
                                  color="#f59e0b"
                                />
                              ))}
                            </div>
                          </div>

                          {/* Review Content */}
                          {rev.title && (
                            <h6 style={{ fontSize: '0.875rem', fontWeight: 700, color: '#1e293b', margin: '0.35rem 0' }}>
                              {rev.title}
                            </h6>
                          )}
                          <p style={{ fontSize: '0.8125rem', color: '#475569', lineHeight: 1.5, margin: '0.25rem 0 0.5rem' }}>
                            {rev.comment}
                          </p>

                          {/* Real Customer Photos Attached */}
                          {revPhotos && revPhotos.length > 0 && (
                            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', margin: '0.5rem 0 0.75rem' }}>
                              {revPhotos.map((pUrl, pIdx) => {
                                const globalIdx = allCustomerPhotos.findIndex(cp => cp.url === pUrl);
                                return (
                                  <button
                                    key={pIdx}
                                    type="button"
                                    onClick={() => setLightboxIndex(globalIdx !== -1 ? globalIdx : 0)}
                                    style={{
                                      width: '64px',
                                      height: '64px',
                                      borderRadius: '8px',
                                      overflow: 'hidden',
                                      border: '1px solid #cbd5e1',
                                      padding: 0,
                                      position: 'relative',
                                      cursor: 'pointer',
                                      background: '#0f172a'
                                    }}
                                    title={tpd.enlargePhoto || 'Agrandir la photo client'}
                                    className="customer-review-photo-btn"
                                  >
                                    <img
                                      src={pUrl}
                                      alt={`${tpd.photoPreview || 'Photo'} ${pIdx + 1} : ${rev.author_name}`}
                                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          )}

                          {/* Helpful Counter */}
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', borderTop: '1px solid #f1f5f9', paddingTop: '0.5rem' }}>
                            <button
                              type="button"
                              onClick={() => handleVoteHelpful(rev.id)}
                              disabled={hasVoted}
                              style={{
                                background: 'none',
                                border: 'none',
                                cursor: hasVoted ? 'default' : 'pointer',
                                fontSize: '0.75rem',
                                color: hasVoted ? '#059669' : '#64748b',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '0.35rem',
                                padding: '0.2rem 0.4rem',
                                fontWeight: 600
                              }}
                            >
                              <ThumbsUp size={13} color={hasVoted ? '#059669' : '#64748b'} />
                              <span>{tpd.helpful || 'Utile'} ({rev.helpful_count || 0})</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Cross-sell Bundle Suggestion */}
              {bundleProduct && (
                <div
                  style={{
                    backgroundColor: '#fff7ed',
                    border: '1px solid #fed7aa',
                    borderRadius: '12px',
                    padding: '1rem',
                    marginTop: '0.5rem'
                  }}
                >
                  <div
                    style={{
                      fontSize: '0.75rem',
                      fontWeight: 800,
                      color: '#c2410c',
                      textTransform: 'uppercase',
                      marginBottom: '0.35rem'
                    }}
                  >
                    {tpd.frequentlyPaired || 'Complément utile'}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <img
                      src={bundleProduct.image}
                      alt={getProductName(bundleProduct, lang)}
                      style={{ width: 56, height: 56, borderRadius: '8px', objectFit: 'contain', background: '#fff', padding: '4px' }}
                      onError={(e) => {
                        e.currentTarget.src = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=800&q=80';
                      }}
                    />
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: '0.8125rem', fontWeight: 700 }}>
                        + {getProductName(bundleProduct, lang)}
                      </div>
                      <div style={{ fontSize: '0.75rem', color: '#9a3412' }}>
                        <strong>{formatPrice(bundleProduct.price)}</strong>
                      </div>
                    </div>
                    <button
                      className="btn btn-primary btn-sm"
                      onClick={() => onAddToCart(bundleProduct, 1)}
                    >
                      <Plus size={14} />
                      {tp.addToCartShort || tp.addToCart || 'Ajouter'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Sticky Mobile Add-to-Cart Bar */}
          <div className="pdp-mobile-sticky-bar">
            <div className="pdp-mobile-sticky-info">
              <div className="pdp-mobile-sticky-name pdp-sticky-title-clamp" title={getProductName(product, lang)}>{getProductName(product, lang)}</div>
              <div className="pdp-mobile-sticky-price">{formatPrice(product.price)}</div>
            </div>
            <button
              type="button"
              className="btn btn-primary pdp-mobile-sticky-btn"
              onClick={handleAddToCartWithVariants}
            >
              <ShoppingBag size={16} />
              <span>{tpd.addToCart || tp.addToCart || 'Ajouter au panier'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Real Customer Photos Lightbox Modal */}
      {lightboxIndex !== null && allCustomerPhotos[lightboxIndex] && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={tpd.photoViewerLabel || 'Visionneuse de photo client'}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 100000,
            background: 'rgba(15, 23, 42, 0.94)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            animation: 'fadeIn 0.2s ease-out'
          }}
          onClick={() => setLightboxIndex(null)}
        >
          {/* Lightbox Container */}
          <div
            style={{
              position: 'relative',
              maxWidth: '840px',
              width: '100%',
              maxHeight: '92vh',
              display: 'flex',
              flexDirection: 'column',
              background: '#0f172a',
              borderRadius: '16px',
              border: '1px solid rgba(255,255,255,0.12)',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.8)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Lightbox Header */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '0.85rem 1.25rem',
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              background: 'rgba(30, 41, 59, 0.75)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                <Camera size={16} color="#60a5fa" />
                <span style={{ fontSize: '0.875rem', fontWeight: 700, color: '#f8fafc' }}>
                  {tpd.customerPhoto || 'Photo client réelle'} • {lightboxIndex + 1} {tpd.photoOf || 'sur'} {allCustomerPhotos.length}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                style={{
                  background: 'rgba(255,255,255,0.1)',
                  border: 'none',
                  color: '#ffffff',
                  borderRadius: '50%',
                  width: '32px',
                  height: '32px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  transition: 'background 0.2s'
                }}
                title={tpd.close || 'Fermer'} aria-label={tpd.close || 'Fermer'}
              >
                <X size={18} />
              </button>
            </div>

            {/* Lightbox Main Image & Navigation Arrows */}
            <div style={{
              position: 'relative',
              flex: 1,
              minHeight: '340px',
              maxHeight: '62vh',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              background: '#020617',
              overflow: 'hidden'
            }}>
              <img
                src={allCustomerPhotos[lightboxIndex].url}
                alt={`${tpd.photoBy || 'Photo de'} ${allCustomerPhotos[lightboxIndex].author}`}
                style={{
                  maxWidth: '100%',
                  maxHeight: '62vh',
                  objectFit: 'contain'
                }}
              />

              {allCustomerPhotos.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIndex((prev) => (prev - 1 + allCustomerPhotos.length) % allCustomerPhotos.length);
                    }}
                    style={{
                      position: 'absolute',
                      left: '14px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'rgba(15, 23, 42, 0.8)',
                      color: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '50%',
                      width: '42px',
                      height: '42px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
                    }}
                    title={tpd.previousImage || 'Image précédente'}
                  >
                    <ChevronLeft size={24} />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setLightboxIndex((prev) => (prev + 1) % allCustomerPhotos.length);
                    }}
                    style={{
                      position: 'absolute',
                      right: '14px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: 'rgba(15, 23, 42, 0.8)',
                      color: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.2)',
                      borderRadius: '50%',
                      width: '42px',
                      height: '42px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      boxShadow: '0 4px 6px rgba(0,0,0,0.3)'
                    }}
                    title={tpd.nextImage || 'Image suivante'}
                  >
                    <ChevronRight size={24} />
                  </button>
                </>
              )}
            </div>

            {/* Lightbox Footer with Reviewer Details */}
            <div style={{
              padding: '1rem 1.25rem',
              background: '#0f172a',
              borderTop: '1px solid rgba(255,255,255,0.08)'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '0.35rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                  <strong style={{ color: '#f8fafc', fontSize: '0.875rem' }}>
                    {allCustomerPhotos[lightboxIndex].author}
                  </strong>
                  {allCustomerPhotos[lightboxIndex].isVerified && (
                    <span style={{ fontSize: '0.6875rem', background: 'rgba(5, 150, 105, 0.25)', color: '#34d399', padding: '0.15rem 0.45rem', borderRadius: '4px', fontWeight: 600 }}>
                      ✓ {tpd.verifiedPurchase || 'Achat vérifié UE'}
                    </span>
                  )}
                  {allCustomerPhotos[lightboxIndex].date && (
                    <span style={{ fontSize: '0.7rem', color: '#64748b' }}>
                      {new Date(allCustomerPhotos[lightboxIndex].date).toLocaleDateString(lang === 'fr' ? 'fr-FR' : lang === 'de' ? 'de-DE' : lang === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '2px' }}>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <Star
                      key={s}
                      size={14}
                      fill={s <= allCustomerPhotos[lightboxIndex].rating ? '#f59e0b' : 'none'}
                      color="#f59e0b"
                    />
                  ))}
                </div>
              </div>

              {allCustomerPhotos[lightboxIndex].title && (
                <div style={{ color: '#e2e8f0', fontSize: '0.8125rem', fontWeight: 700, marginBottom: '0.2rem' }}>
                  {allCustomerPhotos[lightboxIndex].title}
                </div>
              )}
              {allCustomerPhotos[lightboxIndex].comment && (
                <p style={{ color: '#94a3b8', fontSize: '0.75rem', margin: 0, lineHeight: 1.4, maxHeight: '65px', overflowY: 'auto' }}>
                  "{allCustomerPhotos[lightboxIndex].comment}"
                </p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

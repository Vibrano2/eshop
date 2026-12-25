import React, { useEffect, useState } from 'react';
import { Star, ShieldCheck, CheckCircle2 } from 'lucide-react';
import { PRODUCTS as RAW_PRODUCTS } from '../data/products';
import { sanitizeStaticProduct } from '../services/api';

import { TRANSLATIONS } from '../data/translations';
import { getProductName } from '../utils/localizeProduct';

const PRODUCTS = RAW_PRODUCTS.map(sanitizeStaticProduct);

export default function ReviewsSection({ lang = 'fr' }) {
  const [liveReviews, setLiveReviews] = useState([]);

  useEffect(() => {
    let active = true;
    fetch('/api/reviews/recent', { credentials: 'include' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (active && data?.success && Array.isArray(data.reviews) && data.reviews.length > 0) {
          setLiveReviews(data.reviews.slice(0, 3));
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const t = TRANSLATIONS[lang] || TRANSLATIONS.fr;
  const tr = t.reviews || {};

  // Only real, approved customer reviews are shown. When there are
  // none yet, the honest empty state below is rendered instead of
  // any sample testimonials.
  const itemsToRender = liveReviews.map((rev) => {
    const prod = PRODUCTS.find((p) => p.id === rev.product_id);
    return {
      id: rev.id,
      name: rev.author_name,
      location: rev.country_code || 'EU',
      rating: Number(rev.rating) || 0,
      verified: Boolean(rev.is_verified_buyer),
      title: rev.title || '',
      text: rev.comment,
      product: prod ? getProductName(prod, lang) : (rev.product_name || '')
    };
  });

  if (itemsToRender.length === 0) {
    return (
      <section className="reviews-section reviews-empty-compact">
        <div className="container">
          <div className="section-header-centered">
            <div className="reviews-badge-trust">
              <ShieldCheck size={14} color="#2272FF" />
              <span>{tr.badge || 'Avis clients'}</span>
            </div>
            <h2 className="section-title" style={{ marginBottom: '0.45rem' }}>
              {tr.emptyTitle || 'Avis clients'}
            </h2>
            <p className="section-subtitle" style={{ maxWidth: '640px', margin: '0 auto' }}>
              {tr.noReviewsYet || 'Aucun avis pour le moment.'}
            </p>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="reviews-section">
      <div className="container">
        <div className="section-header-centered">
          <div className="reviews-badge-trust">
            <ShieldCheck size={14} color="#2272FF" />
            <span>{tr.badge || 'Avis clients'}</span>
          </div>
          <h2 className="section-title" style={{ marginBottom: '0.45rem' }}>
            {tr.title || 'Avis de nos clients européens'}
          </h2>
          <p className="section-subtitle" style={{ maxWidth: '640px', margin: '0 auto' }}>
            {tr.subtitle || ''}
          </p>
        </div>

        <div className="reviews-grid">
          {itemsToRender.map((item) => (
            <article key={item.id} className="review-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '0.75rem' }}>
                <div style={{ display: 'flex', gap: '2px' }}>
                  {[...Array(Math.max(0, Math.min(5, Math.round(item.rating) || 0)))].map((_, i) => (
                    <Star key={i} size={14} fill="#FF7A1A" color="#FF7A1A" />
                  ))}
                </div>
                {item.verified && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '0.75rem', color: '#12A66B', fontWeight: 600 }}>
                    <CheckCircle2 size={13} />
                    {tr.verifiedPurchase || 'Achat vérifié'}
                  </span>
                )}
              </div>

              {item.title && (
                <h4 style={{ fontSize: '0.95rem', fontWeight: 700, marginBottom: '0.4rem', color: '#1A1F2B' }}>
                  "{item.title}"
                </h4>
              )}
              <p style={{ fontSize: '0.875rem', color: '#667085', lineHeight: 1.55, marginBottom: '1.25rem', flex: 1 }}>
                {item.text}
              </p>

              <div style={{ borderTop: '1px solid #E4E9F2', paddingTop: '0.85rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.8125rem', color: '#1A1F2B' }}>
                  {item.name}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#667085' }}>
                  {item.location}{item.product ? ` • ${item.product}` : ''}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

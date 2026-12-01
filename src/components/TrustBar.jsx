import React from 'react';
import { Truck, RotateCcw, Lock, Headphones } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function TrustBar({ onOpenReassurance, onOpenLegalTab, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tt = t.trust || {};

  const handleOpenPolicy = (tab) => {
    if (onOpenLegalTab) onOpenLegalTab(tab);
    else if (onOpenReassurance) onOpenReassurance();
  };

  return (
    <section className="trust-bar-section" aria-label={t.nav?.guarantees || 'Customer guarantees'}>
      <div className="container">
        <div className="trust-bar-grid">
          <button
            type="button"
            className="trust-item-card"
            onClick={() => handleOpenPolicy('shipping')}
            title={tt.deliveryTitle}
          >
            <div className="trust-icon-wrap">
              <Truck size={22} color="#1e3a8a" />
            </div>
            <div>
              <h3 className="trust-title">{tt.deliveryTitle || '5–9 Days EU Delivery'}</h3>
              <p className="trust-desc">{tt.deliveryDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card"
            onClick={() => handleOpenPolicy('retractation')}
            title={tt.returnsTitle}
          >
            <div className="trust-icon-wrap">
              <RotateCcw size={22} color="#ea580c" />
            </div>
            <div>
              <h3 className="trust-title">{tt.returnsTitle || '14-Day Easy Returns'}</h3>
              <p className="trust-desc">{tt.returnsDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card"
            onClick={() => handleOpenPolicy('cgv')}
            title={tt.paymentTitle}
          >
            <div className="trust-icon-wrap">
              <Lock size={22} color="#10b981" />
            </div>
            <div>
              <h3 className="trust-title">{tt.paymentTitle || 'Secure Payment'}</h3>
              <p className="trust-desc">{tt.paymentDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card"
            onClick={() => handleOpenPolicy('faq')}
            title={tt.warrantyTitle}
          >
            <div className="trust-icon-wrap">
              <Headphones size={22} color="#2563eb" />
            </div>
            <div>
              <h3 className="trust-title">{tt.warrantyTitle || 'Helpful Support'}</h3>
              <p className="trust-desc">{tt.warrantyDesc}</p>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}

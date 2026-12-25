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
            className="trust-item-card trust-item-card--mobile-readable"
            onClick={() => handleOpenPolicy('shipping')}
            title={tt.deliveryTitle}
          >
            <div className="trust-icon-wrap">
              <Truck size={20} color="#2272FF" />
            </div>
            <div className="trust-text-wrap">
              <h3 className="trust-title trust-title--wrap">{tt.deliveryTitle || '5–9 Days EU Delivery'}</h3>
              <p className="trust-desc trust-desc--wrap">{tt.deliveryDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card trust-item-card--mobile-readable"
            onClick={() => handleOpenPolicy('retractation')}
            title={tt.returnsTitle}
          >
            <div className="trust-icon-wrap">
              <RotateCcw size={20} color="#2272FF" />
            </div>
            <div className="trust-text-wrap">
              <h3 className="trust-title trust-title--wrap">{tt.returnsTitle || '14-Day Easy Returns'}</h3>
              <p className="trust-desc trust-desc--wrap">{tt.returnsDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card trust-item-card--mobile-readable"
            onClick={() => handleOpenPolicy('cgv')}
            title={tt.paymentTitle}
          >
            <div className="trust-icon-wrap">
              <Lock size={20} color="#2272FF" />
            </div>
            <div className="trust-text-wrap">
              <h3 className="trust-title trust-title--wrap">{tt.paymentTitle || 'Secure Payment'}</h3>
              <p className="trust-desc trust-desc--wrap">{tt.paymentDesc}</p>
            </div>
          </button>

          <button
            type="button"
            className="trust-item-card trust-item-card--mobile-readable"
            onClick={() => handleOpenPolicy('faq')}
            title={tt.warrantyTitle}
          >
            <div className="trust-icon-wrap">
              <Headphones size={20} color="#2272FF" />
            </div>
            <div className="trust-text-wrap">
              <h3 className="trust-title trust-title--wrap">{tt.warrantyTitle || 'Helpful Support'}</h3>
              <p className="trust-desc trust-desc--wrap">{tt.warrantyDesc}</p>
            </div>
          </button>
        </div>
      </div>
    </section>
  );
}

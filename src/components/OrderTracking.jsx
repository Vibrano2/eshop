import React, { useState, useEffect } from 'react';
import { X, Search, Package, CheckCircle, Truck, Clock, MapPin } from 'lucide-react';
import { apiFetchOrderTracking } from '../services/api';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';

export default function OrderTracking({ isOpen, onClose, initialOrderNumber = null, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tt = t.tracking || {};

  const [orderQuery, setOrderQuery] = useState(initialOrderNumber || '');
  const [foundOrder, setFoundOrder] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (isOpen && initialOrderNumber) {
      setOrderQuery(initialOrderNumber);
    }
  }, [isOpen, initialOrderNumber]);

  if (!isOpen) return null;

  const handleSearch = async (e) => {
    e.preventDefault();
    setHasSearched(true);
    const q = orderQuery.trim();
    if (!q) return;
    // Server is the only source of tracking truth; no local/demo orders.
    const apiTracking = await apiFetchOrderTracking(q.toUpperCase());
    if (apiTracking) {
      setFoundOrder({
        orderNumber: apiTracking.orderNumber || q.toUpperCase(),
        carrier: apiTracking.carrier || null,
        status: apiTracking.status,
        estimatedDelivery: apiTracking.estimatedDelivery,
        trackingSteps: apiTracking.steps || apiTracking.trackingSteps || [],
        items: apiTracking.items || []
      });
    } else {
      setFoundOrder(null);
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="product-detail-modal" style={{ maxWidth: '640px' }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label={t.nav?.close || 'Schließen'}>
          <X size={20} />
        </button>

        <div className="modal-scroll-content">
          <div style={{ textAlign: 'center', marginBottom: '1.5rem' }}>
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                backgroundColor: '#eff6ff',
                color: '#1e40af',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '0.75rem'
              }}
            >
              <Package size={24} />
            </div>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>{tt.title || 'Sendungsverfolgung'}</h2>
            <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
              {tt.subtitle || 'Geben Sie Ihre Bestellnummer ein, um den aktuellen Status Ihres Pakets zu prüfen.'}
            </p>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearch} style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.75rem' }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <Search
                size={18}
                style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8' }}
              />
              <input
                type="text"
                placeholder={tt.inputPlaceholder || 'Bestellnummer z.B. ORD-2026-XXXXX'}
                className="form-input"
                style={{ paddingLeft: '2.4rem' }}
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                required
              />
            </div>
            <button type="submit" className="btn btn-primary">
              {tt.searchBtn || 'Suchen'}
            </button>
          </form>

          {/* Tracking Result */}
          {foundOrder ? (
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.5rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{lang === 'de' ? 'Bestell-Nr.' : lang === 'en' ? 'Order #' : 'Commande'}</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#1e3a8a' }}>
                    {foundOrder.orderNumber}
                  </div>
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{tt.statusLabel || 'Status:'}</div>
                  <span
                    style={{
                      display: 'inline-block',
                      backgroundColor: '#ecfdf5',
                      color: '#065f46',
                      padding: '0.2rem 0.6rem',
                      borderRadius: '9999px',
                      fontSize: '0.75rem',
                      fontWeight: 700
                    }}
                  >
                    ● {foundOrder.status}
                  </span>
                </div>
              </div>

              {(foundOrder.carrier || foundOrder.estimatedDelivery) && (
                <div style={{ fontSize: '0.8125rem', color: '#475569', marginBottom: '1rem' }}>
                  {foundOrder.carrier && <div>{tt.carrierLabel || 'Carrier:'} <strong>{foundOrder.carrier}</strong></div>}
                  {foundOrder.estimatedDelivery && <div>{tt.estDeliveryLabel || 'Estimated delivery:'} <strong>{foundOrder.estimatedDelivery}</strong></div>}
                </div>
              )}
              {/* Timeline */}
              <div className="tracking-timeline">
                {(foundOrder.trackingSteps || []).map((step, idx) => (
                  <div
                    key={idx}
                    className={`timeline-step ${step.done ? 'completed' : 'active'}`}
                  >
                    <div className="timeline-dot">
                      {step.done ? '✓' : idx + 1}
                    </div>
                    <div style={{ fontSize: '0.875rem', fontWeight: 600 }}>{step.title}</div>
                    <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{step.date}</div>
                  </div>
                ))}
              </div>

              {/* Items summary */}
              {foundOrder.items && foundOrder.items.length > 0 && (
                <div style={{ borderTop: '1px solid #e2e8f0', paddingTop: '1rem', marginTop: '1rem', fontSize: '0.8125rem' }}>
                  <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>{lang === 'de' ? 'Bestellte Artikel:' : lang === 'en' ? 'Ordered items:' : 'Articles commandés :'}</div>
                  {foundOrder.items.map((it, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', color: '#475569', marginBottom: '0.25rem' }}>
                      <span>{it.quantity}x {it.name}</span>
                      <span>{formatPrice((it.price * it.quantity))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            hasSearched && (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                <p style={{ fontWeight: 600, color: '#0f172a' }}>{tt.orderNotFound || 'Keine Bestellung gefunden.'}</p>
                <p style={{ fontSize: '0.8125rem', marginTop: '0.25rem' }}>{tt.orderNotFoundDesc || 'Bitte überprüfen Sie Ihre Bestellnummer.'}</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

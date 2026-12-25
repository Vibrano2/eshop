import React, { useState, useEffect } from 'react';
import { X, Search, Package, CheckCircle, Truck, Clock, MapPin } from 'lucide-react';
import { formatPrice } from '../utils/formatPrice';
import { TRANSLATIONS } from '../data/translations';

// Local strings for guest order access (email or signed link token).
const LOCAL = {
  fr: {
    emailLabel: 'Email de la commande',
    emailPlaceholder: 'vous@exemple.fr',
    help: 'Pour protéger vos données, indiquez le numéro de commande et l’email utilisé lors de l’achat, ou ouvrez le lien de suivi reçu.',
    notFound: 'Commande introuvable. Vérifiez le numéro et l’email.'
  },
  en: {
    emailLabel: 'Order email',
    emailPlaceholder: 'you@example.com',
    help: 'To protect your data, enter the order number and the email used at checkout, or open the tracking link you received.',
    notFound: 'Order not found. Check the number and email.'
  },
  de: {
    emailLabel: 'E-Mail der Bestellung',
    emailPlaceholder: 'sie@beispiel.de',
    help: 'Zum Schutz Ihrer Daten geben Sie Bestellnummer und die beim Kauf verwendete E-Mail an, oder öffnen Sie den erhaltenen Link.',
    notFound: 'Bestellung nicht gefunden. Prüfen Sie Nummer und E-Mail.'
  },
  es: {
    emailLabel: 'Email del pedido',
    emailPlaceholder: 'tu@ejemplo.es',
    help: 'Para proteger tus datos, introduce el número de pedido y el email usado en la compra, o abre el enlace recibido.',
    notFound: 'Pedido no encontrado. Comprueba el número y el email.'
  }
};

export default function OrderTracking({ isOpen, onClose, initialOrderNumber = null, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tt = t.tracking || {};

  const local = LOCAL[lang] || LOCAL.fr;
  const [orderQuery, setOrderQuery] = useState(initialOrderNumber || '');
  const [emailQuery, setEmailQuery] = useState('');
  const [accessToken, setAccessToken] = useState('');
  const [foundOrder, setFoundOrder] = useState(null);
  const [hasSearched, setHasSearched] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (initialOrderNumber) setOrderQuery(initialOrderNumber);
    // Signed tracking link support: ?order=EU-123456&token=...
    try {
      const params = new URLSearchParams(window.location.search);
      const token = params.get('token') || params.get('accessToken') || '';
      const order = params.get('order') || params.get('orderNumber') || '';
      if (token) setAccessToken(token);
      if (order && !initialOrderNumber) setOrderQuery(order);
    } catch { /* no URL access */ }
  }, [isOpen, initialOrderNumber]);

  if (!isOpen) return null;

  const handleSearch = async (e) => {
    e.preventDefault();
    setHasSearched(true);
    const q = orderQuery.trim();
    if (!q) return;
    // Server is the only source of tracking truth; no local/demo
    // orders. Guest access needs the matching email or a signed
    // token, sent as headers so they stay out of the URL.
    let apiTracking = null;
    try {
      const headers = {};
      if (emailQuery.trim()) headers['x-order-email'] = emailQuery.trim();
      if (accessToken) headers['x-order-access-token'] = accessToken;
      const res = await fetch(`/api/orders/${encodeURIComponent(q.toUpperCase())}/track`, {
        credentials: 'include',
        headers
      });
      const data = res.ok ? await res.json().catch(() => null) : null;
      apiTracking = data && data.success ? data.tracking : null;
    } catch {
      apiTracking = null;
    }
    if (apiTracking) {
      setFoundOrder({
        orderNumber: apiTracking.orderNumber || q.toUpperCase(),
        carrier: apiTracking.carrier || null,
        trackingNumber: apiTracking.trackingNumber || null,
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
      <div className="product-detail-modal order-tracking-modal" style={{ width: '100%', boxSizing: 'border-box', minWidth: 0 }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label={t.nav?.close || (lang === 'fr' ? 'Fermer' : lang === 'en' ? 'Close' : lang === 'es' ? 'Cerrar' : 'Schließen')}>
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
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800 }}>{tt.title || (lang === 'fr' ? 'Suivi de colis' : lang === 'en' ? 'Track your package' : lang === 'es' ? 'Seguimiento de tu pedido' : 'Sendungsverfolgung')}</h2>
            <p style={{ fontSize: '0.875rem', color: '#64748b' }}>
              {tt.subtitle || (lang === 'fr' ? 'Indiquez votre numéro de commande pour suivre votre colis.' : lang === 'en' ? 'Enter your order number to track your package.' : lang === 'es' ? 'Introduce tu número de pedido para seguir tu paquete.' : 'Geben Sie Ihre Bestellnummer ein, um den aktuellen Status Ihres Pakets zu prüfen.')}
            </p>
          </div>

          {/* Search Input */}
          <form onSubmit={handleSearch} className="order-tracking-search-row" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', marginBottom: '1.75rem', width: '100%', boxSizing: 'border-box' }}>
            <div style={{ position: 'relative', flex: '1 1 150px', minWidth: 0 }}>
              <Search
                size={18}
                style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8' }}
              />
              <input
                type="text"
                placeholder={tt.inputPlaceholder || (lang === 'fr' ? 'Numéro de commande, ex. ORD-2026-XXXXX' : lang === 'en' ? 'Order number, e.g. ORD-2026-XXXXX' : lang === 'es' ? 'Número de pedido, ej. ORD-2026-XXXXX' : 'Bestellnummer z.B. ORD-2026-XXXXX')}
                className="form-input"
                style={{ paddingLeft: '2.4rem', width: '100%', minWidth: 0, minHeight: 44, boxSizing: 'border-box' }}
                value={orderQuery}
                onChange={(e) => setOrderQuery(e.target.value)}
                required
              />
            </div>
            <div style={{ flex: '1 1 150px', minWidth: 0 }}>
              <label htmlFor="order-tracking-email" style={{ display: 'block', fontSize: '0.8125rem', fontWeight: 600, marginBottom: '0.25rem' }}>
                {local.emailLabel}
              </label>
              <input
                id="order-tracking-email"
                type="email"
                autoComplete="email"
                placeholder={local.emailPlaceholder}
                className="form-input"
                style={{ width: '100%', minWidth: 0, minHeight: 44, boxSizing: 'border-box' }}
                value={emailQuery}
                onChange={(e) => setEmailQuery(e.target.value)}
                required={!accessToken}
              />
            </div>
            <button type="submit" className="btn btn-primary order-tracking-submit" style={{ flex: '0 1 auto', minWidth: 0, minHeight: 44, whiteSpace: 'normal' }}>
              {tt.searchBtn || (lang === 'fr' ? 'Suivre' : lang === 'en' ? 'Track' : lang === 'es' ? 'Seguir' : 'Suchen')}
            </button>
            <p style={{ flex: '1 1 100%', fontSize: '0.8125rem', color: '#64748b', margin: 0 }}>
              {local.help}
            </p>
          </form>

          {/* Tracking Result */}
          {foundOrder ? (
            <div style={{ backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '1.5rem', minWidth: 0, boxSizing: 'border-box' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1rem' }}>
                <div>
                  <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{lang === 'fr' ? 'Commande' : lang === 'en' ? 'Order #' : lang === 'es' ? 'Pedido' : 'Bestell-Nr.'}</div>
                  <div style={{ fontSize: '1rem', fontWeight: 800, color: '#1e3a8a', overflowWrap: 'anywhere' }}>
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
                  {foundOrder.trackingNumber && <div>{lang === 'fr' ? 'Numéro de suivi :' : lang === 'en' ? 'Tracking number:' : lang === 'es' ? 'Número de seguimiento:' : 'Sendungsnummer:'} <strong>{foundOrder.trackingNumber}</strong></div>}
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
                  <div style={{ fontWeight: 700, marginBottom: '0.5rem' }}>{lang === 'fr' ? 'Articles commandés :' : lang === 'en' ? 'Ordered items:' : lang === 'es' ? 'Artículos pedidos:' : 'Bestellte Artikel:'}</div>
                  {foundOrder.items.map((it, i) => (
                    <div key={i} style={{ display: 'flex', justifyContent: 'space-between', gap: '0.75rem', color: '#475569', marginBottom: '0.25rem' }}>
                      <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>{it.quantity}x {it.name}</span>
                      <span style={{ flexShrink: 0 }}>{formatPrice((it.price * it.quantity))}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            hasSearched && (
              <div style={{ textAlign: 'center', padding: '2rem', color: '#64748b' }}>
                <p style={{ fontWeight: 600, color: '#0f172a' }}>{tt.orderNotFound || (lang === 'fr' ? 'Aucune commande trouvée.' : lang === 'en' ? 'No order found.' : lang === 'es' ? 'No se encontró ningún pedido.' : 'Keine Bestellung gefunden.')}</p>
                <p style={{ fontSize: '0.8125rem', marginTop: '0.25rem' }}>{local.notFound}</p>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
}

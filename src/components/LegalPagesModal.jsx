import React, { useState } from 'react';
import { X, ShieldCheck, FileText, RotateCcw, Building2, HelpCircle, Truck } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { useLegal, legalPlaceholder, legalEntityLines, legalReturnsLines } from '../hooks/useLegal';

export default function LegalPagesModal({ isOpen, onClose, initialTab = 'cgv', lang = 'de' }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const legal = useLegal();
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tl = t.legal || {};
  const tabs = tl.tabs || {};

  const faqItems = tl.faq?.items || [];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="product-detail-modal legal-pages-modal" style={{ width: '100%', boxSizing: 'border-box', minWidth: 0 }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label={tl.close || 'Close'}>
          <X size={20} />
        </button>

        <div className="modal-scroll-content legal-pages-content" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
          <div className="legal-pages-tabs" style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', paddingRight: '2.75rem', marginBottom: '1.5rem', boxSizing: 'border-box' }}>
            <button
              className={`category-tab ${activeTab === 'faq' ? 'active' : ''}`}
              onClick={() => setActiveTab('faq')}
            >
              <HelpCircle size={14} />
              <span>{tabs.faq || 'FAQ'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'shipping' ? 'active' : ''}`}
              onClick={() => setActiveTab('shipping')}
            >
              <Truck size={14} />
              <span>{tabs.shipping || 'Shipping'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'retractation' ? 'active' : ''}`}
              onClick={() => setActiveTab('retractation')}
            >
              <RotateCcw size={14} />
              <span>{tabs.retractation || 'Returns (14d)'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'cgv' ? 'active' : ''}`}
              onClick={() => setActiveTab('cgv')}
            >
              <FileText size={14} />
              <span>{tabs.cgv || 'Terms'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'rgpd' ? 'active' : ''}`}
              onClick={() => setActiveTab('rgpd')}
            >
              <ShieldCheck size={14} />
              <span>{tabs.rgpd || 'Privacy (GDPR)'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'mentions' ? 'active' : ''}`}
              onClick={() => setActiveTab('mentions')}
            >
              <Building2 size={14} />
              <span>{tabs.mentions || 'Legal Notice'}</span>
            </button>
          </div>

          {activeTab === 'faq' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0 }}>
                {tl.faq?.title || 'Frequently Asked Questions'}
              </h2>
              {faqItems.map((item, i) => (
                <div key={i} style={{ padding: '0.85rem 1rem', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0' }}>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: '0 0 0.35rem' }}>{item.q}</h4>
                  <p style={{ margin: 0 }}>{item.a}</p>
                </div>
              ))}
            </div>
          )}

          {activeTab === 'shipping' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>
                {tl.shipping?.title || 'Shipping & Delivery Policy'}
              </h2>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.shipping?.p1Title}</h4>
              <p>{tl.shipping?.p1}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.shipping?.p2Title}</h4>
              <p>{tl.shipping?.p2}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.shipping?.p3Title}</h4>
              <p>{tl.shipping?.p3}</p>
            </div>
          )}

          {activeTab === 'cgv' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>
                {tl.cgv?.title || 'Terms & Conditions'}
              </h2>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.cgv?.p1Title}</h4>
              <p>{tl.cgv?.p1}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.cgv?.p2Title}</h4>
              <p>{tl.cgv?.p2}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.cgv?.p3Title}</h4>
              <p>{tl.cgv?.p3}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.cgv?.p4Title}</h4>
              <p>{tl.cgv?.p4}</p>
            </div>
          )}

          {activeTab === 'retractation' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>
                {tl.retractation?.title || '14-Day Right of Withdrawal'}
              </h2>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.retractation?.p1Title}</h4>
              <p>{tl.retractation?.p1}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.retractation?.p2Title}</h4>
              <p>{tl.retractation?.p2}</p>
              {legalReturnsLines(legal).length > 0 ? (
                <p>{legalReturnsLines(legal).join(', ')}</p>
              ) : (
                <p>{lang === 'fr'
                  ? 'Étiquette et adresse de retour envoyées après validation de votre demande.'
                  : lang === 'de'
                    ? 'Retourenlabel und Rücksendeadresse werden nach Prüfung Ihrer Anfrage übermittelt.'
                    : lang === 'es'
                      ? 'La etiqueta y la dirección de devolución se enviarán tras validar tu solicitud.'
                      : 'Return label and address are sent after your request is validated.'}</p>
              )}
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.retractation?.p3Title}</h4>
              <p>{tl.retractation?.p3}</p>
            </div>
          )}

          {activeTab === 'rgpd' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>
                {tl.rgpd?.title || 'Privacy Policy & GDPR'}
              </h2>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.rgpd?.p1Title}</h4>
              <p>{tl.rgpd?.p1}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.rgpd?.p2Title}</h4>
              <p>{tl.rgpd?.p2}</p>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.rgpd?.p3Title}</h4>
              <p>{tl.rgpd?.p3}</p>
            </div>
          )}

          {activeTab === 'mentions' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem', fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h2 style={{ fontSize: '1.25rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>
                {tl.mentions?.title || 'Legal Notice / Imprint'}
              </h2>
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.mentions?.p1Title}</h4>
              {legal?.configured ? (
                <div>
                  {legalEntityLines(legal).map((line, i) => (
                    <p key={i} style={{ margin: '0 0 0.25rem' }}>{line}</p>
                  ))}
                  {legalReturnsLines(legal).length > 0 && (
                    <p style={{ marginTop: '0.75rem' }}>
                      {lang === 'fr' ? 'Adresse de retour : ' : lang === 'de' ? 'Rücksendeadresse: ' : lang === 'es' ? 'Dirección de devolución: ' : 'Returns address: '}
                      {legalReturnsLines(legal).join(', ')}
                    </p>
                  )}
                </div>
              ) : legal === null ? (
                <p className="legal-placeholder-note" role="status" style={{ margin: 0, padding: '0.65rem 0.85rem', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', fontSize: '0.8125rem' }}>
                  {lang === 'fr' ? 'Chargement des informations légales...' : lang === 'en' ? 'Loading legal information...' : lang === 'es' ? 'Cargando la información legal...' : 'Rechtliche Angaben werden geladen...'}
                </p>
              ) : (
                <p className="legal-placeholder-note" role="status" style={{ margin: 0, padding: '0.65rem 0.85rem', background: '#fffbeb', border: '1px solid #fde68a', borderRadius: '10px', fontSize: '0.8125rem', color: '#92400e' }}>
                  {legalPlaceholder(lang)}
                </p>
              )}
              <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', margin: 0, overflowWrap: 'anywhere' }}>{tl.mentions?.p2Title}</h4>
              <p style={{ margin: 0, overflowWrap: 'anywhere' }}>
                {(tl.mentions?.p2 || '').replace(/https?:\/\/\S+/, '').trim()}{' '}
                <a
                  href="https://ec.europa.eu/consumers/odr"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="legal-odr-link"
                  style={{ display: 'inline-block', maxWidth: '100%', overflowWrap: 'anywhere', wordBreak: 'break-all', whiteSpace: 'normal', color: '#1d4ed8', textDecoration: 'underline' }}
                >
                  ec.europa.eu/consumers/odr
                </a>
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

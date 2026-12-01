import React, { useState } from 'react';
import { X, ShieldCheck, FileText, RotateCcw, Building2 } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function LegalPagesModal({ isOpen, onClose, initialTab = 'cgv', lang = 'de' }) {
  const [activeTab, setActiveTab] = useState(initialTab);
  React.useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  if (!isOpen) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tl = t.legal || {};
  const tabs = tl.tabs || {};

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="product-detail-modal" style={{ maxWidth: '780px' }} onClick={(e) => e.stopPropagation()}>
        <button className="modal-close-btn" onClick={onClose} aria-label={tl.close || 'Schließen'}>
          <X size={20} />
        </button>

        <div className="modal-scroll-content">
          <div style={{ display: 'flex', gap: '0.5rem', borderBottom: '1px solid #e2e8f0', paddingBottom: '0.75rem', marginBottom: '1.5rem', overflowX: 'auto' }}>
            <button
              className={`category-tab ${activeTab === 'cgv' ? 'active' : ''}`}
              onClick={() => setActiveTab('cgv')}
            >
              <FileText size={14} />
              <span>{tabs.cgv || 'AGB'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'retractation' ? 'active' : ''}`}
              onClick={() => setActiveTab('retractation')}
            >
              <RotateCcw size={14} />
              <span>{tabs.retractation || 'Widerrufsrecht (14d)'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'rgpd' ? 'active' : ''}`}
              onClick={() => setActiveTab('rgpd')}
            >
              <ShieldCheck size={14} />
              <span>{tabs.rgpd || 'Datenschutz (DSGVO)'}</span>
            </button>
            <button
              className={`category-tab ${activeTab === 'mentions' ? 'active' : ''}`}
              onClick={() => setActiveTab('mentions')}
            >
              <Building2 size={14} />
              <span>{tabs.mentions || 'Impressum'}</span>
            </button>
          </div>

          {/* TAB 1: CGV */}
          {activeTab === 'cgv' && (
            <div style={{ fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem' }}>
                {tl.cgv?.title || 'Allgemeine Geschäftsbedingungen (AGB)'}
              </h3>
              <p><strong>{tl.cgv?.p1Title || '1. Geltungsbereich'}</strong> : {tl.cgv?.p1}</p>
              <p style={{ marginTop: '0.75rem' }}><strong>{tl.cgv?.p2Title || '2. Preise und Währung'}</strong> : {tl.cgv?.p2}</p>
              <p style={{ marginTop: '0.75rem' }}><strong>{tl.cgv?.p3Title || '3. Versand und Lieferzeiten'}</strong> : {tl.cgv?.p3}</p>
              <p style={{ marginTop: '0.75rem' }}><strong>{tl.cgv?.p4Title || '4. Gesetzliche Gewährleistung'}</strong> : {tl.cgv?.p4}</p>
            </div>
          )}

          {/* TAB 2: RETRACTATION */}
          {activeTab === 'retractation' && (
            <div style={{ fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem' }}>
                {tl.retractation?.title || 'Widerrufsrecht (14 Tage)'}
              </h3>
              <p>{tl.retractation?.p1}</p>
              
              <div style={{ backgroundColor: '#f1f5f9', padding: '1rem', borderRadius: '8px', margin: '1.25rem 0' }}>
                <h4 style={{ fontWeight: 700, marginBottom: '0.5rem' }}>{lang === 'de' ? 'Muster-Widerrufsformular:' : lang === 'en' ? 'Model Withdrawal Form:' : 'Modèle de formulaire de rétractation :'}</h4>
                <p style={{ fontSize: '0.8125rem', fontFamily: 'monospace' }}>
                  {lang === 'de' ? (
                    <>
                      An: Kundenservice eshopstore.shop (support@eshopstore.shop):<br />
                      Hiermit widerrufe(n) ich/wir den von mir/uns abgeschlossenen Vertrag über den Kauf der folgenden Waren:<br />
                      - Bestellnummer: [ORD-XXXXX]<br />
                      - Erhalten am: [Datum]<br />
                      - Name des Verbrauchers: [Ihr Name]<br />
                      - Anschrift: [Ihre Adresse]
                    </>
                  ) : lang === 'en' ? (
                    <>
                      To: Customer Care eshopstore.shop (support@eshopstore.shop):<br />
                      I hereby give notice that I withdraw from my contract of sale of the following goods:<br />
                      - Order number: [ORD-XXXXX]<br />
                      - Received on: [Date]<br />
                      - Consumer name: [Your Name]<br />
                      - Address: [Your Address]
                    </>
                  ) : (
                    <>
                      À l'attention du Service Client eshopstore.shop (support@eshopstore.shop) :<br />
                      Je vous notifie par la présente ma rétractation du contrat portant sur la vente du bien ci-dessous :<br />
                      - Numéro de commande : [ORD-XXXXX]<br />
                      - Reçue le : [Date]<br />
                      - Nom du consommateur : [Votre nom]<br />
                      - Adresse : [Votre adresse]
                    </>
                  )}
                </p>
              </div>
              <p>{tl.retractation?.p3}</p>
            </div>
          )}

          {/* TAB 3: RGPD */}
          {activeTab === 'rgpd' && (
            <div style={{ fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '0.5rem' }}>
                {tl.rgpd?.title || 'Datenschutzerklärung (DSGVO)'}
              </h3>
              <p style={{ color: '#64748b', fontSize: '0.8125rem', marginBottom: '1.25rem' }}>
                {lang === 'de' ? 'Konform mit der europäischen DSGVO (EU 2016/679).' : lang === 'en' ? 'Compliant with the European GDPR (EU 2016/679).' : 'Conforme au Règlement Européen (UE) 2016/679 (RGPD).'}
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.35rem' }}>
                    {tl.rgpd?.p1Title || '1. Datenverarbeitung'}
                  </h4>
                  <p>{tl.rgpd?.p1}</p>
                </div>

                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.35rem' }}>
                    {tl.rgpd?.p2Title || '2. Ihre Rechte'}
                  </h4>
                  <p>{tl.rgpd?.p2}</p>
                </div>

                <div>
                  <h4 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#1e293b', marginBottom: '0.35rem' }}>
                    {tl.rgpd?.p3Title || '3. Zahlungsabwicklung'}
                  </h4>
                  <p>{tl.rgpd?.p3}</p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: MENTIONS LEGALES */}
          {activeTab === 'mentions' && (
            <div style={{ fontSize: '0.875rem', color: '#334155', lineHeight: 1.6 }}>
              <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0f172a', marginBottom: '1rem' }}>
                {tl.mentions?.title || 'Impressum'}
              </h3>
              <p>
                <strong>{tl.mentions?.p1Title || 'Betreiber'} :</strong> {tl.mentions?.p1}<br />
                <strong>Support :</strong> support@eshopstore.shop<br />
                <strong>{tl.mentions?.p2Title || 'Streitbeilegung'} :</strong> {tl.mentions?.p2}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

import React from 'react';
import {
  X,
  Truck,
  ShieldCheck,
  RotateCcw,
  Headphones,
  CheckCircle2
} from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function ReassuranceModal({ isOpen, onClose, onOpenLegal, lang = 'de' }) {
  if (!isOpen) return null;

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tr = t.reassurance || {};

  const guarantees = [
    {
      icon: Truck,
      color: '#1e3a8a',
      bgColor: '#eff6ff',
      borderColor: '#bfdbfe',
      title: tr.deliveryTitle || 'Schnelle EU-Lieferung',
      subtitle: tr.deliverySubtitle || '2 bis 5 Werktage aus europäischen Lagern',
      details: tr.deliveryDetails || [
        'Versand innerhalb von 24h an Werktagen (Deutschland & Frankreich)',
        'Sendungsverfolgung in Echtzeit (DHL, DPD, Colissimo)',
        'Versandkostenfrei ab 40 € Einkaufswert in ganz Europa',
        'Sorgfältige Verpackung und Qualitätskontrolle vor dem Versand'
      ]
    },
    {
      icon: ShieldCheck,
      color: '#059669',
      bgColor: '#ecfdf5',
      borderColor: '#a7f3d0',
      title: tr.paymentTitle || 'Sichere Bezahlung mit Stripe',
      subtitle: tr.paymentSubtitle || 'Vollständig verschlüsselte Transaktionen mit 3D Secure',
      details: tr.paymentDetails || [
        'Akzeptierte Karten: Visa, Mastercard, American Express',
        'Express-Checkout: Apple Pay & Google Pay',
        'Höchste Sicherheitsstufe nach PCI-DSS Standard',
        'Keine Speicherung Ihrer sensiblen Bankdaten auf unseren Servern'
      ]
    },
    {
      icon: RotateCcw,
      color: '#ea580c',
      bgColor: '#fff7ed',
      borderColor: '#fed7aa',
      title: tr.returnsTitle || '14 Tage Geld-zurück-Garantie',
      subtitle: tr.returnsSubtitle || 'Gesetzliches europäisches Widerrufsrecht ohne Wenn und Aber',
      details: tr.returnsDetails || [
        '14 volle Kalendertage ab Zustellung zur Ansicht',
        'Einfache Rückabwicklung über unseren Kundensupport',
        'Vollständige Rückerstattung innerhalb von 14 Tagen',
        '2 Jahre gesetzliche Gewährleistung auf alle Artikel'
      ]
    },
    {
      icon: Headphones,
      color: '#7c3aed',
      bgColor: '#f5f3ff',
      borderColor: '#ddd6fe',
      title: tr.supportTitle || 'Reaktionsschneller Support',
      subtitle: tr.supportSubtitle || 'Unser Team antwortet werktags innerhalb von 24 Stunden',
      details: tr.supportDetails || [
        'Persönlicher E-Mail-Support bei allen Fragen zur Bestellung',
        'Hilfe bei Sendungsverfolgung, Retouren und Produktauswahl',
        'Kundenservice in Deutsch, Englisch und Französisch'
      ]
    }
  ];

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div
        className="product-detail-modal"
        style={{ maxWidth: '750px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <button className="modal-close-btn" onClick={onClose} aria-label={tr.close || 'Schließen'}>
          <X size={20} />
        </button>

        <div className="modal-scroll-content">
          {/* Header */}
          <div style={{ textAlign: 'center', marginBottom: '1.75rem' }}>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: '#eff6ff',
                color: '#1e3a8a',
                padding: '0.35rem 0.85rem',
                borderRadius: '9999px',
                fontSize: '0.8125rem',
                fontWeight: 700,
                marginBottom: '0.75rem'
              }}
            >
              <ShieldCheck size={16} color="#10b981" />
              <span>{lang === 'de' ? 'EU-VERBRAUCHERSCHUTZ & QUALITÄT' : lang === 'en' ? 'EU QUALITY & CONSUMER PROTECTION' : 'ENGAGEMENTS QUALITÉ & CONFORMITÉ EUROPÉENNE'}</span>
            </div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 800, color: '#0f172a' }}>
              {tr.modalTitle || 'Unsere Garantien für einen sicheren Einkauf'}
            </h2>
            <p style={{ fontSize: '0.875rem', color: '#64748b', maxWidth: '520px', margin: '0.35rem auto 0' }}>
              {tr.modalSubtitle || 'Sicherheit, Transparenz und europäische Qualitätsstandards bei jeder Bestellung.'}
            </p>
          </div>

          {/* 4 Pillars Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '1rem', marginBottom: '1.75rem' }}>
            {guarantees.map((g, idx) => {
              const Icon = g.icon;
              return (
                <div
                  key={idx}
                  style={{
                    backgroundColor: '#ffffff',
                    border: `1px solid ${g.borderColor}`,
                    borderRadius: '14px',
                    padding: '1.25rem',
                    boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                    <div
                      style={{
                        width: '42px',
                        height: '42px',
                        borderRadius: '10px',
                        backgroundColor: g.bgColor,
                        color: g.color,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        flexShrink: 0
                      }}
                    >
                      <Icon size={22} />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '0.9375rem', fontWeight: 700, color: '#0f172a', lineHeight: 1.2 }}>
                        {g.title}
                      </h3>
                      <p style={{ fontSize: '0.75rem', color: '#64748b', marginTop: '2px' }}>
                        {g.subtitle}
                      </p>
                    </div>
                  </div>

                  <ul style={{ listStyle: 'none', display: 'flex', flexDirection: 'column', gap: '0.4rem', fontSize: '0.8125rem', color: '#334155' }}>
                    {g.details.map((detail, dIdx) => (
                      <li key={dIdx} style={{ display: 'flex', alignItems: 'flex-start', gap: '0.4rem' }}>
                        <CheckCircle2 size={14} color="#10b981" style={{ flexShrink: 0, marginTop: '3px' }} />
                        <span>{detail}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })}
          </div>

          {/* Footer Call to Action in Modal */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              borderRadius: '12px',
              padding: '1rem 1.25rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
              border: '1px solid #e2e8f0'
            }}
          >
            <div style={{ fontSize: '0.8125rem', color: '#475569' }}>
              <button
                onClick={() => {
                  onClose();
                  if (onOpenLegal) onOpenLegal('cgv');
                }}
                style={{ color: '#1e3a8a', fontWeight: 600, textDecoration: 'underline' }}
              >
                {tr.consultLegal || 'Rechtliche Bestimmungen & AGB einsehen'}
              </button>
            </div>

            <button className="btn btn-primary btn-sm" onClick={onClose}>
              {tr.close || 'Schließen'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

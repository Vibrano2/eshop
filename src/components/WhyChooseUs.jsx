import React from 'react';
import { CheckCircle2, ShieldCheck, Truck, Headphones } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function WhyChooseUs({ onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tw = t.whyChooseUs || {};

  const icons = [CheckCircle2, ShieldCheck, Truck, Headphones];
  const points = (tw.points || []).map((pt, idx) => ({
    icon: icons[idx] || CheckCircle2,
    title: pt.title,
    desc: pt.desc
  }));

  return (
    <section className="why-choose-section">
      <div className="container">
        <div className="section-header-centered">
          <h2 className="section-title-modern">{tw.title || 'Warum bei uns bestellen?'}</h2>
          <p className="section-subtitle-modern">
            {tw.subtitle || 'Ein transparentes, schnelles und sicheres Einkaufserlebnis ohne Überraschungen.'}
          </p>
        </div>

        <div className="why-choose-grid">
          {points.map((pt, idx) => {
            const Icon = pt.icon;
            return (
              <div key={idx} className="why-choose-card">
                <div className="why-choose-icon-wrap">
                  <Icon size={24} />
                </div>
                <h3 className="why-choose-card-title">{pt.title}</h3>
                <p className="why-choose-card-desc">{pt.desc}</p>
              </div>
            );
          })}
        </div>

        {onOpenReassurance && (
          <div style={{ textAlign: 'center', marginTop: '2rem' }}>
            <button
              onClick={onOpenReassurance}
              className="btn btn-outline btn-sm"
              style={{ display: 'inline-flex', gap: '0.4rem' }}
            >
              <ShieldCheck size={16} color="#10b981" />
              <span>{tw.guaranteesBtn || 'Alle EU-Garantien & Verbraucherschutz einsehen'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

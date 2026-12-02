import React from 'react';
import { Award, ShieldCheck, Truck, Headphones } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function WhyChooseUs({ onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tw = t.whyChooseUs || {};
  const points = tw.points || [];

  const icons = [
    <Award key="award" size={22} color="#2272FF" />,
    <ShieldCheck key="shield" size={22} color="#2272FF" />,
    <Truck key="truck" size={22} color="#2272FF" />,
    <Headphones key="headset" size={22} color="#2272FF" />
  ];

  return (
    <section className="why-choose-section">
      <div className="container">
        <div className="section-header-centered">
          <h2 className="section-title" style={{ marginBottom: '0.45rem' }}>
            {tw.title || 'Why Shop with EshopStore?'}
          </h2>
          <p className="section-subtitle" style={{ margin: '0 auto' }}>
            {tw.subtitle}
          </p>
        </div>

        <div className="why-choose-grid">
          {points.map((pt, idx) => (
            <div key={idx} className="why-choose-card">
              <div className="why-choose-icon-wrap">
                {icons[idx % icons.length]}
              </div>
              <h3 className="why-choose-card-title">{pt.title}</h3>
              <p className="why-choose-card-desc">{pt.desc}</p>
            </div>
          ))}
        </div>

        {onOpenReassurance && (
          <div style={{ textAlign: 'center', marginTop: '2rem' }}>
            <button
              type="button"
              className="btn-blue-outline"
              onClick={onOpenReassurance}
            >
              <ShieldCheck size={16} />
              <span>{tw.guaranteesBtn || 'View Shipping & Consumer Policy'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

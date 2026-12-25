import React from 'react';
import { Award, ShieldCheck, Truck, Headphones } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';

export default function WhyChooseUs({ onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tw = t.whyChooseUs || {};
  // Honest copy override: products may carry a brand shown on the product
  // page, so never claim the range is unbranded or free of brand pricing.
  const honestSubtitle = lang === 'fr'
    ? 'Des prix clairs, des délais annoncés honnêtement et des produits pratiques pour le quotidien en Europe.'
    : lang === 'de'
      ? 'Klare Preise, ehrliche Lieferzeiten und praktische Alltagsprodukte für Europa.'
      : lang === 'es'
        ? 'Precios claros, plazos anunciados con honestidad y productos prácticos para el día a día en Europa.'
        : 'Clear pricing, honest delivery timelines, and practical everyday products for Europe.';
  const honestFirstPoint = lang === 'fr'
    ? {
        title: 'Sélectionnés pour leur utilité',
        desc: 'Des accessoires fonctionnels pour la maison, l’auto, vos animaux et le rangement. La marque, quand elle existe, est indiquée sur la fiche produit.'
      }
    : lang === 'de'
      ? {
          title: 'Nach Nutzen ausgewählt',
          desc: 'Funktionale Alltagshelfer für Zuhause, Auto, Haustiere und Ordnung. Eine Marke, falls vorhanden, steht auf der Produktseite.'
        }
      : lang === 'es'
        ? {
            title: 'Elegidos por su utilidad',
            desc: 'Accesorios funcionales para el hogar, el coche, tus mascotas y el orden. La marca, cuando existe, se indica en la ficha del producto.'
          }
        : {
            title: 'Selected for usefulness',
            desc: 'Functional everyday gadgets for home, pet care, car, and travel. The brand, where there is one, is shown on the product page.'
          };
  const points = (tw.points || []).map((pt, idx) => (idx === 0 ? honestFirstPoint : pt));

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
          <h2 className="section-title why-choose-title">
            {tw.title || 'Why Shop with EshopStore?'}
          </h2>
          <p className="section-subtitle why-choose-subtitle">
            {honestSubtitle}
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
          <div className="why-choose-cta-wrap">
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

import React from 'react';
import { Mail, Truck } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { MAIN_CATEGORIES, getCategoryName } from '../data/categories';

export default function Footer({ onOpenLegal, onOpenTracking, onSelectCategory, onOpenAbout, onOpenReassurance, lang = 'en' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const tf = t.footer || {};
  const tn = t.nav || {};

  const guaranteesLabel = tn.guarantees || (
    lang === 'fr'
      ? 'Garanties UE'
      : lang === 'es'
        ? 'Garantías UE'
        : lang === 'de'
          ? 'EU-Rechte'
          : 'EU Consumer Rights'
  );

  const dispatchLabel = lang === 'fr'
    ? 'Livraison suivie UE en 5 à 9 jours ouvrés'
    : lang === 'es'
      ? 'Envío UE con seguimiento en 5–9 días'
      : lang === 'de'
        ? 'Versand in 5–9 Werktagen europaweit'
        : 'Tracked EU delivery in 5–9 business days';

  const companyPlaceholder = lang === 'fr'
    ? '[Nom légal de l’entreprise] • [Adresse du siège social] • [N° TVA : XX000000000] • Droit de rétractation 14 jours (UE).'
    : lang === 'de'
      ? '[Firmenname] • [Geschäftsadresse] • [USt-IdNr.: XX000000000] • 14 Tage EU-Widerrufsrecht.'
      : lang === 'es'
        ? '[Razón social] • [Dirección fiscal] • [NIF-IVA: XX000000000] • Derecho de desistimiento 14 días (UE).'
        : '[Company Legal Name] • [Registered Business Address] • [VAT ID: XX000000000] • 14-day EU right of withdrawal.';

  return (
    <footer className="site-footer-modern" aria-label={tf.aboutTitle || 'Footer'}>
      <div className="container">
        {/* Main 5-Column Brand + Navigation Structure */}
        <div className="footer-columns-grid">
          {/* Brand Identity Column */}
          <div className="footer-column footer-brand-column">
            <div className="footer-brand-mini">
              <img
                src="/logo.svg"
                alt="eshopstore.shop"
                width="28"
                height="28"
                className="footer-brand-logo"
              />
              <span className="footer-brand-name">
                Eshop<span className="footer-brand-accent">Store</span>
              </span>
            </div>
            <p className="footer-tagline-text">
              {tf.tagline || 'Your European destination for practical everyday gadgets.'}
            </p>
            <div className="footer-meta-list">
              <a href="mailto:support@eshopstore.shop" className="footer-meta-link">
                <Mail size={14} color="#2272FF" />
                <span>support@eshopstore.shop</span>
              </a>
              <div className="footer-meta-item">
                <Truck size={14} color="#2272FF" />
                <span>{dispatchLabel}</span>
              </div>
            </div>
          </div>

          {/* Col 1: About */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.aboutTitle || 'About Us'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={onOpenAbout || (() => onOpenLegal('mentions'))}>
                  {tf.story || 'Our Story'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenReassurance || (() => onOpenLegal('cgv'))}>
                  {guaranteesLabel}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('mentions')}>
                  {tf.contact || 'Contact Us'}
                </button>
              </li>
            </ul>
          </div>

          {/* Col 2: Customer Care */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.helpTitle || 'Customer Care'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={() => onOpenLegal('faq')}>{tf.faq || 'FAQ'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('shipping')}>{tf.deliveryTerms || 'Shipping & Delivery'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('retractation')}>{tf.returns14d || 'Returns & Withdrawal (14d)'}</button>
              </li>
              <li>
                <button type="button" onClick={onOpenTracking}>{tf.orderTracking || 'Track Your Order'}</button>
              </li>
            </ul>
          </div>

          {/* Col 3: Information & Legal */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.infoTitle || 'Information & Policies'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={() => onOpenLegal('cgv')}>{tf.cgv || 'Terms of Service'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('rgpd')}>{tf.privacy || 'Privacy Policy (GDPR)'}</button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('eshop:open-cookie-preferences'));
                  }}
                >
                  {tf.cookies || 'Cookie Preferences'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('mentions')}>{tf.legal || 'Legal Notice'}</button>
              </li>
            </ul>
          </div>

          {/* Col 4: Collections */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.categoriesTitle || 'Collections'}</h3>
            <ul className="footer-column-links">
              {MAIN_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button type="button" onClick={() => onSelectCategory(cat.id)}>
                    {getCategoryName(cat, lang)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Divider */}
        <div className="footer-divider-line" />

        {/* Footer Bottom Bar */}
        <div className="footer-bottom-flex">
          <div className="footer-legal-copy">
            <p className="copyright-text">
              © {new Date().getFullYear()} <strong>eshopstore.shop</strong> — {companyPlaceholder}
            </p>
          </div>

          {/* Payment Methods (Neutral Outline Style) */}
          <div className="footer-payments-wrap" aria-label="Accepted payment methods">
            <span className="payment-badge-pill">SSL</span>
            <span className="payment-badge-pill">CB</span>
            <span className="payment-badge-pill">VISA</span>
            <span className="payment-badge-pill">MASTERCARD</span>
            <span className="payment-badge-pill">APPLE PAY</span>
            <span className="payment-badge-pill">GOOGLE PAY</span>
            <span className="payment-badge-pill">STRIPE</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

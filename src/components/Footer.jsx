import React from 'react';
import { ShieldCheck, Lock, Mail, Truck } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { MAIN_CATEGORIES, getCategoryName } from '../data/categories';

export default function Footer({ onOpenLegal, onOpenTracking, onSelectCategory, onOpenAbout, onOpenReassurance, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tf = t.footer || {};
  const tn = t.nav || {};

  const guaranteesLabel = tn.guarantees || (lang === 'fr' ? 'Garanties UE' : lang === 'es' ? 'Garantías UE' : lang === 'en' ? 'EU Guarantees' : 'EU-Garantien');
  const dispatchLabel = lang === 'fr' ? 'Livraison suivie UE en 5 à 9 jours ouvrés' : lang === 'es' ? 'Envío UE con seguimiento en 5–9 días' : lang === 'en' ? 'Tracked EU delivery in 5–9 business days' : 'Versand in 5–9 Werktagen europaweit';
  const complianceSummary = lang === 'fr'
    ? 'Conforme UE • RGPD • Droit de rétractation 14j • Garantie légale 2 ans'
    : lang === 'es'
      ? 'Conforme UE • RGPD • Devolución 14 días • Garantía 2 años'
      : lang === 'en'
        ? 'EU Compliant • GDPR • 14-Day Statutory Return • 2-Year Warranty'
        : 'EU-konform • DSGVO • 14 Tage Widerrufsrecht • 2 Jahre Gewährleistung';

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
                width="26"
                height="26"
                className="footer-brand-logo"
              />
              <span>eshopstore.shop</span>
            </div>
            <p className="footer-tagline-text">
              {tf.tagline || 'Your trusted European destination for practical, dependable lifestyle products.'}
            </p>
            <div className="footer-meta-list">
              <a href="mailto:support@eshopstore.shop" className="footer-meta-link">
                <Mail size={14} />
                <span>support@eshopstore.shop</span>
              </a>
              <div className="footer-meta-item">
                <Truck size={14} />
                <span>{dispatchLabel}</span>
              </div>
            </div>
          </div>

          {/* Col 1: About */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.aboutTitle || 'Über uns'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={onOpenAbout || (() => onOpenLegal('mentions'))}>
                  {tf.story || 'Unsere Geschichte'}
                </button>
              </li>
              <li>
                <button type="button" onClick={onOpenReassurance || (() => onOpenLegal('cgv'))}>
                  {guaranteesLabel}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('mentions')}>
                  {tf.contact || 'Kontakt & Hilfe'}
                </button>
              </li>
            </ul>
          </div>

          {/* Col 2: Customer Care */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.helpTitle || 'Hilfe & Support'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={() => onOpenLegal('faq')}>{tf.faq || 'FAQ'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('shipping')}>{tf.deliveryTerms || 'Shipping & Delivery'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('retractation')}>{tf.returns14d || 'Rückgabe & Widerrufsrecht'}</button>
              </li>
              <li>
                <button type="button" onClick={onOpenTracking}>{tf.orderTracking || 'Sendungsverfolgung'}</button>
              </li>
            </ul>
          </div>

          {/* Col 3: Information & Legal */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.infoTitle || 'Rechtliches'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" onClick={() => onOpenLegal('cgv')}>{tf.cgv || 'AGB'}</button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('rgpd')}>{tf.privacy || 'Datenschutzerklärung'}</button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    window.dispatchEvent(new CustomEvent('eshop:open-cookie-preferences'));
                  }}
                >
                  {tf.cookies || 'Cookie-Einstellungen'}
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onOpenLegal('mentions')}>{tf.legal || 'Impressum'}</button>
              </li>
            </ul>
          </div>

          {/* Col 4: Collections */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.categoriesTitle || 'Produktwelten'}</h3>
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

        {/* Footer Bottom Bar: Copyright & Single-Row Payment Badges */}
        <div className="footer-bottom-flex">
          <div className="footer-legal-copy">
            <p className="copyright-text">
              © {new Date().getFullYear()} <strong>eshopstore.shop</strong> — ESHOP EUROPE COMMERCE SAS. {complianceSummary}
            </p>
          </div>

          {/* Payment Methods & SSL Seal */}
          <div className="footer-payments-wrap" aria-label="Accepted payment methods">
            <span className="payment-ssl-pill">
              <Lock size={12} />
              <span>SSL</span>
            </span>
            <span className="payment-badge-pill">CB</span>
            <span className="payment-badge-pill">VISA</span>
            <span className="payment-badge-pill">MASTERCARD</span>
            <span className="payment-badge-pill">APPLE PAY</span>
            <span className="payment-badge-pill">GOOGLE PAY</span>
            <span className="payment-badge-pill payment-badge-stripe">
              <ShieldCheck size={12} />
              <span>STRIPE</span>
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}

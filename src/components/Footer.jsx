import React from 'react';
import { Truck, ShieldCheck, Lock, Globe } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { MAIN_CATEGORIES, getCategoryName } from '../data/categories';

export default function Footer({ onOpenLegal, onOpenTracking, onSelectCategory, onOpenAbout, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tf = t.footer || {};

  return (
    <footer className="site-footer-modern" aria-label={tf.aboutTitle || 'Footer'}>
      <div className="container">
        {/* Main 4 Columns Structure */}
        <div className="footer-columns-grid">
          {/* Col 1: About */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.aboutTitle || 'Über uns'}</h3>
            <ul className="footer-column-links">
              <li>
                <button onClick={onOpenAbout || (() => onOpenLegal('mentions'))}>
                  {tf.story || 'Unsere Geschichte'}
                </button>
              </li>
              <li>
                <button onClick={() => onOpenLegal('mentions')}>{tf.contact || 'Kontakt & Hilfe'}</button>
              </li>
              <li>
                <button onClick={() => onOpenLegal('mentions')}>{tf.blog || 'Blog & Ratgeber'}</button>
              </li>
              <li>
                <span className="footer-note-text">
                  {tf.tagline || 'Ihr europäischer Online-Shop für praktische Qualitätsprodukte im Alltag.'}
                </span>
              </li>
            </ul>
          </div>

          {/* Col 2: Help */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.helpTitle || 'Hilfe & Support'}</h3>
            <ul className="footer-column-links">
              <li>
                <button onClick={() => onOpenLegal('cgv')}>{tf.faq || 'Häufig gestellte Fragen (FAQ)'}</button>
              </li>
              <li>
                <button onClick={() => onOpenLegal('cgv')}>{tf.deliveryTerms || 'Versand & Lieferzeiten'}</button>
              </li>
              <li>
                <button onClick={() => onOpenLegal('retractation')}>{tf.returns14d || 'Rückgabe & Widerrufsrecht (14 Tage)'}</button>
              </li>
              <li>
                <button onClick={onOpenTracking}>{tf.orderTracking || 'Sendungsverfolgung'}</button>
              </li>
            </ul>
          </div>

          {/* Col 3: Information */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.infoTitle || 'Rechtliches'}</h3>
            <ul className="footer-column-links">
              <li>
                <button onClick={() => onOpenLegal('cgv')}>{tf.cgv || 'Allgemeine Geschäftsbedingungen (AGB)'}</button>
              </li>
              <li>
                <button onClick={() => onOpenLegal('rgpd')}>{tf.privacy || 'Datenschutzerklärung'}</button>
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
                <button onClick={() => onOpenLegal('mentions')}>{tf.legal || 'Impressum'}</button>
              </li>
            </ul>
          </div>

          {/* Col 4: Categories */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.categoriesTitle || 'Produktwelten'}</h3>
            <ul className="footer-column-links">
              {MAIN_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button onClick={() => onSelectCategory(cat.id)}>
                    {getCategoryName(cat, lang)}
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer Divider */}
        <div className="footer-divider-line" />

        {/* Footer Bottom Bar: Badges, Payment Icons, Copyright */}
        <div className="footer-bottom-flex">
          <div className="footer-legal-copy">
            <div className="footer-brand-mini">
              <img
                src="/logo.svg"
                alt="EshopStore"
                style={{ width: '24px', height: '24px', objectFit: 'contain', borderRadius: '4px', verticalAlign: 'middle', marginRight: '6px' }}
              />
              <span>EshopStore</span>
            </div>
            <p className="copyright-text">
              © {new Date().getFullYear()} eshopstore.shop. {tf.copyright || 'Alle Rechte vorbehalten. Online-Handel konform mit den Richtlinien der Europäischen Union (DSGVO, 14 Tage Widerrufsrecht, 2 Jahre gesetzliche Gewährleistung).'}
            </p>
          </div>

          {/* Payment Icons */}
          <div className="footer-payments-wrap">
            <span className="payment-badge-pill">CB</span>
            <span className="payment-badge-pill">VISA</span>
            <span className="payment-badge-pill">MASTERCARD</span>
            <span className="payment-badge-pill">STRIPE</span>
            <span className="payment-badge-pill">APPLE PAY</span>
            <span className="payment-badge-pill">GOOGLE PAY</span>
          </div>
        </div>
      </div>
    </footer>
  );
}

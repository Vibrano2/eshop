import React from 'react';
import { Mail, Truck, ExternalLink } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { MAIN_CATEGORIES, getCategoryName } from '../data/categories';
import { useLegal, legalPlaceholder, legalEntityLines } from '../hooks/useLegal';

export default function Footer({ onOpenLegal, onOpenTracking, onSelectCategory, onOpenAbout, onOpenReassurance, lang = 'en' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.en;
  const tf = t.footer || {};
  const legal = useLegal();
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

  const odrLabel = lang === 'fr'
    ? 'Règlement en ligne des litiges (plateforme européenne ODR)'
    : lang === 'de'
      ? 'Online-Streitbeilegung (europäische OS-Plattform)'
      : lang === 'es'
        ? 'Resolución de litigios en línea (plataforma europea ODR)'
        : 'Online dispute resolution (European ODR platform)';

  const legalSummary = tf.copyright || (
    lang === 'fr'
      ? 'Tous droits réservés. Droit de rétractation 14 jours (UE).'
      : lang === 'de'
        ? 'Alle Rechte vorbehalten. 14 Tage EU-Widerrufsrecht.'
        : lang === 'es'
          ? 'Todos los derechos reservados. Derecho de desistimiento 14 días (UE).'
          : 'All rights reserved. 14-day EU right of withdrawal.'
  );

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
              {legal?.supportEmail && (
                <a href={`mailto:${legal.supportEmail}`} className="footer-meta-link footer-meta-link--wrap">
                  <Mail size={14} color="#2272FF" />
                  <span className="footer-email-text">{legal.supportEmail}</span>
                </a>
              )}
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
                <button type="button" className="footer-link-btn" onClick={onOpenAbout || (() => onOpenLegal('mentions'))}>
                  {tf.story || 'Our Story'}
                </button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={onOpenReassurance || (() => onOpenLegal('cgv'))}>
                  {guaranteesLabel}
                </button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('mentions')}>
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
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('faq')}>{tf.faq || 'FAQ'}</button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('shipping')}>{tf.deliveryTerms || 'Shipping & Delivery'}</button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('retractation')}>{tf.returns14d || 'Returns & Withdrawal (14d)'}</button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={onOpenTracking}>{tf.orderTracking || 'Track Your Order'}</button>
              </li>
            </ul>
          </div>

          {/* Col 3: Information & Legal */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.infoTitle || 'Information & Policies'}</h3>
            <ul className="footer-column-links">
              <li>
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('cgv')}>{tf.cgv || 'Terms of Service'}</button>
              </li>
              <li>
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('rgpd')}>{tf.privacy || 'Privacy Policy (GDPR)'}</button>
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
                <button type="button" className="footer-link-btn" onClick={() => onOpenLegal('mentions')}>{tf.legal || 'Legal Notice'}</button>
              </li>
            </ul>
          </div>

          {/* Col 4: Collections */}
          <div className="footer-column">
            <h3 className="footer-column-title">{tf.categoriesTitle || 'Collections'}</h3>
            <ul className="footer-column-links">
              {MAIN_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <button type="button" className="footer-link-btn" onClick={() => onSelectCategory(cat.id)}>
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
          <div className="footer-legal-copy footer-legal-copy--wrap">
            <p className="copyright-text copyright-text--wrap">
              © {new Date().getFullYear()} <strong>eshopstore.shop</strong> : {legalSummary}
            </p>
            <p className="copyright-text copyright-text--wrap footer-legal-placeholder">
              {legal?.configured ? legalEntityLines(legal).join(' • ') : legalPlaceholder(lang)}
            </p>
            <p className="footer-odr-row">
              <a
                href="https://ec.europa.eu/consumers/odr"
                target="_blank"
                rel="noopener noreferrer"
                className="footer-odr-link"
              >
                <span className="footer-odr-link-text">{odrLabel}</span>
                <ExternalLink size={13} aria-hidden="true" />
              </a>
            </p>
          </div>
        </div>
      </div>
    </footer>
  );
}

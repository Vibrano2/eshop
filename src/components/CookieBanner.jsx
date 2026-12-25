import React, { useState, useEffect } from 'react';
import { ShieldCheck, Cookie, Settings, Check, X, Info, ExternalLink } from 'lucide-react';
import { TRANSLATIONS } from '../data/translations';
import { initAnalytics } from '../services/analytics';

const STORAGE_KEY = 'eshop_cookie_consent';

const updateGoogleConsent = (prefs) => {
  if (typeof window !== 'undefined' && typeof window.gtag === 'function') {
    window.gtag('consent', 'update', {
      analytics_storage: prefs.analytics ? 'granted' : 'denied',
      ad_storage: prefs.marketing ? 'granted' : 'denied',
      ad_user_data: prefs.marketing ? 'granted' : 'denied',
      ad_personalization: prefs.marketing ? 'granted' : 'denied'
    });
  }
};

export default function CookieBanner({ onOpenPrivacyPolicy, lang = 'de' }) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tck = t.cookie || {};

  const [hasConsented, setHasConsented] = useState(true); // default true to avoid flash
  const [showPreferences, setShowPreferences] = useState(false);
  const [preferences, setPreferences] = useState({
    essential: true, // Always true & required
    analytics: true,
    marketing: true
  });

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (!saved) {
        setHasConsented(false);
      } else {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') {
          const loadedPrefs = {
            essential: true,
            analytics: Boolean(parsed.analytics),
            marketing: Boolean(parsed.marketing)
          };
          setPreferences(loadedPrefs);
          updateGoogleConsent(loadedPrefs);
        }
      }
    } catch {
      setHasConsented(false);
    }

    // Listen for custom event from footer link "Gestion des cookies"
    const handleOpenPreferences = () => {
      setShowPreferences(true);
    };
    window.addEventListener('eshop:open-cookie-preferences', handleOpenPreferences);
    return () => {
      window.removeEventListener('eshop:open-cookie-preferences', handleOpenPreferences);
    };
  }, []);

  const saveConsent = (prefs) => {
    const payload = {
      essential: true,
      analytics: Boolean(prefs.analytics),
      marketing: Boolean(prefs.marketing),
      timestamp: new Date().toISOString()
    };
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('Cookie consent localStorage error:', e);
    }
    setPreferences(payload);
    updateGoogleConsent(payload);
    if (payload.analytics) initAnalytics();
    setHasConsented(true);
    setShowPreferences(false);
  };

  const handleAcceptAll = () => {
    saveConsent({ essential: true, analytics: true, marketing: true });
  };

  const handleDeclineAll = () => {
    saveConsent({ essential: true, analytics: false, marketing: false });
  };

  const handleSavePreferences = () => {
    saveConsent(preferences);
  };

  // If already consented and modal not opened, render nothing
  if (hasConsented && !showPreferences) {
    return null;
  }

  return (
    <>
      {/* 1. FLOATING BOTTOM BANNER (When no choice made yet) */}
      {!hasConsented && !showPreferences && (
        <aside
          role="region"
          aria-label={tck.title || 'Cookies & Privacy'}
          className="cookie-consent-banner cookie-consent-banner--compact-mobile"
        >
          <div className="cookie-banner-container cookie-banner-container--compact-mobile">
            <div className="cookie-banner-content">
              <div className="cookie-banner-icon-wrap">
                <Cookie size={24} className="cookie-banner-icon" />
              </div>
              <div className="cookie-banner-text">
                <h4 className="cookie-banner-title">
                  {tck.title || (lang === 'fr' ? 'Respect de votre vie privée & Cookies UE' : lang === 'en' ? 'Your Privacy & EU Cookies' : lang === 'es' ? 'Tu privacidad y cookies UE' : 'Ihre Privatsphäre & EU-Cookies')}
                </h4>
                <p className="cookie-banner-desc">
                  {tck.text || (lang === 'fr'
                    ? "Conformément au RGPD et à la directive européenne ePrivacy, nous utilisons des cookies pour sécuriser votre navigation, mesurer anonymement l'audience et personnaliser nos services."
                    : lang === 'en'
                    ? 'In accordance with EU GDPR and ePrivacy guidelines, we use cookies to ensure security, anonymously analyze traffic, and improve your experience.'
                    : lang === 'es' ? 'Conforme al RGPD europeo y la directiva ePrivacy, usamos cookies para una navegación segura, medición anónima de audiencia y una mejor experiencia.' : 'Gemäß der europäischen DSGVO und ePrivacy-Richtlinie nutzen wir Cookies für sichere Abläufe, anonyme Reichweitenmessung und ein besseres Einkaufserlebnis.')}
                </p>
                <div className="cookie-banner-links">
                  {onOpenPrivacyPolicy && (
                    <button
                      type="button"
                      onClick={onOpenPrivacyPolicy}
                      className="cookie-banner-link-btn cookie-banner-link-btn--full-text"
                    >
                      <Info size={13} />
                      <span>{lang === 'fr' ? 'Lire notre Politique de Confidentialité' : lang === 'en' ? 'Read our Privacy Policy' : lang === 'es' ? 'Leer nuestra política de privacidad' : 'Datenschutzerklärung lesen'}</span>
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="cookie-banner-actions cookie-banner-actions--mobile-row">
              <button
                type="button"
                onClick={handleDeclineAll}
                className="cookie-btn cookie-btn-refuse"
                title={tck.rejectAll || 'Decline'}
              >
                {tck.rejectAll || (lang === 'fr' ? 'Continuer sans accepter' : lang === 'en' ? 'Decline Non-Essential' : lang === 'es' ? 'Solo necesarias' : 'Nur notwendige')}
              </button>
              <button
                type="button"
                onClick={() => setShowPreferences(true)}
                className="cookie-btn cookie-btn-customize"
                title={tck.customize || 'Customize'}
              >
                <Settings size={15} />
                <span className="cookie-btn-label">{tck.customize || (lang === 'fr' ? 'Personnaliser' : lang === 'en' ? 'Customize' : lang === 'es' ? 'Personalizar' : 'Einstellungen')}</span>
              </button>
              <button
                type="button"
                onClick={handleAcceptAll}
                className="cookie-btn cookie-btn-accept cookie-btn-accept--one-row"
                title={tck.acceptAll || 'Accept All'}
              >
                <Check size={16} />
                <span className="cookie-btn-label">{tck.acceptAll || (lang === 'fr' ? 'Tout accepter' : lang === 'en' ? 'Accept All' : lang === 'es' ? 'Aceptar todo' : 'Alle akzeptieren')}</span>
              </button>
            </div>
          </div>
        </aside>
      )}

      {/* 2. PRIVACY & COOKIE PREFERENCES MODAL */}
      {showPreferences && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={lang === 'fr' ? 'Centre de préférences de confidentialité' : lang === 'de' ? 'Datenschutz-Präferenzen' : lang === 'es' ? 'Centro de preferencias de privacidad' : 'Privacy preference center'}
          className="modal-backdrop"
          onClick={() => {
            if (hasConsented) setShowPreferences(false);
          }}
        >
          <div
            className="cookie-preferences-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="cookie-modal-header">
              <div className="cookie-modal-header-main">
                <div className="cookie-modal-icon-badge">
                  <ShieldCheck size={20} color="#2563eb" />
                </div>
                <div>
                  <h3 className="cookie-modal-title">
                    {lang === 'fr' ? 'Centre de Préférences de Confidentialité' : lang === 'en' ? 'Privacy Preference Center' : lang === 'es' ? 'Centro de preferencias de privacidad' : 'Datenschutz-Präferenzen'}
                  </h3>
                  <span className="cookie-modal-subtitle">
                    {lang === 'fr' ? 'Conformité européenne RGPD 2016/679' : lang === 'en' ? 'European GDPR Compliance 2016/679' : lang === 'es' ? 'Conformidad RGPD europeo 2016/679' : 'EU-DSGVO Konformität 2016/679'}
                  </span>
                </div>
              </div>
              {hasConsented && (
                <button
                  type="button"
                  onClick={() => setShowPreferences(false)}
                  className="modal-close-btn"
                  aria-label={lang === 'fr' ? 'Fermer' : lang === 'de' ? 'Schließen' : lang === 'es' ? 'Cerrar' : 'Close'}
                >
                  <X size={20} />
                </button>
              )}
            </div>

            {/* Modal Body */}
            <div className="cookie-modal-body">
              <p className="cookie-modal-intro">
                {lang === 'fr'
                  ? 'Nous accordons une importance primordiale à la protection de vos données personnelles. Vous pouvez ajuster ci-dessous vos préférences pour chaque finalité de traceur.'
                  : lang === 'en'
                  ? 'We place utmost importance on protecting your personal data. You can customize your cookie preferences for each category below.'
                  : lang === 'es' ? 'La protección de tus datos personales es nuestra prioridad. Ajusta aquí tus preferencias para cada categoría.' : 'Der Schutz Ihrer persönlichen Daten hat für uns höchste Priorität. Passen Sie hier Ihre Einstellungen für die verschiedenen Kategorien an.'}
              </p>

              <div className="cookie-categories-list">
                {/* Category 1: Essential (Required) */}
                <div className="cookie-category-card">
                  <div className="cookie-category-header">
                    <div className="cookie-category-info">
                      <div className="cookie-category-title-row">
                        <strong className="cookie-category-name">
                          {lang === 'fr' ? 'Cookies Essentiels & Techniques' : lang === 'en' ? 'Strictly Necessary Cookies' : lang === 'es' ? 'Cookies esenciales y técnicas' : 'Notwendige Cookies'}
                        </strong>
                        <span className="cookie-badge-required">
                          {lang === 'fr' ? 'Toujours Actifs' : lang === 'en' ? 'Always Active' : lang === 'es' ? 'Siempre activas' : 'Immer aktiv'}
                        </span>
                      </div>
                      <p className="cookie-category-desc">
                        {lang === 'fr'
                          ? "Indispensables au fonctionnement du site : maintien du panier d'achat, connexion sécurisée à votre compte client, mémorisation de votre devise (€) et sécurité des transactions PCI-DSS."
                          : lang === 'en'
                          ? 'Essential for core functionality: shopping cart persistence, secure customer account login, currency preferences (€), and PCI-DSS payment security.'
                          : lang === 'es' ? 'Imprescindibles para el funcionamiento del sitio: cesta de compra, acceso seguro a tu cuenta, moneda (€) y seguridad de pago PCI-DSS.' : 'Erforderlich für Grundfunktionen: Warenkorbfunktion, sichere Kundenanmeldung, Währungseinstellungen (€) und PCI-DSS-Zahlungssicherheit.'}
                      </p>
                    </div>
                    <div className="cookie-toggle-wrap">
                      <input
                        type="checkbox"
                        checked={true}
                        disabled={true}
                        aria-label={lang === 'fr' ? 'Cookies essentiels requis' : lang === 'de' ? 'Notwendige Cookies' : lang === 'es' ? 'Cookies esenciales obligatorias' : 'Required cookies'}
                        className="cookie-switch-input"
                      />
                    </div>
                  </div>
                </div>

                {/* Category 2: Analytics / Audience */}
                <div className="cookie-category-card">
                  <div className="cookie-category-header">
                    <div className="cookie-category-info">
                      <div className="cookie-category-title-row">
                        <strong className="cookie-category-name">
                          {lang === 'fr' ? "Mesure d'Audience & Performance" : lang === 'en' ? 'Performance & Analytics' : lang === 'es' ? 'Medición de audiencia y rendimiento' : 'Statistiken & Performance'}
                        </strong>
                        <span className="cookie-badge-optional">
                          {lang === 'fr' ? 'Optionnel' : lang === 'en' ? 'Optional' : lang === 'es' ? 'Opcional' : 'Optional'}
                        </span>
                      </div>
                      <p className="cookie-category-desc">
                        {lang === 'fr'
                          ? "Permettent d'analyser de manière totalement anonymisée la fréquentation et l'ergonomie des pages afin d'améliorer en permanence la fluidité et les temps de chargement."
                          : lang === 'en'
                          ? 'Enables anonymous analytics regarding site traffic and usability to continuously improve load times and experience.'
                          : lang === 'es' ? 'Permiten analizar de forma anónima el tráfico y la usabilidad para mejorar los tiempos de carga y la experiencia.' : 'Ermöglicht anonyme Reichweiten- und Leistungsanalysen zur stetigen Verbesserung von Ladezeiten und Bedienbarkeit.'}
                      </p>
                    </div>
                    <label className="cookie-toggle-wrap cookie-toggle-wrap--clickable">
                      <input
                        type="checkbox"
                        checked={preferences.analytics}
                        onChange={(e) => setPreferences({ ...preferences, analytics: e.target.checked })}
                        className="cookie-switch-input"
                        aria-label={lang === 'fr' ? 'Activer les cookies de mesure d’audience' : lang === 'de' ? 'Statistik-Cookies umschalten' : lang === 'es' ? 'Activar cookies de medición de audiencia' : 'Toggle analytics cookies'}
                      />
                      <span className="cookie-switch-slider"></span>
                    </label>
                  </div>
                </div>

                {/* Category 3: Personalization / Marketing */}
                <div className="cookie-category-card">
                  <div className="cookie-category-header">
                    <div className="cookie-category-info">
                      <div className="cookie-category-title-row">
                        <strong className="cookie-category-name">
                          {lang === 'fr' ? 'Personnalisation & Expérience' : lang === 'en' ? 'Personalization & Experience' : lang === 'es' ? 'Personalización y experiencia' : 'Personalisierung'}
                        </strong>
                        <span className="cookie-badge-optional">
                          {lang === 'fr' ? 'Optionnel' : lang === 'en' ? 'Optional' : lang === 'es' ? 'Opcional' : 'Optional'}
                        </span>
                      </div>
                      <p className="cookie-category-desc">
                        {lang === 'fr'
                          ? "Mémorisent vos préférences de filtres, les produits consultés récemment et permettent d'afficher des suggestions adaptées à vos besoins réels. Zéro revente de vos données."
                          : lang === 'en'
                          ? 'Remembers your filter preferences and recently viewed items to present relevant product recommendations. No data sold.'
                          : lang === 'es' ? 'Recuerdan tus filtros y productos vistos recientemente para mostrarte sugerencias útiles. Sin venta de datos.' : 'Speichert Filtereinstellungen und kürzlich angesehene Artikel für passende Produktempfehlungen. Kein Weiterverkauf von Daten.'}
                      </p>
                    </div>
                    <label className="cookie-toggle-wrap cookie-toggle-wrap--clickable">
                      <input
                        type="checkbox"
                        checked={preferences.marketing}
                        onChange={(e) => setPreferences({ ...preferences, marketing: e.target.checked })}
                        className="cookie-switch-input"
                        aria-label={lang === 'fr' ? 'Activer les cookies de personnalisation' : lang === 'de' ? 'Personalisierungs-Cookies umschalten' : lang === 'es' ? 'Activar cookies de personalización' : 'Toggle marketing cookies'}
                      />
                      <span className="cookie-switch-slider"></span>
                    </label>
                  </div>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="cookie-modal-footer">
              <div className="cookie-modal-footer-left">
                {onOpenPrivacyPolicy && (
                  <button
                    type="button"
                    onClick={() => {
                      setShowPreferences(false);
                      onOpenPrivacyPolicy();
                    }}
                    className="cookie-banner-link-btn cookie-banner-link-btn--full-text"
                  >
                    <ExternalLink size={13} />
                    <span>{lang === 'fr' ? 'Consulter la Politique de Confidentialité' : lang === 'en' ? 'View Privacy Policy' : lang === 'es' ? 'Ver la política de privacidad' : 'Datenschutzerklärung ansehen'}</span>
                  </button>
                )}
              </div>
              <div className="cookie-modal-footer-right cookie-modal-footer-right--mobile-wrap">
                <button
                  type="button"
                  onClick={handleDeclineAll}
                  className="btn btn-outline btn-sm"
                >
                  {tck.rejectAll || (lang === 'fr' ? 'Tout refuser' : lang === 'en' ? 'Decline All' : lang === 'es' ? 'Solo necesarias' : 'Nur notwendige')}
                </button>
                <button
                  type="button"
                  onClick={handleSavePreferences}
                  className="btn btn-secondary btn-sm"
                >
                  {tck.save || (lang === 'fr' ? 'Enregistrer mes choix' : lang === 'en' ? 'Save Preferences' : lang === 'es' ? 'Guardar mis opciones' : 'Auswahl speichern')}
                </button>
                <button
                  type="button"
                  onClick={handleAcceptAll}
                  className="btn btn-primary btn-sm"
                >
                  {tck.acceptAll || (lang === 'fr' ? 'Tout accepter' : lang === 'en' ? 'Accept All' : lang === 'es' ? 'Aceptar todo' : 'Alle akzeptieren')}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

import React, { useState } from 'react';
import { Mail, ArrowRight, CheckCircle, AlertCircle } from 'lucide-react';
import { apiSubscribeNewsletter } from '../services/api';
import { TRANSLATIONS } from '../data/translations';

// Slice A local strings (fr/en/de/es) for double opt-in states.
// French is the fallback.
const NEWSLETTER_STRINGS = {
  fr: {
    pending: 'Presque terminé : cliquez sur le lien de confirmation envoyé à votre adresse e-mail (valable 48 heures). Votre code de bienvenue vous sera remis après confirmation.',
    unavailable: 'Service e-mail non configuré : l\'inscription à la newsletter est indisponible pour le moment. Aucun e-mail n\'a été envoyé.',
    already: 'Vous êtes déjà inscrit à la newsletter.',
    personalCode: 'Votre code personnel :',
    networkError: 'Erreur réseau. Veuillez réessayer.'
  },
  en: {
    pending: 'Almost done: click the confirmation link sent to your email address (valid 48 hours). Your welcome code will be issued after confirmation.',
    unavailable: 'Email service is not configured: newsletter signup is currently unavailable. No email has been sent.',
    already: 'You are already subscribed to the newsletter.',
    personalCode: 'Your personal code:',
    networkError: 'Network error. Please try again.'
  },
  de: {
    pending: 'Fast geschafft: Klicken Sie auf den Bestätigungslink in Ihrer E-Mail (48 Stunden gültig). Ihr Willkommenscode wird nach der Bestätigung ausgestellt.',
    unavailable: 'E-Mail-Dienst nicht konfiguriert: Die Newsletter-Anmeldung ist derzeit nicht verfügbar. Es wurde keine E-Mail gesendet.',
    already: 'Sie sind bereits für den Newsletter angemeldet.',
    personalCode: 'Ihr persönlicher Code:',
    networkError: 'Netzwerkfehler. Bitte versuchen Sie es erneut.'
  },
  es: {
    pending: 'Casi listo: haz clic en el enlace de confirmación enviado a tu correo (válido 48 horas). Tu código de bienvenida se emitirá tras la confirmación.',
    unavailable: 'Servicio de correo no configurado: la suscripción al boletín no está disponible por el momento. No se ha enviado ningún correo.',
    already: 'Ya estás suscrito al boletín.',
    personalCode: 'Tu código personal:',
    networkError: 'Error de red. Inténtalo de nuevo.'
  }
};

export default function NewsletterSection({ onOpenLegal, lang = 'de' }) {
  const [email, setEmail] = useState('');
  const [gdprAccepted, setGdprAccepted] = useState(false);
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tn = t.newsletter || {};
  const ns = NEWSLETTER_STRINGS[lang] || NEWSLETTER_STRINGS.fr;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email || !email.includes('@')) {
      setStatus('error');
      setErrorMsg(
        lang === 'fr'
          ? 'Veuillez saisir une adresse e-mail valide.'
          : lang === 'es'
            ? 'Introduce una dirección de correo válida.'
            : lang === 'en'
              ? 'Please enter a valid email address.'
              : 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
      );
      return;
    }

    if (!gdprAccepted) {
      setStatus('error');
      setErrorMsg(tn.gdprRequired || 'Please accept the GDPR privacy consent checkbox.');
      return;
    }

    setStatus('loading');
    setErrorMsg('');
    try {
      const res = await apiSubscribeNewsletter(email);
      if (res && res.success && res.status === 'pending') {
        // Double opt-in: no code yet, confirmation email sent.
        setSuccessMsg(ns.pending);
        setStatus('success');
        setEmail('');
        setGdprAccepted(false);
      } else if (res && res.success) {
        setSuccessMsg(
          res.promoCode
            ? `${ns.already} ${ns.personalCode} ${res.promoCode}`
            : ns.already
        );
        setStatus('success');
        setEmail('');
        setGdprAccepted(false);
      } else if (res && (res.status === 503 || res.emailConfigured === false)) {
        setStatus('error');
        setErrorMsg(ns.unavailable);
      } else {
        setStatus('error');
        setErrorMsg(res?.error || ns.networkError);
      }
    } catch {
      setStatus('error');
      setErrorMsg(ns.networkError);
    }
  };

  return (
    <section className="newsletter-section-soft">
      <div className="container">
        <div className="newsletter-box newsletter-card-surface">
          <div className="newsletter-icon-circle">
            <Mail size={24} color="#2272FF" />
          </div>
          <h2 className="section-title" style={{ marginBottom: '0.5rem' }}>
            {tn.title || 'Weekly offers & practical finds'}
          </h2>
          <p className="newsletter-subtitle-text">
            {tn.subtitle || 'Get seasonal promos and helpful new arrivals straight to your inbox.'}
          </p>

          {status === 'success' ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#ECFDF5', border: '1px solid #12A66B', color: '#0B6E47', padding: '0.85rem 1.25rem', borderRadius: '10px', fontSize: '0.875rem', fontWeight: 600 }}>
              <CheckCircle size={18} color="#12A66B" />
              <span style={{ overflowWrap: 'anywhere' }}>{successMsg || ns.pending}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="newsletter-form-mobile">
              <div className="newsletter-form-row">
                <input
                  type="email"
                  required
                  placeholder={tn.placeholder || 'your@email.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="newsletter-email-input"
                  style={{ minHeight: 44, minWidth: 0, boxSizing: 'border-box' }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={status === 'loading'}
                  style={{ minHeight: 44, flexWrap: 'wrap' }}
                >
                  {status === 'loading' ? (tn.subscribing || 'Subscribing...') : (
                    <>
                      <span>{tn.subscribeBtn || 'Subscribe'}</span>
                      <ArrowRight size={16} />
                    </>
                  )}
                </button>
              </div>

              <label style={{ display: 'flex', alignItems: 'flex-start', gap: '0.55rem', marginTop: '0.85rem', fontSize: '0.78rem', color: '#667085', lineHeight: 1.45, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={gdprAccepted}
                  onChange={(e) => {
                    setGdprAccepted(e.target.checked);
                    if (status === 'error') setStatus('idle');
                  }}
                  style={{ marginTop: '0.18rem', accentColor: '#2272FF', width: 20, height: 20, flexShrink: 0 }}
                />
                <span>
                  {tn.gdprConsent || 'I agree to receive emails and accept the Privacy Policy (GDPR).'}
                  {onOpenLegal && (
                    <>
                      {' '}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.preventDefault();
                          onOpenLegal('rgpd');
                        }}
                        style={{ background: 'none', border: 'none', color: '#2272FF', textDecoration: 'underline', cursor: 'pointer', padding: 0, fontWeight: 600, fontSize: 'inherit' }}
                      >
                        GDPR
                      </button>
                    </>
                  )}
                </span>
              </label>

              {status === 'error' && errorMsg && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', marginTop: '0.6rem', color: '#B42318', fontSize: '0.8rem', fontWeight: 600 }}>
                  <AlertCircle size={14} />
                  <span>{errorMsg}</span>
                </div>
              )}
            </form>
          )}

          <p style={{ fontSize: '0.75rem', color: '#667085', marginTop: '1rem' }}>
            {tn.trustNotice || 'No spam. Unsubscribe anytime with 1 click.'}
          </p>
        </div>
      </div>
    </section>
  );
}

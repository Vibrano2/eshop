import React, { useState } from 'react';
import { Mail, ArrowRight, CheckCircle, AlertCircle } from 'lucide-react';
import { apiSubscribeNewsletter } from '../services/api';
import { TRANSLATIONS } from '../data/translations';

export default function NewsletterSection({ onOpenLegal, lang = 'de' }) {
  const [email, setEmail] = useState('');
  const [gdprAccepted, setGdprAccepted] = useState(false);
  const [status, setStatus] = useState('idle');
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tn = t.newsletter || {};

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
      if (res && res.success) {
        setSuccessMsg(
          res.promoCode
            ? `${tn.success || 'Thank you for subscribing!'} ${lang === 'fr' ? 'Votre code personnel :' : lang === 'de' ? 'Ihr persönlicher Code:' : lang === 'es' ? 'Tu código personal:' : 'Your personal code:'} ${res.promoCode}`
            : (res.message || tn.success || 'Thank you for subscribing!')
        );
        setStatus('success');
        setEmail('');
        setGdprAccepted(false);
      } else {
        setStatus('error');
        setErrorMsg(res?.error || 'Subscription failed');
      }
    } catch {
      setStatus('error');
      setErrorMsg('Network error');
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
          <p style={{ color: '#667085', fontSize: '0.95rem', marginBottom: '1.5rem', maxWidth: '540px', marginLeft: 'auto', marginRight: 'auto' }}>
            {tn.subtitle || 'Get seasonal promos and helpful new arrivals straight to your inbox.'}
          </p>

          {status === 'success' ? (
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem', backgroundColor: '#ECFDF5', border: '1px solid #12A66B', color: '#0B6E47', padding: '0.85rem 1.25rem', borderRadius: '10px', fontSize: '0.875rem', fontWeight: 600 }}>
              <CheckCircle size={18} color="#12A66B" />
              <span>{successMsg || tn.success || 'Thank you for subscribing!'}</span>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ maxWidth: '480px', margin: '0 auto', textAlign: 'left' }}>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <input
                  type="email"
                  required
                  placeholder={tn.placeholder || 'your@email.com'}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  style={{
                    flex: '1 1 240px',
                    padding: '0.75rem 1rem',
                    borderRadius: '10px',
                    border: '1px solid #E4E9F2',
                    backgroundColor: '#F4F8FF',
                    fontSize: '0.875rem',
                    color: '#1A1F2B',
                    outline: 'none'
                  }}
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={status === 'loading'}
                  style={{ flexShrink: 0 }}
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
                  style={{ marginTop: '0.18rem', accentColor: '#2272FF', width: 15, height: 15, flexShrink: 0 }}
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

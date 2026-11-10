import React, { useState } from 'react';
import { Mail, CheckCircle2, ShieldCheck, Loader2 } from 'lucide-react';
import { apiSubscribeNewsletter } from '../services/api';
import { TRANSLATIONS } from '../data/translations';

export default function NewsletterSection({ lang = 'de' }) {
  const [email, setEmail] = useState('');
  const [subscribed, setSubscribed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const tn = t.newsletter || {};

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true);
    try {
      const res = await apiSubscribeNewsletter(email.trim());
      if (res && res.success) {
        setSuccessMessage(res.message || tn.success || 'Vielen Dank für Ihre Anmeldung!');
        setSubscribed(true);
      }
    } catch {
      setSuccessMessage(tn.success || 'Vielen Dank für Ihre Anmeldung!');
      setSubscribed(true);
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="newsletter-section" aria-label={tn.title || 'Newsletter'}>
      <div className="container">
        <div className="newsletter-card">
          <div className="newsletter-content">
            <div className="newsletter-icon-wrap">
              <Mail size={24} color="#ea580c" />
            </div>
            <h2 className="newsletter-title">{tn.title || 'Ne manquez aucune nouveauté'}</h2>
            <p className="newsletter-text">
              {tn.subtitle || 'Recevez nos offres, nouveautés et sélections directement par e-mail.'}
            </p>

            {subscribed ? (
              <div className="newsletter-success">
                <CheckCircle2 size={18} color="#16a34a" />
                <span>{successMessage || tn.success}</span>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="newsletter-form">
                <div className="newsletter-input-group">
                  <input
                    type="email"
                    required
                    placeholder={tn.placeholder || 'Ihre E-Mail-Adresse'}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="newsletter-input"
                    aria-label={tn.placeholder || 'E-Mail'}
                    disabled={loading}
                  />
                  <button type="submit" className="btn btn-primary newsletter-btn" disabled={loading}>
                    {loading ? <Loader2 size={16} className="spin" /> : (tn.subscribeBtn || 'Anmelden')}
                  </button>
                </div>
                <div className="newsletter-trust">
                  <ShieldCheck size={14} color="#64748b" />
                  <span>{tn.trustNotice || 'Kein Spam. Abmeldung jederzeit mit 1 Klick möglich.'}</span>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

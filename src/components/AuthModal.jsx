import React, { useState, useEffect } from 'react';
import {
  X,
  Mail,
  Lock,
  User,
  Eye,
  EyeOff,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
  ShieldCheck,
  Phone,
  MessageSquare,
} from 'lucide-react';
import { apiLogin, apiRegister, apiPhoneOtpConfig, apiRequestPhoneOtp, apiVerifyPhoneOtp } from '../services/api';
import { TRANSLATIONS } from '../data/translations';

// Slice A local strings (fr/en/de/es). Kept in-component so the shared
// translations file stays untouched; French is the fallback.
const RESET_STRINGS = {
  fr: {
    forgotTitle: 'Mot de passe oublié',
    forgotSubtitle: 'Recevez un lien de réinitialisation par e-mail, valable 1 heure.',
    forgotBtn: 'Envoyer le lien',
    forgotSent: 'Si un compte existe pour cette adresse e-mail, un lien de réinitialisation vient d\'être envoyé. Il expire dans 1 heure.',
    emailUnavailable: 'Service e-mail non configuré : la réinitialisation est indisponible pour le moment. Aucun e-mail n\'a été envoyé.',
    resetTitle: 'Nouveau mot de passe',
    resetSubtitle: 'Choisissez un nouveau mot de passe pour votre compte.',
    resetToken: 'Lien ou code de réinitialisation',
    resetTokenHint: 'Collez le lien reçu par e-mail, ou ouvrez-le directement.',
    newPassword: 'Nouveau mot de passe (8 caractères min.)',
    confirmPassword: 'Confirmer le nouveau mot de passe',
    resetBtn: 'Réinitialiser mon mot de passe',
    resetDone: 'Mot de passe réinitialisé. Connectez-vous avec votre nouveau mot de passe.',
    passwordMismatch: 'Les deux mots de passe ne correspondent pas.',
    passwordShort: 'Le mot de passe doit contenir au moins 8 caractères.',
    backToLogin: 'Retour à la connexion',
    networkError: 'Erreur réseau. Veuillez réessayer.',
    emailRequired: 'Veuillez renseigner une adresse e-mail valide.'
  },
  en: {
    forgotTitle: 'Forgot password',
    forgotSubtitle: 'Get a password reset link by email, valid for 1 hour.',
    forgotBtn: 'Send the link',
    forgotSent: 'If an account exists for this email address, a reset link has just been sent. It expires in 1 hour.',
    emailUnavailable: 'Email service is not configured: password reset is currently unavailable. No email has been sent.',
    resetTitle: 'New password',
    resetSubtitle: 'Choose a new password for your account.',
    resetToken: 'Reset link or code',
    resetTokenHint: 'Paste the link from your email, or open it directly.',
    newPassword: 'New password (min. 8 characters)',
    confirmPassword: 'Confirm the new password',
    resetBtn: 'Reset my password',
    resetDone: 'Password reset. Sign in with your new password.',
    passwordMismatch: 'The two passwords do not match.',
    passwordShort: 'The password must contain at least 8 characters.',
    backToLogin: 'Back to sign in',
    networkError: 'Network error. Please try again.',
    emailRequired: 'Please enter a valid email address.'
  },
  de: {
    forgotTitle: 'Passwort vergessen',
    forgotSubtitle: 'Erhalten Sie einen Link zum Zurücksetzen per E-Mail, 1 Stunde gültig.',
    forgotBtn: 'Link senden',
    forgotSent: 'Falls ein Konto für diese E-Mail-Adresse existiert, wurde ein Link zum Zurücksetzen gesendet. Er läuft in 1 Stunde ab.',
    emailUnavailable: 'E-Mail-Dienst nicht konfiguriert: Das Zurücksetzen ist derzeit nicht verfügbar. Es wurde keine E-Mail gesendet.',
    resetTitle: 'Neues Passwort',
    resetSubtitle: 'Wählen Sie ein neues Passwort für Ihr Konto.',
    resetToken: 'Link oder Code zum Zurücksetzen',
    resetTokenHint: 'Fügen Sie den Link aus der E-Mail ein oder öffnen Sie ihn direkt.',
    newPassword: 'Neues Passwort (mind. 8 Zeichen)',
    confirmPassword: 'Neues Passwort bestätigen',
    resetBtn: 'Passwort zurücksetzen',
    resetDone: 'Passwort zurückgesetzt. Melden Sie sich mit dem neuen Passwort an.',
    passwordMismatch: 'Die beiden Passwörter stimmen nicht überein.',
    passwordShort: 'Das Passwort muss mindestens 8 Zeichen enthalten.',
    backToLogin: 'Zurück zur Anmeldung',
    networkError: 'Netzwerkfehler. Bitte versuchen Sie es erneut.',
    emailRequired: 'Bitte geben Sie eine gültige E-Mail-Adresse ein.'
  },
  es: {
    forgotTitle: 'Contraseña olvidada',
    forgotSubtitle: 'Recibe un enlace de restablecimiento por correo, válido 1 hora.',
    forgotBtn: 'Enviar el enlace',
    forgotSent: 'Si existe una cuenta para este correo, se ha enviado un enlace de restablecimiento. Caduca en 1 hora.',
    emailUnavailable: 'Servicio de correo no configurado: el restablecimiento no está disponible por el momento. No se ha enviado ningún correo.',
    resetTitle: 'Nueva contraseña',
    resetSubtitle: 'Elige una nueva contraseña para tu cuenta.',
    resetToken: 'Enlace o código de restablecimiento',
    resetTokenHint: 'Pega el enlace recibido por correo o ábrelo directamente.',
    newPassword: 'Nueva contraseña (mín. 8 caracteres)',
    confirmPassword: 'Confirmar la nueva contraseña',
    resetBtn: 'Restablecer mi contraseña',
    resetDone: 'Contraseña restablecida. Inicia sesión con tu nueva contraseña.',
    passwordMismatch: 'Las dos contraseñas no coinciden.',
    passwordShort: 'La contraseña debe contener al menos 8 caracteres.',
    backToLogin: 'Volver a iniciar sesión',
    networkError: 'Error de red. Inténtalo de nuevo.',
    emailRequired: 'Introduce una dirección de correo válida.'
  }
};

async function authPost(path, body) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, ...data };
}

export default function AuthModal({
  isOpen,
  onClose,
  initialMode = 'login',
  onAuthSuccess,
  onOpenLoyalty,
  lang = 'de'
}) {
  const t = TRANSLATIONS[lang] || TRANSLATIONS.de;
  const ta = t.auth || {};
  const tr = RESET_STRINGS[lang] || RESET_STRINGS.fr;

  const [mode, setMode] = useState(initialMode); // 'login' | 'register'
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  // Form states
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  const [regFirstName, setRegFirstName] = useState('');
  const [regLastName, setRegLastName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regCity, setRegCity] = useState('');

  // Phone OTP states
  const defaultCountry = lang === 'de' ? '+49' : lang === 'es' ? '+34' : lang === 'en' ? '+44' : '+33';
  const [phoneCountry, setPhoneCountry] = useState(defaultCountry);
  const [phoneNational, setPhoneNational] = useState('');
  const [otpStep, setOtpStep] = useState('phone'); // 'phone' | 'code'
  const [otpCode, setOtpCode] = useState('');
  const [resendIn, setResendIn] = useState(0);
  const [smsConfigured, setSmsConfigured] = useState(null); // null = checking

  // Password reset states ('forgot' | 'reset' modes)
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetToken, setResetToken] = useState('');
  const [resetPassword, setResetPassword] = useState('');
  const [resetConfirm, setResetConfirm] = useState('');

  // Reset errors when mode changes or modal opens
  useEffect(() => {
    setErrorMessage('');
    setSuccessMessage('');
    if (isOpen && typeof window !== 'undefined') {
      const tokenFromUrl = new URLSearchParams(window.location.search).get('reset');
      if (tokenFromUrl) {
        setResetToken(tokenFromUrl);
        setMode('reset');
        return;
      }
    }
    if (initialMode) setMode(initialMode);
  }, [isOpen, initialMode]);

  // Honest SMS availability + resend countdown
  useEffect(() => {
    if (!isOpen || mode !== 'phone') return undefined;
    let cancelled = false;
    apiPhoneOtpConfig().then((cfg) => {
      if (!cancelled) setSmsConfigured(cfg.smsConfigured);
    });
    return () => { cancelled = true; };
  }, [isOpen, mode]);

  useEffect(() => {
    if (resendIn <= 0) return undefined;
    const timer = setTimeout(() => setResendIn((v) => Math.max(0, v - 1)), 1000);
    return () => clearTimeout(timer);
  }, [resendIn]);

  // Escape key listener
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!loginEmail.trim() || !loginPassword) {
      setErrorMessage('Veuillez renseigner votre e-mail et votre mot de passe.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiLogin(loginEmail.trim(), loginPassword);
      if (res && res.success && res.user) {
        setSuccessMessage(`Bienvenue, ${res.user?.firstName || 'Client'} !`);
        setTimeout(() => {
          if (onAuthSuccess) onAuthSuccess(res.user);
          onClose();
        }, 600);
      } else {
        setErrorMessage(res?.error || 'Adresse email ou mot de passe incorrect.');
      }
    } catch (err) {
      setErrorMessage('Erreur réseau. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    if (!regFirstName.trim() || !regLastName.trim()) {
      setErrorMessage('Veuillez renseigner votre prénom et nom.');
      return;
    }
    if (!regEmail.trim() || !regEmail.includes('@')) {
      setErrorMessage('Veuillez renseigner une adresse e-mail valide.');
      return;
    }
    if (!regPassword || regPassword.length < 8) {
      setErrorMessage('Le mot de passe doit contenir au moins 8 caractères.');
      return;
    }

    setLoading(true);
    try {
      const res = await apiRegister({
        email: regEmail.trim(),
        password: regPassword,
        firstName: regFirstName.trim(),
        lastName: regLastName.trim(),
        phone: regPhone.trim(),
        city: regCity.trim()
      });
      if (res && res.success && res.user) {
        setSuccessMessage(
          res.user.emailVerified
            ? 'Compte créé avec succès !'
            : 'Compte créé ! Vérifiez votre adresse e-mail pour activer toutes les fonctions de votre compte.'
        );
        setTimeout(() => {
          if (onAuthSuccess) onAuthSuccess(res.user);
          onClose();
        }, 800);
      } else {
        setErrorMessage(res?.error || 'Impossible de créer le compte.');
      }
    } catch (err) {
      setErrorMessage('Erreur réseau. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };


  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (!forgotEmail.trim() || !forgotEmail.includes('@')) {
      setErrorMessage(tr.emailRequired);
      return;
    }
    setLoading(true);
    try {
      const res = await authPost('/auth/forgot-password', { email: forgotEmail.trim() });
      if (res.success) {
        setSuccessMessage(tr.forgotSent);
      } else if (res.status === 503 || res.emailConfigured === false) {
        setErrorMessage(tr.emailUnavailable);
      } else {
        setErrorMessage(res.error || tr.networkError);
      }
    } catch (err) {
      setErrorMessage(tr.networkError);
    } finally {
      setLoading(false);
    }
  };

  const extractResetToken = (value) => {
    const trimmed = (value || '').trim();
    const match = trimmed.match(/[?&]reset=([^&\s]+)/);
    if (match) {
      try { return decodeURIComponent(match[1]); } catch { return match[1]; }
    }
    return trimmed;
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (!resetPassword || resetPassword.length < 8) {
      setErrorMessage(tr.passwordShort);
      return;
    }
    if (resetPassword !== resetConfirm) {
      setErrorMessage(tr.passwordMismatch);
      return;
    }
    setLoading(true);
    try {
      const res = await authPost('/auth/reset-password', {
        token: extractResetToken(resetToken),
        newPassword: resetPassword
      });
      if (res.success) {
        setResetPassword('');
        setResetConfirm('');
        setResetToken('');
        if (typeof window !== 'undefined' && window.history) {
          const url = new URL(window.location.href);
          url.searchParams.delete('reset');
          window.history.replaceState({}, '', url.toString());
        }
        setMode('login');
        setSuccessMessage(tr.resetDone);
      } else {
        setErrorMessage(res.error || tr.networkError);
      }
    } catch (err) {
      setErrorMessage(tr.networkError);
    } finally {
      setLoading(false);
    }
  };

  const composedPhone = () => {
    const national = phoneNational.replace(/\D/g, '').replace(/^0+/, '');
    return national ? `${phoneCountry}${national}` : '';
  };

  const handleRequestOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    const phone = composedPhone();
    if (!phone || phone.length < 9) {
      setErrorMessage(ta.phoneHint || 'Numéro invalide.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequestPhoneOtp(phone, lang);
      if (res && res.success) {
        setOtpStep('code');
        setOtpCode('');
        setResendIn(res.resendAfterSeconds || 60);
        setSuccessMessage(ta.codeSent || res.message || '');
      } else {
        if (res && res.smsConfigured === false) setSmsConfigured(false);
        if (res && res.retryAfterSeconds) setResendIn(res.retryAfterSeconds);
        setErrorMessage(res?.error || (ta.smsUnavailable || 'SMS indisponible.'));
      }
    } catch (err) {
      setErrorMessage('Erreur réseau. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    if (!/^\d{6}$/.test(otpCode.trim())) {
      setErrorMessage(ta.codePlaceholder || 'Code à 6 chiffres.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiVerifyPhoneOtp(composedPhone(), otpCode.trim());
      if (res && res.success && res.user) {
        setSuccessMessage(res.message || 'Bienvenue !');
        setTimeout(() => {
          if (onAuthSuccess) onAuthSuccess(res.user);
          onClose();
        }, 600);
      } else {
        if (res && res.smsConfigured === false) setSmsConfigured(false);
        setErrorMessage(res?.error || 'Code invalide ou expiré.');
      }
    } catch (err) {
      setErrorMessage('Erreur réseau. Veuillez réessayer.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-modal-backdrop" onClick={onClose}>
      <div
        className="auth-modal-card"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="auth-modal-title"
      >
        {/* Modal Close Button */}
        <button
          type="button"
          className="auth-close-btn auth-close-btn-visible"
          onClick={onClose}
          aria-label={lang === 'fr' ? 'Fermer' : lang === 'en' ? 'Close' : lang === 'es' ? 'Cerrar' : 'Schließen'}
          style={{ zIndex: 5, background: '#ffffff', border: '1px solid #cbd5e1', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.15)', color: '#0f172a', flexShrink: 0 }}
        >
          <X size={20} />
        </button>

        {/* Modal Header */}
        <div className="auth-modal-header">
          <div className="auth-brand-badge">
            <User size={22} className="text-primary" />
          </div>
          <h2 id="auth-modal-title" className="auth-title">
            {mode === 'forgot'
              ? tr.forgotTitle
              : mode === 'reset'
                ? tr.resetTitle
                : mode === 'phone'
                  ? (ta.phoneTitle || 'Connexion par téléphone')
                  : mode === 'login' ? (ta.loginTitle || 'Anmelden') : (ta.registerTitle || 'Konto erstellen')}
          </h2>
          <p className="auth-subtitle">
            {mode === 'forgot'
              ? tr.forgotSubtitle
              : mode === 'reset'
                ? tr.resetSubtitle
                : mode === 'phone'
                  ? (ta.phoneSubtitle || 'Recevez un code par SMS, sans mot de passe.')
                  : mode === 'login'
                    ? (ta.loginSubtitle || 'Greifen Sie auf Ihre Bestellungen und Treuepunkte zu.')
                    : (ta.registerSubtitle || 'Erstellen Sie Ihr Konto in wenigen Sekunden.')}
          </p>
        </div>

        {/* Mode Selector Tabs */}
        <div className="auth-tabs-nav auth-tabs-nav-three" style={{ flexWrap: 'nowrap', minWidth: 0 }}>
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'login' ? 'active' : ''}`}
            style={{ flex: '1 1 0', minWidth: 0, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.2, padding: '8px 6px' }}
            onClick={() => {
              setMode('login');
              setErrorMessage('');
            }}
          >
            {ta.loginBtn || (lang === 'fr' ? 'Se connecter' : lang === 'en' ? 'Sign In' : 'Anmelden')}
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'register' ? 'active' : ''}`}
            style={{ flex: '1 1 0', minWidth: 0, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.2, padding: '8px 6px' }}
            onClick={() => {
              setMode('register');
              setErrorMessage('');
            }}
          >
            {ta.registerBtn || (lang === 'fr' ? 'Créer un compte' : lang === 'en' ? 'Create Account' : 'Registrieren')}
          </button>
          <button
            type="button"
            className={`auth-tab-btn ${mode === 'phone' ? 'active' : ''}`}
            style={{ flex: '1 1 0', minWidth: 0, whiteSpace: 'normal', textAlign: 'center', lineHeight: 1.2, padding: '8px 6px' }}
            onClick={() => {
              setMode('phone');
              setErrorMessage('');
              setSuccessMessage('');
            }}
          >
            {ta.phoneBtn || 'Téléphone'}
          </button>
        </div>

        {/* Google & Apple Authentication */}
        {mode !== 'phone' && mode !== 'forgot' && mode !== 'reset' && (
        <div className="auth-social-section">
          <div className="auth-social-buttons">
            <button
              type="button"
              className="auth-social-btn auth-google-btn auth-social-btn-unavailable"
              style={{ opacity: 0.55, filter: 'grayscale(1)', cursor: 'not-allowed', minWidth: 0, whiteSpace: 'normal' }}
              disabled
              aria-disabled="true"
              title={ta.googleBtn || 'Google'}
            >
              <svg className="google-icon" width="18" height="18" viewBox="0 0 24 24">
                <path
                  fill="#4285F4"
                  d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
                />
                <path
                  fill="#34A853"
                  d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
                />
                <path
                  fill="#EA4335"
                  d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
                />
              </svg>
              <span>{(ta.googleBtn ? ta.googleBtn.replace(/^(Mit|Continue with|Continuer avec)\s+/i, '') : 'Google')} · {lang === 'fr' ? 'bientôt' : lang === 'en' ? 'coming soon' : lang === 'es' ? 'próximamente' : 'bald verfügbar'}</span>
            </button>

            <button
              type="button"
              className="auth-social-btn auth-apple-btn auth-social-btn-unavailable"
              style={{ opacity: 0.55, filter: 'grayscale(1)', cursor: 'not-allowed', minWidth: 0, whiteSpace: 'normal' }}
              disabled
              aria-disabled="true"
              title={ta.appleBtn || 'Apple'}
            >
              <svg className="apple-icon" width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.87c.6-1.06 1.01-2.53.9-4.01-1.28.05-2.83.85-3.74 1.91-.53.61-.99 1.6-1.12 2.56 1.4.11 2.85-.79 3.96-2.46z" />
              </svg>
              <span>{(ta.appleBtn ? ta.appleBtn.replace(/^(Mit|Continue with|Continuer avec)\s+/i, '') : 'Apple')} · {lang === 'fr' ? 'bientôt' : lang === 'en' ? 'coming soon' : lang === 'es' ? 'próximamente' : 'bald verfügbar'}</span>
            </button>
          </div>

          <p style={{ textAlign: 'center', fontSize: '0.78rem', color: '#64748b', margin: '0.5rem 0 0' }}>
            {lang === 'fr'
              ? 'Connexion Google / Apple indisponible pour le moment. Utilisez votre adresse e-mail.'
              : lang === 'de'
                ? 'Google-/Apple-Anmeldung derzeit nicht verfügbar. Bitte mit E-Mail anmelden.'
                : lang === 'es'
                  ? 'Inicio de sesión con Google / Apple no disponible por el momento: usa tu correo electrónico.'
                  : 'Google / Apple sign-in is currently unavailable. Please use your email address.'}
          </p>
          <div className="auth-divider">
            <span>{ta.orDivider || (lang === 'fr' ? 'ou avec votre adresse e-mail' : lang === 'en' ? 'or with your email' : 'oder mit Ihrer E-Mail')}</span>
          </div>
        </div>
        )}

        {/* Alerts / Feedback */}
        {errorMessage && (
          <div className="auth-alert error">
            <AlertCircle size={16} />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="auth-alert success">
            <CheckCircle2 size={16} />
            <span>{successMessage}</span>
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLoginSubmit} className="auth-form">
            <div className="auth-form-group">
              <label htmlFor="login-email">{ta.email || 'E-Mail-Adresse'}</label>
              <div className="auth-input-wrapper">
                <Mail size={18} className="auth-input-icon" />
                <input
                  id="login-email"
                  type="email"
                  required
                  placeholder="name@example.com"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            <div className="auth-form-group">
              <div className="auth-label-row" style={{ flexWrap: 'wrap', gap: '0.35rem' }}>
                <label htmlFor="login-password">{ta.password || 'Passwort'}</label>
                <button
                  type="button"
                  className="auth-link-btn auth-forgot-btn"
                  style={{ fontSize: '0.8125rem', whiteSpace: 'normal', textAlign: 'right' }}
                  onClick={() => {
                    setSuccessMessage('');
                    setErrorMessage('');
                    setForgotEmail(loginEmail);
                    setMode('forgot');
                  }}
                >
                  {lang === 'fr' ? 'Mot de passe oublié ?' : lang === 'en' ? 'Forgot password?' : lang === 'es' ? '¿Olvidaste tu contraseña?' : 'Passwort vergessen?'}
                </button>
              </div>
              <div className="auth-input-wrapper">
                <Lock size={18} className="auth-input-icon" />
                <input
                  id="login-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  placeholder="••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex="-1"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary auth-submit-btn"
              disabled={loading}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="spin" />
                  <span>{lang === 'fr' ? 'Connexion en cours...' : lang === 'en' ? 'Signing in...' : 'Anmeldung läuft...'}</span>
                </>
              ) : (
                <>
                  <span>{ta.loginBtn || (lang === 'fr' ? 'Me connecter' : lang === 'en' ? 'Sign In' : 'Anmelden')}</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>

            <div className="auth-switch-footer">
              <span>{ta.dontHaveAccount || (lang === 'fr' ? "Vous n'avez pas encore de compte ?" : lang === 'en' ? "Don't have an account?" : 'Noch kein Konto?')}</span>
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setMode('register');
                  setErrorMessage('');
                }}
              >
                {lang === 'fr' ? 'Créer un compte' : lang === 'en' ? 'Create an account' : 'Konto erstellen'}
              </button>
            </div>
          </form>
        )}

        {/* REGISTER FORM */}
        {mode === 'register' && (
          <form onSubmit={handleRegisterSubmit} className="auth-form">
            <div className="auth-row-2">
              <div className="auth-form-group">
                <label htmlFor="reg-first-name">{ta.firstName || 'Vorname'}</label>
                <div className="auth-input-wrapper">
                  <User size={18} className="auth-input-icon" />
                  <input
                    id="reg-first-name"
                    type="text"
                    required
                    placeholder={lang === 'fr' ? 'Jean' : lang === 'en' ? 'James' : lang === 'es' ? 'Carlos' : 'Max'}
                    value={regFirstName}
                    onChange={(e) => setRegFirstName(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>

              <div className="auth-form-group">
                <label htmlFor="reg-last-name">{ta.lastName || 'Nachname'}</label>
                <div className="auth-input-wrapper">
                  <User size={18} className="auth-input-icon" />
                  <input
                    id="reg-last-name"
                    type="text"
                    required
                    placeholder={lang === 'fr' ? 'Dupont' : lang === 'en' ? 'Smith' : lang === 'es' ? 'García' : 'Mustermann'}
                    value={regLastName}
                    onChange={(e) => setRegLastName(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            <div className="auth-form-group">
              <label htmlFor="reg-email">{ta.email || 'E-Mail-Adresse'}</label>
              <div className="auth-input-wrapper">
                <Mail size={18} className="auth-input-icon" />
                <input
                  id="reg-email"
                  type="email"
                  required
                  placeholder="contact@example.com"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>

            <div className="auth-row-2">
              <div className="auth-form-group">
                <label htmlFor="reg-password">{ta.password || 'Passwort'} ({lang === 'fr' ? '8 caractères min.' : lang === 'en' ? 'min. 8 characters' : lang === 'es' ? 'mín. 8 caracteres' : 'mind. 8 Zeichen'})</label>
                <div className="auth-input-wrapper">
                  <Lock size={18} className="auth-input-icon" />
                  <input
                    id="reg-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={8}
                    placeholder="••••••••"
                    value={regPassword}
                    onChange={(e) => setRegPassword(e.target.value)}
                    disabled={loading}
                  />
                  <button
                    type="button"
                    className="auth-eye-btn"
                    onClick={() => setShowPassword(!showPassword)}
                    tabIndex="-1"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="auth-form-group">
                <label htmlFor="reg-city">{lang === 'fr' ? 'Ville (optionnel)' : lang === 'en' ? 'City (optional)' : lang === 'es' ? 'Ciudad (opcional)' : 'Stadt (optional)'}</label>
                <div className="auth-input-wrapper">
                  <input
                    id="reg-city"
                    type="text"
                    placeholder={lang === 'fr' ? 'Paris' : lang === 'en' ? 'London' : lang === 'es' ? 'Madrid' : 'Berlin'}
                    value={regCity}
                    onChange={(e) => setRegCity(e.target.value)}
                    disabled={loading}
                  />
                </div>
              </div>
            </div>

            <div className="auth-sticky-cta" style={{ position: 'sticky', bottom: 0, background: '#ffffff', paddingTop: '0.75rem', paddingBottom: '0.25rem', zIndex: 2 }}>
            <button
              type="submit"
              className="btn btn-primary auth-submit-btn"
              disabled={loading}
              style={{ marginTop: 0 }}
            >
              {loading ? (
                <>
                  <Loader2 size={18} className="spin" />
                  <span>{lang === 'fr' ? 'Création du compte...' : lang === 'en' ? 'Creating account...' : lang === 'es' ? 'Creando la cuenta...' : 'Konto wird erstellt...'}</span>
                </>
              ) : (
                <>
                  <span>{ta.registerBtn || (lang === 'fr' ? 'Créer mon compte' : lang === 'en' ? 'Create Account' : lang === 'es' ? 'Crear mi cuenta' : 'Konto erstellen')}</span>
                  <ArrowRight size={18} />
                </>
              )}
            </button>
            </div>

            <div className="auth-switch-footer">
              <span>{ta.alreadyHaveAccount || (lang === 'fr' ? 'Vous possédez déjà un compte ?' : lang === 'en' ? 'Already have an account?' : 'Bereits registriert?')}</span>
              <button
                type="button"
                className="auth-link-btn"
                onClick={() => {
                  setMode('login');
                  setErrorMessage('');
                }}
              >
                {ta.loginBtn || (lang === 'fr' ? 'Se connecter' : lang === 'en' ? 'Sign In' : 'Anmelden')}
              </button>
            </div>
          </form>
        )}


        {/* FORGOT PASSWORD FORM */}
        {mode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="auth-form">
            <div className="auth-form-group">
              <label htmlFor="forgot-email">{ta.email || 'E-Mail-Adresse'}</label>
              <div className="auth-input-wrapper">
                <Mail size={18} className="auth-input-icon" />
                <input
                  id="forgot-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="name@example.com"
                  value={forgotEmail}
                  onChange={(e) => setForgotEmail(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading} style={{ minHeight: 44 }}>
              {loading ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
              <span>{tr.forgotBtn}</span>
            </button>
            <div className="auth-switch-footer">
              <button
                type="button"
                className="auth-link-btn"
                style={{ minHeight: 44 }}
                onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
              >
                {tr.backToLogin}
              </button>
            </div>
          </form>
        )}

        {/* RESET PASSWORD FORM */}
        {mode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="auth-form">
            <div className="auth-form-group">
              <label htmlFor="reset-token">{tr.resetToken}</label>
              <div className="auth-input-wrapper">
                <Lock size={18} className="auth-input-icon" />
                <input
                  id="reset-token"
                  type="text"
                  required
                  autoComplete="off"
                  value={resetToken}
                  onChange={(e) => setResetToken(e.target.value)}
                  disabled={loading}
                />
              </div>
              <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0.35rem 0 0' }}>{tr.resetTokenHint}</p>
            </div>
            <div className="auth-form-group">
              <label htmlFor="reset-password">{tr.newPassword}</label>
              <div className="auth-input-wrapper">
                <Lock size={18} className="auth-input-icon" />
                <input
                  id="reset-password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={resetPassword}
                  onChange={(e) => setResetPassword(e.target.value)}
                  disabled={loading}
                />
                <button
                  type="button"
                  className="auth-eye-btn"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex="-1"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>
            </div>
            <div className="auth-form-group">
              <label htmlFor="reset-confirm">{tr.confirmPassword}</label>
              <div className="auth-input-wrapper">
                <Lock size={18} className="auth-input-icon" />
                <input
                  id="reset-confirm"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  placeholder="••••••••"
                  value={resetConfirm}
                  onChange={(e) => setResetConfirm(e.target.value)}
                  disabled={loading}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading} style={{ minHeight: 44 }}>
              {loading ? <Loader2 size={18} className="spin" /> : <ArrowRight size={18} />}
              <span>{tr.resetBtn}</span>
            </button>
            <div className="auth-switch-footer">
              <button
                type="button"
                className="auth-link-btn"
                style={{ minHeight: 44 }}
                onClick={() => { setMode('forgot'); setErrorMessage(''); setSuccessMessage(''); }}
              >
                {tr.forgotTitle}
              </button>
              <button
                type="button"
                className="auth-link-btn"
                style={{ minHeight: 44 }}
                onClick={() => { setMode('login'); setErrorMessage(''); setSuccessMessage(''); }}
              >
                {tr.backToLogin}
              </button>
            </div>
          </form>
        )}

        {/* PHONE OTP FORM */}
        {mode === 'phone' && (
          smsConfigured === false ? (
            <div className="auth-alert error" role="status">
              <AlertCircle size={16} />
              <span>{ta.smsUnavailable || 'Connexion par SMS indisponible pour le moment. Utilisez votre adresse e-mail.'}</span>
            </div>
          ) : otpStep === 'phone' ? (
            <form onSubmit={handleRequestOtp} className="auth-form">
              <div className="auth-form-group">
                <label htmlFor="otp-phone">{ta.phoneNumber || 'Numéro de téléphone'}</label>
                <div className="auth-input-wrapper auth-phone-input-row" style={{ display: 'flex', minWidth: 0 }}>
                  <Phone size={18} className="auth-input-icon" />
                  <select
                    aria-label={ta.phoneNumber || 'Indicatif'}
                    value={phoneCountry}
                    onChange={(e) => setPhoneCountry(e.target.value)}
                    disabled={loading}
                    style={{ marginLeft: '1.6rem', border: 'none', background: 'transparent', font: 'inherit', flex: '0 1 auto', maxWidth: '44%', minWidth: 0 }}
                  >
                    <option value="+33">🇫🇷 +33</option>
                    <option value="+49">🇩🇪 +49</option>
                    <option value="+34">🇪🇸 +34</option>
                    <option value="+32">🇧🇪 +32</option>
                    <option value="+31">🇳🇱 +31</option>
                    <option value="+41">🇨🇭 +41</option>
                    <option value="+43">🇦🇹 +43</option>
                    <option value="+39">🇮🇹 +39</option>
                    <option value="+351">🇵🇹 +351</option>
                    <option value="+44">🇬🇧 +44</option>
                    <option value="+229">🇧🇯 +229</option>
                    <option value="+225">🇨🇮 +225</option>
                    <option value="+221">🇸🇳 +221</option>
                    <option value="+1">🇺🇸 +1</option>
                  </select>
                  <input
                    id="otp-phone"
                    type="tel"
                    required
                    autoComplete="tel-national"
                    inputMode="tel"
                    style={{ flex: '1 1 110px', minWidth: 0, width: 'auto', paddingLeft: '0.5rem' }}
                    placeholder="6 12 34 56 78"
                    value={phoneNational}
                    onChange={(e) => setPhoneNational(e.target.value)}
                    disabled={loading}
                  />
                </div>
                <p style={{ fontSize: '0.78rem', color: '#64748b', margin: '0.35rem 0 0' }}>
                  {ta.phoneHint || 'Avec l’indicatif du pays, sans le 0 initial.'}
                </p>
              </div>
              <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading || smsConfigured === null}>
                {loading ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    <span>{ta.sendCodeBtn || 'Envoyer le code par SMS'}</span>
                  </>
                ) : (
                  <>
                    <MessageSquare size={18} />
                    <span>{ta.sendCodeBtn || 'Envoyer le code par SMS'}</span>
                  </>
                )}
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="auth-form">
              <div className="auth-form-group">
                <label htmlFor="otp-code">{ta.codeLabel || 'Code SMS'} : {composedPhone()}</label>
                <div className="auth-input-wrapper">
                  <MessageSquare size={18} className="auth-input-icon" />
                  <input
                    id="otp-code"
                    type="text"
                    required
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    placeholder={ta.codePlaceholder || 'Code à 6 chiffres'}
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    disabled={loading}
                  />
                </div>
              </div>
              <button type="submit" className="btn btn-primary auth-submit-btn" disabled={loading}>
                {loading ? (
                  <>
                    <Loader2 size={18} className="spin" />
                    <span>{ta.verifyCodeBtn || 'Valider le code'}</span>
                  </>
                ) : (
                  <>
                    <span>{ta.verifyCodeBtn || 'Valider le code'}</span>
                    <ArrowRight size={18} />
                  </>
                )}
              </button>
              <div className="auth-switch-footer">
                <button
                  type="button"
                  className="auth-link-btn"
                  disabled={loading || resendIn > 0}
                  onClick={() => handleRequestOtp(null)}
                >
                  {resendIn > 0
                    ? `${ta.resendIn || 'Renvoyer dans'} ${resendIn}s`
                    : (ta.resendCode || 'Renvoyer le code')}
                </button>
                <button
                  type="button"
                  className="auth-link-btn"
                  disabled={loading}
                  onClick={() => {
                    setOtpStep('phone');
                    setOtpCode('');
                    setErrorMessage('');
                    setSuccessMessage('');
                  }}
                >
                  {ta.changeNumber || 'Changer de numéro'}
                </button>
              </div>
            </form>
          )
        )}

        {/* Security Reassurance Footer */}
        <div className="auth-security-note">
          <ShieldCheck size={14} color="#16a34a" />
          <span>{lang === 'fr' ? 'Données chiffrées et conformes au RGPD. Aucun spam.' : lang === 'en' ? 'Encrypted and EU GDPR compliant. No spam.' : lang === 'es' ? 'Datos cifrados y conformes con el RGPD. Sin spam.' : 'Verschlüsselt und DSGVO-konform. Kein Spam.'}</span>
        </div>
      </div>
    </div>
  );
}

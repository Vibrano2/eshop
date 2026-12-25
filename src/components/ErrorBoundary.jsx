import React from 'react';
import { AlertCircle, RefreshCw, Home, RotateCcw, ChevronDown } from 'lucide-react';
import { reportClientError } from '../services/errorMonitoring.js';

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, showDetails: false };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    // Always log to console for debugging across environments
    console.error('[ErrorBoundary caught error]:', error, errorInfo);
    reportClientError(error, 'react');
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetAndReload = () => {
    try {
      localStorage.removeItem('eshop_cart');
      localStorage.removeItem('eshop_compare');
      localStorage.removeItem('eshop_recently_viewed');
      localStorage.removeItem('eshop_pending_order');
      sessionStorage.clear();
    } catch {}
    window.location.href = '/';
  };

  handleGoHome = () => {
    window.location.href = '/';
  };

  render() {
    if (this.state.hasError) {
      const errorMsg = this.state.error?.message || String(this.state.error || 'Erreur inconnue');
      const errorStack = this.state.error?.stack || '';

      return (
        <div
          role="alert"
          style={{
            minHeight: '100vh',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '2rem 1.5rem',
            textAlign: 'center',
            backgroundColor: '#f8fafc',
            color: '#1e293b',
            fontFamily: '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
          }}
        >
          <div
            style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: '#fee2e2',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1.5rem',
              color: '#ef4444'
            }}
          >
            <AlertCircle size={36} />
          </div>

          <h1
            style={{
              fontSize: '1.75rem',
              fontWeight: 800,
              color: '#0f172a',
              marginBottom: '0.75rem',
              letterSpacing: '-0.025em'
            }}
          >
            Une erreur inattendue est survenue
          </h1>

          <p
            style={{
              fontSize: '1rem',
              color: '#64748b',
              maxWidth: '460px',
              lineHeight: 1.6,
              marginBottom: '2rem'
            }}
          >
            Nous nous excusons pour ce désagrément. Veuillez rafraîchir la page ou revenir à la page d'accueil pour continuer vos achats.
          </p>

          <div style={{ display: 'flex', gap: '0.85rem', flexWrap: 'wrap', justifyContent: 'center', marginBottom: '1.5rem' }}>
            <button
              type="button"
              onClick={this.handleReload}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                border: 'none',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                fontSize: '0.9375rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={16} />
              <span>Rafraîchir la page</span>
            </button>

            <button
              type="button"
              onClick={this.handleGoHome}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: '#ffffff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                padding: '0.75rem 1.5rem',
                borderRadius: '8px',
                fontSize: '0.9375rem',
                fontWeight: 600,
                cursor: 'pointer'
              }}
            >
              <Home size={16} />
              <span>Retour à l'accueil</span>
            </button>

            <button
              type="button"
              onClick={this.handleResetAndReload}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.5rem',
                backgroundColor: '#f1f5f9',
                color: '#475569',
                border: '1px solid #e2e8f0',
                padding: '0.75rem 1.25rem',
                borderRadius: '8px',
                fontSize: '0.875rem',
                fontWeight: 500,
                cursor: 'pointer'
              }}
            >
              <RotateCcw size={15} />
              <span>Réinitialiser</span>
            </button>
          </div>

          {/* Technical Diagnostics (Collapsible) */}
          <details
            style={{
              maxWidth: '540px',
              width: '100%',
              margin: '0 auto',
              textAlign: 'left',
              background: '#f1f5f9',
              borderRadius: '8px',
              padding: '0.75rem 1rem',
              fontSize: '0.8125rem',
              color: '#475569',
              border: '1px solid #e2e8f0'
            }}
          >
            <summary style={{ cursor: 'pointer', fontWeight: 600, color: '#334155' }}>
              Détails techniques (diagnostic)
            </summary>
            <div style={{ marginTop: '0.5rem', fontFamily: 'monospace', fontSize: '0.75rem', wordBreak: 'break-all', whiteSpace: 'pre-wrap', color: '#b91c1c' }}>
              <strong>Message:</strong> {errorMsg}
              {errorStack && (
                <div style={{ marginTop: '0.35rem', color: '#64748b' }}>
                  <strong>Stack:</strong> {errorStack}
                </div>
              )}
            </div>
          </details>
        </div>
      );
    }

    return this.props.children;
  }
}

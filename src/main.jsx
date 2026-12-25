import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import { initAnalytics } from './services/analytics.js';
import { initErrorMonitoring } from './services/errorMonitoring.js';
import './index.css';

// Both are fail-closed: analytics needs VITE_GA_MEASUREMENT_ID plus stored
// consent, error monitoring needs VITE_ERROR_MONITORING=1.
initAnalytics();
initErrorMonitoring();

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {
      // Offline support is progressive enhancement; never break the shop.
    });
  });
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);

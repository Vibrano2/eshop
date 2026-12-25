/**
 * Client error monitoring, fail closed.
 *
 * Disabled unless built with VITE_ERROR_MONITORING=1. When enabled, window
 * errors, unhandled promise rejections and React ErrorBoundary catches are
 * beaconed to POST /api/client-errors with no PII: message and stack are
 * truncated, only the URL path is sent (never the query string).
 */

const ENABLED =
  typeof import.meta !== 'undefined' &&
  import.meta.env &&
  import.meta.env.VITE_ERROR_MONITORING === '1';

const MAX_REPORTS_PER_SESSION = 10;
const DEDUPE_WINDOW_MS = 60 * 1000;
let reportCount = 0;
let listenersInstalled = false;
const recentReports = new Map();

export function isErrorMonitoringEnabled() {
  return Boolean(ENABLED);
}

function truncate(value, max) {
  const text = String(value ?? '');
  return text.length > max ? text.slice(0, max) : text;
}

export function reportClientError(error, source = 'manual') {
  if (!ENABLED || typeof window === 'undefined') return false;
  if (reportCount >= MAX_REPORTS_PER_SESSION) return false;

  const message = truncate(error?.message || error || 'Unknown error', 500);
  const path = window.location?.pathname || '/';
  const dedupeKey = `${source}:${path}:${message}`;
  const now = Date.now();
  if (now - (recentReports.get(dedupeKey) || 0) < DEDUPE_WINDOW_MS) return false;
  recentReports.set(dedupeKey, now);
  reportCount += 1;

  const payload = JSON.stringify({
    message,
    stack: truncate(error?.stack || '', 4000),
    url: path,
    source
  });

  try {
    if (navigator.sendBeacon) {
      const blob = new Blob([payload], { type: 'application/json' });
      if (navigator.sendBeacon('/api/client-errors', blob)) return true;
    }
    fetch('/api/client-errors', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: payload,
      keepalive: true
    }).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function initErrorMonitoring() {
  if (!ENABLED || typeof window === 'undefined' || listenersInstalled) return false;
  listenersInstalled = true;
  window.addEventListener('error', (event) => {
    reportClientError(event.error || event.message, 'window');
  });
  window.addEventListener('unhandledrejection', (event) => {
    reportClientError(event.reason, 'unhandledrejection');
  });
  return true;
}

// Production security headers middleware.
// CSP notes:
// - No 'unsafe-inline' in script-src: index.html carries no inline executable
//   scripts (JSON-LD is a data block; GA init lives in src/services/analytics.js
//   and only loads after analytics consent with VITE_GA_MEASUREMENT_ID set).
// - style-src keeps 'unsafe-inline' because React inline style attributes are
//   used across components; removing it needs a component-wide refactor.
// - Firebase/Google API leftovers removed (Firebase is no longer used).
// - Stripe: js.stripe.com (script/frame), hooks.stripe.com (redirect frames),
//   m.stripe.network (fraud signals frame/connect), api.stripe.com (connect).

export function buildCsp(env = process.env.NODE_ENV) {
  const directives = [
    "default-src 'self'",
    "script-src 'self' https://js.stripe.com https://www.googletagmanager.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' https://fonts.gstatic.com data:",
    "img-src 'self' data: blob: https://images.unsplash.com https://*.unsplash.com https://*.stripe.com https://*.google-analytics.com https://*.googletagmanager.com",
    "connect-src 'self' https://api.stripe.com https://m.stripe.network https://*.google-analytics.com https://*.analytics.google.com https://*.googletagmanager.com",
    "frame-src 'self' https://js.stripe.com https://hooks.stripe.com https://m.stripe.network",
    "worker-src 'self'",
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self' https://checkout.stripe.com",
    "frame-ancestors 'self'"
  ];
  if (env === 'production') directives.push('upgrade-insecure-requests');
  return directives.join('; ');
}

export function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(self "https://js.stripe.com")'
  );
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
  res.setHeader('Content-Security-Policy', buildCsp());
  res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  res.removeHeader('X-Powered-By');
  next();
}

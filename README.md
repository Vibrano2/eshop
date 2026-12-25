# EshopStore (eshopstore.shop)

EU gadget storefront: React 19 + Vite frontend, Express 5 API, SQLite via
`node:sqlite`. Catalogue: 117 products in 7 categories. Languages: French
first, plus English, German and Spanish (key parity checked by
`scripts/check-i18n-parity.mjs`).

## Requirements

- Node.js 22 or newer (the server uses the built-in `node:sqlite` module).
- No paid services are required to run it. Every external integration is
  fail-closed: when its keys are absent, the feature is honestly unavailable
  instead of faking success.

## Local development

```bash
npm ci
cp .env.example .env   # then fill in real values, never commit .env
npm run dev            # Vite frontend (proxies /api)
npm run server         # Express API on PORT (default 3001)
```

The production server serves the built frontend and the API from one process:

```bash
npm run build          # sitemap + Vite build + prerendered route directories
npm start              # node server/index.js
```

## Tests and checks

```bash
npm test                                   # API test suite (throwaway DB)
node --test server/test/features-platform.test.js
node scripts/check-i18n-parity.mjs         # fr/en/de/es key parity
npm run check:mobile                       # mobile overflow check
npm run build
```

Tests use a temporary database and mocked SMS transport. They never send
real SMS or email and never place real orders.

## Configuration

All configuration is environment based; see `.env.example` for the full list
with placeholders. Key groups:

| Area | Variables | When unset |
| --- | --- | --- |
| Server | `PORT`, `NODE_ENV`, `CLIENT_URL`, `TRUST_PROXY`, `DATABASE_FILE` | Local defaults; set a persistent `DATABASE_FILE` in production |
| Admin bootstrap | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | No admin is created. Remove `ADMIN_PASSWORD` after first boot |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `VITE_STRIPE_PUBLISHABLE_KEY` | Card payments unavailable, orders stay unpaid |
| Email | `RESEND_API_KEY` + `RESEND_FROM`, or `SMTP_*` | Transactional email cannot send |
| SMS OTP login | `KYA_API_KEY`, `KYA_SENDER_ID`, `OTP_PEPPER` | Phone login unavailable (KYA SMS only, no other provider) |
| Legal identity | `LEGAL_*`, `RETURNS_*` | Leave unset rather than publishing invented registration, VAT or address details |
| Analytics | `VITE_GA_MEASUREMENT_ID` | No analytics script is loaded at all. With an ID set, GA still loads only after the visitor grants analytics consent |
| Error monitoring | `VITE_ERROR_MONITORING=1` | Client errors are not reported. When on, reports go to `POST /api/client-errors` (path only, truncated, no PII) |

`VITE_*` values are inlined into the frontend bundle at build time, so
changing them requires a rebuild. Never put server secrets in `VITE_*`
variables.

## Honest state of integrations

- Payments, email, SMS OTP, analytics and error monitoring are real code
  paths, but each needs the owner's real keys before it works in production.
- Legal identity and returns address must be filled with the real registered
  business details before trading. The site does not invent them.
- Product ratings and review counts come from real reviews only; a product
  with no reviews shows no rating.

## Deployment (cPanel)

```bash
npm run package:cpanel   # build + cpanel-deploy.zip / core / images zips
```

The package contains the built frontend at the docroot, `server/`, `app.js`
(Passenger entry point), `package.json` and `src/data/` (the catalogue sync
imports it at runtime, so `.htaccess` must block direct HTTP access to
`src/`). It deliberately excludes `.env`, `.env.example`, `scripts/`,
`src/assets/` and the test suite.

Deploy to a preview subdomain first and verify in a real browser before
touching the live site. Keep the SQLite database file outside the web root
or blocked by rewrite rules, and back it up before deploys.

## Project layout

- `src/` React storefront (components, services, data, translations)
- `server/` Express API (routes, middleware, services, SQLite)
- `public/` static files copied to the docroot (robots, sitemap, manifest,
  service worker, product images)
- `scripts/` build and packaging helpers (sitemap, prerender directories,
  cPanel packaging, checks)

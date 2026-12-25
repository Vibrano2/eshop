// Slice C platform tests: security headers, client error reports, i18n
// parity, PWA/SEO static files. No network beyond loopback, throwaway DB.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'eshop-platform-test-'));
process.env.NODE_ENV = 'test';
process.env.DATABASE_FILE = path.join(tmpDir, 'test.db');

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const read = (rel) => fs.readFileSync(path.join(rootDir, rel), 'utf8');

const { securityHeaders, buildCsp } = await import('../middleware/securityHeaders.js');
const { default: clientErrorsRouter, validateClientErrorPayload } = await import(
  '../routes/clientErrors.js'
);
const { db } = await import('../db.js');
const express = (await import('express')).default;

describe('security headers', () => {
  function runMiddleware() {
    const headers = {};
    const res = {
      setHeader: (name, value) => {
        headers[name.toLowerCase()] = value;
      },
      removeHeader: () => {}
    };
    let nextCalled = false;
    securityHeaders({}, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    return headers;
  }

  test('CSP has no unsafe-inline scripts and no Firebase leftovers', () => {
    const csp = buildCsp('production');
    const scriptSrc = csp.split(';').find((d) => d.trim().startsWith('script-src'));
    assert.ok(scriptSrc, 'script-src present');
    assert.ok(!scriptSrc.includes("'unsafe-inline'"), scriptSrc);
    assert.ok(scriptSrc.includes('https://js.stripe.com'));
    assert.ok(!/firebase|identitytoolkit|securetoken|apis\.google\.com|(?<!fonts)\.googleapis\.com/.test(csp), csp);
    assert.ok(csp.includes("frame-ancestors 'self'"));
    assert.ok(csp.includes("object-src 'none'"));
    assert.ok(csp.includes('upgrade-insecure-requests'), 'production upgrades');
    assert.ok(!buildCsp('development').includes('upgrade-insecure-requests'));
  });

  test('header values are hardened', () => {
    const headers = runMiddleware();
    assert.equal(headers['x-content-type-options'], 'nosniff');
    assert.equal(headers['x-frame-options'], 'SAMEORIGIN');
    assert.equal(headers['cross-origin-resource-policy'], 'same-origin');
    assert.equal(headers['cross-origin-opener-policy'], 'same-origin-allow-popups');
    assert.match(headers['strict-transport-security'], /max-age=31536000/);
    assert.match(headers['permissions-policy'], /camera=\(\)/);
  });
});

describe('client error payload validation', () => {
  test('accepts and sanitizes a valid report', () => {
    const { value, error } = validateClientErrorPayload({
      message: '  Boom  ',
      stack: 'x'.repeat(5000),
      url: '/shop?email=someone@example.com#frag',
      source: 'window'
    });
    assert.equal(error, undefined);
    assert.equal(value.message, 'Boom');
    assert.equal(value.stack.length, 4000);
    assert.equal(value.urlPath, '/shop', 'query and fragment stripped');
  });

  test('rejects invalid payloads', () => {
    assert.ok(validateClientErrorPayload(null).error);
    assert.ok(validateClientErrorPayload({}).error);
    assert.ok(validateClientErrorPayload({ message: '   ' }).error);
    assert.ok(validateClientErrorPayload({ message: 42 }).error);
    assert.ok(validateClientErrorPayload({ message: 'x', source: 'evil' }).error);
    assert.ok(validateClientErrorPayload({ message: 'x', stack: 1 }).error);
  });
});

describe('client errors HTTP route', () => {
  let server;
  let baseUrl;

  before(async () => {
    const app = express();
    app.use('/api/client-errors', clientErrorsRouter);
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, '127.0.0.1', () => {
        baseUrl = `http://127.0.0.1:${server.address().port}`;
        resolve();
      });
    });
  });

  after(async () => {
    await new Promise((resolve) => server.close(resolve));
    try {
      db.close();
    } catch {}
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  test('POST stores a capped report, GET requires admin', async () => {
    const res = await fetch(`${baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'test-agent' },
      body: JSON.stringify({
        message: 'Render failed',
        stack: 'at App',
        url: '/checkout?order=123',
        source: 'react'
      })
    });
    assert.equal(res.status, 202);

    const row = db
      .prepare('SELECT message, url_path, source, user_agent FROM client_errors ORDER BY id DESC')
      .get();
    assert.equal(row.message, 'Render failed');
    assert.equal(row.url_path, '/checkout');
    assert.equal(row.source, 'react');
    assert.equal(row.user_agent, 'test-agent');

    const getRes = await fetch(`${baseUrl}/api/client-errors`);
    assert.equal(getRes.status, 401, 'anonymous GET is rejected');
  });

  test('POST rejects bad JSON and missing message', async () => {
    const bad = await fetch(`${baseUrl}/api/client-errors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ stack: 'no message' })
    });
    assert.equal(bad.status, 400);
  });
});

describe('i18n parity', () => {
  test('fr/en/de/es key sets are identical', async () => {
    const { checkParity } = await import('../../scripts/check-i18n-parity.mjs');
    const { counts, problems } = checkParity();
    assert.deepEqual(problems, []);
    assert.equal(counts.fr, counts.en);
    assert.equal(counts.fr, counts.de);
    assert.equal(counts.fr, counts.es);
    assert.ok(counts.fr > 400, `expected 400+ keys, got ${counts.fr}`);
  });
});

describe('PWA and SEO static files', () => {
  test('manifest declares only real icon files', () => {
    const manifest = JSON.parse(read('public/manifest.webmanifest'));
    assert.equal(manifest.name, 'EshopStore');
    assert.equal(manifest.lang, 'fr');
    for (const icon of manifest.icons) {
      assert.ok(fs.existsSync(path.join(rootDir, 'public', icon.src)), icon.src);
    }
  });

  test('service worker never caches api or checkout', () => {
    const sw = read('public/sw.js');
    assert.ok(sw.includes("'/api/'"));
    assert.ok(sw.includes("'/checkout'"));
    assert.ok(sw.includes('isSensitive'));
  });

  test('index.html has hreflang, no inline GA, no invented legal identity', () => {
    const html = read('index.html');
    for (const code of ['fr', 'en', 'de', 'es', 'x-default']) {
      assert.ok(html.includes(`hreflang="${code}"`), code);
    }
    assert.ok(!html.includes('googletagmanager.com/gtag'), 'GA not hardcoded in HTML');
    assert.ok(!/vatID|taxID|PostalAddress/.test(html), 'no invented legal identity');
    assert.ok(html.includes('rel="manifest"'));
    const inlineScripts = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>/g)].map((m) => m[1]);
    for (const attrs of inlineScripts) {
      assert.ok(attrs.includes('application/ld+json'), `inline script must be JSON-LD: ${attrs}`);
    }
  });

  test('analytics has no hardcoded GA fallback and is consent gated', () => {
    const analytics = read('src/services/analytics.js');
    assert.ok(!/G-[A-Z0-9]{6,}/.test(analytics), 'no baked-in measurement ID');
    assert.ok(analytics.includes('hasAnalyticsConsent'));
    assert.ok(analytics.includes('VITE_GA_MEASUREMENT_ID'));
  });

  test('robots.txt blocks private areas and points at the sitemap', () => {
    const robots = read('public/robots.txt');
    for (const rule of ['/api/', '/admin', '/account', '/cart', '/checkout']) {
      assert.ok(robots.includes(`Disallow: ${rule}`), rule);
    }
    assert.ok(robots.includes('Sitemap: https://eshopstore.shop/sitemap.xml'));
  });
});

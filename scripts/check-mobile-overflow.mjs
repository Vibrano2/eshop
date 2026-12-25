#!/usr/bin/env node
/**
 * Mobile overflow guard: loads key routes at 320/360/390/540px in headless
 * Chromium and fails if any element extends beyond the viewport width.
 *
 * Usage:
 *   npm run build && npm run preview -- --port 4173 &
 *   PLAYWRIGHT_CORE_PATH=/path/to/playwright-core node scripts/check-mobile-overflow.mjs [baseUrl]
 *
 * playwright-core is not a project dependency; point PLAYWRIGHT_CORE_PATH at an
 * existing install, or `npm i -D playwright-core` locally. Chromium is found via
 * CHROMIUM_PATH or the default playwright cache.
 */
import { createRequire } from 'node:module';

const baseUrl = process.argv[2] || 'http://localhost:4173';
const widths = [320, 360, 390, 540];
const routes = ['/', '/catalogue/', '/order-tracking', '/legal'];

let chromium;
try {
  const require = createRequire(import.meta.url);
  const mod = process.env.PLAYWRIGHT_CORE_PATH
    ? require(process.env.PLAYWRIGHT_CORE_PATH)
    : require('playwright-core');
  chromium = mod.chromium;
} catch {
  console.error('playwright-core not found. Set PLAYWRIGHT_CORE_PATH to an existing install.');
  process.exit(2);
}

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--no-sandbox'],
});

let failures = 0;
for (const width of widths) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  for (const route of routes) {
    await page.goto(baseUrl + route, { waitUntil: 'networkidle', timeout: 30000 }).catch(() => {});
    await page.waitForTimeout(600);
    const offenders = await page.evaluate((vw) => {
      const bad = [];
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width === 0 || r.height === 0) continue;
        const style = getComputedStyle(el);
        if (style.position === 'fixed' && r.right <= vw + 1 && r.left >= -1) continue;
        if (r.right > vw + 1 || r.left < -1) {
          // Ignore elements inside a horizontally scrollable ancestor.
          let node = el.parentElement;
          let scrollable = false;
          while (node) {
            const s = getComputedStyle(node);
            if (s.overflowX === 'auto' || s.overflowX === 'scroll') { scrollable = true; break; }
            node = node.parentElement;
          }
          if (!scrollable) {
            bad.push(`${el.tagName.toLowerCase()}.${(el.className || '').toString().split(' ')[0]} right=${Math.round(r.right)} left=${Math.round(r.left)}`);
          }
        }
        if (bad.length >= 12) break;
      }
      return bad;
    }, width);
    if (offenders.length) {
      failures += 1;
      console.log(`FAIL ${width}px ${route}`);
      for (const o of offenders) console.log(`  ${o}`);
    } else {
      console.log(`ok   ${width}px ${route}`);
    }
  }
  await page.close();
}
await browser.close();
process.exit(failures ? 1 : 0);

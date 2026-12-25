#!/usr/bin/env node
// Assert translation key parity across fr/en/de/es.
// Usage: node scripts/check-i18n-parity.mjs   (exit 1 on any mismatch)
import { TRANSLATIONS } from '../src/data/translations.js';

const LANGS = ['fr', 'en', 'de', 'es'];

export function flattenKeys(value, prefix = '', out = new Set()) {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    for (const [key, child] of Object.entries(value)) {
      flattenKeys(child, prefix ? `${prefix}.${key}` : key, out);
    }
  } else if (prefix) {
    out.add(prefix);
  }
  return out;
}

export function checkParity(translations = TRANSLATIONS) {
  const keySets = Object.fromEntries(
    LANGS.map((lang) => [lang, flattenKeys(translations[lang] || {})])
  );
  const reference = keySets.fr;
  const problems = [];
  for (const lang of LANGS) {
    if (!translations[lang]) problems.push(`${lang}: language missing entirely`);
    for (const key of reference) {
      if (!keySets[lang].has(key)) problems.push(`${lang}: missing key ${key}`);
    }
    for (const key of keySets[lang]) {
      if (!reference.has(key)) problems.push(`${lang}: extra key ${key} (not in fr)`);
    }
  }
  return { counts: Object.fromEntries(LANGS.map((l) => [l, keySets[l].size])), problems };
}

const isMain = process.argv[1] && import.meta.url.endsWith(process.argv[1].split('/').pop());
if (isMain) {
  const { counts, problems } = checkParity();
  for (const lang of LANGS) console.log(`${lang}: ${counts[lang]} keys`);
  if (problems.length > 0) {
    console.error(`\ni18n parity FAILED (${problems.length} problem(s)):`);
    for (const problem of problems.slice(0, 50)) console.error(`  ${problem}`);
    if (problems.length > 50) console.error(`  ... and ${problems.length - 50} more`);
    process.exit(1);
  }
  console.log('i18n parity OK: fr/en/de/es key sets are identical.');
}

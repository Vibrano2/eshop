import { useEffect, useState } from 'react';
import { apiGetLegal } from '../services/api';

/**
 * Server-configured legal identity (GET /api/legal, cached in api.js).
 * Returns null while loading; {configured:false,...} when the operator has
 * not configured real registration details yet — UI must show the honest
 * placeholder instead of any invented company/address/VAT data.
 */
export function useLegal() {
  const [legal, setLegal] = useState(null);
  useEffect(() => {
    let active = true;
    apiGetLegal().then((data) => {
      if (active) setLegal(data);
    });
    return () => {
      active = false;
    };
  }, []);
  return legal;
}

export function legalPlaceholder(lang = 'fr') {
  switch (lang) {
    case 'de':
      return 'Rechtliche Angaben werden derzeit eingerichtet.';
    case 'en':
      return 'Legal information is currently being configured.';
    case 'es':
      return 'La información legal se está configurando.';
    default:
      return 'Informations légales en cours de configuration.';
  }
}

/** Display lines for the configured legal entity (empty when unconfigured). */
export function legalEntityLines(legal) {
  if (!legal?.configured) return [];
  const lines = [];
  const name = [legal.companyName, legal.legalForm].filter(Boolean).join(' ');
  if (name) lines.push(name);
  if (legal.capital) lines.push(`Capital social : ${legal.capital}`);
  const address = [legal.address, [legal.postalCode, legal.city].filter(Boolean).join(' '), legal.country]
    .filter(Boolean)
    .join(', ');
  if (address) lines.push(address);
  const ids = [
    legal.siret ? `SIRET : ${legal.siret}` : null,
    legal.rcs ? `RCS : ${legal.rcs}` : null,
    legal.vatNumber ? `N° TVA : ${legal.vatNumber}` : null
  ].filter(Boolean);
  if (ids.length) lines.push(ids.join(' | '));
  if (legal.supportEmail) lines.push(legal.supportEmail);
  return lines;
}

/** Display lines for the configured returns address (empty when unconfigured). */
export function legalReturnsLines(legal) {
  const r = legal?.returns;
  if (!r?.configured) return [];
  const lines = [];
  if (r.name) lines.push(r.name);
  const address = [r.address, [r.postalCode, r.city].filter(Boolean).join(' '), r.country]
    .filter(Boolean)
    .join(', ');
  if (address) lines.push(address);
  return lines;
}

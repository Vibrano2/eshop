// Legal identity of the seller, read from environment variables only.
//
// Nothing here is hardcoded: if the real registered entity has not been
// configured via LEGAL_* variables, fields come back as `null` and
// `configured` is false, so callers must show an honest placeholder
// instead of an invented company name / SIRET / VAT number.

function envValue(name) {
  const raw = process.env[name];
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  return trimmed ? trimmed : null;
}

/**
 * Returns the public legal identity.
 *
 * Shape:
 * {
 *   configured: boolean,        // companyName + address + city + siret + vatNumber present
 *   companyName, legalForm, capital, address, postalCode, city, country,
 *   siret, rcs, vatNumber, supportEmail,   // string | null
 *   returns: {
 *     configured: boolean,      // returns name + address + city present
 *     name, address, postalCode, city, country   // string | null
 *   }
 * }
 *
 * Env is read on every call so configuration changes (and tests) take
 * effect without a module reload.
 */
export function getLegalIdentity() {
  const companyName = envValue('LEGAL_COMPANY_NAME');
  const legalForm = envValue('LEGAL_FORM');
  const capital = envValue('LEGAL_CAPITAL');
  const address = envValue('LEGAL_ADDRESS');
  const postalCode = envValue('LEGAL_POSTAL_CODE');
  const city = envValue('LEGAL_CITY');
  const country = envValue('LEGAL_COUNTRY');
  const siret = envValue('LEGAL_SIRET');
  const rcs = envValue('LEGAL_RCS');
  const vatNumber = envValue('LEGAL_VAT_NUMBER');
  const supportEmail = envValue('LEGAL_SUPPORT_EMAIL');

  const returnsName = envValue('RETURNS_NAME');
  const returnsAddress = envValue('RETURNS_ADDRESS');
  const returnsPostalCode = envValue('RETURNS_POSTAL_CODE');
  const returnsCity = envValue('RETURNS_CITY');
  const returnsCountry = envValue('RETURNS_COUNTRY');

  return {
    configured: Boolean(companyName && address && city && siret && vatNumber),
    companyName,
    legalForm,
    capital,
    address,
    postalCode,
    city,
    country,
    siret,
    rcs,
    vatNumber,
    supportEmail,
    returns: {
      configured: Boolean(returnsName && returnsAddress && returnsCity),
      name: returnsName,
      address: returnsAddress,
      postalCode: returnsPostalCode,
      city: returnsCity,
      country: returnsCountry
    }
  };
}

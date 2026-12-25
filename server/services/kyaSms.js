// KYA SMS — the ONLY SMS provider for eshop (owner decision 2026-12-25;
// no provider-agnostic adapter).
//
// Verified API shape (custom.kyasms connector doc, docs.kyasms.com):
//   POST https://route.kyasms.com/api/v3/sms/send
//   APIKEY: <key>            (header, env-only, never logged)
//   User-Agent: <app>        (REQUIRED — Cloudflare 403/1010 without it)
//   {"from":"ESHOPSTORE","to":["33612345678"],"type":"text","message":"…"}
// Recipients are international digits with NO plus sign. Success is a 2xx
// response with reason === 'success' and a non-empty data array; anything
// else is a delivery failure and is never reported as sent.
//
// Fail-closed: without KYA_API_KEY + KYA_SENDER_ID (and OTP_PEPPER in
// production) SMS OTP is honestly unavailable (503), never simulated.
// The sender ID must exist and be approved in the KYA dashboard, and the
// account needs an international/EU route + balance for FR/DE/EU numbers
// (KYA is Benin-focused; Benin pricing was ~8 FCFA/SMS on 2026-12-23).

import crypto from 'node:crypto';

const KYA_SEND_URL = 'https://route.kyasms.com/api/v3/sms/send';
const KYA_TIMEOUT_MS = 10_000;
// GSM alphanumeric sender IDs are at most 11 characters.
const SENDER_REGEX = /^[A-Za-z0-9]{3,11}$/;
// E.164: '+' then country code (never 0) + subscriber number, 8–15 digits.
const E164_REGEX = /^\+[1-9]\d{7,14}$/;

/**
 * Normalize user input to E.164 ('+33612345678') or return null.
 * Accepts spaces/dashes/dots/parentheses and the '00' international
 * prefix. A bare national number without a country code is rejected —
 * the frontend composes country code + national number before sending.
 */
export function normalizePhoneE164(value) {
  if (typeof value !== 'string') return null;
  let cleaned = value.trim().replace(/[\s().-]/g, '');
  if (cleaned.startsWith('00')) cleaned = `+${cleaned.slice(2)}`;
  if (!E164_REGEX.test(cleaned)) return null;
  return cleaned;
}

/** Country code (ISO) guessed from the calling code, for new accounts. */
export function countryCodeForPhone(phoneE164) {
  const byPrefix = [
    ['+229', 'BJ'], ['+225', 'CI'], ['+221', 'SN'], ['+223', 'ML'],
    ['+226', 'BF'], ['+228', 'TG'], ['+237', 'CM'], ['+33', 'FR'],
    ['+32', 'BE'], ['+352', 'LU'], ['+41', 'CH'], ['+49', 'DE'],
    ['+43', 'AT'], ['+31', 'NL'], ['+34', 'ES'], ['+39', 'IT'],
    ['+351', 'PT'], ['+44', 'GB'], ['+353', 'IE'], ['+1', 'US']
  ];
  for (const [prefix, country] of byPrefix) {
    if (phoneE164.startsWith(prefix)) return country;
  }
  return 'FR';
}

function kyaConfig() {
  const apiKey = (process.env.KYA_API_KEY || '').trim();
  const senderId = (process.env.KYA_SENDER_ID || '').trim();
  return { apiKey, senderId };
}

/** True only when both env values are present and the sender is valid. */
export function isSmsConfigured() {
  const { apiKey, senderId } = kyaConfig();
  return Boolean(apiKey) && SENDER_REGEX.test(senderId);
}

let devPepper = null;

/**
 * Pepper for OTP code hashing. OTP_PEPPER (env, >= 16 chars) is required
 * in production — without it OTP fails closed. Outside production a
 * per-process random pepper is used so local dev/tests still hash codes
 * (codes simply stop verifying after a restart).
 */
export function otpPepper() {
  const configured = (process.env.OTP_PEPPER || '').trim();
  if (configured.length >= 16) return configured;
  if (process.env.NODE_ENV === 'production') return null;
  if (!devPepper) devPepper = crypto.randomBytes(32).toString('hex');
  return devPepper;
}

/** SMS OTP can be offered only when KYA and the pepper are configured. */
export function isOtpConfigured() {
  return isSmsConfigured() && otpPepper() !== null;
}

/** HMAC-SHA256 hash of a code bound to its phone number. */
export function hashOtpCode(phoneE164, code) {
  const pepper = otpPepper();
  if (!pepper) return null;
  return crypto.createHmac('sha256', pepper).update(`${phoneE164}:${code}`).digest('hex');
}

// Test seam: tests inject a mock fetch so no real SMS/network is used.
// Guarded to NODE_ENV=test so it can never be armed in production.
let fetchOverride = null;
export function setSmsFetchForTests(fn) {
  if (process.env.NODE_ENV !== 'test') return false;
  fetchOverride = typeof fn === 'function' ? fn : null;
  return true;
}

/**
 * Send one SMS through KYA. Returns { success, configured, status? }.
 * Never logs the API key, the message, or any OTP code. Never fakes
 * success: unconfigured -> configured:false; any non-success KYA
 * payload, HTTP error, timeout or network failure -> success:false.
 */
export async function sendSms({ toE164, message }) {
  const { apiKey, senderId } = kyaConfig();
  if (!isSmsConfigured()) return { success: false, configured: false };
  const to = String(toE164 || '').replace(/^\+/, '');
  if (!/^\d{8,15}$/.test(to) || typeof message !== 'string' || !message) {
    return { success: false, configured: true, status: 400 };
  }

  const fetchImpl = fetchOverride || globalThis.fetch;
  let response;
  try {
    response = await fetchImpl(KYA_SEND_URL, {
      method: 'POST',
      redirect: 'manual',
      signal: AbortSignal.timeout(KYA_TIMEOUT_MS),
      headers: {
        APIKEY: apiKey,
        'Content-Type': 'application/json',
        // Required: KYA sits behind Cloudflare, which 403s (1010)
        // default library signatures.
        'User-Agent': 'EshopStore/1.0 (+https://eshopstore.shop)'
      },
      body: JSON.stringify({ from: senderId, to: [to], type: 'text', message })
    });
  } catch {
    return { success: false, configured: true, status: 0 };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch { /* non-JSON body counts as failure below */ }

  const ok = response.ok
    && payload
    && payload.reason === 'success'
    && Array.isArray(payload.data)
    && payload.data.length > 0;
  return { success: Boolean(ok), configured: true, status: response.status };
}

/** OTP message text, French first (store default), i18n for the rest. */
export function otpMessage(code, lang = 'fr') {
  const messages = {
    fr: `EshopStore : votre code de connexion est ${code}. Il expire dans 10 minutes. Ne le partagez avec personne.`,
    en: `EshopStore: your sign-in code is ${code}. It expires in 10 minutes. Never share it with anyone.`,
    de: `EshopStore: Ihr Anmeldecode lautet ${code}. Er läuft in 10 Minuten ab. Geben Sie ihn an niemanden weiter.`,
    es: `EshopStore: tu código de acceso es ${code}. Caduca en 10 minutos. No lo compartas con nadie.`
  };
  return messages[lang] || messages.fr;
}

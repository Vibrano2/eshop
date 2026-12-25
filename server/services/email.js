// Transactional email (order confirmation, email verification).
//
// Fail-closed: if neither Resend nor SMTP is configured, senders return
// { success: false, configured: false } — no Ethereal/JSON-transport
// fallback, no preview URL, no fake success.
//
// All interpolated values are HTML-escaped. Prices are TTC with 20% VAT
// included: HT = TTC / 1.2, TVA = TTC - HT. The discount is already
// reflected in the order total and is shown for information only (never
// subtracted a second time).

import nodemailer from 'nodemailer';
import { getLegalIdentity } from './legal.js';

const VAT_RATE = 0.20;

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function finiteNumber(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function money(value) {
  return `${finiteNumber(value).toFixed(2)} €`;
}

/** Public base URL of the shop (for links in emails), no trailing slash. */
function publicBaseUrl() {
  const candidates = [
    process.env.PUBLIC_BASE_URL,
    process.env.APP_URL,
    process.env.SITE_URL,
    (process.env.CLIENT_URL || '').split(',')[0]
  ];
  for (const candidate of candidates) {
    if (typeof candidate !== 'string') continue;
    const trimmed = candidate.trim().replace(/\/+$/, '');
    if (/^https?:\/\/[^\s/]+/.test(trimmed)) return trimmed;
  }
  return 'https://eshopstore.shop';
}

// --- Provider configuration -------------------------------------------------

function emailConfig() {
  const resendApiKey = (process.env.RESEND_API || process.env.RESEND_API_KEY || '').trim();
  if (resendApiKey) {
    return {
      provider: 'resend',
      configured: true,
      from: (process.env.RESEND_FROM || process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim()
        || '"eshopstore.shop" <onboarding@resend.dev>',
      transport: {
        host: 'smtp.resend.com',
        port: 465,
        secure: true,
        auth: { user: 'resend', pass: resendApiKey }
      }
    };
  }

  const host = (process.env.SMTP_HOST || process.env.EMAIL_HOST || '').trim();
  const user = (process.env.SMTP_USER || process.env.EMAIL_USER || '').trim();
  const rawPass = (process.env.SMTP_PASS || process.env.EMAIL_PASS || '').trim();
  const pass = host.includes('gmail.com') ? rawPass.replace(/\s+/g, '') : rawPass;
  const port = Number(process.env.SMTP_PORT || process.env.EMAIL_PORT || 587);
  const secure = process.env.SMTP_SECURE === 'true' || port === 465;

  if (host && user) {
    return {
      provider: 'smtp',
      configured: true,
      from: (process.env.SMTP_FROM || process.env.EMAIL_FROM || '').trim() || user,
      transport: { host, port, secure, auth: { user, pass } }
    };
  }

  return { provider: null, configured: false, from: null, transport: null };
}

/** True only when a real email provider (Resend or SMTP) is configured. */
export function isEmailConfigured() {
  return Boolean(testSender) || emailConfig().configured;
}

// Test-only transport hook (same pattern as kyaSms setSmsFetchForTests):
// captures mail without network. Never set outside tests.
let testSender = null;
export function setEmailSenderForTests(fn) {
  testSender = typeof fn === 'function' ? fn : null;
}

let cachedTransporter = null;
let cachedTransportKey = null;

function getTransporter(config) {
  // Rebuild if the configuration changed since the transporter was cached.
  const key = JSON.stringify(config.transport);
  if (!cachedTransporter || cachedTransportKey !== key) {
    cachedTransporter = nodemailer.createTransport(config.transport);
    cachedTransportKey = key;
  }
  return cachedTransporter;
}

export async function sendEmail({ to, subject, html, text }) {
  if (testSender) {
    await testSender({ to, subject, html, text });
    return { success: true, configured: true, messageId: 'test-transport' };
  }
  const config = emailConfig();
  if (!config.configured) {
    return { success: false, configured: false, error: 'Service email non configuré.' };
  }
  try {
    const info = await getTransporter(config).sendMail({
      from: config.from,
      to,
      subject: String(subject).replace(/[\r\n]+/g, ' '),
      html,
      text
    });
    return { success: true, configured: true, messageId: info.messageId };
  } catch (err) {
    console.error('Failed to send email:', err.message);
    return { success: false, configured: true, error: err.message };
  }
}

// --- Order normalization ----------------------------------------------------

/**
 * Normalize an order given either as a camelCase payload or as a raw
 * snake_case database row (items may be DB rows too).
 */
export function normalizeOrder(order) {
  const o = order && typeof order === 'object' ? order : {};
  const customer = o.customer && typeof o.customer === 'object' ? o.customer : {};

  const items = (Array.isArray(o.items) ? o.items : []).map((item) => {
    const it = item && typeof item === 'object' ? item : {};
    const quantity = Math.max(1, Math.round(finiteNumber(it.quantity, 1)) || 1);
    const unitPrice = finiteNumber(it.unit_price ?? it.unitPrice ?? it.price, 0);
    return {
      name: it.product_name ?? it.productName ?? it.name ?? 'Article',
      variant: it.variant ?? null,
      quantity,
      unitPrice,
      lineTotal: unitPrice * quantity
    };
  });

  const itemsSubtotal = items.reduce((sum, it) => sum + it.lineTotal, 0);
  const subtotalRaw = o.subtotal ?? o.sub_total;
  const subtotal = subtotalRaw === undefined || subtotalRaw === null
    ? itemsSubtotal
    : finiteNumber(subtotalRaw, itemsSubtotal);
  const discountAmount = finiteNumber(o.discount_amount ?? o.discountAmount, 0);
  const shippingFee = finiteNumber(o.shipping_fee ?? o.shippingFee, 0);
  const totalRaw = o.total_amount ?? o.totalAmount ?? o.total;
  // The stored total already includes the discount and shipping.
  const totalAmount = totalRaw === undefined || totalRaw === null
    ? Math.max(0, subtotal - discountAmount + shippingFee)
    : finiteNumber(totalRaw, 0);

  return {
    orderNumber: o.order_number ?? o.orderNumber ?? '',
    customerEmail: o.customer_email ?? o.customerEmail ?? customer.email ?? '',
    customerFirstName: o.customer_first_name ?? o.customerFirstName ?? customer.firstName ?? '',
    customerLastName: o.customer_last_name ?? o.customerLastName ?? customer.lastName ?? '',
    shippingAddress: o.shipping_address ?? o.shippingAddress ?? customer.address ?? '',
    postalCode: o.postal_code ?? o.postalCode ?? customer.postalCode ?? '',
    city: o.city ?? customer.city ?? '',
    countryCode: o.country_code ?? o.countryCode ?? customer.countryCode ?? customer.country ?? '',
    carrier: o.carrier ?? '',
    estimatedDelivery: o.estimated_delivery ?? o.estimatedDelivery ?? '',
    date: o.created_at ?? o.date ?? null,
    discountCode: o.discount_code ?? o.discountCode ?? null,
    items,
    subtotal,
    discountAmount,
    shippingFee,
    totalAmount
  };
}

/** HT / TVA split of a TTC total with VAT included at 20%. */
export function vatBreakdown(totalTtc) {
  const ttc = finiteNumber(totalTtc, 0);
  const ht = ttc / (1 + VAT_RATE);
  return { totalHt: ht, tvaAmount: ttc - ht, totalTtc: ttc };
}

// --- Legal footer -----------------------------------------------------------

function legalFooterHtml() {
  const legal = getLegalIdentity();
  if (!legal.configured) {
    const support = legal.supportEmail
      ? `<br>Support : ${escapeHtml(legal.supportEmail)}`
      : '';
    return `
              <p style="margin: 0;">
                Identité légale à configurer (LEGAL_*) — document non officiel.${support}
              </p>`;
  }
  const nameLine = [legal.companyName, legal.legalForm].filter(Boolean).join(' ');
  const capitalLine = legal.capital ? ` au capital de ${escapeHtml(legal.capital)}` : '';
  const addressLine = [legal.address, [legal.postalCode, legal.city].filter(Boolean).join(' '), legal.country]
    .filter(Boolean).join(', ');
  const idsLine = [
    legal.siret ? `SIRET : ${escapeHtml(legal.siret)}` : null,
    legal.rcs ? `RCS : ${escapeHtml(legal.rcs)}` : null,
    legal.vatNumber ? `N° TVA : ${escapeHtml(legal.vatNumber)}` : null
  ].filter(Boolean).join(' | ');
  const supportLine = legal.supportEmail ? `<br>Support : ${escapeHtml(legal.supportEmail)}` : '';
  return `
              <p style="margin: 0 0 6px 0; color: #ffffff; font-weight: 700; font-size: 12px;">
                ${escapeHtml(nameLine)}${capitalLine}
              </p>
              <p style="margin: 0;">
                ${escapeHtml(addressLine)}${idsLine ? `<br>${idsLine}` : ''}${supportLine}
              </p>`;
}

function legalFooterText() {
  const legal = getLegalIdentity();
  if (!legal.configured) {
    return 'Identité légale à configurer (LEGAL_*) — document non officiel.';
  }
  const lines = [
    [legal.companyName, legal.legalForm].filter(Boolean).join(' ')
      + (legal.capital ? ` au capital de ${legal.capital}` : ''),
    [legal.address, [legal.postalCode, legal.city].filter(Boolean).join(' '), legal.country]
      .filter(Boolean).join(', '),
    [
      legal.siret ? `SIRET : ${legal.siret}` : null,
      legal.rcs ? `RCS : ${legal.rcs}` : null,
      legal.vatNumber ? `N° TVA : ${legal.vatNumber}` : null
    ].filter(Boolean).join(' | ')
  ].filter(Boolean);
  if (legal.supportEmail) lines.push(`Support : ${legal.supportEmail}`);
  return lines.join('\n');
}

// --- Order confirmation -----------------------------------------------------

export function generateOrderEmailHtml(order) {
  const o = normalizeOrder(order);
  const { totalHt, tvaAmount } = vatBreakdown(o.totalAmount);

  const parsedDate = o.date ? new Date(o.date) : null;
  const orderDate = (parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate : new Date())
    .toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });

  const trackingUrl = `${publicBaseUrl()}/?track=${encodeURIComponent(String(o.orderNumber))}`;
  const customerName = `${o.customerFirstName} ${o.customerLastName}`.trim();

  const itemsHtml = o.items.map((item) => `
                  <tr>
                    <td style="padding: 12px 0; border-bottom: 1px solid #f1f5f9;">
                      <div style="font-weight: 700; color: #0f172a; font-size: 14px;">${escapeHtml(item.name)}</div>
                      ${item.variant ? `<div style="font-size: 12px; color: #64748b; margin-top: 2px;">Option : ${escapeHtml(item.variant)}</div>` : ''}
                      <div style="font-size: 12px; color: #94a3b8; margin-top: 2px;">Qté : ${item.quantity} × ${money(item.unitPrice)}</div>
                    </td>
                    <td align="right" style="padding: 12px 0; border-bottom: 1px solid #f1f5f9; font-weight: 700; color: #0f172a; vertical-align: top;">${money(item.lineTotal)}</td>
                  </tr>`).join('');

  return `
<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Confirmation de commande #${escapeHtml(o.orderNumber)} - eshopstore.shop</title>
</head>
<body style="margin: 0; padding: 0; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color: #f8fafc; padding: 24px 0;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" style="max-width: 620px; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 20px rgba(0, 0, 0, 0.05); border: 1px solid #e2e8f0;">
          <tr>
            <td style="background: linear-gradient(135deg, #0f172a 0%, #1e293b 100%); padding: 32px 28px; text-align: center;">
              <div style="font-size: 26px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px;">
                ★ eshop<span style="color: #3b82f6;">store.shop</span>
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding: 32px 28px 20px 28px; text-align: center; border-bottom: 1px solid #f1f5f9;">
              <h1 style="margin: 0 0 8px 0; font-size: 22px; font-weight: 800; color: #0f172a;">
                Merci pour votre commande !
              </h1>
              <p style="margin: 0; font-size: 14px; color: #64748b; line-height: 1.5;">
                Bonjour <strong>${escapeHtml(o.customerFirstName || 'Client')}</strong>, nous avons bien reçu votre commande <strong>#${escapeHtml(o.orderNumber)}</strong>.
              </p>
            </td>
          </tr>
          <tr>
            <td style="padding: 20px 28px; background-color: #f8fafc; border-bottom: 1px solid #e2e8f0;">
              <table width="100%" cellspacing="0" cellpadding="0" style="font-size: 13px;">
                <tr>
                  <td style="color: #64748b; padding: 4px 0;">Numéro de commande :</td>
                  <td align="right" style="font-weight: 700; font-family: monospace; color: #0f172a;">#${escapeHtml(o.orderNumber)}</td>
                </tr>
                <tr>
                  <td style="color: #64748b; padding: 4px 0;">Date d'achat :</td>
                  <td align="right" style="color: #0f172a;">${escapeHtml(orderDate)}</td>
                </tr>
                ${o.carrier ? `<tr>
                  <td style="color: #64748b; padding: 4px 0;">Transporteur :</td>
                  <td align="right" style="color: #0f172a; font-weight: 600;">${escapeHtml(o.carrier)}</td>
                </tr>` : ''}
                ${o.estimatedDelivery ? `<tr>
                  <td style="color: #64748b; padding: 4px 0;">Livraison estimée :</td>
                  <td align="right" style="color: #0f172a;">${escapeHtml(o.estimatedDelivery)}</td>
                </tr>` : ''}
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 28px;">
              <h3 style="margin: 0 0 16px 0; font-size: 15px; font-weight: 800; color: #0f172a; text-transform: uppercase; letter-spacing: 0.5px;">
                Détail de vos articles
              </h3>
              <table width="100%" cellspacing="0" cellpadding="0" style="border-collapse: collapse; font-size: 13px;">
                ${itemsHtml}
              </table>
              <table width="100%" cellspacing="0" cellpadding="0" style="margin-top: 16px; font-size: 13px;">
                <tr>
                  <td style="padding: 4px 0; color: #64748b;">Sous-total articles TTC :</td>
                  <td align="right" style="padding: 4px 0; color: #0f172a;">${money(o.subtotal)}</td>
                </tr>
                ${o.discountAmount > 0 ? `<tr>
                  <td style="padding: 4px 0; color: #dc2626;">Remise${o.discountCode ? ` (${escapeHtml(o.discountCode)})` : ''} :</td>
                  <td align="right" style="padding: 4px 0; color: #dc2626; font-weight: 700;">-${money(o.discountAmount)}</td>
                </tr>` : ''}
                <tr>
                  <td style="padding: 4px 0; color: #64748b;">Frais de livraison :</td>
                  <td align="right" style="padding: 4px 0; color: #0f172a;">${o.shippingFee === 0 ? 'OFFERT' : money(o.shippingFee)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b;">Total HT :</td>
                  <td align="right" style="padding: 4px 0; color: #0f172a;">${money(totalHt)}</td>
                </tr>
                <tr>
                  <td style="padding: 4px 0; color: #64748b;">Dont TVA (20 % incluse) :</td>
                  <td align="right" style="padding: 4px 0; color: #0f172a;">${money(tvaAmount)}</td>
                </tr>
                <tr>
                  <td style="padding: 12px 0 0 0; font-size: 16px; font-weight: 800; color: #0f172a; border-top: 2px solid #0f172a;">
                    Total TTC :
                  </td>
                  <td align="right" style="padding: 12px 0 0 0; font-size: 18px; font-weight: 800; color: #0f172a; border-top: 2px solid #0f172a;">
                    ${money(o.totalAmount)}
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 28px; background-color: #f8fafc; border-top: 1px solid #e2e8f0; text-align: center;">
              <table width="100%" cellspacing="0" cellpadding="0" style="text-align: left; font-size: 13px; margin-bottom: 20px;">
                <tr>
                  <td style="background-color: #ffffff; padding: 16px; border-radius: 10px; border: 1px solid #e2e8f0;">
                    <div style="font-size: 11px; font-weight: 800; color: #64748b; text-transform: uppercase; margin-bottom: 6px;">
                      Adresse de livraison enregistrée :
                    </div>
                    <div style="font-weight: 700; color: #0f172a;">${escapeHtml(customerName)}</div>
                    <div style="color: #475569; margin-top: 2px;">${escapeHtml(o.shippingAddress)}</div>
                    <div style="color: #475569;">${escapeHtml([o.postalCode, o.city].filter(Boolean).join(' '))}${o.countryCode ? ` (${escapeHtml(o.countryCode)})` : ''}</div>
                  </td>
                </tr>
              </table>
              <a href="${escapeHtml(trackingUrl)}" target="_blank" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 14px 28px; border-radius: 10px;">
                Suivre l'acheminement de mon colis ➔
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding: 24px 28px; background-color: #0f172a; text-align: center; color: #94a3b8; font-size: 11px; line-height: 1.6;">
              ${legalFooterHtml()}
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
  `.trim();
}

function generateOrderEmailText(o) {
  const { totalHt, tvaAmount } = vatBreakdown(o.totalAmount);
  const lines = [
    `Merci pour votre commande #${o.orderNumber} !`,
    '',
    ...o.items.map((item) => `- ${item.name}${item.variant ? ` (${item.variant})` : ''} × ${item.quantity} : ${money(item.lineTotal)}`),
    '',
    `Sous-total articles TTC : ${money(o.subtotal)}`
  ];
  if (o.discountAmount > 0) lines.push(`Remise : -${money(o.discountAmount)}`);
  lines.push(
    `Frais de livraison : ${o.shippingFee === 0 ? 'OFFERT' : money(o.shippingFee)}`,
    `Total HT : ${money(totalHt)}`,
    `Dont TVA (20 % incluse) : ${money(tvaAmount)}`,
    `Total TTC : ${money(o.totalAmount)}`,
    '',
    'Adresse de livraison :',
    `${o.customerFirstName} ${o.customerLastName}`.trim(),
    o.shippingAddress,
    `${o.postalCode} ${o.city}${o.countryCode ? ` (${o.countryCode})` : ''}`.trim(),
    '',
    `Suivi : ${publicBaseUrl()}/?track=${encodeURIComponent(String(o.orderNumber))}`,
    '',
    legalFooterText()
  );
  return lines.join('\n');
}

/**
 * Send the order confirmation email.
 * Accepts a camelCase payload or a snake_case DB order row.
 * Returns { success, configured, messageId?, error? } — never a fake
 * success when no provider is configured.
 */
export async function sendOrderConfirmationEmail(order) {
  const o = normalizeOrder(order);
  if (!o.customerEmail || typeof o.customerEmail !== 'string') {
    return { success: false, configured: isEmailConfigured(), error: 'Email du destinataire manquant.' };
  }
  return sendEmail({
    to: o.customerEmail,
    subject: `Confirmation de votre commande #${o.orderNumber} • eshopstore.shop`,
    html: generateOrderEmailHtml(o),
    text: generateOrderEmailText(o)
  });
}

// --- Email verification -----------------------------------------------------

/**
 * Send an email-verification link.
 * Returns { success, configured, messageId?, error? }.
 */
export async function sendVerificationEmail({ email, firstName, token } = {}) {
  if (!email || typeof email !== 'string' || !token || typeof token !== 'string') {
    return { success: false, configured: isEmailConfigured(), error: 'Destinataire ou jeton manquant.' };
  }
  const verifyUrl = `${publicBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(token)}`;
  const greetingName = typeof firstName === 'string' && firstName.trim() ? firstName.trim() : 'Client';

  const html = `
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Vérifiez votre adresse e-mail - eshopstore.shop</title></head>
<body style="margin: 0; padding: 24px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px 28px;">
        <tr><td>
          <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 800;">Vérifiez votre adresse e-mail</h1>
          <p style="margin: 0 0 16px 0; font-size: 14px; color: #475569; line-height: 1.5;">
            Bonjour <strong>${escapeHtml(greetingName)}</strong>, cliquez sur le bouton ci-dessous pour vérifier votre adresse e-mail. Ce lien expire dans 24 heures.
          </p>
          <p style="margin: 0 0 16px 0; text-align: center;">
            <a href="${escapeHtml(verifyUrl)}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 14px 28px; border-radius: 10px;">Vérifier mon e-mail</a>
          </p>
          <p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">
            Si vous n'avez pas créé de compte, ignorez simplement cet e-mail.
          </p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();

  const text = [
    `Bonjour ${greetingName},`,
    '',
    'Vérifiez votre adresse e-mail en ouvrant ce lien (valable 24 heures) :',
    verifyUrl,
    '',
    "Si vous n'avez pas créé de compte, ignorez simplement cet e-mail.",
    '',
    legalFooterText()
  ].join('\n');

  return sendEmail({
    to: email,
    subject: 'Vérifiez votre adresse e-mail • eshopstore.shop',
    html,
    text
  });
}

// --- Password reset and newsletter (double opt-in) --------------------------
// French-first templates. All interpolated values escaped, legal footer
// from the legal service (honest placeholder until LEGAL_* is configured).

function simpleEmailHtml({ title, bodyHtml }) {
  return `
<!DOCTYPE html>
<html lang="fr">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>${escapeHtml(title)} - eshopstore.shop</title></head>
<body style="margin: 0; padding: 24px; background-color: #f8fafc; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif; color: #0f172a;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0">
    <tr><td align="center">
      <table role="presentation" width="100%" style="max-width: 560px; background-color: #ffffff; border-radius: 16px; border: 1px solid #e2e8f0; padding: 32px 28px;">
        <tr><td>
          <h1 style="margin: 0 0 12px 0; font-size: 20px; font-weight: 800;">${escapeHtml(title)}</h1>
          ${bodyHtml}
          <div style="margin-top: 24px; padding-top: 16px; border-top: 1px solid #f1f5f9; font-size: 11px; color: #94a3b8; line-height: 1.6;">
            ${legalFooterHtml()}
          </div>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`.trim();
}

function ctaButton(url, label) {
  return `<p style="margin: 0 0 16px 0; text-align: center;">
            <a href="${escapeHtml(url)}" style="display: inline-block; background-color: #2563eb; color: #ffffff; text-decoration: none; font-weight: 700; font-size: 14px; padding: 14px 28px; border-radius: 10px;">${escapeHtml(label)}</a>
          </p>`;
}

function para(text) {
  return `<p style="margin: 0 0 16px 0; font-size: 14px; color: #475569; line-height: 1.5;">${text}</p>`;
}

/** Password reset link (1 hour, single use). Link opens the shop with ?reset=. */
export async function sendPasswordResetEmail({ email, firstName, token } = {}) {
  if (!email || typeof email !== 'string' || !token || typeof token !== 'string') {
    return { success: false, configured: isEmailConfigured(), error: 'Destinataire ou jeton manquant.' };
  }
  const resetUrl = `${publicBaseUrl()}/?reset=${encodeURIComponent(token)}`;
  const greetingName = typeof firstName === 'string' && firstName.trim() ? firstName.trim() : 'Client';
  const html = simpleEmailHtml({
    title: 'Réinitialisez votre mot de passe',
    bodyHtml: [
      para(`Bonjour <strong>${escapeHtml(greetingName)}</strong>, vous avez demandé la réinitialisation de votre mot de passe. Cliquez sur le bouton ci-dessous pour en choisir un nouveau. Ce lien est valable 1 heure et ne peut être utilisé qu'une seule fois.`),
      ctaButton(resetUrl, 'Choisir un nouveau mot de passe'),
      para("Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail : votre mot de passe actuel reste valable.")
    ].join('\n')
  });
  const text = [
    `Bonjour ${greetingName},`,
    '',
    'Réinitialisez votre mot de passe en ouvrant ce lien (valable 1 heure, usage unique) :',
    resetUrl,
    '',
    "Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.",
    '',
    legalFooterText()
  ].join('\n');
  return sendEmail({ to: email, subject: 'Réinitialisation de votre mot de passe • eshopstore.shop', html, text });
}

/** Newsletter double opt-in confirmation link (48 hours). No promo before confirmation. */
export async function sendNewsletterConfirmEmail({ email, token } = {}) {
  if (!email || typeof email !== 'string' || !token || typeof token !== 'string') {
    return { success: false, configured: isEmailConfigured(), error: 'Destinataire ou jeton manquant.' };
  }
  const confirmUrl = `${publicBaseUrl()}/api/newsletter/confirm?token=${encodeURIComponent(token)}`;
  const html = simpleEmailHtml({
    title: 'Confirmez votre inscription',
    bodyHtml: [
      para("Vous avez demandé à recevoir notre newsletter. Confirmez votre inscription en cliquant sur le bouton ci-dessous. Ce lien est valable 48 heures. Votre code de bienvenue personnel vous sera remis après confirmation."),
      ctaButton(confirmUrl, 'Confirmer mon inscription'),
      para("Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail : aucune inscription ne sera créée.")
    ].join('\n')
  });
  const text = [
    'Confirmez votre inscription à la newsletter en ouvrant ce lien (valable 48 heures) :',
    confirmUrl,
    '',
    "Votre code de bienvenue personnel vous sera remis après confirmation.",
    "Si vous n'êtes pas à l'origine de cette demande, ignorez simplement cet e-mail.",
    '',
    legalFooterText()
  ].join('\n');
  return sendEmail({ to: email, subject: 'Confirmez votre inscription à la newsletter • eshopstore.shop', html, text });
}

/** Welcome email after newsletter confirmation: promo code + unsubscribe link. */
export async function sendNewsletterWelcomeEmail({ email, promoCode, unsubscribeToken } = {}) {
  if (!email || typeof email !== 'string') {
    return { success: false, configured: isEmailConfigured(), error: 'Destinataire manquant.' };
  }
  const unsubscribeUrl = unsubscribeToken
    ? `${publicBaseUrl()}/api/newsletter/unsubscribe?token=${encodeURIComponent(unsubscribeToken)}`
    : null;
  const promoHtml = promoCode
    ? para(`Voici votre code de bienvenue personnel : <strong>${escapeHtml(promoCode)}</strong> (-10 %, usage unique, valable 90 jours, réservé à cette adresse e-mail).`)
    : para('Votre inscription est confirmée. Bienvenue !');
  const unsubHtml = unsubscribeUrl
    ? `<p style="margin: 0; font-size: 12px; color: #94a3b8; line-height: 1.5;">Vous pouvez vous désinscrire à tout moment : <a href="${escapeHtml(unsubscribeUrl)}" style="color: #2563eb;">se désinscrire</a>.</p>`
    : '';
  const html = simpleEmailHtml({
    title: 'Bienvenue dans la newsletter',
    bodyHtml: [promoHtml, unsubHtml].join('\n')
  });
  const lines = ['Bienvenue dans la newsletter !', ''];
  if (promoCode) {
    lines.push(`Votre code de bienvenue personnel : ${promoCode} (-10 %, usage unique, valable 90 jours, réservé à cette adresse e-mail).`, '');
  }
  if (unsubscribeUrl) lines.push('Se désinscrire :', unsubscribeUrl, '');
  lines.push(legalFooterText());
  return sendEmail({ to: email, subject: 'Bienvenue ! Votre code de bienvenue • eshopstore.shop', html, text: lines.join('\n') });
}

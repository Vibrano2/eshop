import fs from 'node:fs';
import path from 'node:path';
import { MAIN_CATEGORIES } from '../src/data/categories.js';
import { PRODUCTS } from '../src/data/products.js';

const rootDir = process.cwd();
const distDir = path.join(rootDir, 'dist');
const indexHtmlPath = path.join(distDir, 'index.html');

if (!fs.existsSync(indexHtmlPath)) {
  console.error('❌ dist/index.html not found! Run "npm run build" first.');
  process.exit(1);
}

const template = fs.readFileSync(indexHtmlPath, 'utf-8');

// Routes that must never be indexed (account, cart, checkout, admin, orders).
const NOINDEX_ROUTES = new Set([
  'account', 'mon-compte', 'admin', 'checkout', 'payment', 'paiement',
  'order-success', 'cart', 'panier', 'order-tracking', 'tracking', 'suivi', '404'
]);

// Point hreflang alternates at this page's canonical path (?lang= pattern).
function applyHreflang(html, canonicalUrl) {
  return html.replace(
    /<link\s+rel=["']alternate["']\s+hreflang=["'](fr|en|de|es|x-default)["']\s+href=["'][^"']*["']/gi,
    (match, code) =>
      `<link rel="alternate" hreflang="${code}" href="${code === 'x-default' ? canonicalUrl : `${canonicalUrl}?lang=${code}`}"`
  );
}

function applyNoindex(html) {
  if (/<meta\s+name=["']robots["']/i.test(html)) {
    return html.replace(
      /<meta\s+name=["']robots["']\s+content=["'][^"']*["']/i,
      '<meta name="robots" content="noindex, nofollow"'
    );
  }
  return html.replace('</head>', '    <meta name="robots" content="noindex, nofollow" />\n  </head>');
}

// Define static routes to generate directories with their own index.html
const routes = [
  // Core application views
  { path: 'shop', title: 'Catalogue & Tous les Produits | eshopstore.shop', desc: 'Découvrez notre catalogue complet de gadgets astucieux et pratiques expédiés sous 24h.' },
  { path: 'catalogue', title: 'Catalogue des Produits | eshopstore.shop', desc: 'Parcourez nos nouveautés et meilleures ventes avec livraison rapide UE.' },
  { path: 'products', title: 'Tous les Produits | eshopstore.shop', desc: 'Explorez la boutique officielle eshopstore.shop.' },
  { path: 'account', title: 'Mon Compte Client | eshopstore.shop', desc: 'Accédez à vos commandes, vos informations de livraison et vos points fidélité.' },
  { path: 'mon-compte', title: 'Espace Client | eshopstore.shop', desc: 'Gérez votre compte client et le suivi de vos colis.' },
  { path: 'admin', title: 'Administration | eshopstore.shop', desc: 'Tableau de bord administrateur sécurisé.' },

  // Checkout, Payment & Cart Pages
  { path: 'checkout', title: 'Paiement Sécurisé | eshopstore.shop', desc: 'Finalisez votre commande en toute sécurité avec garantie européenne 2 ans et livraison express.' },
  { path: 'payment', title: 'Paiement Sécurisé avec Stripe | eshopstore.shop', desc: 'Paiement sécurisé par carte bancaire, Apple Pay ou Google Pay avec protocole 3D Secure v2.' },
  { path: 'paiement', title: 'Paiement Sécurisé | eshopstore.shop', desc: 'Règlement en ligne 100% sécurisé et chiffré SSL.' },
  { path: 'order-success', title: 'Commande Confirmée | eshopstore.shop', desc: 'Merci pour votre commande sur eshopstore.shop.' },
  { path: 'cart', title: 'Mon Panier d\'Achat | eshopstore.shop', desc: 'Consultez votre panier et profitez de la livraison offerte dès 40€.' },
  { path: 'panier', title: 'Mon Panier | eshopstore.shop', desc: 'Vos articles sélectionnés avec livraison rapide UE.' },

  // Order Tracking Pages
  { path: 'order-tracking', title: 'Suivi de Commande en Direct | eshopstore.shop', desc: 'Suivez l\'acheminement de votre colis en temps réel.' },
  { path: 'tracking', title: 'Suivi de Colis | eshopstore.shop', desc: 'Suivez votre commande en direct.' },
  { path: 'suivi', title: 'Suivi Colis | eshopstore.shop', desc: 'Suivi express de votre commande.' },

  // Legal, Terms, Support & About Pages
  { path: 'about', title: 'À Propos de Nous | eshopstore.shop', desc: 'Découvrez notre histoire et nos engagements pour des gadgets pratiques et durables.' },
  { path: 'a-propos', title: 'Notre Histoire | eshopstore.shop', desc: 'Boutique européenne officielle eshopstore.shop.' },
  { path: 'cgv', title: 'Conditions Générales de Vente (CGV) | eshopstore.shop', desc: 'Conditions générales de vente et garanties légales européennes.' },
  { path: 'mentions-legales', title: 'Mentions Légales | eshopstore.shop', desc: 'Mentions légales, éditeur et hébergement de la boutique officielle.' },
  { path: 'confidentialite', title: 'Politique de Confidentialité | eshopstore.shop', desc: 'Protection des données personnelles et conformité RGPD.' },
  { path: 'retours', title: 'Retours & Rétractation | eshopstore.shop', desc: 'Droit de rétractation de 14 jours et procédure de retour simplifié.' },
  { path: 'shipping', title: 'Shipping & Delivery Policy | eshopstore.shop', desc: 'Tracked EU delivery in 5 to 9 business days. Free standard shipping on orders over €40.' },
  { path: 'wishlist', title: 'Your Wishlist | eshopstore.shop', desc: 'View your saved practical gadgets on eshopstore.shop.' },
  { path: 'faq', title: 'Frequently Asked Questions (FAQ) | eshopstore.shop', desc: 'Answers about EU delivery times, returns, payments, and product care.' },

  // 404 Dedicated Route
  { path: '404', title: 'Page Introuvable (404) | eshopstore.shop', desc: 'La page que vous recherchez n\'existe pas ou a été déplacée. Retrouvez tous nos gadgets pratiques sur notre catalogue officiel.' },

  // Backwards compatibility aliases
  { path: 'tech', title: 'Électronique & High-Tech | eshopstore.shop', desc: 'Gadgets high-tech et accessoires électroniques innovants.' },
  { path: 'technologie', title: 'Technologie & Accessoires | eshopstore.shop', desc: 'Sélection d\'accessoires technologiques fiables et durables.' },
  { path: 'maison', title: 'Maison & Cuisine | eshopstore.shop', desc: 'Objets ingénieux pour vous simplifier la vie à la maison.' },
  { path: 'cuisine', title: 'Cuisine & Art de la table | eshopstore.shop', desc: 'Ustensiles pratiques et gadgets culinaires innovants.' },
  { path: 'beaute', title: 'Beauté & Soins Personnels | eshopstore.shop', desc: 'Accessoires de bien-être et soins personnels.' },
  { path: 'voyage-auto', title: 'Voyage & Auto | eshopstore.shop', desc: 'Équipements astucieux pour la voiture et les voyages.' },
  { path: 'voyage', title: 'Voyage & Déplacements | eshopstore.shop', desc: 'Accessoires de voyage pratiques et compacts.' },
  { path: 'auto', title: 'Auto & Véhicules | eshopstore.shop', desc: 'Accessoires et gadgets pour automobilistes.' },
  { path: 'mode', title: 'Mode & Accessoires | eshopstore.shop', desc: 'Accessoires de mode élégants pour le quotidien.' },
  { path: 'sport', title: 'Sport & Plein Air | eshopstore.shop', desc: 'Équipements pour le sport et vos sorties outdoor.' },
  { path: 'securite', title: 'Sécurité & Maison | eshopstore.shop', desc: 'Objets connectés et solutions de sécurité au quotidien.' },
  { path: 'accessoires', title: 'Accessoires du Quotidien | eshopstore.shop', desc: 'Les indispensables pratiques pour simplifier votre journée.' }
];

// Add all 7 Main Categories
for (const cat of MAIN_CATEGORIES) {
  const catSlug = cat.slug || cat.id;
  const catName = cat.name?.fr || cat.name?.en || cat.name || catSlug;
  routes.push({
    path: catSlug,
    title: `${catName} | Gadgets & Accessoires | eshopstore.shop`,
    desc: `Découvrez notre collection « ${catName} » avec garantie européenne 2 ans et livraison express.`
  });
}

console.log(`📁 Generating static page directories for ${routes.length} routes...`);

let generatedCount = 0;

for (const route of routes) {
  const routeDir = path.join(distDir, route.path);
  fs.mkdirSync(routeDir, { recursive: true });

  const targetHtml = path.join(routeDir, 'index.html');
  const canonicalUrl = `https://eshopstore.shop/${route.path}`;

  // Tailor title, description, and canonical URL
  let html = template
    .replace(/<title>.*?<\/title>/i, `<title>${route.title}</title>`)
    .replace(/<meta\s+name=["']description["']\s+content=["'][^"']*["']/i, `<meta name="description" content="${route.desc}"`)
    .replace(/<link\s+rel=["']canonical["']\s+href=["'][^"']*["']/i, `<link rel="canonical" href="${canonicalUrl}"`)
    .replace(/<meta\s+property=["']og:title["']\s+content=["'][^"']*["']/i, `<meta property="og:title" content="${route.title}"`)
    .replace(/<meta\s+property=["']og:description["']\s+content=["'][^"']*["']/i, `<meta property="og:description" content="${route.desc}"`)
    .replace(/<meta\s+property=["']og:url["']\s+content=["'][^"']*["']/i, `<meta property="og:url" content="${canonicalUrl}"`);

  html = applyHreflang(html, canonicalUrl);
  if (NOINDEX_ROUTES.has(route.path)) html = applyNoindex(html);

  fs.writeFileSync(targetHtml, html, 'utf-8');
  generatedCount++;

  // Also write top-level dist/404.html for server fallback
  if (route.path === '404') {
    fs.writeFileSync(path.join(distDir, '404.html'), html, 'utf-8');
  }
}

// Generate static pre-rendered routes for all active products
console.log(`📁 Generating static pre-rendered product routes for ${PRODUCTS.length} products...`);
const productsBaseDir = path.join(distDir, 'products');
fs.mkdirSync(productsBaseDir, { recursive: true });

let productCount = 0;
for (const prod of PRODUCTS) {
  if (prod.status === 'archived') continue;
  const prodSlug = prod.slug || prod.id;
  const prodDir = path.join(productsBaseDir, prodSlug);
  fs.mkdirSync(prodDir, { recursive: true });

  const targetHtml = path.join(prodDir, 'index.html');
  const canonicalUrl = `https://eshopstore.shop/products/${prodSlug}`;
  const priceFormatted = Number(prod.price || 0).toFixed(2);
  const title = `${prod.name} • ${priceFormatted} € | eshopstore.shop`;
  const desc = (prod.shortDescription || prod.name || '').replace(/"/g, '&quot;');
  const rawImg = prod.image || '/og-image.png';
  const imgUrl = rawImg.startsWith('http') ? rawImg : `https://eshopstore.shop${rawImg}`;

  let html = template
    .replace(/<title>.*?<\/title>/i, `<title>${title}</title>`)
    .replace(/<meta\s+name=["']description["']\s+content=["'][^"']*["']/i, `<meta name="description" content="${desc}"`)
    .replace(/<link\s+rel=["']canonical["']\s+href=["'][^"']*["']/i, `<link rel="canonical" href="${canonicalUrl}"`)
    .replace(/<meta\s+property=["']og:title["']\s+content=["'][^"']*["']/i, `<meta property="og:title" content="${title}"`)
    .replace(/<meta\s+property=["']og:description["']\s+content=["'][^"']*["']/i, `<meta property="og:description" content="${desc}"`)
    .replace(/<meta\s+property=["']og:url["']\s+content=["'][^"']*["']/i, `<meta property="og:url" content="${canonicalUrl}"`)
    .replace(/<meta\s+property=["']og:image["']\s+content=["'][^"']*["']/i, `<meta property="og:image" content="${imgUrl}"`)
    .replace(/<meta\s+name=["']twitter:title["']\s+content=["'][^"']*["']/i, `<meta name="twitter:title" content="${title}"`)
    .replace(/<meta\s+name=["']twitter:description["']\s+content=["'][^"']*["']/i, `<meta name="twitter:description" content="${desc}"`)
    .replace(/<meta\s+name=["']twitter:image["']\s+content=["'][^"']*["']/i, `<meta name="twitter:image" content="${imgUrl}"`);

  html = applyHreflang(html, canonicalUrl);

  fs.writeFileSync(targetHtml, html, 'utf-8');
  productCount++;
}

console.log(`✅ Successfully generated ${generatedCount} route directories and ${productCount} product pages in dist/.`);


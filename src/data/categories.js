export const MAIN_CATEGORIES = [
  {
    id: 'pet-care',
    slug: 'pet-care',
    aliases: ['animaux', 'pets', 'tierpflege', 'mascotas'],
    name: {
      en: 'Pet Care',
      fr: 'Soins Animaux',
      de: 'Tierpflege',
      es: 'Mascotas'
    },
    description: {
      en: 'Hair removers, grooming tools, portable water bottles, travel bowls and car safety gear for pets.',
      fr: 'Brosses anti-poils, outils de toilettage, gourdes, gamelles de voyage et sécurité auto pour animaux.',
      de: 'Tierhaarentferner, Pflegewerkzeuge, Reisenäpfe, Trinkflaschen und Autosicherheit für Haustiere.',
      es: 'Cepillos quitapelos, aseo, botellas portátiles, comederos de viaje y seguridad para mascotas en coche.'
    },
    image: '/products/brosse-anti-poils.jpg',
    subcategories: [
      {
        id: 'grooming',
        name: { en: 'Grooming & Hair Removal', fr: 'Toilettage & Anti-poils', de: 'Pflege & Haarentfernung', es: 'Aseo y Quitapelos' }
      },
      {
        id: 'feeding-hydration',
        name: { en: 'Bowls & Hydration', fr: 'Gamelles & Hydratation', de: 'Näpfe & Trinkflaschen', es: 'Comederos e Hidratación' }
      },
      {
        id: 'travel-safety',
        name: { en: 'Car & Walk Safety', fr: 'Sécurité Auto & Balade', de: 'Auto & Spaziergang', es: 'Seguridad Coche y Paseo' }
      },
      {
        id: 'toys-enrichment',
        name: { en: 'Interactive Toys', fr: 'Jouets Interactifs', de: 'Interaktives Spielzeug', es: 'Juguetes Interactivos' }
      }
    ]
  },
  {
    id: 'car-travel',
    slug: 'car-travel',
    aliases: ['travel-automotive', 'voyage-auto', 'voyage', 'auto', 'coche-viaje'],
    name: {
      en: 'Car & Travel',
      fr: 'Auto & Voyage',
      de: 'Auto & Reise',
      es: 'Coche y Viajes'
    },
    description: {
      en: 'Backseat & trunk organizers, travel pillows, car vacuums, mounts and compact travel accessories.',
      fr: 'Organiseurs de coffre et siège, oreillers de voyage, aspirateurs auto, supports et équipements nomades.',
      de: 'Sitz- & Kofferraumorganizer, Reisekissen, Autostaubsauger, Halterungen und kompaktes Reisezubehör.',
      es: 'Organizadores de maletero y asiento, almohadas de viaje, aspiradores y accesorios compactos de ruta.'
    },
    image: '/products/organisateur-dossier-siege-auto-hero.jpg',
    subcategories: [
      {
        id: 'car-organizers',
        name: { en: 'Seat & Trunk Organizers', fr: 'Organiseurs Auto', de: 'Sitz- & Kofferraumordnung', es: 'Organizadores de Coche' }
      },
      {
        id: 'car-care',
        name: { en: 'Car Cleaning & Tech', fr: 'Nettoyage & Tech Auto', de: 'Autoreinigung & Technik', es: 'Limpieza y Tech Auto' }
      },
      {
        id: 'travel-comfort',
        name: { en: 'Travel Comfort', fr: 'Confort en Voyage', de: 'Reisekomfort', es: 'Confort en Viaje' }
      },
      {
        id: 'luggage-gear',
        name: { en: 'Bags & Travel Gear', fr: 'Bagagerie & Accessoires', de: 'Taschen & Reiseausrüstung', es: 'Equipaje y Mochilas' }
      }
    ]
  },
  {
    id: 'home-kitchen',
    slug: 'home-kitchen',
    aliases: ['maison', 'cuisine', 'maison-cuisine', 'hogar-cocina'],
    name: {
      en: 'Home & Kitchen',
      fr: 'Maison & Cuisine',
      de: 'Haushalt & Küche',
      es: 'Hogar y Cocina'
    },
    description: {
      en: 'Air fryer accessories, bag sealers, electric cleaning brushes and everyday kitchen & home tools.',
      fr: 'Accessoires Air Fryer, soude-sachets, brosses nettoyantes électriques et ustensiles du quotidien.',
      de: 'Heißluftfritteusen-Zubehör, Beutelversiegeler, elektrische Reinigungsbürsten und praktische Küchenhelfer.',
      es: 'Accesorios para freidora de aire, selladores, cepillos eléctricos de limpieza y útiles del hogar.'
    },
    image: '/products/accessoires-airfryer.jpg',
    subcategories: [
      {
        id: 'air-fryer-cooking',
        name: { en: 'Air Fryer & Prep', fr: 'Air Fryer & Préparation', de: 'Airfryer & Zubereitung', es: 'Freidora de Aire y Cocina' }
      },
      {
        id: 'kitchen-gadgets',
        name: { en: 'Portable Kitchen Tools', fr: 'Appareils & Cuisine Nomade', de: 'Mobile Küchengeräte', es: 'Utensilios Prácticos' }
      },
      {
        id: 'cleaning-tools',
        name: { en: 'Cleaning Tools', fr: 'Outils de Nettoyage', de: 'Reinigungswerkzeuge', es: 'Herramientas de Limpieza' }
      },
      {
        id: 'home-lighting',
        name: { en: 'Home Lighting & Utility', fr: 'Éclairage & Maison', de: 'Beleuchtung & Haushalt', es: 'Iluminación y Hogar' }
      }
    ]
  },
  {
    id: 'beauty-personal-care',
    slug: 'beauty-personal-care',
    aliases: ['beaute', 'beaute-lifestyle', 'belleza'],
    name: {
      en: 'Beauty & Personal Care',
      fr: 'Beauté & Soins',
      de: 'Schönheit & Pflege',
      es: 'Belleza y Cuidado'
    },
    description: {
      en: 'Facial ice rollers, gua sha tools, LED mirrors, scalp massagers and personal skincare gadgets.',
      fr: 'Rouleaux glace visage, gua sha, miroirs LED, brosses massantes et soins personnels au quotidien.',
      de: 'Gesichtsroller, Gua-Sha-Steine, LED-Spiegel, Kopfhautmassagegeräte und Hautpflege-Tools.',
      es: 'Rodillos faciales fríos, piedras gua sha, espejos LED y herramientas de cuidado personal.'
    },
    image: '/products/rouleau-glace-visage.jpg',
    subcategories: [
      {
        id: 'skincare-tools',
        name: { en: 'Facial & Skincare Tools', fr: 'Soins du Visage', de: 'Gesichtspflege-Tools', es: 'Cuidado Facial' }
      },
      {
        id: 'hair-care',
        name: { en: 'Scalp & Hair Care', fr: 'Cuir Chevelu & Coiffure', de: 'Haar- & Kopfhautpflege', es: 'Cuidado Capilar' }
      },
      {
        id: 'mirrors-grooming',
        name: { en: 'Mirrors & Garment Care', fr: 'Miroirs & Soins Textiles', de: 'Spiegel & Textilpflege', es: 'Espejos y Accesorios' }
      }
    ]
  },
  {
    id: 'sports-fitness',
    slug: 'sports-fitness',
    aliases: ['sports-outdoor', 'sport', 'fitness', 'deporte'],
    name: {
      en: 'Sports & Fitness',
      fr: 'Sport & Fitness',
      de: 'Sport & Fitness',
      es: 'Deporte y Fitness'
    },
    description: {
      en: 'Resistance bands, yoga mats, foam rollers, jump ropes, running belts and hydration gear.',
      fr: 'Bandes de résistance, tapis de yoga, rouleaux de massage, cordes à sauter et hydratation sport.',
      de: 'Widerstandsbänder, Yogamatten, Faszienrollen, Springseile, Laufgürtel und Trinkflaschen.',
      es: 'Bandas elásticas, esterillas de yoga, rodillos musculares, comba y accesorios de hidratación.'
    },
    image: '/products/bandes-resistance.jpg',
    subcategories: [
      {
        id: 'strength-training',
        name: { en: 'Resistance & Cardio', fr: 'Résistance & Cardio', de: 'Training & Ausdauer', es: 'Fuerza y Cardio' }
      },
      {
        id: 'recovery-mobility',
        name: { en: 'Yoga & Muscle Recovery', fr: 'Yoga & Récupération', de: 'Yoga & Regeneration', es: 'Yoga y Recuperación' }
      },
      {
        id: 'hydration-gear',
        name: { en: 'Shakers & Outdoor Gear', fr: 'Hydratation & Équipement', de: 'Trinkflaschen & Sportzubehör', es: 'Hidratación y Deporte' }
      }
    ]
  },
  {
    id: 'smart-accessories',
    slug: 'smart-accessories',
    aliases: ['electronics-accessories', 'computers-gaming', 'tech', 'technologie', 'gaming', 'tecnologia'],
    name: {
      en: 'Smart Accessories',
      fr: 'Accessoires Intelligents',
      de: 'Smartes Zubehör',
      es: 'Accesorios Inteligentes'
    },
    description: {
      en: 'Magnetic power banks, GaN fast chargers, USB-C hubs, wireless pads, trackers and desk tech.',
      fr: 'Batteries magnétiques, chargeurs rapides GaN, hubs USB-C, chargeurs sans fil et tech de bureau.',
      de: 'Magnetische Powerbanks, GaN-Schnellladegeräte, USB-C-Hubs, kabellose Ladepads und Schreibtisch-Tech.',
      es: 'Baterías magnéticas, cargadores rápidos GaN, hubs USB-C, carga inalámbrica y oficina.'
    },
    image: '/products/batterie-externe-compacte-10000-hero-v2.jpg',
    subcategories: [
      {
        id: 'power-charging',
        name: { en: 'Power Banks & Fast Charging', fr: 'Batteries & Charge Rapide', de: 'Powerbanks & Ladegeräte', es: 'Baterías y Carga Rápida' }
      },
      {
        id: 'desk-tech',
        name: { en: 'Desk Stands, Hubs & Audio', fr: 'Bureau, Hubs & Audio', de: 'Ständer, Hubs & Audio', es: 'Escritorio, Hubs y Audio' }
      },
      {
        id: 'smart-gadgets',
        name: { en: 'Trackers & Smart Home', fr: 'Traceurs & Maison Connectée', de: 'Tracker & Smart Home', es: 'Localizadores y Hogar Smart' }
      }
    ]
  },
  {
    id: 'organizers-storage',
    slug: 'organizers-storage',
    aliases: ['storage', 'rangement', 'fashion-accessories', 'accessoires', 'organizacion'],
    name: {
      en: 'Organizers & Storage',
      fr: 'Rangement & Organisation',
      de: 'Ordnung & Aufbewahrung',
      es: 'Organización y Almacenaje'
    },
    description: {
      en: 'Extendable drawer dividers, rotating organizers, airtight kitchen containers and compression cubes.',
      fr: 'Séparateurs de tiroirs, organiseurs rotatifs, boîtes hermétiques et cubes de compression.',
      de: 'Ausziehbare Schubladenteiler, Drehorganizer, luftdichte Behälter und Kompressionswürfel.',
      es: 'Separadores de cajones, organizadores giratorios, botes herméticos y cubos de equipaje.'
    },
    image: '/products/separateurs-tiroirs-modulables.jpg',
    subcategories: [
      {
        id: 'drawer-kitchen-storage',
        name: { en: 'Drawer & Pantry Storage', fr: 'Tiroirs & Cuisine', de: 'Schubladen & Vorrat', es: 'Cajones y Despensa' }
      },
      {
        id: 'vanity-desk-organizers',
        name: { en: 'Vanity & Desk Organizers', fr: 'Beauté & Bureau', de: 'Kosmetik & Schreibtisch', es: 'Tocador y Escritorio' }
      },
      {
        id: 'travel-packing-storage',
        name: { en: 'Packing Cubes & Pouches', fr: 'Cubes & Trousses de Voyage', de: 'Kofferwürfel & Taschen', es: 'Cubos y Bolsas de Viaje' }
      }
    ]
  }
];

export function getCategoryById(idOrSlug) {
  if (!idOrSlug || idOrSlug === 'all') return null;
  const clean = idOrSlug.toLowerCase().replace(/^\/+|\/+$/g, '');
  return (
    MAIN_CATEGORIES.find(
      (cat) =>
        cat.id.toLowerCase() === clean ||
        cat.slug.toLowerCase() === clean ||
        (cat.aliases && cat.aliases.includes(clean))
    ) || null
  );
}

export function getCategoryName(cat, lang = 'en') {
  if (!cat) return '';
  if (typeof cat.name === 'string') return cat.name;
  return cat.name[lang] || cat.name.en || cat.name.fr || cat.name.de || cat.name.es || '';
}

export function getSubcategoryName(sub, lang = 'en') {
  if (!sub) return '';
  if (typeof sub.name === 'string') return sub.name;
  return sub.name[lang] || sub.name.en || sub.name.fr || sub.name.de || sub.name.es || '';
}

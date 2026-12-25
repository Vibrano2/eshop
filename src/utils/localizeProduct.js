/**
 * Product Localization Helpers
 * Resolves localized product fields cleanly per active UI locale (fr, en, de, es)
 * while maintaining full compatibility with backend canonical fields.
 * French is the first fallback (French-first storefront).
 */

export function getLocalizedField(fieldObj, fallback, lang = 'fr') {
  if (fieldObj && typeof fieldObj === 'object' && !Array.isArray(fieldObj)) {
    return fieldObj[lang] || fieldObj.fr || fieldObj.en || fieldObj.de || fieldObj.es || fallback || '';
  }
  return fallback || '';
}

export function getProductName(product, lang = 'fr') {
  if (!product) return '';
  return getLocalizedField(product.nameI18n, product.name, lang);
}

export function getProductShortDescription(product, lang = 'fr') {
  if (!product) return '';
  return getLocalizedField(product.shortDescriptionI18n, product.shortDescription || product.short_description, lang);
}

export function getProductBenefits(product, lang = 'fr') {
  if (!product) return [];
  let list = [];
  if (product.benefitsI18n && typeof product.benefitsI18n === 'object') {
    const localized = product.benefitsI18n[lang] || product.benefitsI18n.fr || product.benefitsI18n.en || product.benefitsI18n.de || product.benefitsI18n.es;
    if (Array.isArray(localized) && localized.length > 0) list = localized;
  }
  if (list.length === 0) {
    list = Array.isArray(product.benefits) ? product.benefits : [];
  }
  // The catalogue data repeats the short description as the first benefit.
  // Drop that duplicate so it is not shown twice on the product page.
  const shortDescriptions = new Set(
    [
      getProductShortDescription(product, lang),
      product.shortDescription,
      product.short_description,
      ...(product.shortDescriptionI18n ? Object.values(product.shortDescriptionI18n) : [])
    ]
      .filter(Boolean)
      .map((text) => String(text).trim().toLowerCase())
  );
  const seen = new Set();
  return list.filter((benefit) => {
    const normalized = String(benefit).trim().toLowerCase();
    if (!normalized || shortDescriptions.has(normalized) || seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

export function getProductSpecs(product, lang = 'fr') {
  if (!product) return null;
  if (product.specsI18n && typeof product.specsI18n === 'object') {
    const s = product.specsI18n[lang] || product.specsI18n.fr || product.specsI18n.en || product.specsI18n.de || product.specsI18n.es;
    if (s && typeof s === 'object') return s;
  }
  return product.specs || null;
}

export function getProductFaq(product, lang = 'fr') {
  if (!product) return [];
  if (product.faqI18n && typeof product.faqI18n === 'object') {
    const f = product.faqI18n[lang] || product.faqI18n.fr || product.faqI18n.en || product.faqI18n.de || product.faqI18n.es;
    if (Array.isArray(f) && f.length > 0) return f;
  }
  return Array.isArray(product.faq) ? product.faq : [];
}

/**
 * Specification localisation.
 * The catalogue specsI18n blocks translate only a few keys per product; most
 * keys and values stay in French in the en/de/es blocks. The maps below cover
 * the known French spec keys and the recurring French spec values. Unknown
 * values pass through unchanged rather than being guessed.
 */

// French spec key -> { en, de, es }. French keeps the original key.
const SPEC_KEY_I18N = {
  'Type': { en: 'Type', de: 'Produkttyp', es: 'Tipo' },
  'Category': { en: 'Category', de: 'Kategorie', es: 'Categoría' },
  'Catégorie': { en: 'Category', de: 'Kategorie', es: 'Categoría' },
  'Categoría': { en: 'Category', de: 'Kategorie', es: 'Categoría' },
  'Kategorie': { en: 'Category', de: 'Kategorie', es: 'Categoría' },
  'Produkttyp': { en: 'Type', de: 'Produkttyp', es: 'Tipo' },
  'Connectique': { en: 'Connectivity', de: 'Anschluss', es: 'Conectividad' },
  'Connectivity': { en: 'Connectivity', de: 'Anschluss', es: 'Conectividad' },
  'Connectivité': { en: 'Connectivity', de: 'Anschluss', es: 'Conectividad' },
  'Conectividad': { en: 'Connectivity', de: 'Anschluss', es: 'Conectividad' },
  'Anschluss': { en: 'Connectivity', de: 'Anschluss', es: 'Conectividad' },
  'Connexion': { en: 'Connection', de: 'Verbindung', es: 'Conexión' },
  'Alimentation': { en: 'Power supply', de: 'Stromversorgung', es: 'Alimentación' },
  'Alimentación': { en: 'Power supply', de: 'Stromversorgung', es: 'Alimentación' },
  'Stromversorgung': { en: 'Power supply', de: 'Stromversorgung', es: 'Alimentación' },
  'Power / Charging': { en: 'Power / Charging', de: 'Stromversorgung / Laden', es: 'Alimentación / Carga' },
  'Indicateur': { en: 'Indicator', de: 'Anzeige', es: 'Indicador' },
  'Indicator': { en: 'Indicator', de: 'Anzeige', es: 'Indicador' },
  'Anzeige': { en: 'Indicator', de: 'Anzeige', es: 'Indicador' },
  'Indicador': { en: 'Indicator', de: 'Anzeige', es: 'Indicador' },
  'Livraison UE': { en: 'EU delivery', de: 'EU-Versand', es: 'Envío UE' },
  'EU Delivery': { en: 'EU delivery', de: 'EU-Versand', es: 'Envío UE' },
  'EU-Versand': { en: 'EU delivery', de: 'EU-Versand', es: 'Envío UE' },
  'Envío UE': { en: 'EU delivery', de: 'EU-Versand', es: 'Envío UE' },
  'Technologie': { en: 'Technology', de: 'Technologie', es: 'Tecnología' },
  'Résolution': { en: 'Resolution', de: 'Auflösung', es: 'Resolución' },
  'Autonomie': { en: 'Battery life', de: 'Akkulaufzeit', es: 'Autonomía' },
  'Battery Life': { en: 'Battery life', de: 'Akkulaufzeit', es: 'Autonomía' },
  'Akkulaufzeit': { en: 'Battery life', de: 'Akkulaufzeit', es: 'Autonomía' },
  'Autonomía': { en: 'Battery life', de: 'Akkulaufzeit', es: 'Autonomía' },
  'Batterie': { en: 'Battery', de: 'Akku', es: 'Batería' },
  'Moteur': { en: 'Motor', de: 'Motor', es: 'Motor' },
  'Fixation': { en: 'Mount', de: 'Befestigung', es: 'Fijación' },
  'Aimants': { en: 'Magnets', de: 'Magnete', es: 'Imanes' },
  'Compatibilité': { en: 'Compatibility', de: 'Kompatibilität', es: 'Compatibilidad' },
  'Compatibility': { en: 'Compatibility', de: 'Kompatibilität', es: 'Compatibilidad' },
  'Kompatibilität': { en: 'Compatibility', de: 'Kompatibilität', es: 'Compatibilidad' },
  'Compatibilidad': { en: 'Compatibility', de: 'Kompatibilität', es: 'Compatibilidad' },
  'Ordinateur': { en: 'Computer', de: 'Computer', es: 'Ordenador' },
  'Puissance': { en: 'Power', de: 'Leistung', es: 'Potencia' },
  'Puissance max': { en: 'Max power', de: 'Max. Leistung', es: 'Potencia máxima' },
  'Puissance totale': { en: 'Total power', de: 'Gesamtleistung', es: 'Potencia total' },
  "Puissance d'aspiration": { en: 'Suction power', de: 'Saugleistung', es: 'Potencia de aspiración' },
  'Ports': { en: 'Ports', de: 'Anschlüsse', es: 'Puertos' },
  'Port sortie': { en: 'Output port', de: 'Ausgang', es: 'Puerto de salida' },
  'Sorties': { en: 'Outputs', de: 'Ausgänge', es: 'Salidas' },
  'Sortie': { en: 'Output', de: 'Ausgang', es: 'Salida' },
  'Entrée': { en: 'Input', de: 'Eingang', es: 'Entrada' },
  'Connecteur': { en: 'Connector', de: 'Anschluss', es: 'Conector' },
  'Protections': { en: 'Protection', de: 'Schutz', es: 'Protecciones' },
  'Protection': { en: 'Protection', de: 'Schutz', es: 'Protección' },
  'Sécurité': { en: 'Safety', de: 'Sicherheit', es: 'Seguridad' },
  'Matériaux': { en: 'Materials', de: 'Materialien', es: 'Materiales' },
  'Matière': { en: 'Material', de: 'Material', es: 'Material' },
  'Material': { en: 'Material', de: 'Material', es: 'Material' },
  'Tissu': { en: 'Fabric', de: 'Stoff', es: 'Tejido' },
  'Contenance': { en: 'Capacity', de: 'Fassungsvermögen', es: 'Capacidad' },
  'Capacity': { en: 'Capacity', de: 'Kapazität', es: 'Capacidad' },
  'Kapazität': { en: 'Capacity', de: 'Kapazität', es: 'Capacidad' },
  'Capacidad': { en: 'Capacity', de: 'Kapazität', es: 'Capacidad' },
  'Volume': { en: 'Volume', de: 'Volumen', es: 'Volumen' },
  'Volumes': { en: 'Volumes', de: 'Volumen', es: 'Volúmenes' },
  'Contenu': { en: 'Contents', de: 'Inhalt', es: 'Contenido' },
  'Lames': { en: 'Blades', de: 'Klingen', es: 'Cuchillas' },
  'Câbles': { en: 'Cables', de: 'Kabel', es: 'Cables' },
  'Vitesse': { en: 'Speed', de: 'Geschwindigkeit', es: 'Velocidad' },
  'Vitesses': { en: 'Speeds', de: 'Stufen', es: 'Velocidades' },
  'Étanchéité': { en: 'Water resistance', de: 'Wasserdichtigkeit', es: 'Resistencia al agua' },
  'Étanche': { en: 'Waterproof', de: 'Wasserdicht', es: 'Impermeable' },
  'Longueur': { en: 'Length', de: 'Länge', es: 'Longitud' },
  'Longueur replié': { en: 'Folded length', de: 'Länge gefaltet', es: 'Longitud plegado' },
  'Longueur extensible': { en: 'Extendable length', de: 'Ausziehbare Länge', es: 'Longitud extensible' },
  'Largeur': { en: 'Width', de: 'Breite', es: 'Ancho' },
  'Hauteur': { en: 'Height', de: 'Höhe', es: 'Altura' },
  'Diamètre': { en: 'Diameter', de: 'Durchmesser', es: 'Diámetro' },
  'Diamètre ouvert': { en: 'Open diameter', de: 'Durchmesser offen', es: 'Diámetro abierto' },
  'Épaisseur': { en: 'Thickness', de: 'Dicke', es: 'Grosor' },
  'Dimensions': { en: 'Dimensions', de: 'Maße', es: 'Dimensiones' },
  'Maße': { en: 'Dimensions', de: 'Maße', es: 'Dimensiones' },
  'Dimensiones': { en: 'Dimensions', de: 'Maße', es: 'Dimensiones' },
  'Dimensions dépliée': { en: 'Unfolded dimensions', de: 'Maße aufgeklappt', es: 'Dimensiones desplegado' },
  'Dimensions ouvert': { en: 'Open dimensions', de: 'Maße offen', es: 'Dimensiones abierto' },
  'Dimensions plié': { en: 'Folded dimensions', de: 'Maße gefaltet', es: 'Dimensiones plegado' },
  'Pliée': { en: 'Folded', de: 'Gefaltet', es: 'Plegado' },
  'Dépliée': { en: 'Unfolded', de: 'Aufgeklappt', es: 'Desplegado' },
  'Pliable': { en: 'Foldable', de: 'Faltbar', es: 'Plegable' },
  'Teinte': { en: 'Shade', de: 'Farbton', es: 'Tono' },
  'Tête': { en: 'Head', de: 'Kopf', es: 'Cabezal' },
  'Manche': { en: 'Handle', de: 'Griff', es: 'Mango' },
  'Entretien': { en: 'Care', de: 'Pflege', es: 'Cuidado' },
  'Rembourrage': { en: 'Padding', de: 'Polsterung', es: 'Relleno' },
  'Réservoir': { en: 'Tank', de: 'Tank', es: 'Depósito' },
  'Filtre': { en: 'Filter', de: 'Filter', es: 'Filtro' },
  'Fermetures': { en: 'Closures', de: 'Verschlüsse', es: 'Cierres' },
  'Fermeture': { en: 'Closure', de: 'Verschluss', es: 'Cierre' },
  'Unités': { en: 'Units', de: 'Einheiten', es: 'Unidades' },
  "Poids de l'appareil": { en: 'Device weight', de: 'Gerätegewicht', es: 'Peso del aparato' },
  'Weight': { en: 'Weight', de: 'Gewicht', es: 'Peso' },
  'Gewicht': { en: 'Weight', de: 'Gewicht', es: 'Peso' },
  'Peso': { en: 'Weight', de: 'Gewicht', es: 'Peso' },
  'Niveau sonore': { en: 'Noise level', de: 'Geräuschpegel', es: 'Nivel sonoro' },
  'Bruit': { en: 'Noise', de: 'Geräusch', es: 'Ruido' },
  'Tour de taille': { en: 'Waist size', de: 'Taillenumfang', es: 'Contorno de cintura' },
  'Lot': { en: 'Set', de: 'Set', es: 'Lote' },
  'Portée': { en: 'Range', de: 'Reichweite', es: 'Alcance' },
  'DPI': { en: 'DPI', de: 'DPI', es: 'DPI' },
  'Modes': { en: 'Modes', de: 'Modi', es: 'Modos' },
  'Champ de vision': { en: 'Field of view', de: 'Sichtfeld', es: 'Campo de visión' },
  'Taille': { en: 'Size', de: 'Größe', es: 'Tamaño' },
  'Tailles': { en: 'Sizes', de: 'Größen', es: 'Tamaños' },
  'Éclairage': { en: 'Lighting', de: 'Beleuchtung', es: 'Iluminación' },
  'Luminosité': { en: 'Brightness', de: 'Helligkeit', es: 'Brillo' },
  'Étui': { en: 'Case', de: 'Etui', es: 'Estuche' },
  'Color': { en: 'Colour', de: 'Farbe', es: 'Color' },
  'Couleur': { en: 'Colour', de: 'Farbe', es: 'Color' },
  'Farbe': { en: 'Colour', de: 'Farbe', es: 'Color' },
  'Rebord': { en: 'Edge', de: 'Rand', es: 'Borde' },
  'Lime': { en: 'File', de: 'Feile', es: 'Lima' },
  'Inclus': { en: 'Included', de: 'Inklusive', es: 'Incluido' },
  'Finition': { en: 'Finish', de: 'Oberfläche', es: 'Acabado' },
  'Densité': { en: 'Density', de: 'Dichte', es: 'Densidad' },
  'Quantité': { en: 'Quantity', de: 'Menge', es: 'Cantidad' },
  'Poignées': { en: 'Handles', de: 'Griffe', es: 'Asas' },
  'Bille': { en: 'Ball', de: 'Kugel', es: 'Bola' },
  'Attache': { en: 'Fastening', de: 'Befestigung', es: 'Sujeción' },
  'Occultation': { en: 'Blackout', de: 'Verdunkelung', es: 'Oscurecimiento' },
  'Culot': { en: 'Base', de: 'Sockel', es: 'Casquillo' },
  'Pression max': { en: 'Max pressure', de: 'Max. Druck', es: 'Presión máxima' },
  'Valve': { en: 'Valve', de: 'Ventil', es: 'Válvula' },
  'Fonctions': { en: 'Functions', de: 'Funktionen', es: 'Funciones' },
  'RAM': { en: 'RAM', de: 'RAM', es: 'RAM' },
  'Stockage': { en: 'Storage', de: 'Speicher', es: 'Almacenamiento' },
  'Boucle': { en: 'Buckle', de: 'Schnalle', es: 'Hebilla' },
  'Garantie légale': { en: 'Legal warranty', de: 'Gewährleistung', es: 'Garantía legal' },
  'Warranty': { en: 'Legal warranty', de: 'Gewährleistung', es: 'Garantía legal' },
  'Gewährleistung': { en: 'Legal warranty', de: 'Gewährleistung', es: 'Garantía legal' },
  'Garantía legal': { en: 'Legal warranty', de: 'Gewährleistung', es: 'Garantía legal' }
};

// Keys whose catalogue value is the product name, not a real category/type.
const CATEGORY_SPEC_KEYS = new Set(['Category', 'Catégorie', 'Categoría', 'Kategorie', 'Type', 'Produkttyp', 'Tipo']);
const CATEGORY_LABEL = { fr: 'Catégorie', en: 'Category', de: 'Kategorie', es: 'Categoría' };

// Recurring French spec values -> { en, de, es }. French keeps the original.
const SPEC_VALUE_I18N = {
  '2 ans': { en: '2 years', de: '2 Jahre', es: '2 años' },
  'Noir/Argent': { en: 'Black/Silver', de: 'Schwarz/Silber', es: 'Negro/Plata' },
  'Port USB-C': { en: 'USB-C port', de: 'USB-C-Anschluss', es: 'Puerto USB-C' },
  'Sans fil magnétique et filaire USB-C': {
    en: 'Magnetic wireless and wired USB-C',
    de: 'Magnetisch kabellos und kabelgebunden per USB-C',
    es: 'Inalámbrico magnético y con cable USB-C'
  },
  'Témoins LED de niveau de charge': {
    en: 'LED charge level indicators',
    de: 'LED-Ladeanzeige',
    es: 'Indicadores LED de nivel de carga'
  },
  'Impression thermique directe sans encre': {
    en: 'Direct thermal printing, no ink',
    de: 'Direkter Thermodruck ohne Tinte',
    es: 'Impresión térmica directa sin tinta'
  },
  "Jusqu'à 8 rouleaux par charge": {
    en: 'Up to 8 rolls per charge',
    de: 'Bis zu 8 Rollen pro Ladung',
    es: 'Hasta 8 rollos por carga'
  },
  '35 à 50 minutes en continu': {
    en: '35 to 50 minutes continuous use',
    de: '35 bis 50 Minuten Dauerbetrieb',
    es: '35 a 50 minutos de uso continuo'
  },
  'Turbine haute vitesse réglable (3 modes)': {
    en: 'Adjustable high-speed turbine (3 modes)',
    de: 'Verstellbare Hochgeschwindigkeitsturbine (3 Modi)',
    es: 'Turbina de alta velocidad ajustable (3 modos)'
  },
  "Pince silicone renforcée pour grille d'aération": {
    en: 'Reinforced silicone clip for air vent',
    de: 'Verstärkte Silikonklammer für Lüftungsgitter',
    es: 'Pinza de silicona reforzada para rejilla de ventilación'
  },
  '6 x Néodyme N52 haute puissance': {
    en: '6 x high-power N52 neodymium',
    de: '6 x Neodym N52, hohe Leistung',
    es: '6 x neodimio N52 de alta potencia'
  },
  'Tous smartphones avec anneau ou coque Magnetic Snap': {
    en: 'All smartphones with a Magnetic Snap ring or case',
    de: 'Alle Smartphones mit Magnetic-Snap-Ring oder Hülle',
    es: 'Todos los smartphones con anillo o funda Magnetic Snap'
  },
  'Anti-surtension, anti-surchauffe et court-circuit': {
    en: 'Overvoltage, overheating and short-circuit protection',
    de: 'Überspannungs-, Überhitzungs- und Kurzschlussschutz',
    es: 'Protección contra sobretensión, sobrecalentamiento y cortocircuitos'
  },
  'Batterie rechargeable USB-C': {
    en: 'Rechargeable USB-C battery',
    de: 'Wiederaufladbarer USB-C-Akku',
    es: 'Batería recargable USB-C'
  },
  'ABS résistant à la chaleur': {
    en: 'Heat-resistant ABS',
    de: 'Hitzebeständiges ABS',
    es: 'ABS resistente al calor'
  },
  '6 lames crantées acier inoxydable 304': {
    en: '6 serrated 304 stainless steel blades',
    de: '6 gezahnte Klingen aus Edelstahl 304',
    es: '6 cuchillas dentadas de acero inoxidable 304'
  },
  '60W chauffe rapide': { en: '60W fast heating', de: '60 W Schnellheizung', es: '60 W calentamiento rápido' },
  '2 câbles inclus (220V UE + 12V voiture)': {
    en: '2 cables included (220V EU + 12V car)',
    de: '2 Kabel inklusive (220 V EU + 12 V Auto)',
    es: '2 cables incluidos (220 V UE + 12 V coche)'
  },
  'IPX7 tête étanche': { en: 'IPX7 waterproof head', de: 'IPX7 wasserdichter Kopf', es: 'Cabezal impermeable IPX7' },
  '90 minutes rechargeable USB-C': {
    en: '90 minutes, USB-C rechargeable',
    de: '90 Minuten, per USB-C wiederaufladbar',
    es: '90 minutos, recargable por USB-C'
  },
  '30 cm ultra-fine en aluminium': {
    en: '30 cm ultra-thin aluminium',
    de: '30 cm ultradünnes Aluminium',
    es: '30 cm de aluminio ultrafino'
  },
  "3 modes d'éclairage (Chaud, Neutre, Froid)": {
    en: '3 lighting modes (warm, neutral, cool)',
    de: '3 Lichtmodi (warm, neutral, kalt)',
    es: '3 modos de iluminación (cálido, neutro, frío)'
  },
  'Plaquettes magnétiques adhésives 3M': {
    en: 'Adhesive 3M magnetic plates',
    de: 'Selbstklebende 3M-Magnetplatten',
    es: 'Placas magnéticas adhesivas 3M'
  },
  '6 lames inox affûtées haute précision': {
    en: '6 precision-sharpened stainless steel blades',
    de: '6 präzisionsgeschärfte Edelstahlklingen',
    es: '6 cuchillas de acero inoxidable afiladas de precisión'
  },
  'Arrêt instantané si la grille est desserrée': {
    en: 'Instant stop if the guard is loosened',
    de: 'Sofortiger Stopp bei gelöstem Gitter',
    es: 'Parada instantánea si se afloja la rejilla'
  },
  'Acier inoxydable rempli de gel cryo longue tenue': {
    en: 'Stainless steel filled with long-lasting cryo gel',
    de: 'Edelstahl mit langanhaltendem Cryo-Gel gefüllt',
    es: 'Acero inoxidable relleno de gel frío de larga duración'
  },
  'Ergonomique antidérapant soft-touch': {
    en: 'Ergonomic non-slip soft-touch',
    de: 'Ergonomisch, rutschfest, Soft-Touch',
    es: 'Ergonómico antideslizante soft-touch'
  },
  "Lavable à l'eau claire et savon doux": {
    en: 'Washable with clear water and mild soap',
    de: 'Mit klarem Wasser und milder Seife waschbar',
    es: 'Lavable con agua clara y jabón suave'
  },
  'Silicone souple de qualité alimentaire sans BPA': {
    en: 'Soft food-grade BPA-free silicone',
    de: 'Weiches lebensmittelechtes Silikon, BPA-frei',
    es: 'Silicona suave de grado alimentario sin BPA'
  },
  'Silicone alimentaire sans BPA': {
    en: 'Food-grade BPA-free silicone',
    de: 'Lebensmittelechtes Silikon, BPA-frei',
    es: 'Silicona alimentaria sin BPA'
  },
  'Sans BPA certifié contact alimentaire': {
    en: 'BPA-free, certified for food contact',
    de: 'BPA-frei, für Lebensmittelkontakt zertifiziert',
    es: 'Sin BPA, certificado para contacto alimentario'
  },
  'Rinçage facile, sèche rapidement sans moisissure': {
    en: 'Easy to rinse, dries quickly without mould',
    de: 'Leicht abzuspülen, trocknet schnell ohne Schimmel',
    es: 'Fácil de enjuagar, seca rápido sin moho'
  },
  'Satin de soie doux haute densité': {
    en: 'Soft high-density silk satin',
    de: 'Weicher Seidensatin mit hoher Dichte',
    es: 'Satén de seda suave de alta densidad'
  },
  'Mousse souple à mémoire de forme ultra-confortable pour dormir': {
    en: 'Soft memory foam, very comfortable for sleeping',
    de: 'Weicher Memory-Schaum, sehr bequem zum Schlafen',
    es: 'Espuma viscoelástica suave, muy cómoda para dormir'
  },
  'Mousse viscoélastique 100%': {
    en: '100% memory foam',
    de: '100 % Memory-Schaum',
    es: '100 % espuma viscoelástica'
  },
  '1 200W chauffe instantanée': {
    en: '1,200W instant heating',
    de: '1.200 W Sofortheizung',
    es: '1.200 W calentamiento instantáneo'
  },
  '150 ml amovible antifuite': {
    en: '150 ml removable, leak-proof',
    de: '150 ml abnehmbar, auslaufsicher',
    es: '150 ml extraíble, antigoteo'
  },
  '680 g format pliable compact': {
    en: '680 g compact foldable format',
    de: '680 g kompaktes faltbares Format',
    es: '680 g formato plegable compacto'
  },
  'HEPA lavable réutilisable': {
    en: 'Washable reusable HEPA',
    de: 'Waschbarer, wiederverwendbarer HEPA-Filter',
    es: 'HEPA lavable reutilizable'
  },
  '35 L standard extensible à 50 L': {
    en: '35 L standard, expandable to 50 L',
    de: '35 l Standard, auf 50 l erweiterbar',
    es: '35 l estándar, ampliable a 50 l'
  },
  'Tissu Oxford haute densité déperlant et anti-déchirure': {
    en: 'High-density Oxford fabric, water-repellent and tear-resistant',
    de: 'Oxford-Gewebe mit hoher Dichte, wasserabweisend und reißfest',
    es: 'Tejido Oxford de alta densidad, repelente al agua y antidesgarro'
  },
  'Nylon Oxford déperlant': {
    en: 'Water-repellent Oxford nylon',
    de: 'Wasserabweisendes Oxford-Nylon',
    es: 'Nylon Oxford repelente al agua'
  },
  '420 g ultra-léger': { en: '420 g ultra-light', de: '420 g ultraleicht', es: '420 g ultraligero' },
  'Lot de 6 organisateurs (XL, L, M, S, sac chaussures, pochette)': {
    en: 'Set of 6 organisers (XL, L, M, S, shoe bag, pouch)',
    de: 'Set aus 6 Organisatoren (XL, L, M, S, Schuhtasche, Beutel)',
    es: 'Lote de 6 organizadores (XL, L, M, S, bolsa de zapatos, neceser)'
  },
  'Zips renforcés bidirectionnels anti-coincement': {
    en: 'Reinforced two-way anti-snag zips',
    de: 'Verstärkte Zwei-Wege-Reißverschlüsse, anti Klemmen',
    es: 'Cremalleras bidireccionales reforzadas antiatasco'
  },
  "Jusqu'à 50 kg (graduation 10 g)": {
    en: 'Up to 50 kg (10 g increments)',
    de: 'Bis zu 50 kg (10-g-Schritte)',
    es: 'Hasta 50 kg (graduación de 10 g)'
  },
  '85 g format poche': { en: '85 g pocket format', de: '85 g Taschenformat', es: '85 g formato bolsillo' },
  '3 niveaux (Douce, Moyenne, Turbo)': {
    en: '3 levels (gentle, medium, turbo)',
    de: '3 Stufen (sanft, mittel, Turbo)',
    es: '3 niveles (suave, medio, turbo)'
  },
  'Moins de 32 dB silencieux': {
    en: 'Quiet, under 32 dB',
    de: 'Leise, unter 32 dB',
    es: 'Silencioso, menos de 32 dB'
  },
  'USB rechargeable (60 jours d\'autonomie)': {
    en: 'USB rechargeable (60 days battery life)',
    de: 'Per USB wiederaufladbar (60 Tage Akkulaufzeit)',
    es: 'Recargable por USB (60 días de autonomía)'
  },
  'Rechargeable USB-C (autonomie 60 jours)': {
    en: 'USB-C rechargeable (60 days battery life)',
    de: 'Per USB-C wiederaufladbar (60 Tage Akkulaufzeit)',
    es: 'Recargable por USB-C (60 días de autonomía)'
  },
  'PC et Mac de 10 à 17 pouces': {
    en: 'PC and Mac from 10 to 17 inches',
    de: 'PC und Mac von 10 bis 17 Zoll',
    es: 'PC y Mac de 10 a 17 pulgadas'
  },
  'Smartphones jusqu\'à 6,8 pouces': {
    en: 'Smartphones up to 6.8 inches',
    de: 'Smartphones bis 6,8 Zoll',
    es: 'Smartphones hasta 6,8 pulgadas'
  },
  'Jusqu\'à 15.6 pouces': { en: 'Up to 15.6 inches', de: 'Bis 15,6 Zoll', es: 'Hasta 15,6 pulgadas' },
  '7h en écoute continue + 21h boîtier': {
    en: '7h continuous listening + 21h with case',
    de: '7 Std. Wiedergabe + 21 Std. mit Etui',
    es: '7 h de escucha continua + 21 h con estuche'
  },
  '1 Base aimantée + 5 Clips': {
    en: '1 magnetic base + 5 clips',
    de: '1 Magnetbasis + 5 Clips',
    es: '1 base magnética + 5 clips'
  },
  '20,5 cm universel (Ninja, standard basket, Cosori, Moulinex)': {
    en: '20.5 cm universal (Ninja, standard basket, Cosori, Moulinex)',
    de: '20,5 cm universell (Ninja, Standardkorb, Cosori, Moulinex)',
    es: '20,5 cm universal (Ninja, cesta estándar, Cosori, Moulinex)'
  },
  'Paniers de 4,5L à 7L': {
    en: 'Baskets from 4.5L to 7L',
    de: 'Körbe von 4,5 l bis 7 l',
    es: 'Cestas de 4,5 l a 7 l'
  },
  'ABS renforcé + Microfibres électrostatiques': {
    en: 'Reinforced ABS + electrostatic microfibres',
    de: 'Verstärktes ABS + elektrostatische Mikrofasern',
    es: 'ABS reforzado + microfibras electrostáticas'
  },
  'Tritan certifié sans BPA': {
    en: 'Certified BPA-free Tritan',
    de: 'Zertifiziertes BPA-freies Tritan',
    es: 'Tritan certificado sin BPA'
  },
  '147 x 137 cm (universel)': {
    en: '147 x 137 cm (universal)',
    de: '147 x 137 cm (universell)',
    es: '147 x 137 cm (universal)'
  },
  'Coton tressé & latex': { en: 'Braided cotton & latex', de: 'Geflochtene Baumwolle & Latex', es: 'Algodón trenzado y látex' },
  '65 à 120 cm réglable': { en: 'Adjustable 65 to 120 cm', de: 'Verstellbar 65 bis 120 cm', es: 'Ajustable de 65 a 120 cm' },
  '43 à 56 cm': { en: '43 to 56 cm', de: '43 bis 56 cm', es: '43 a 56 cm' },
  'Paire conducteur + passager': {
    en: 'Driver + passenger pair',
    de: 'Paar für Fahrer + Beifahrer',
    es: 'Par conductor + pasajero'
  },
  'IP65 tout temps': { en: 'IP65 all-weather', de: 'IP65 für jedes Wetter', es: 'IP65 para todo tiempo' },
  '7 à 9 mètres': { en: '7 to 9 metres', de: '7 bis 9 Meter', es: '7 a 9 metros' },
  'USB-C et adaptateur Lightning': {
    en: 'USB-C and Lightning adapter',
    de: 'USB-C und Lightning-Adapter',
    es: 'USB-C y adaptador Lightning'
  },
  'Aluminium anodisé + Silicone': {
    en: 'Anodised aluminium + silicone',
    de: 'Eloxiertes Aluminium + Silikon',
    es: 'Aluminio anodizado + silicona'
  },
  'Oui (épaisseur 15 mm)': { en: 'Yes (15 mm thick)', de: 'Ja (15 mm dick)', es: 'Sí (15 mm de grosor)' },
  'Oui': { en: 'Yes', de: 'Ja', es: 'Sí' },
  'Inclus': { en: 'Included', de: 'Inklusive', es: 'Incluido' },
  'Cuir PU synthétique premium': {
    en: 'Premium synthetic PU leather',
    de: 'Hochwertiges synthetisches PU-Leder',
    es: 'Cuero PU sintético premium'
  },
  'Cuir PU déperlant': {
    en: 'Water-repellent PU leather',
    de: 'Wasserabweisendes PU-Leder',
    es: 'Cuero PU repelente al agua'
  },
  'USB Plug & Play (câble 1.5m)': {
    en: 'USB plug and play (1.5 m cable)',
    de: 'USB Plug and Play (1,5-m-Kabel)',
    es: 'USB plug and play (cable de 1,5 m)'
  },
  'Éponge velours douce': { en: 'Soft velour sponge', de: 'Weicher Velourschwamm', es: 'Esponja de terciopelo suave' },
  'Universelle élastique': { en: 'Universal elastic', de: 'Universell elastisch', es: 'Elástica universal' },
  'Lavage machine 30°C': { en: 'Machine wash 30°C', de: 'Maschinenwäsche 30 °C', es: 'Lavado a máquina 30 °C' },
  'Lavage 30°C délicat': { en: 'Delicate wash 30°C', de: 'Schonwäsche 30 °C', es: 'Lavado delicado 30 °C' },
  'Blanc chaud / naturel / blanc froid': {
    en: 'Warm white / natural / cool white',
    de: 'Warmweiß / Natur / Kaltweiß',
    es: 'Blanco cálido / natural / blanco frío'
  },
  '100% Quartz rose naturel': {
    en: '100% natural rose quartz',
    de: '100 % natürlicher Rosenquarz',
    es: '100 % cuarzo rosa natural'
  },
  'Pochette coton incluse': {
    en: 'Cotton pouch included',
    de: 'Baumwollbeutel inklusive',
    es: 'Bolsita de algodón incluida'
  },
  'Double zip doré renforcé': {
    en: 'Reinforced double gold zip',
    de: 'Verstärkter doppelter Gold-Reißverschluss',
    es: 'Doble cremallera dorada reforzada'
  },
  '100% Satin soyeux premium': {
    en: '100% premium silky satin',
    de: '100 % hochwertiger seidiger Satin',
    es: '100 % satén sedoso premium'
  },
  '36 cm (convient à tous volumes de cheveux)': {
    en: '36 cm (suits all hair volumes)',
    de: '36 cm (für jedes Haarvolumen)',
    es: '36 cm (apto para todo volumen de cabello)'
  },
  '8 pinceaux (poudre, blush, fond de teint, estompeur...)': {
    en: '8 brushes (powder, blush, foundation, blending...)',
    de: '8 Pinsel (Puder, Rouge, Foundation, Verblenden...)',
    es: '8 brochas (polvos, colorete, base, difuminador...)'
  },
  'Fibres synthétiques + Virole alu': {
    en: 'Synthetic fibres + aluminium ferrule',
    de: 'Synthetische Fasern + Aluminiumzwinge',
    es: 'Fibras sintéticas + virola de aluminio'
  },
  '5 ml (~65 pulvérisations)': {
    en: '5 ml (about 65 sprays)',
    de: '5 ml (ca. 65 Sprühstöße)',
    es: '5 ml (unas 65 pulverizaciones)'
  },
  'Résine ABS flexible': { en: 'Flexible ABS resin', de: 'Flexibles ABS-Harz', es: 'Resina ABS flexible' },
  '4 séparateurs extensibles': {
    en: '4 expandable dividers',
    de: '4 ausziehbare Trennwände',
    es: '4 separadores extensibles'
  },
  'Bambou 100% naturel': { en: '100% natural bamboo', de: '100 % natürlicher Bambus', es: 'Bambú 100 % natural' },
  '5 teintes x 10 niveaux': {
    en: '5 shades x 10 levels',
    de: '5 Farbtöne x 10 Stufen',
    es: '5 tonos x 10 niveles'
  }
};

// Phrase-level fallbacks for values not in the exact map.
const SPEC_VALUE_PHRASES = {
  en: [
    [/^([\d ]+) Litres?$/i, '$1 litres'],
    [/(\d) à (\d)/g, '$1 to $2'],
    [/sans BPA/gi, 'BPA-free'],
    [/rechargeable/gi, 'rechargeable'],
    [/étanche/gi, 'waterproof'],
    [/incluses?\b/gi, 'included'],
    [/incluse\b/gi, 'included'],
    [/Jusqu'à/gi, 'Up to'],
    [/pouces/gi, 'inches'],
    [/mètres/gi, 'metres']
  ],
  de: [
    [/^([\d ]+) Litres?$/i, '$1 Liter'],
    [/(\d) à (\d)/g, '$1 bis $2'],
    [/sans BPA/gi, 'BPA-frei'],
    [/rechargeable/gi, 'wiederaufladbar'],
    [/étanche/gi, 'wasserdicht'],
    [/incluses?\b/gi, 'inklusive'],
    [/incluse\b/gi, 'inklusive'],
    [/Jusqu'à/gi, 'Bis zu'],
    [/pouces/gi, 'Zoll'],
    [/mètres/gi, 'Meter']
  ],
  es: [
    [/^([\d ]+) Litres?$/i, '$1 litros'],
    [/(\d) à (\d)/g, '$1 a $2'],
    [/sans BPA/gi, 'sin BPA'],
    [/rechargeable/gi, 'recargable'],
    [/étanche/gi, 'impermeable'],
    [/incluses?\b/gi, 'incluidos'],
    [/incluse\b/gi, 'incluida'],
    [/Jusqu'à/gi, 'Hasta'],
    [/pouces/gi, 'pulgadas'],
    [/mètres/gi, 'metros']
  ]
};

export function localizeSpecKey(key, lang = 'fr') {
  if (!key || lang === 'fr') {
    // French UI: translate the few English/German/Spanish keys back to French.
    const frKeys = {
      Category: 'Catégorie', Categoría: 'Catégorie', Kategorie: 'Catégorie',
      Type: 'Type', Produkttyp: 'Type', Connectivity: 'Connectivité',
      Conectividad: 'Connectivité', Anschluss: 'Connectivité',
      'Power / Charging': 'Alimentation', Alimentación: 'Alimentation',
      Stromversorgung: 'Alimentation', Indicator: 'Indicateur',
      Anzeige: 'Indicateur', Indicador: 'Indicateur',
      'EU Delivery': 'Livraison UE', 'EU-Versand': 'Livraison UE', 'Envío UE': 'Livraison UE',
      'Battery Life': 'Autonomie', Akkulaufzeit: 'Autonomie', Autonomía: 'Autonomie',
      Compatibility: 'Compatibilité', Kompatibilität: 'Compatibilité', Compatibilidad: 'Compatibilité',
      Capacity: 'Contenance', Kapazität: 'Contenance', Capacidad: 'Contenance',
      Weight: 'Poids', Gewicht: 'Poids', Peso: 'Poids',
      Color: 'Couleur', Farbe: 'Couleur', Material: 'Matière',
      Maße: 'Dimensions', Dimensiones: 'Dimensions',
      Warranty: 'Garantie légale', Gewährleistung: 'Garantie légale', 'Garantía legal': 'Garantie légale'
    };
    return frKeys[key] || key;
  }
  return SPEC_KEY_I18N[key]?.[lang] || key;
}

export function localizeSpecValue(value, lang = 'fr') {
  const text = String(value ?? '');
  if (!text || lang === 'fr') return text;
  const exact = SPEC_VALUE_I18N[text]?.[lang];
  if (exact) return exact;
  let result = text;
  for (const [pattern, replacement] of SPEC_VALUE_PHRASES[lang] || []) {
    result = result.replace(pattern, replacement);
  }
  return result;
}

/**
 * Localised specification rows for display: [[key, value], ...].
 * The catalogue Category/Type row holds the product name, so it is replaced
 * by a real Category row using the localised category label when provided.
 */
export function getLocalizedSpecEntries(product, lang = 'fr', categoryLabel = '') {
  const specs = getProductSpecs(product, lang) || {};
  const entries = Object.entries(specs)
    .filter(([key]) => !CATEGORY_SPEC_KEYS.has(key))
    .map(([key, value]) => [localizeSpecKey(key, lang), localizeSpecValue(value, lang)]);
  if (categoryLabel) {
    entries.unshift([CATEGORY_LABEL[lang] || CATEGORY_LABEL.fr, categoryLabel]);
  }
  return entries;
}

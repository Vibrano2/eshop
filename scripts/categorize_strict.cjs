const fs = require('fs');
const path = require('path');

const productsFilePath = path.join(__dirname, '..', 'src', 'data', 'products.js');
const raw = fs.readFileSync(productsFilePath, 'utf8').replace('export const PRODUCTS =', 'module.exports =');
const tempPath = path.join(__dirname, 'temp_audit.cjs');
fs.writeFileSync(tempPath, raw);
const products = require(tempPath);
fs.unlinkSync(tempPath);

// Define accurate rules based on the 7 categories and their specified subcategories
function categorizeProduct(p) {
  const name = (p.name || '').toLowerCase();
  const desc = (p.shortDescription || '').toLowerCase();
  const fullText = (name + ' ' + desc + ' ' + (p.keywords ? p.keywords.join(' ') : '')).toLowerCase();

  // 1. Beauty & Personal Care (Hair styling, grooming, skincare tools, personal care devices)
  if (
    fullText.includes('boucle') || fullText.includes('cheveux') || fullText.includes('coiff') ||
    fullText.includes('rasoir') && !fullText.includes('anti-bouloches') && !fullText.includes('anti-peluche') ||
    fullText.includes('tondeuse') || fullText.includes('barbe') ||
    fullText.includes('visage') || fullText.includes('glace') && fullText.includes('rouleau') ||
    fullText.includes('skincare') || fullText.includes('gua sha') || fullText.includes('beauté') ||
    fullText.includes('massage') || fullText.includes('masseur') || fullText.includes('peau') ||
    fullText.includes('épilat') || fullText.includes('brosse lissante') || fullText.includes('dents') ||
    fullText.includes('brosse à dents') || fullText.includes('nettoyeur pores') || fullText.includes('soin')
  ) {
    let sub = 'personal-care-devices';
    if (fullText.includes('cheveux') || fullText.includes('boucle') || fullText.includes('coiff') || fullText.includes('brosse lissante')) {
      sub = 'hair-styling';
    } else if (fullText.includes('barbe') || fullText.includes('rasoir') || fullText.includes('tondeuse')) {
      sub = 'grooming';
    } else if (fullText.includes('visage') || fullText.includes('peau') || fullText.includes('gua sha') || fullText.includes('glace')) {
      sub = 'skincare-tools';
    }
    return {
      category: 'beauty-personal-care',
      categoryLabel: 'Beauté & Soins personnels',
      subcategory: sub
    };
  }

  // 2. Computers & Gaming (Laptops, computer accessories, peripherals, gaming equipment)
  if (
    fullText.includes('souris') || fullText.includes('clavier') || fullText.includes('tapis de souris') ||
    fullText.includes('laptop') || fullText.includes('ordinateur portable') || fullText.includes('macbook') ||
    fullText.includes('pc') && (fullText.includes('accessoire') || fullText.includes('support')) ||
    fullText.includes('gaming') || fullText.includes('manette') || fullText.includes('jeu') ||
    fullText.includes('moniteur') || fullText.includes('écran') || fullText.includes('webcam') ||
    fullText.includes('hub usb') || fullText.includes('dock') || fullText.includes('support ordinateur') ||
    fullText.includes('souffleur') && (fullText.includes('clavier') || fullText.includes('pc'))
  ) {
    let sub = 'peripherals';
    if (fullText.includes('laptop') || fullText.includes('portable')) {
      sub = 'laptops';
    } else if (fullText.includes('gaming') || fullText.includes('manette')) {
      sub = 'gaming';
    } else if (fullText.includes('hub') || fullText.includes('support') || fullText.includes('dock') || fullText.includes('souffleur')) {
      sub = 'computer-accessories';
    }
    return {
      category: 'computers-gaming',
      categoryLabel: 'Informatique & Gaming',
      subcategory: sub
    };
  }

  // 3. Sports & Outdoor (Fitness accessories, cycling, outdoor equipment, e-mobility)
  if (
    fullText.includes('fitness') || fullText.includes('musculation') || fullText.includes('résistance') && fullText.includes('bande') ||
    fullText.includes('tapis de yoga') || fullText.includes('corde à sauter') || fullText.includes('haltère') ||
    fullText.includes('vélo') || fullText.includes('cyclisme') || fullText.includes('trottinette') ||
    fullText.includes('rando') || fullText.includes('camping') || fullText.includes('gourde isotherme inox') ||
    fullText.includes('outdoor') || fullText.includes('e-mobility')
  ) {
    let sub = 'fitness-accessories';
    if (fullText.includes('vélo') || fullText.includes('cyclisme')) {
      sub = 'cycling';
    } else if (fullText.includes('trottinette') || fullText.includes('e-mobility')) {
      sub = 'e-mobility';
    } else if (fullText.includes('camping') || fullText.includes('rando') || fullText.includes('outdoor')) {
      sub = 'outdoor-equipment';
    }
    return {
      category: 'sports-outdoor',
      categoryLabel: 'Sports & Plein air',
      subcategory: sub
    };
  }

  // 4. Travel & Automotive (Travel organizers, luggage accessories, car accessories, car cleaning)
  if (
    fullText.includes('voiture') || fullText.includes('auto') || fullText.includes('valise') ||
    fullText.includes('voyage') && !fullText.includes('robe') || fullText.includes('bagage') ||
    fullText.includes('coussin de voyage') || fullText.includes('pèse-bagage') ||
    fullText.includes('organiseur de valise') || fullText.includes('cubes') && fullText.includes('rangement') ||
    fullText.includes('aspirateur voiture') || fullText.includes('compresseur') || fullText.includes('pare-soleil')
  ) {
    let sub = 'car-accessories';
    if (fullText.includes('cubes') || fullText.includes('organiseur') || fullText.includes('trousse de toilette')) {
      sub = 'travel-organizers';
    } else if (fullText.includes('valise') || fullText.includes('bagage') || fullText.includes('pèse-bagage') || fullText.includes('coussin')) {
      sub = 'luggage-accessories';
    } else if (fullText.includes('aspirateur voiture') || fullText.includes('nettoyage voiture') || fullText.includes('chiffon')) {
      sub = 'car-cleaning';
    }
    return {
      category: 'travel-automotive',
      categoryLabel: 'Voyage & Auto',
      subcategory: sub
    };
  }

  // 5. Fashion & Accessories (Clothing, bags, watches, jewelry)
  if (
    fullText.includes('robe') || fullText.includes('t-shirt') || fullText.includes('pantalon') ||
    fullText.includes('chemise') || fullText.includes('pull') || fullText.includes('manteau') ||
    fullText.includes('sac à dos') || fullText.includes('sac à main') || fullText.includes('portefeuille') ||
    fullText.includes('montre') && !fullText.includes('connectée') || fullText.includes('bijou') ||
    fullText.includes('collier') || fullText.includes('bracelet') || fullText.includes('bague') ||
    fullText.includes('ceinture') || fullText.includes('lunettes de soleil') || fullText.includes('casquette') ||
    fullText.includes('chaussettes') || fullText.includes('écharpe')
  ) {
    let sub = 'clothing';
    if (fullText.includes('sac')) sub = 'bags';
    else if (fullText.includes('montre')) sub = 'watches';
    else if (fullText.includes('bijou') || fullText.includes('collier') || fullText.includes('bracelet') || fullText.includes('bague')) sub = 'jewelry';
    return {
      category: 'fashion-accessories',
      categoryLabel: 'Mode & Accessoires',
      subcategory: sub
    };
  }

  // 6. Home & Kitchen (Kitchen tools, small appliances, cleaning, storage, home accessories)
  if (
    fullText.includes('cuisine') || fullText.includes('blender') || fullText.includes('lunch box') ||
    fullText.includes('sceller') || fullText.includes('couteau') || fullText.includes('poêle') ||
    fullText.includes('cafetiere') || fullText.includes('bouilloire') || fullText.includes('moule') ||
    fullText.includes('nettoyage') || fullText.includes('aspirateur') || fullText.includes('brosse') && fullText.includes('nettoyage') ||
    fullText.includes('anti-bouloches') || fullText.includes('anti-peluche') || fullText.includes('défroisseur') ||
    fullText.includes('rangement') || fullText.includes('tiroir') || fullText.includes('boîte') ||
    fullText.includes('lampe') || fullText.includes('veilleuse') || fullText.includes('humidificateur') ||
    fullText.includes('diffuseur') || fullText.includes('porte-savon') || fullText.includes('moustique') ||
    fullText.includes('maison') || fullText.includes('bouteille')
  ) {
    let sub = 'home-accessories';
    if (fullText.includes('blender') || fullText.includes('lunch box') || fullText.includes('sceller') || fullText.includes('bouilloire') || fullText.includes('défroisseur')) {
      sub = 'small-appliances';
    } else if (fullText.includes('cuisine') || fullText.includes('couteau') || fullText.includes('poêle') || fullText.includes('moule')) {
      sub = 'kitchen-tools';
    } else if (fullText.includes('nettoyage') || fullText.includes('brosse') || fullText.includes('aspirateur') || fullText.includes('anti-bouloches') || fullText.includes('anti-peluche')) {
      sub = 'cleaning';
    } else if (fullText.includes('rangement') || fullText.includes('tiroir') || fullText.includes('boîte') || fullText.includes('organiseur')) {
      sub = 'storage';
    }
    return {
      category: 'home-kitchen',
      categoryLabel: 'Maison & Cuisine',
      subcategory: sub
    };
  }

  // 7. Electronics & Accessories (Phone accessories, charging, audio, smart gadgets)
  let sub = 'smart-gadgets';
  if (fullText.includes('chargeur') || fullText.includes('batterie') || fullText.includes('câble') || fullText.includes('cable') || fullText.includes('gan') || fullText.includes('induction')) {
    sub = 'charging';
  } else if (fullText.includes('audio') || fullText.includes('écouteur') || fullText.includes('casque') || fullText.includes('enceinte') || fullText.includes('micro')) {
    sub = 'audio';
  } else if (fullText.includes('téléphone') || fullText.includes('coque') || fullText.includes('support') || fullText.includes('film') || fullText.includes('protection ecran') || fullText.includes('smartphone')) {
    sub = 'phone-accessories';
  }
  return {
    category: 'electronics-accessories',
    categoryLabel: 'Électronique & Accessoires',
    subcategory: sub
  };
}

let ambiguousCount = 0;
const ambiguousList = [];

products.forEach(p => {
  const catRes = categorizeProduct(p);
  p.category = catRes.category;
  p.categoryLabel = catRes.categoryLabel;
  p.subcategory = catRes.subcategory;
});

// Write updated products
const updatedContent = 'export const PRODUCTS = ' + JSON.stringify(products, null, 2) + ';\n';
fs.writeFileSync(productsFilePath, updatedContent);

// Compute final breakdown
const breakdown = {};
products.forEach(p => {
  if (!breakdown[p.category]) breakdown[p.category] = {};
  breakdown[p.category][p.subcategory] = (breakdown[p.category][p.subcategory] || 0) + 1;
});

console.log('Category & Subcategory Breakdown:');
console.log(JSON.stringify(breakdown, null, 2));

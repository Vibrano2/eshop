export const MAIN_CATEGORIES = [
  {
    id: 'electronics-accessories',
    slug: 'electronics-accessories',
    aliases: ['tech', 'technologie', 'gadgets'],
    name: {
      de: 'Elektronik & Zubehör',
      en: 'Electronics & Accessories',
      fr: 'Électronique & Accessoires'
    },
    description: {
      de: 'Telefonzubehör, Ladelösungen, Audio & clevere Gadgets.',
      en: 'Phone accessories, charging, audio & smart gadgets.',
      fr: 'Accessoires téléphone, charge, audio & gadgets connectés.'
    },
    image: '/products/batterie-externe-compacte-10000-hero-v2.jpg',
    subcategories: [
      {
        id: 'phone-accessories',
        name: {
          de: 'Handyzubehör',
          en: 'Phone Accessories',
          fr: 'Accessoires Téléphone'
        }
      },
      {
        id: 'charging',
        name: {
          de: 'Laden & Kabel',
          en: 'Charging & Cables',
          fr: 'Charge & Câbles'
        }
      },
      {
        id: 'audio',
        name: {
          de: 'Audio & Kopfhörer',
          en: 'Audio & Headphones',
          fr: 'Audio & Écouteurs'
        }
      },
      {
        id: 'smart-gadgets',
        name: {
          de: 'Smarte Gadgets',
          en: 'Smart Gadgets',
          fr: 'Gadgets Connectés'
        }
      }
    ]
  },
  {
    id: 'computers-gaming',
    slug: 'computers-gaming',
    aliases: ['gaming', 'pc', 'informatique'],
    name: {
      de: 'Computer & Gaming',
      en: 'Computers & Gaming',
      fr: 'Informatique & Gaming'
    },
    description: {
      de: 'Laptops, Computerzubehör, Peripheriegeräte & Gaming-Ausrüstung.',
      en: 'Laptops, computer accessories, peripherals & gaming gear.',
      fr: 'PC portables, accessoires PC, périphériques & matériel gaming.'
    },
    image: '/products/souffleur-air-electrique-rechargeable-hero.jpg',
    subcategories: [
      {
        id: 'laptops',
        name: {
          de: 'Laptops & Notebooks',
          en: 'Laptops',
          fr: 'PC Portables'
        }
      },
      {
        id: 'computer-accessories',
        name: {
          de: 'PC-Zubehör & Hubs',
          en: 'Computer Accessories',
          fr: 'Accessoires PC'
        }
      },
      {
        id: 'peripherals',
        name: {
          de: 'Peripherie & Tastaturen',
          en: 'Peripherals',
          fr: 'Périphériques'
        }
      },
      {
        id: 'gaming',
        name: {
          de: 'Gaming-Ausrüstung',
          en: 'Gaming Equipment',
          fr: 'Équipement Gaming'
        }
      }
    ]
  },
  {
    id: 'home-kitchen',
    slug: 'home-kitchen',
    aliases: ['maison', 'cuisine', 'maison-cuisine'],
    name: {
      de: 'Haushalt & Küche',
      en: 'Home & Kitchen',
      fr: 'Maison & Cuisine'
    },
    description: {
      de: 'Küchenhelfer, Kleingeräte, Reinigung, Aufbewahrung & Wohnaccessoires.',
      en: 'Kitchen tools, small appliances, cleaning, storage & home accessories.',
      fr: 'Ustensiles de cuisine, petit électroménager, nettoyage, rangement & maison.'
    },
    image: '/products/brosse-nettoyage-electrique-hero.jpg',
    subcategories: [
      {
        id: 'kitchen-tools',
        name: {
          de: 'Küchenhelfer & Utensilien',
          en: 'Kitchen Tools',
          fr: 'Ustensiles de cuisine'
        }
      },
      {
        id: 'small-appliances',
        name: {
          de: 'Kleingeräte & Mixer',
          en: 'Small Appliances',
          fr: 'Petit électroménager'
        }
      },
      {
        id: 'cleaning',
        name: {
          de: 'Reinigung & Pflege',
          en: 'Cleaning',
          fr: 'Nettoyage & Entretien'
        }
      },
      {
        id: 'storage',
        name: {
          de: 'Aufbewahrung & Ordnung',
          en: 'Storage',
          fr: 'Rangement & Organisation'
        }
      },
      {
        id: 'home-accessories',
        name: {
          de: 'Wohnaccessoires',
          en: 'Home Accessories',
          fr: 'Accessoires maison'
        }
      }
    ]
  },
  {
    id: 'beauty-personal-care',
    slug: 'beauty-personal-care',
    aliases: ['beaute', 'lifestyle', 'beaute-lifestyle'],
    name: {
      de: 'Schönheit & Körperpflege',
      en: 'Beauty & Personal Care',
      fr: 'Beauté & Soins personnels'
    },
    description: {
      de: 'Haarstyling, Pflege, Hautpflege-Tools & persönliche Pflegegeräte.',
      en: 'Hair styling, grooming, skincare tools & personal care devices.',
      fr: 'Coiffure, rasage & barbe, soins de la peau et appareils de soin.'
    },
    image: '/products/rouleau-glace-visage.jpg',
    subcategories: [
      {
        id: 'hair-styling',
        name: {
          de: 'Haarstyling & Locken',
          en: 'Hair Styling',
          fr: 'Coiffure & Boucles'
        }
      },
      {
        id: 'grooming',
        name: {
          de: 'Bart- & Haarpflege',
          en: 'Grooming',
          fr: 'Rasage & Barbe'
        }
      },
      {
        id: 'skincare-tools',
        name: {
          de: 'Hautpflege-Tools',
          en: 'Skincare Tools',
          fr: 'Soins de la peau'
        }
      },
      {
        id: 'personal-care-devices',
        name: {
          de: 'Pflegegeräte & Massage',
          en: 'Personal Care Devices',
          fr: 'Appareils de soin'
        }
      }
    ]
  },
  {
    id: 'travel-automotive',
    slug: 'travel-automotive',
    aliases: ['voyage-auto', 'voyage', 'auto'],
    name: {
      de: 'Reise & Auto',
      en: 'Travel & Automotive',
      fr: 'Voyage & Auto'
    },
    description: {
      de: 'Reiseorganizer, Gepäckzubehör, Autozubehör & Autoreinigung.',
      en: 'Travel organizers, luggage accessories, car accessories & car cleaning.',
      fr: 'Organiseurs de voyage, bagagerie, accessoires auto & nettoyage voiture.'
    },
    image: '/products/cubes-rangement-valise.jpg',
    subcategories: [
      {
        id: 'travel-organizers',
        name: {
          de: 'Reiseorganizer',
          en: 'Travel Organizers',
          fr: 'Organiseurs de voyage'
        }
      },
      {
        id: 'luggage-accessories',
        name: {
          de: 'Koffer- & Reisezubehör',
          en: 'Luggage Accessories',
          fr: 'Accessoires bagages'
        }
      },
      {
        id: 'car-accessories',
        name: {
          de: 'Autozubehör & Halterungen',
          en: 'Car Accessories',
          fr: 'Accessoires auto'
        }
      },
      {
        id: 'car-cleaning',
        name: {
          de: 'Autoreinigung',
          en: 'Car Cleaning',
          fr: 'Nettoyage voiture'
        }
      }
    ]
  },
  {
    id: 'sports-outdoor',
    slug: 'sports-outdoor',
    aliases: ['sport', 'outdoor'],
    name: {
      de: 'Sport & Outdoor',
      en: 'Sports & Outdoor',
      fr: 'Sports & Plein air'
    },
    description: {
      de: 'Fitnesszubehör, Radsport, Outdoor-Ausrüstung & E-Mobilität.',
      en: 'Fitness accessories, cycling, outdoor equipment & e-mobility.',
      fr: 'Accessoires fitness, cyclisme, équipement plein air & mobilité.'
    },
    image: '/products/bandes-resistance.jpg',
    subcategories: [
      {
        id: 'fitness-accessories',
        name: {
          de: 'Fitness & Workout',
          en: 'Fitness Accessories',
          fr: 'Accessoires fitness'
        }
      },
      {
        id: 'cycling',
        name: {
          de: 'Radsport & Zubehör',
          en: 'Cycling',
          fr: 'Cyclisme'
        }
      },
      {
        id: 'outdoor-equipment',
        name: {
          de: 'Outdoor- & Camping-Ausrüstung',
          en: 'Outdoor Equipment',
          fr: 'Équipement plein air'
        }
      },
      {
        id: 'e-mobility',
        name: {
          de: 'E-Mobilität',
          en: 'E-Mobility',
          fr: 'Mobilité électrique'
        }
      }
    ]
  },
  {
    id: 'fashion-accessories',
    slug: 'fashion-accessories',
    aliases: ['mode', 'accessoires'],
    name: {
      de: 'Mode & Accessoires',
      en: 'Fashion & Accessories',
      fr: 'Mode & Accessoires'
    },
    description: {
      de: 'Kleidung, Taschen, Uhren & stilvoller Schmuck.',
      en: 'Clothing, bags, watches & jewelry.',
      fr: 'Vêtements, sacs, maroquinerie, montres & bijoux.'
    },
    image: '/products/robe-fluide-ete.jpg',
    subcategories: [
      {
        id: 'clothing',
        name: {
          de: 'Kleidung & Basics',
          en: 'Clothing',
          fr: 'Vêtements'
        }
      },
      {
        id: 'bags',
        name: {
          de: 'Taschen & Rucksäcke',
          en: 'Bags',
          fr: 'Sacs & Maroquinerie'
        }
      },
      {
        id: 'watches',
        name: {
          de: 'Uhren',
          en: 'Watches',
          fr: 'Montres'
        }
      },
      {
        id: 'jewelry',
        name: {
          de: 'Schmuck & Accessoires',
          en: 'Jewelry',
          fr: 'Bijoux'
        }
      }
    ]
  }
];

export const ALL_CATEGORY_IDS = MAIN_CATEGORIES.map((c) => c.id);

export function getCategoryById(id) {
  if (!id) return null;
  return (
    MAIN_CATEGORIES.find((c) => c.id === id || (c.aliases && c.aliases.includes(id))) ||
    null
  );
}

export function getCategoryName(category, lang = 'de') {
  if (!category) return '';
  if (typeof category.name === 'object') {
    return category.name[lang] || category.name.de || category.name.en || category.name.fr || '';
  }
  return category.name || '';
}

export function getSubcategoryName(subcategory, lang = 'de') {
  if (!subcategory) return '';
  if (typeof subcategory.name === 'object') {
    return subcategory.name[lang] || subcategory.name.de || subcategory.name.en || subcategory.name.fr || '';
  }
  return subcategory.name || '';
}

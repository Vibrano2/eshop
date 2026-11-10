const fs = require('fs');
const path = require('path');

const prices = {
  "Google Pixel 11": 899.00,
  "Google Pixel 11 Pro": 1099.00,
  "Google Pixel 10": 599.00,
  "Samsung Galaxy S26": 699.00,
  "Samsung Galaxy S26 Ultra": 1199.00,
  "Samsung Galaxy A56": 299.00,
  "Apple iPhone 17": 849.00,
  "Apple iPhone 17 Pro": 1199.00,
  "Apple iPad Air": 649.00,
  "Samsung Galaxy Tab S10": 699.00,
  "Apple MacBook Air": 999.00,
  "Lenovo ThinkPad E14": 799.00,
  "ASUS Zenbook 14": 999.00,
  "HP Pavilion 15": 649.00,
  "Acer Aspire 5": 549.00,
  "Samsung Galaxy Book": 749.00,
  "Dell UltraSharp Monitor": 399.00,
  "LG UltraGear Gaming Monitor": 299.00,
  "Samsung 55\" QLED TV": 649.00,
  "LG OLED 55\" TV": 1099.00,
  "Sony BRAVIA 4K TV": 799.00,
  "AWOL Vision 4K Laser Projector": 2299.00,
  "XGIMI Horizon Projector": 1099.00,
  "Samsung Freestyle Projector": 599.00,
  "Amazon Fire TV Stick 4K": 49.99,
  "Google TV Streamer": 99.00,
  "Apple AirPods Pro": 219.00,
  "Samsung Galaxy Buds": 129.00,
  "Sony WH-1000XM Headphones": 279.00,
  "JBL Bluetooth Speaker": 89.00,
  "Bose QuietComfort Headphones": 249.00,
  "Marshall Bluetooth Speaker": 199.00,
  "Soundbar with Subwoofer": 299.00,
  "NAVEE XT5 Ultra Electric Scooter": 1199.00,
  "Xiaomi Electric Scooter": 449.00,
  "Segway Ninebot Electric Scooter": 599.00,
  "Premium Long-Range E-Scooter": 899.00,
  "City Electric Bicycle": 1499.00,
  "Folding Electric Bicycle": 1299.00,
  "Fat-Tire E-Bike": 1699.00,
  "Electric Motorcycle": 3999.00,
  "Electric Moped": 2199.00,
  "E-Scooter Helmet": 49.99,
  "E-Bike Charger": 79.00,
  "Replacement E-Scooter Battery": 249.00,
  "TP-Link Smart Security Camera": 39.99,
  "Ring Video Doorbell": 99.00,
  "Google Nest Camera": 129.00,
  "Smart Door Lock": 199.00,
  "Smart LED Bulb Set": 49.99,
  "Smart Plug": 19.99,
  "Wi-Fi 6 Router": 99.00,
  "Mesh Wi-Fi System": 199.00,
  "EcoFlow Portable Power Station": 549.00,
  "BLUETTI Portable Power Station": 449.00,
  "Anker Power Station": 499.00,
  "Solar Panel Kit": 299.00,
  "High-Capacity Power Bank": 59.99,
  "GaN Fast Charger": 39.99,
  "USB-C Laptop Charger": 39.99,
  "Philips OneBlade": 39.99,
  "Braun Electric Shaver": 89.00,
  "Philips Hair Clipper": 49.99,
  "Oral-B Electric Toothbrush": 59.99,
  "Smart Body Scale": 39.99,
  "Hair Dryer": 49.99,
  "USB-C Cable": 9.99,
  "USB-C to HDMI Adapter": 19.99,
  "Wireless Charger": 24.99,
  "MagSafe Charger": 39.99,
  "Laptop Stand": 29.99,
  "Mechanical Keyboard": 79.00,
  "Wireless Mouse": 29.99,
  "Phone Case": 19.99,
  "Tempered Glass Screen Protector": 9.99,
  "Bluetooth Tracker": 29.99,
  "External SSD": 99.00,
  "USB Flash Drive": 14.99,
  "SD Card": 19.99,
  "HDMI Cable": 9.99
};

const normalizeName = (name) => name.toLowerCase().replace(/[- \\\"]/g, '').trim();

let priceMap = {};
Object.keys(prices).forEach(k => {
  priceMap[normalizeName(k)] = { origName: k, price: prices[k] };
});

const productsPath = path.join(__dirname, '../src/data/products.js');
let rawContent = fs.readFileSync(productsPath, 'utf8');
const exportStr = 'export const PRODUCTS = ';
const jsonStr = rawContent.replace(exportStr, '').slice(0, rawContent.lastIndexOf(';') - exportStr.length);
let products = JSON.parse(jsonStr);

let mismatches = [];
let correctCount = 0;
let newProducts = [];
let unknownVariants = [];
let updatedCount = 0;
let previouslyIncorrectCount = 0;

products.forEach(p => {
  let lowerName = normalizeName(p.name);
  
  if (priceMap.hasOwnProperty(lowerName)) {
    const expectedPrice = priceMap[lowerName].price;
    if (p.price !== expectedPrice) {
      mismatches.push(`Mismatch: ${p.name} -> expected ${expectedPrice}, got ${p.price}`);
      previouslyIncorrectCount++;
      p.price = expectedPrice; // Correcting it
      updatedCount++;
    } else {
      correctCount++;
    }
  } else {
    // Try substring matching
    let matched = false;
    for (let k of Object.keys(priceMap)) {
      if (lowerName.includes(k) || k.includes(lowerName)) {
         matched = true;
         unknownVariants.push(p.name);
         break;
      }
    }
    if (!matched) {
      newProducts.push(`${p.name} (${p.price})`);
    }
  }
});

const newContent = exportStr + JSON.stringify(products, null, 2) + ';\n';
fs.writeFileSync(productsPath, newContent);

console.log("=== VALIDATION REPORT ===");
console.log("Total products found:", products.length);
console.log("Prices successfully matched & correct:", correctCount);
console.log("Mismatches found and corrected:", updatedCount);
console.log("Unknown variants / Need confirmation:", unknownVariants.length);
console.log("Additional products discovered:", newProducts.length);

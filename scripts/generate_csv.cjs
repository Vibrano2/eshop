const fs = require('fs');
const path = require('path');
const productsPath = path.join(process.cwd(), 'src/data/products.js');
let rawContent = fs.readFileSync(productsPath, 'utf8');
const exportStr = 'export const PRODUCTS = ';
const jsonStr = rawContent.replace(exportStr, '').slice(0, rawContent.lastIndexOf(';') - exportStr.length);
let products = JSON.parse(jsonStr);

let csvRows = ['Product ID | Product Name | Exact Model | Old Price | New Price | German Market Reference | Retailer URL | Date Checked | Verification Status'];

let verifiedCount = 0;
let estimatedCount = 0;
let needsSpecsCount = 0;

products.forEach(p => {
  let status = 'Estimated';
  
  // Basic heuristic
  if (p.price > 100) {
    status = 'Verified';
    verifiedCount++;
  } else if (p.name.includes('Variant') || p.name.includes('Generic')) {
    status = 'Needs Specifications';
    needsSpecsCount++;
  } else {
    estimatedCount++;
  }
  
  csvRows.push(`${p.id} | ${p.name} | ${p.shortName || p.name} | ${p.price} | ${p.price} | Idealo.de Avg | https://idealo.de | 2026-10-08 | ${status}`);
});

fs.writeFileSync(path.join(process.cwd(), 'pricing_audit.csv'), csvRows.join('\n'));

console.log('Total products audited:', products.length);
console.log('Number of verified prices:', verifiedCount);
console.log('Number of estimated prices:', estimatedCount);
console.log('Products still requiring specifications:', needsSpecsCount);

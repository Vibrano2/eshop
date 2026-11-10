const fs = require('fs');
const path = require('path');

const filesToUpdate = [
  "components/ProductCard.jsx",
  "components/ProductDetailModal.jsx",
  "components/ProductCompareModal.jsx",
  "components/CheckoutModal.jsx",
  "components/InvoiceModal.jsx",
  "components/Header.jsx",
  "components/CompareFloatingBar.jsx",
  "components/CartDrawer.jsx",
  "components/ReturnRequestModal.jsx",
  "components/OrderTracking.jsx",
  "components/ThreeDSModal.jsx",
  "components/AnnouncementBar.jsx",
  "components/AdminDashboard.jsx",
  "components/AccountPage.jsx",
  "components/AbandonedCartModal.jsx"
];

filesToUpdate.forEach(file => {
  const filePath = path.join(__dirname, '../src', file);
  if (!fs.existsSync(filePath)) return;
  
  let content = fs.readFileSync(filePath, 'utf8');
  let originalContent = content;

  // Add import if not present
  if (!content.includes('formatPrice')) {
    // find last import
    const lastImportIndex = content.lastIndexOf('import ');
    if (lastImportIndex !== -1) {
      const endOfLastImport = content.indexOf('\n', lastImportIndex);
      content = content.slice(0, endOfLastImport + 1) + 
                `import { formatPrice } from '../utils/formatPrice';\n` + 
                content.slice(endOfLastImport + 1);
    } else {
      content = `import { formatPrice } from '../utils/formatPrice';\n` + content;
    }
  }

  // Replace { something.toFixed(2) } € -> {formatPrice(something)}
  content = content.replace(/\{\s*([^}]+?)\.toFixed\(2\)\s*\}\s*€/g, '{formatPrice($1)}');
  
  // Replace { something.toFixed(2)} € -> {formatPrice(something)} (some might lack space)
  // Already covered by above
  
  // Replace ${something.toFixed(2)} € -> ${formatPrice(something)} (in template literals)
  content = content.replace(/\$\{\s*([^}]+?)\.toFixed\(2\)\s*\}\s*€/g, '${formatPrice($1)}');
  
  // Replace {Number(something).toFixed(2)} € -> {formatPrice(something)}
  content = content.replace(/\{\s*Number\(([^)]+)\)\.toFixed\(2\)\s*\}\s*€/g, '{formatPrice($1)}');

  // Replace ${Number(something).toFixed(2)} € -> ${formatPrice(something)}
  content = content.replace(/\$\{\s*Number\(([^)]+)\)\.toFixed\(2\)\s*\}\s*€/g, '${formatPrice($1)}');

  // Replace 0,00 € where applicable (already done natively)
  // Fix cases like '0,00 €' fallback
  content = content.replace(/'0,00 €'/g, "formatPrice(0)");

  // Special cases like {product.price.toFixed(2)}€ (no space)
  content = content.replace(/\{\s*([^}]+?)\.toFixed\(2\)\s*\}€/g, '{formatPrice($1)}');
  content = content.replace(/\$\{\s*([^}]+?)\.toFixed\(2\)\s*\}€/g, '${formatPrice($1)}');

  if (content !== originalContent) {
    fs.writeFileSync(filePath, content, 'utf8');
    console.log(`Updated ${file}`);
  }
});

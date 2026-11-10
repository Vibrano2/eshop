import fs from 'node:fs';
import path from 'node:path';

const svgPath = path.resolve(process.cwd(), 'public/logo.svg');
const outPngPath = path.resolve(process.cwd(), 'public/og-image.png');

const svg = fs.readFileSync(svgPath, 'utf8');
const match = svg.match(/base64,([A-Za-z0-9+/=]+)/);

if (match) {
  const buf = Buffer.from(match[1], 'base64');
  fs.writeFileSync(outPngPath, buf);
  console.log(`✅ Extracted brand PNG to ${outPngPath} (${buf.length} bytes)`);
} else {
  console.error('❌ Could not find base64 data in logo.svg');
}

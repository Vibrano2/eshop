import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const rootDir = process.cwd();
const tempDir = path.join(rootDir, 'temp_cpanel');
const zipFile = path.join(rootDir, 'cpanel-deploy.zip');
const coreZipFile = path.join(rootDir, 'cpanel-app-core.zip');
const imagesZipFile = path.join(rootDir, 'cpanel-products-images.zip');

console.log('📦 Preparing cPanel deployment packages...');

// Helper: recursive copy with optional filter
function copyDirSync(src, dest, filterFn = null) {
  fs.mkdirSync(dest, { recursive: true });
  const entries = fs.readdirSync(src, { withFileTypes: true });
  for (const entry of entries) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (filterFn && !filterFn(entry.name, srcPath)) continue;
    if (entry.isDirectory()) {
      copyDirSync(srcPath, destPath, filterFn);
    } else {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function createZip(sourceDirectory, destinationZip) {
  if (fs.existsSync(destinationZip)) {
    try { fs.rmSync(destinationZip, { force: true }); } catch {}
  }
  if (process.platform === 'win32') {
    try {
      execSync(`tar -a -c -f "${destinationZip}" -C "${sourceDirectory}" .`, { stdio: 'pipe' });
    } catch {
      execSync(`powershell -NoProfile -Command "Compress-Archive -Path '${sourceDirectory}/*' -DestinationPath '${destinationZip}' -Force"`, {
        stdio: 'pipe'
      });
    }
  } else {
    try {
      execSync(`tar -czf "${destinationZip}" -C "${sourceDirectory}" .`, { stdio: 'pipe' });
    } catch {
      execSync(`cd "${sourceDirectory}" && zip -r "${destinationZip}" .`, { stdio: 'pipe' });
    }
  }
}

// 1. Clean previous temp
if (fs.existsSync(tempDir)) fs.rmSync(tempDir, { recursive: true, force: true });
fs.mkdirSync(tempDir, { recursive: true });

try {
  // 2. Copy root configuration files.
  // .env.example is deliberately NOT shipped into the docroot package: env
  // values belong in the server environment, and the template only invites
  // a real .env to be dropped next to it. scripts/ and src/assets/ are
  // never copied by this packager (build-time only / dead weight).
  const rootFiles = ['app.js', 'package.json', 'package-lock.json'];
  for (const file of rootFiles) {
    const src = path.join(rootDir, file);
    if (fs.existsSync(src)) {
      fs.copyFileSync(src, path.join(tempDir, file));
    }
  }

  // Copy .htaccess to root for Apache / Passenger routing
  if (fs.existsSync(path.join(rootDir, 'public', '.htaccess'))) {
    fs.copyFileSync(path.join(rootDir, 'public', '.htaccess'), path.join(tempDir, '.htaccess'));
  }

  // 3. Copy dist (Frontend build) both into dist/ and directly into tempDir root for direct web serving
  if (fs.existsSync(path.join(rootDir, 'dist'))) {
    copyDirSync(path.join(rootDir, 'dist'), path.join(tempDir, 'dist'));
    // Also copy all dist files directly to tempDir root so index.html and assets/ live at document root
    copyDirSync(path.join(rootDir, 'dist'), tempDir, (name) => {
      if (['app.js', 'package.json', 'package-lock.json', '.env.example', '.env', '.htaccess'].includes(name)) {
        return false;
      }
      return true;
    });
  }

  // 4. Copy server (exclude databases and the test suite)
  if (fs.existsSync(path.join(rootDir, 'server'))) {
    copyDirSync(
      path.join(rootDir, 'server'),
      path.join(tempDir, 'server'),
      (name, srcPath) =>
        !name.endsWith('.db') &&
        !name.endsWith('.db-journal') &&
        !name.endsWith('.db-wal') &&
        !name.endsWith('.db-shm') &&
        !name.endsWith('.test.js') &&
        path.basename(path.dirname(srcPath)) !== 'test'
    );
  }

  // 5. Copy src/data for catalog sync (server/services/catalogSync.js imports
  // src/data/products.js at runtime, so the path must stay). It must be
  // blocked from direct HTTP access in public/.htaccess:
  //   RewriteRule ^src($|/) - [F,L]
  // (coordinator-owned file; see slice C report).
  if (fs.existsSync(path.join(rootDir, 'src', 'data'))) {
    copyDirSync(path.join(rootDir, 'src', 'data'), path.join(tempDir, 'src', 'data'));
  }

  // 6. Create complete single archive: cpanel-deploy.zip (no public duplication)
  console.log('🗜️ Compressing complete deployment into cpanel-deploy.zip...');
  createZip(tempDir, zipFile);
  const fullStats = fs.statSync(zipFile);
  console.log(`✅ cpanel-deploy.zip created: ${(fullStats.size / (1024 * 1024)).toFixed(2)} MB`);

  // 7. Create lightweight core archive: cpanel-app-core.zip (< 5 MB, code and all static HTML routes without heavy images)
  const coreTemp = path.join(rootDir, 'temp_cpanel_core');
  if (fs.existsSync(coreTemp)) fs.rmSync(coreTemp, { recursive: true, force: true });
  fs.mkdirSync(coreTemp, { recursive: true });

  copyDirSync(tempDir, coreTemp, (name, srcPath) => {
    // Exclude heavy image binaries inside products (both in root and in dist/products), but KEEP all HTML route pages and directories!
    if (srcPath.includes('products') && /\.(png|jpe?g|webp|gif|avif)$/i.test(name)) {
      return false;
    }
    return true;
  });

  console.log('🗜️ Compressing lightweight core app into cpanel-app-core.zip...');
  createZip(coreTemp, coreZipFile);
  const coreStats = fs.statSync(coreZipFile);
  console.log(`✅ cpanel-app-core.zip created: ${(coreStats.size / (1024 * 1024)).toFixed(2)} MB (fast upload!)`);
  fs.rmSync(coreTemp, { recursive: true, force: true });

  // 8. Create standalone images archive: cpanel-products-images.zip
  const imagesDist = path.join(rootDir, 'dist', 'products');
  if (fs.existsSync(imagesDist)) {
    console.log('🗜️ Compressing product images into cpanel-products-images.zip...');
    createZip(imagesDist, imagesZipFile);
    const imgStats = fs.statSync(imagesZipFile);
    console.log(`✅ cpanel-products-images.zip created: ${(imgStats.size / (1024 * 1024)).toFixed(2)} MB`);
  }

} finally {
  if (fs.existsSync(tempDir)) {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}


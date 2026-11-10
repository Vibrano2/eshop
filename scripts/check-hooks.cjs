const fs = require('fs');
const path = require('path');

function checkDir(dir) {
  const files = fs.readdirSync(dir);
  for (const f of files) {
    const full = path.join(dir, f);
    if (fs.statSync(full).isDirectory()) {
      checkDir(full);
    } else if (f.endsWith('.jsx') || f.endsWith('.js')) {
      const code = fs.readFileSync(full, 'utf8');
      
      // Extract all imports from 'react'
      const reactImportMatch = code.match(/import\s+(?:React\s*,\s*)?\{([^}]+)\}\s*from\s*['"]react['"]/s);
      const importedNames = new Set();
      if (reactImportMatch) {
        reactImportMatch[1].split(',').forEach(name => importedNames.add(name.trim()));
      }

      const hooks = ['useState', 'useEffect', 'useMemo', 'useRef', 'useCallback'];
      for (const h of hooks) {
        const callRegex = new RegExp('\\b' + h + '\\s*\\(', 'g');
        if (callRegex.test(code)) {
          const isDirectReact = code.includes('React.' + h);
          if (!importedNames.has(h) && !isDirectReact) {
            console.log('REAL MISSING HOOK:', h, 'in', full);
          }
        }
      }
    }
  }
}

checkDir('./src');
console.log('Accurate Hook Audit complete.');

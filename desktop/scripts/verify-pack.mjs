import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const FORBIDDEN_FILE_PATTERNS = [
  /(^|[\\/])config\.json$/i,
  /(^|[\\/])\.env(\..+)?$/i,
  /\.map$/i,
  /\.test\.[a-z]+$/i,
  /(^|[\\/])__tests__([\\/]|$)/i,
];

const TEXT_SCAN_EXTENSIONS = new Set([
  '.js',
  '.cjs',
  '.mjs',
  '.json',
  '.html',
  '.css',
  '.txt',
  '.asar',
]);

export function scanDirectoryForLeaks(rootDir) {
  const leaks = [];
  if (!fs.existsSync(rootDir)) {
    return { ok: false, leaks: [`No existe el directorio: ${rootDir}`] };
  }

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(rootDir, full);

      if (entry.isDirectory()) {
        if (/(^|[\\/])__tests__$/i.test(rel)) {
          leaks.push(`Directorio prohibido: ${rel}`);
          continue;
        }
        walk(full);
        continue;
      }

      if (FORBIDDEN_FILE_PATTERNS.some((re) => re.test(rel))) {
        leaks.push(`Archivo prohibido: ${rel}`);
        continue;
      }

      const ext = path.extname(entry.name).toLowerCase();
      if (TEXT_SCAN_EXTENSIONS.has(ext)) {
        try {
          const stat = fs.statSync(full);
          if (stat.size <= 30 * 1024 * 1024) {
            const buf = fs.readFileSync(full);
            if (buf.includes(Buffer.from('RGAPI-', 'utf8'))) {
              leaks.push(`Cadena RGAPI- detectada en: ${rel}`);
            }
          }
        } catch {
          // Ignorar archivos ilegibles
        }
      }
    }
  }

  walk(rootDir);
  return { ok: leaks.length === 0, leaks };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const releaseDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../release');
  const unpackedDir = path.join(releaseDir, 'win-unpacked');
  const result = scanDirectoryForLeaks(unpackedDir);
  if (!result.ok) {
    console.error('[verify-pack] FALLO: Se detectaron archivos o secretos prohibidos:');
    for (const l of result.leaks) console.error('  -', l);
    process.exit(1);
  }
  const exes = fs
    .readdirSync(releaseDir)
    .filter((f) => f.toLowerCase().endsWith('.exe'));
  console.log('[verify-pack] OK: Sin config.json, .env, .map, tests ni RGAPI- en el paquete.');
  for (const exe of exes) {
    const sizeMb = (fs.statSync(path.join(releaseDir, exe)).size / (1024 * 1024)).toFixed(2);
    console.log(`[verify-pack] Instalador: ${path.join(releaseDir, exe)} (${sizeMb} MB)`);
  }
}

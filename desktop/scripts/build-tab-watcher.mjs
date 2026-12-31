import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const desktopDir = path.resolve(scriptDir, '..');
const srcPath = path.join(desktopDir, 'native', 'TabWatcher.cs');
const distDir = path.join(desktopDir, 'dist');
const outPath = path.join(distDir, 'tab-watcher.exe');

if (process.platform !== 'win32') {
  console.log('[build-tab-watcher] Plataforma no-Windows — omitiendo tab-watcher.exe.');
  process.exit(0);
}

const cscCandidates = [
  'C:\\Windows\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe',
  'C:\\Windows\\Microsoft.NET\\Framework\\v4.0.30319\\csc.exe',
];

const cscPath = cscCandidates.find((p) => fs.existsSync(p));
if (!cscPath) {
  console.error('[build-tab-watcher] No se encontró csc.exe (.NET Framework 4.x).');
  process.exit(1);
}

if (!fs.existsSync(distDir)) {
  fs.mkdirSync(distDir, { recursive: true });
}

execFileSync(
  cscPath,
  ['/nologo', '/optimize', '/target:exe', `/out:${outPath}`, srcPath],
  { stdio: 'inherit' }
);

const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
console.log(`[build-tab-watcher] Compilado ${outPath} (${sizeKb} KB)`);

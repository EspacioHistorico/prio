import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function newestMtime(dir) {
  if (!fs.existsSync(dir)) return 0;
  let max = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist' || entry.name === '__tests__') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      const m = newestMtime(full);
      if (m > max) max = m;
    } else if (entry.isFile()) {
      const m = fs.statSync(full).mtimeMs;
      if (m > max) max = m;
    }
  }
  return max;
}

function fileMtime(filePath) {
  return fs.existsSync(filePath) ? fs.statSync(filePath).mtimeMs : 0;
}

const serverBuild = fileMtime(path.join(rootDir, 'server', 'dist', 'server', 'src', 'start.js'));
const clientBuild = fileMtime(path.join(rootDir, 'client', 'dist', 'index.html'));
const srcMax = Math.max(
  newestMtime(path.join(rootDir, 'server', 'src')),
  newestMtime(path.join(rootDir, 'client', 'src')),
  newestMtime(path.join(rootDir, 'shared'))
);

if (serverBuild === 0 || clientBuild === 0 || srcMax > Math.min(serverBuild, clientBuild)) {
  process.exit(1);
}
process.exit(0);

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UserConfig } from '../../shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_CONFIG: UserConfig = {
  lolInstallPath: 'C:\\Riot Games\\League of Legends',
  riotApiKey: '',
  region: 'LA2',
  summonerName: '',
  primaryRole: 'MIDDLE',
  championPool: ['Ahri', 'Orianna', 'Syndra', 'Lux', 'Viktor'],
  zenMode: true,
  targetElo: 'Esmeralda',
};

export function findRepoRoot(startDir: string = __dirname): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 8; i++) {
    const pkgPath = path.join(current, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { name?: string };
        if (pkg.name === 'prio') {
          return current;
        }
      } catch {
        // Seguir buscando hacia arriba
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir, '../..');
}

export function resolveDataDir(startDir: string = __dirname): string {
  const override = process.env.PRIO_DATA_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(findRepoRoot(startDir), 'data');
}

export function getDataDir(): string {
  return resolveDataDir(__dirname);
}

export const DATA_DIR = resolveDataDir(__dirname);

export function migrateLegacyDataIfNeeded(
  dataDir: string = getDataDir(),
  repoRoot: string = findRepoRoot(__dirname)
): void {
  const legacyDir = path.join(repoRoot, 'server', 'dist', 'data');
  if (path.resolve(legacyDir) === path.resolve(dataDir)) return;
  if (!fs.existsSync(legacyDir)) return;

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  for (const filename of ['config.json', 'ddragon-cache.json']) {
    const target = path.join(dataDir, filename);
    const source = path.join(legacyDir, filename);
    if (!fs.existsSync(target) && fs.existsSync(source)) {
      try {
        fs.copyFileSync(source, target);
        console.log(`[config] Migrado ${filename} desde server/dist/data hacia ${dataDir} (original conservado).`);
      } catch (err) {
        console.warn(`[config] No se pudo copiar ${filename}:`, err);
      }
    }
  }
}

export function ensureDataDir(): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadConfig(): UserConfig {
  const dir = getDataDir();
  migrateLegacyDataIfNeeded(dir);
  ensureDataDir();
  const configPath = path.join(dir, 'config.json');
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<UserConfig>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Esquema de config.json inválido');
      }
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        championPool:
          Array.isArray(parsed.championPool) && parsed.championPool.length > 0
            ? parsed.championPool
            : DEFAULT_CONFIG.championPool,
      };
    }
  } catch (err) {
    console.warn('[config] Error leyendo config.json, respaldando como .corrupt y usando valores por defecto:', err);
    try {
      if (fs.existsSync(configPath)) {
        const corruptPath = `${configPath}.corrupt`;
        if (fs.existsSync(corruptPath)) fs.unlinkSync(corruptPath);
        fs.renameSync(configPath, corruptPath);
      }
    } catch {
      // No bloquear arranque
    }
  }
  saveConfig(DEFAULT_CONFIG);
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(next: UserConfig): UserConfig {
  const dir = getDataDir();
  ensureDataDir();
  const configPath = path.join(dir, 'config.json');
  const normalized: UserConfig = {
    ...DEFAULT_CONFIG,
    ...next,
    championPool: Array.from(
      new Set(
        (next.championPool || [])
          .map((c) => c.trim())
          .filter(Boolean)
      )
    ),
  };
  const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(normalized, null, 2), 'utf8');
  fs.renameSync(tmpPath, configPath);
  return normalized;
}

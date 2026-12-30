import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { UserConfig } from '../../shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const DATA_DIR = path.resolve(__dirname, '../../data');
const CONFIG_PATH = path.join(DATA_DIR, 'config.json');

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

export function ensureDataDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function loadConfig(): UserConfig {
  ensureDataDir();
  try {
    if (fs.existsSync(CONFIG_PATH)) {
      const raw = fs.readFileSync(CONFIG_PATH, 'utf8');
      const parsed = JSON.parse(raw) as Partial<UserConfig>;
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
    console.warn('[config] Error leyendo config.json, usando valores por defecto:', err);
  }
  saveConfig(DEFAULT_CONFIG);
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(next: UserConfig): UserConfig {
  ensureDataDir();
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
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(normalized, null, 2), 'utf8');
  return normalized;
}

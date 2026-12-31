import fs from 'node:fs';
import path from 'node:path';
import type { Role, RunePagePayload } from '../../../shared/types.js';
import { ensureDataDir, getDataDir } from '../config.js';
import { lcuRequest, readLockfile, type LcuCredentials } from '../connectors/lcu.js';

const VALID_STYLES = new Set([8000, 8100, 8200, 8300, 8400]);

const KEYSTONE_NAMES: Record<number, string> = {
  8005: 'Ataque Intensificado',
  8008: 'Cadencia Letal',
  8010: 'Conquistador',
  8021: 'Pies Veloces',
  8112: 'Electrocutar',
  8128: 'Cosecha Oscura',
  9923: 'Lluvia de Cuchillas',
  8214: 'Invocar a Aery',
  8229: 'Cometa Arcano',
  8230: 'Fase Veloz',
  8351: 'Aumento Glacial',
  8360: 'Libro de Hechizos',
  8369: 'Primer Golpe',
  8437: 'Garras del Inmortal',
  8439: 'Réplica',
  8465: 'Guardián',
};

const STYLE_NAMES: Record<number, string> = {
  8000: 'Precisión',
  8100: 'Dominación',
  8200: 'Brujería',
  8300: 'Inspiración',
  8400: 'Valor',
};

interface RawRecommendedPage {
  primaryPerkStyleId?: number;
  secondaryPerkStyleId?: number;
  perks?: { id?: number; name?: string }[];
  selectedPerkIds?: number[];
  keystone?: { id?: number; name?: string };
  position?: string;
}

const memCache = new Map<string, RunePagePayload[]>();
const inFlight = new Set<string>();
let loadedFromDisk = false;

function getCacheFilePath(): string {
  return path.join(getDataDir(), 'lcu-runes-cache.json');
}

function ensureLoaded(): void {
  if (loadedFromDisk) return;
  loadedFromDisk = true;
  try {
    const file = getCacheFilePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, RunePagePayload[]>;
      if (parsed && typeof parsed === 'object') {
        for (const [k, v] of Object.entries(parsed)) {
          if (Array.isArray(v)) memCache.set(k, v);
        }
      }
    }
  } catch {
    // caché opcional; fallo silencioso
  }
}

function persistCache(): void {
  try {
    ensureDataDir();
    const obj: Record<string, RunePagePayload[]> = {};
    for (const [k, v] of memCache.entries()) {
      obj[k] = v;
    }
    const file = getCacheFilePath();
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    // fallo silencioso
  }
}

export function clearLiveRuneCacheForTest(): void {
  memCache.clear();
  inFlight.clear();
  loadedFromDisk = true;
}

export function getCachedLcuRecommendedRunes(
  championId: number,
  role: Role,
  patch: string
): RunePagePayload[] {
  ensureLoaded();
  return memCache.get(`${patch}:${championId}:${role}`) || [];
}

function parseRecommendedPages(raw: unknown, patch: string): RunePagePayload[] {
  if (!Array.isArray(raw)) return [];
  const out: RunePagePayload[] = [];
  const seenKeystones = new Set<string>();

  for (const item of raw as RawRecommendedPage[]) {
    if (!item || typeof item !== 'object') continue;
    const primaryStyleId = Number(item.primaryPerkStyleId);
    const subStyleId = Number(item.secondaryPerkStyleId);
    if (!VALID_STYLES.has(primaryStyleId) || !VALID_STYLES.has(subStyleId)) continue;

    let selectedPerkIds: number[] = [];
    if (Array.isArray(item.selectedPerkIds) && item.selectedPerkIds.length === 9) {
      selectedPerkIds = item.selectedPerkIds.map(Number).filter((n) => Number.isFinite(n) && n > 0);
    } else if (Array.isArray(item.perks) && item.perks.length === 9) {
      selectedPerkIds = item.perks
        .map((p) => Number(p?.id))
        .filter((n) => Number.isFinite(n) && n > 0);
    }
    if (selectedPerkIds.length !== 9) continue;

    const keystoneId = item.keystone?.id ?? selectedPerkIds[0];
    const sig = `${primaryStyleId}:${subStyleId}:${keystoneId}`;
    if (seenKeystones.has(sig)) continue;
    seenKeystones.add(sig);

    const keystoneName =
      KEYSTONE_NAMES[keystoneId] || item.keystone?.name?.trim() || 'Runa Riot';
    const secondaryName = STYLE_NAMES[subStyleId] || 'Secundaria';

    out.push({
      name: `Prio - Riot Parche ${patch}`,
      primaryStyleId,
      subStyleId,
      selectedPerkIds,
      keystoneName,
      secondaryName,
      reason: `Página oficial recomendada por Riot en el cliente (Parche ${patch}).`,
    });

    if (out.length >= 2) break;
  }

  return out;
}

export interface LiveRuneSyncDeps {
  creds?: LcuCredentials | null;
  requestFn?: typeof lcuRequest;
  skipDiskPersist?: boolean;
}

export async function fetchLcuRecommendedRunes(
  lolInstallPath: string,
  championId: number,
  role: Role,
  patch: string,
  deps?: LiveRuneSyncDeps
): Promise<RunePagePayload[]> {
  if (!championId || championId <= 0) return [];
  ensureLoaded();
  const cacheKey = `${patch}:${championId}:${role}`;
  const cached = memCache.get(cacheKey);
  if (cached) return cached;

  const creds = deps?.creds !== undefined ? deps.creds : readLockfile(lolInstallPath);
  if (!creds) return [];

  const reqFn = deps?.requestFn ?? lcuRequest;
  if (inFlight.has(cacheKey)) return [];
  inFlight.add(cacheKey);

  try {
    const pos = role || 'MIDDLE';
    const data = await reqFn(
      creds,
      'GET',
      `/lol-perks/v1/recommended-pages/champion/${championId}/position/${pos}/map/11`
    );
    const pages = parseRecommendedPages(data, patch);
    if (pages.length > 0) {
      memCache.set(cacheKey, pages);
      if (!deps?.skipDiskPersist) persistCache();
    }
    return pages;
  } catch {
    return [];
  } finally {
    inFlight.delete(cacheKey);
  }
}

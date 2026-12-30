import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { LpHistoryPoint, MatchSummary, PlayerProfile } from '../../../shared/types.js';
import { getDataDir } from '../config.js';

export interface ProfileStoreData {
  schemaVersion: 1;
  updatedAt: string;
  accountKey?: string;
  riotApiPuuid?: string;
  riotApiKeyHash?: string;
  prioItemSetUid?: string;
  profile: PlayerProfile | null;
  matches: MatchSummary[];
  lpHistory?: LpHistoryPoint[];
}

export function canonicalGameId(rawId: string | number): string {
  const str = String(rawId || '').trim();
  const digits = str.match(/\d+$/);
  return digits ? digits[0] : str.replace(/[^0-9]/g, '');
}

export function profileHash(accountKey: string): string {
  return crypto.createHash('sha256').update(accountKey).digest('hex').slice(0, 16);
}

function getProfilesDir(): string {
  return path.join(getDataDir(), 'profiles');
}

function getProfilePath(accountKey: string): string {
  return path.join(getProfilesDir(), `${profileHash(accountKey)}.json`);
}

function emptyStore(): ProfileStoreData {
  return {
    schemaVersion: 1,
    updatedAt: new Date(0).toISOString(),
    profile: null,
    matches: [],
  };
}

export function loadProfileStore(accountKey: string): ProfileStoreData {
  const filePath = getProfilePath(accountKey);
  if (!fs.existsSync(filePath)) return emptyStore();

  try {
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw) as Partial<ProfileStoreData>;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.matches)) {
      throw new Error('Esquema de perfil inválido');
    }
    return {
      schemaVersion: 1,
      updatedAt: parsed.updatedAt || new Date().toISOString(),
      accountKey: parsed.accountKey || accountKey,
      riotApiPuuid: parsed.riotApiPuuid,
      riotApiKeyHash: parsed.riotApiKeyHash,
      prioItemSetUid: parsed.prioItemSetUid,
      profile: parsed.profile || null,
      matches: parsed.matches,
      lpHistory: Array.isArray(parsed.lpHistory) ? parsed.lpHistory : [],
    };
  } catch (err) {
    console.warn(`[matchStore] Archivo corrupto detectado (${filePath}), renombrando a .corrupt:`, err);
    try {
      const corruptPath = `${filePath}.corrupt`;
      if (fs.existsSync(corruptPath)) fs.unlinkSync(corruptPath);
      fs.renameSync(filePath, corruptPath);
    } catch {
      // No bloquear arranque
    }
    return emptyStore();
  }
}

export function saveProfileStoreAtomic(accountKey: string, data: ProfileStoreData): void {
  const dir = getProfilesDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const targetPath = getProfilePath(accountKey);
  const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.tmp`;
  const payload: ProfileStoreData = {
    schemaVersion: 1,
    updatedAt: new Date().toISOString(),
    accountKey: data.accountKey || accountKey,
    ...(data.riotApiPuuid ? { riotApiPuuid: data.riotApiPuuid } : {}),
    ...(data.riotApiKeyHash ? { riotApiKeyHash: data.riotApiKeyHash } : {}),
    ...(data.prioItemSetUid ? { prioItemSetUid: data.prioItemSetUid } : {}),
    profile: data.profile,
    matches: data.matches,
    ...(data.lpHistory && data.lpHistory.length > 0 ? { lpHistory: data.lpHistory } : {}),
  };
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, targetPath);
}

export function mergeMatches(
  existing: MatchSummary[],
  incoming: MatchSummary[],
  maxCount = 300
): { matches: MatchSummary[]; added: number } {
  const byId = new Map<string, MatchSummary>();
  let added = 0;

  for (const m of existing) {
    const id = canonicalGameId(m.gameId);
    if (!id) continue;
    byId.set(id, { ...m, gameId: id });
  }

  for (const m of incoming) {
    const id = canonicalGameId(m.gameId);
    if (!id) continue;
    const prev = byId.get(id);
    if (!prev) {
      added += 1;
      byId.set(id, { ...m, gameId: id });
      continue;
    }

    // Preservar roleConfidence 'high' sobre 'low' y datos más ricos
    const keepPrevRole =
      prev.roleConfidence === 'high' &&
      prev.role !== null &&
      (m.roleConfidence === 'low' || m.role === null);

    byId.set(id, {
      ...prev,
      ...m,
      gameId: id,
      role: keepPrevRole ? prev.role : (m.role ?? prev.role),
      roleConfidence: keepPrevRole ? prev.roleConfidence : m.roleConfidence,
      championName: m.championName || prev.championName,
      championKey: m.championKey || prev.championKey,
      championIconUrl: m.championIconUrl || prev.championIconUrl,
      itemIds: m.itemIds.length > 0 ? m.itemIds : prev.itemIds,
    });
  }

  const sorted = Array.from(byId.values())
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
    .slice(0, maxCount);

  return { matches: sorted, added };
}

export function findLatestStoredProfile(): {
  filePath: string;
  data: ProfileStoreData;
} | null {
  const dir = getProfilesDir();
  if (!fs.existsSync(dir)) return null;

  let latest: { filePath: string; mtimeMs: number; data: ProfileStoreData } | null = null;
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.json') || file.endsWith('.corrupt')) continue;
    const full = path.join(dir, file);
    try {
      const stat = fs.statSync(full);
      const parsed = JSON.parse(fs.readFileSync(full, 'utf8')) as ProfileStoreData;
      if (!parsed || !Array.isArray(parsed.matches)) continue;
      if (!latest || stat.mtimeMs > latest.mtimeMs) {
        latest = { filePath: full, mtimeMs: stat.mtimeMs, data: parsed };
      }
    } catch {
      // Ignorar corrupto al buscar el más reciente
    }
  }
  return latest ? { filePath: latest.filePath, data: latest.data } : null;
}

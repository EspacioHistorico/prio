import type { RiotRegion, Role } from '../../../shared/types.js';

export const DEFAULT_PRIO_CLOUD_URL = 'https://cloud-meta-worker-production.up.railway.app';

export interface CloudTierStat {
  championId: number;
  role: Role;
  games: number;
  wins: number;
  winRate: number;
  pickRate: number;
  tier: 'S+' | 'S' | 'A' | 'B';
}

export interface CloudScoutPlayer {
  riotId: string;
  level?: number | null;
  tier: string;
  rank: string | null;
  lp: number;
  wins: number;
  losses: number;
  winRate: number | null;
  hotStreak: boolean;
}

export interface CloudConnectionStatus {
  url: string | null;
  connected: boolean;
  tierEntries: number;
  sampleMatches: number;
  lastSyncAt: string | null;
}

const tierStatsMap = new Map<string, CloudTierStat>();
let tierUpdatedAt: string | null = null;
let tierSampleMatches = 0;
let cloudConnected = false;

const scoutCache = new Map<string, { at: number; data: CloudScoutPlayer[] }>();
const SCOUT_CACHE_MS = 5 * 60 * 1000;

export function getCloudBaseUrl(): string {
  const envUrl = process.env.PRIO_CLOUD_URL?.trim();
  if (envUrl === 'off' || envUrl === 'none' || envUrl === '0') return '';
  if (envUrl) return envUrl.replace(/\/+$/, '');
  if (process.env.VITEST) return '';
  return DEFAULT_PRIO_CLOUD_URL;
}

export function injectCloudTierStatsForTest(entries: CloudTierStat[], updatedAt?: string): void {
  tierStatsMap.clear();
  for (const e of entries) {
    tierStatsMap.set(`${e.championId}::${e.role}`, e);
  }
  tierSampleMatches = entries.reduce((sum, e) => sum + e.games, 0);
  tierUpdatedAt = updatedAt || new Date().toISOString();
  cloudConnected = true;
}

export function clearCloudTierStatsForTest(): void {
  tierStatsMap.clear();
  tierSampleMatches = 0;
  tierUpdatedAt = null;
  cloudConnected = false;
  scoutCache.clear();
}

export function getCloudTierStat(championId: number, role: Role): CloudTierStat | null {
  return tierStatsMap.get(`${championId}::${role}`) || null;
}

export function getCloudConnectionStatus(): CloudConnectionStatus {
  const url = getCloudBaseUrl();
  return {
    url: url || null,
    connected: cloudConnected,
    tierEntries: tierStatsMap.size,
    sampleMatches: tierSampleMatches,
    lastSyncAt: tierUpdatedAt,
  };
}

export async function syncCloudTierStats(opts?: {
  baseUrl?: string;
  fetchFn?: typeof fetch;
}): Promise<{ ok: boolean; count: number; updatedAt: string | null }> {
  const baseUrl = (opts?.baseUrl ?? getCloudBaseUrl()).replace(/\/+$/, '');
  if (!baseUrl) return { ok: false, count: 0, updatedAt: null };

  const fetchImpl = opts?.fetchFn ?? fetch;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetchImpl(`${baseUrl}/tier-list.json`, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);

    const data = (await res.json()) as {
      updatedAt?: string | null;
      sampleMatches?: number;
      entries?: CloudTierStat[];
    };

    cloudConnected = true;
    const entries = Array.isArray(data.entries) ? data.entries : [];
    tierStatsMap.clear();
    for (const e of entries) {
      if (e && typeof e.championId === 'number' && e.role) {
        tierStatsMap.set(`${e.championId}::${e.role}`, e);
      }
    }
    tierSampleMatches = typeof data.sampleMatches === 'number' ? data.sampleMatches : 0;
    tierUpdatedAt = data.updatedAt ?? new Date().toISOString();
    return { ok: true, count: tierStatsMap.size, updatedAt: tierUpdatedAt };
  } catch {
    cloudConnected = false;
    return { ok: false, count: tierStatsMap.size, updatedAt: tierUpdatedAt };
  }
}

export async function scoutPlayersViaCloud(
  region: RiotRegion,
  riotIds: string[],
  opts?: { baseUrl?: string; fetchFn?: typeof fetch }
): Promise<CloudScoutPlayer[]> {
  const cleanIds = riotIds.map((s) => s.trim()).filter(Boolean).slice(0, 10);
  if (cleanIds.length === 0) return [];

  const baseUrl = (opts?.baseUrl ?? getCloudBaseUrl()).replace(/\/+$/, '');
  if (!baseUrl) return [];

  const cacheKey = `${region}:${cleanIds.map((s) => s.toLowerCase()).sort().join(',')}`;
  const cached = scoutCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SCOUT_CACHE_MS) {
    return cached.data;
  }

  const fetchImpl = opts?.fetchFn ?? fetch;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const url = `${baseUrl}/api/scout?region=${encodeURIComponent(region)}&names=${encodeURIComponent(cleanIds.join(','))}`;
    const res = await fetchImpl(url, { signal: controller.signal });
    clearTimeout(timer);
    if (!res.ok) return [];
    const payload = (await res.json()) as { players?: CloudScoutPlayer[] };
    const players = Array.isArray(payload.players) ? payload.players : [];
    if (players.length > 0) {
      scoutCache.set(cacheKey, { at: Date.now(), data: players });
    }
    return players;
  } catch {
    return [];
  }
}

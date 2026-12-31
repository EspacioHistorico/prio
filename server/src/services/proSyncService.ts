import fs from 'node:fs';
import path from 'node:path';
import type {
  LiveProMatchBuild,
  ProSyncStatus,
  RiotRegion,
  Role,
  RunePagePayload,
  UserConfig,
} from '../../../shared/types.js';
import { ensureDataDir, getDataDir } from '../config.js';
import { getItemById, getPatchVersion, refreshDDragonCache } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';
import { getCloudBaseUrl } from './cloudMetaClient.js';

const BOOTS_IDS = new Set([3006, 3009, 3020, 3047, 3111, 3117, 3158, 3013, 3170, 3171, 3172, 3173, 3174, 3175, 3176]);
const VALID_ROLES = new Set<Role>(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']);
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

const PLATFORM_MAP: Record<RiotRegion, string> = {
  LA1: 'la1',
  LA2: 'la2',
  BR1: 'br1',
  NA1: 'na1',
  EUW1: 'euw1',
  KR: 'kr',
};

const ROUTING_MAP: Record<RiotRegion, 'americas' | 'europe' | 'asia'> = {
  LA1: 'americas',
  LA2: 'americas',
  BR1: 'americas',
  NA1: 'americas',
  EUW1: 'europe',
  KR: 'asia',
};

interface ProStoreData {
  updatedAt: string | null;
  source: 'riot_api' | 'cloud_feed' | 'local';
  patch: string;
  records: LiveProMatchBuild[];
}

let store: ProStoreData = {
  updatedAt: null,
  source: 'local',
  patch: '16.24.1',
  records: [],
};
let loaded = false;
let syncing = false;
let lastMessage: string | undefined;

function getStorePath(): string {
  return path.join(getDataDir(), 'live-pro-builds.json');
}

function ensureLoaded(): void {
  if (loaded) return;
  loaded = true;
  try {
    const file = getStorePath();
    if (fs.existsSync(file)) {
      const parsed = JSON.parse(fs.readFileSync(file, 'utf8')) as Partial<ProStoreData>;
      if (parsed && Array.isArray(parsed.records)) {
        store = {
          updatedAt: parsed.updatedAt ?? null,
          source: parsed.source ?? 'local',
          patch: parsed.patch || getPatchVersion(),
          records: parsed.records.slice(0, 400),
        };
      }
    }
  } catch {
    // inicio limpio si el archivo no existe o está dañado
  }
}

function persistStore(): void {
  try {
    ensureDataDir();
    const file = getStorePath();
    const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(store), 'utf8');
    fs.renameSync(tmp, file);
  } catch {
    // fallo silencioso en disco
  }
}

export function injectLiveProBuildsForTest(records: LiveProMatchBuild[]): void {
  loaded = true;
  store = {
    updatedAt: new Date().toISOString(),
    source: 'riot_api',
    patch: getPatchVersion(),
    records: [...records],
  };
}

export function clearLiveProBuildsForTest(): void {
  loaded = true;
  store = {
    updatedAt: null,
    source: 'local',
    patch: getPatchVersion(),
    records: [],
  };
}

export function getProSyncStatus(): ProSyncStatus {
  ensureLoaded();
  const champs = new Set(store.records.map((r) => r.championKey));
  return {
    updatedAt: store.updatedAt,
    totalRecords: store.records.length,
    championsCovered: champs.size,
    source: store.source,
    patch: store.patch || getPatchVersion(),
    syncing,
    lastMessage,
  };
}

export function getLiveProBuildsForChampion(
  championKey: string,
  role?: Role
): LiveProMatchBuild[] {
  ensureLoaded();
  const norm = championKey.toLowerCase();
  const matches = store.records.filter(
    (r) =>
      r.championKey.toLowerCase() === norm &&
      (!role || r.role === role)
  );
  if (matches.length > 0) return matches.slice(0, 3);
  return store.records.filter((r) => r.championKey.toLowerCase() === norm).slice(0, 2);
}

interface RawMatchV5ParticipantForPro {
  puuid?: string;
  riotIdGameName?: string;
  summonerName?: string;
  championId?: number;
  championName?: string;
  teamId?: number;
  teamPosition?: string;
  win?: boolean;
  kills?: number;
  deaths?: number;
  assists?: number;
  item0?: number;
  item1?: number;
  item2?: number;
  item3?: number;
  item4?: number;
  item5?: number;
  summoner1Id?: number;
  summoner2Id?: number;
  perks?: {
    statPerks?: { offense?: number; flex?: number; defense?: number };
    styles?: { style?: number; selections?: { perk?: number }[] }[];
  };
}

export interface RawMatchV5ForPro {
  metadata?: { matchId?: string };
  info?: {
    gameVersion?: string;
    gameCreation?: number;
    participants?: RawMatchV5ParticipantForPro[];
  };
}

export function extractLiveProBuildFromMatch(
  raw: RawMatchV5ForPro,
  targetPuuid: string,
  playerLabel: string,
  regionLabel: string,
  source: 'Riot Match-V5' | 'Cloud Feed' = 'Riot Match-V5'
): LiveProMatchBuild | null {
  const parts = raw.info?.participants;
  if (!Array.isArray(parts) || parts.length === 0) return null;
  const me = parts.find((p) => p.puuid === targetPuuid);
  if (!me) return null;

  const champMeta = resolveChampion(me.championId || me.championName, { warn: false });
  if (!champMeta) return null;

  const tp = (me.teamPosition || '').toUpperCase() as Role;
  const role: Role = VALID_ROLES.has(tp) ? tp : champMeta.roles[0] || 'MIDDLE';

  // Runas reales de 9 perks
  const styles = me.perks?.styles;
  if (!Array.isArray(styles) || styles.length < 2) return null;
  const primaryStyleId = Number(styles[0]?.style);
  const subStyleId = Number(styles[1]?.style);
  if (!VALID_STYLES.has(primaryStyleId) || !VALID_STYLES.has(subStyleId)) return null;

  const pSel = (styles[0]?.selections || []).map((s) => Number(s.perk)).filter((n) => n > 0);
  const sSel = (styles[1]?.selections || []).map((s) => Number(s.perk)).filter((n) => n > 0);
  const stat = me.perks?.statPerks;
  const shards = [
    Number(stat?.offense || 5008),
    Number(stat?.flex || 5008),
    Number(stat?.defense || 5001),
  ];
  const selectedPerkIds = [...pSel.slice(0, 4), ...sSel.slice(0, 2), ...shards];
  if (selectedPerkIds.length !== 9) return null;

  // Ítems reales completados y botas
  const rawItems = [me.item0, me.item1, me.item2, me.item3, me.item4, me.item5]
    .map((n) => Number(n || 0))
    .filter((id) => id > 0);

  let bootsItem = champMeta.bootsItem;
  const coreItems: number[] = [];
  for (const id of rawItems) {
    if (BOOTS_IDS.has(id)) {
      bootsItem = id;
      continue;
    }
    const info = getItemById(id);
    if (info && info.cost >= 2000 && info.purchasable !== false && info.map11 !== false) {
      if (!coreItems.includes(id)) coreItems.push(id);
    }
  }
  if (coreItems.length < 2) return null;

  const enemy = parts.find(
    (p) => p.teamId !== me.teamId && (p.teamPosition || '').toUpperCase() === role
  );
  const enemyMeta = enemy ? resolveChampion(enemy.championId || enemy.championName, { warn: false }) : null;

  const s1 = Number(me.summoner1Id || 0);
  const s2 = Number(me.summoner2Id || 0);
  const spellPair: [number, number] | undefined =
    s1 > 0 && s2 > 0 && s1 !== s2 ? [s1, s2] : undefined;

  const gv = (raw.info?.gameVersion || '').split('.').slice(0, 2).join('.');
  const patch = gv ? `${gv}.1` : getPatchVersion();
  const ksId = selectedPerkIds[0];
  const runePage: RunePagePayload = {
    name: `Prio - ${champMeta.name} (${playerLabel})`,
    primaryStyleId,
    subStyleId,
    selectedPerkIds,
    keystoneName: KEYSTONE_NAMES[ksId] || 'Runa Pro',
    secondaryName: STYLE_NAMES[subStyleId] || 'Secundaria',
    reason: `Partida real de ${playerLabel} (${regionLabel}) · ${me.win ? 'Victoria' : 'Derrota'} ${me.kills ?? 0}/${me.deaths ?? 0}/${me.assists ?? 0}.`,
  };

  return {
    id: `live_${raw.metadata?.matchId || Date.now()}_${champMeta.key}`,
    player: playerLabel,
    region: regionLabel,
    championId: champMeta.key,
    championKey: champMeta.id,
    role,
    enemyChampion: enemyMeta?.name ?? null,
    kda: `${me.kills ?? 0}/${me.deaths ?? 0}/${me.assists ?? 0}`,
    win: Boolean(me.win),
    playedAt: raw.info?.gameCreation
      ? new Date(raw.info.gameCreation).toISOString()
      : new Date().toISOString(),
    patch,
    coreItems: coreItems.slice(0, 4),
    bootsItem,
    runePage,
    spellPair,
    source,
  };
}

function mergeRecords(incoming: LiveProMatchBuild[], source: 'riot_api' | 'cloud_feed'): void {
  const byId = new Map<string, LiveProMatchBuild>();
  for (const r of [...incoming, ...store.records]) {
    if (!byId.has(r.id)) byId.set(r.id, r);
  }
  const merged = Array.from(byId.values())
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt))
    .slice(0, 400);
  store = {
    updatedAt: new Date().toISOString(),
    source,
    patch: getPatchVersion(),
    records: merged,
  };
  persistStore();
}

function normalizeIncomingCloudRecord(raw: Record<string, unknown>): LiveProMatchBuild | null {
  // 1. Formato completo LiveProMatchBuild
  if (raw.runePage && typeof raw.runePage === 'object' && typeof raw.championKey === 'string') {
    const r = raw as unknown as LiveProMatchBuild;
    if (Array.isArray(r.coreItems) && r.coreItems.length >= 2) return r;
  }

  // 2. Formato compacto del Cloud Meta Worker v2
  const champRef = raw.championId ?? raw.championName;
  const champMeta = resolveChampion(champRef as string | number, { warn: false });
  if (!champMeta) return null;

  const selectedPerkIds = Array.isArray(raw.selectedPerkIds)
    ? raw.selectedPerkIds.map((n) => Number(n)).filter((n) => Number.isFinite(n) && n > 0)
    : [];
  const primaryStyleId = Number(raw.primaryStyleId);
  const subStyleId = Number(raw.subStyleId);
  if (selectedPerkIds.length !== 9 || !VALID_STYLES.has(primaryStyleId) || !VALID_STYLES.has(subStyleId)) {
    return null;
  }

  const coreItems = Array.isArray(raw.coreItems)
    ? raw.coreItems.map((n) => Number(n)).filter((n) => n > 0).slice(0, 4)
    : [];
  if (coreItems.length < 2) return null;

  const rawRole = String(raw.role || '').toUpperCase() as Role;
  const role: Role = VALID_ROLES.has(rawRole) ? rawRole : champMeta.roles[0] || 'MIDDLE';
  const player = String(raw.playerName || raw.player || 'KR Challenger').trim();
  const region = String(raw.region || 'KR CH').trim();
  const ksId = selectedPerkIds[0];
  const bootsItem = Number(raw.bootsItem) > 0 ? Number(raw.bootsItem) : champMeta.bootsItem;
  const kda = String(raw.kda || '0/0/0');
  const win = Boolean(raw.win);
  const patch = String(raw.patch || getPatchVersion());

  const runePage: RunePagePayload = {
    name: `Prio - ${champMeta.name} (${player})`,
    primaryStyleId,
    subStyleId,
    selectedPerkIds,
    keystoneName: KEYSTONE_NAMES[ksId] || 'Runa Pro',
    secondaryName: STYLE_NAMES[subStyleId] || 'Secundaria',
    reason: `Partida real de ${player} (${region}) · ${win ? 'Victoria' : 'Derrota'} ${kda}.`,
  };

  return {
    id: String(raw.id || `cloud_${champMeta.key}_${Date.now()}`),
    player,
    region,
    championId: champMeta.key,
    championKey: champMeta.id,
    role,
    enemyChampion: typeof raw.enemyChampionName === 'string' && raw.enemyChampionName ? raw.enemyChampionName : null,
    kda,
    win,
    playedAt: typeof raw.playedAt === 'string' ? raw.playedAt : new Date().toISOString(),
    patch,
    coreItems,
    bootsItem,
    runePage,
    source: 'Cloud Feed',
  };
}

export async function syncProBuildsFromCloudFeed(
  feedUrl: string,
  opts?: { fetchFn?: typeof fetch }
): Promise<ProSyncStatus> {
  ensureLoaded();
  syncing = true;
  const fetchImpl = opts?.fetchFn ?? fetch;
  try {
    const controller = new AbortController();
    const t = setTimeout(() => controller.abort(), 6000);
    const res = await fetchImpl(feedUrl, { signal: controller.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const payload = (await res.json()) as { records?: Record<string, unknown>[] };
    const normalized = Array.isArray(payload.records)
      ? payload.records
          .map((item) => normalizeIncomingCloudRecord(item))
          .filter((item): item is LiveProMatchBuild => item !== null)
      : [];

    if (normalized.length > 0) {
      mergeRecords(normalized, 'cloud_feed');
      lastMessage = `Sincronizadas ${normalized.length} partidas Pro en vivo desde Prio Cloud.`;
    } else {
      lastMessage = `Meta Parche ${getPatchVersion()} al día · Prio Cloud conectado.`;
    }
  } catch (err) {
    lastMessage = err instanceof Error ? err.message : 'No se pudo conectar al Cloud Feed.';
  } finally {
    syncing = false;
  }
  return getProSyncStatus();
}

export async function syncProBuildsFromRiot(
  config: UserConfig,
  opts?: { fetchFn?: typeof fetch }
): Promise<ProSyncStatus> {
  ensureLoaded();
  if (syncing) return getProSyncStatus();

  const defaultFeed = getCloudBaseUrl() ? `${getCloudBaseUrl()}/pro-builds.json` : '';
  const cloudUrl = process.env.PRIO_META_FEED_URL?.trim() || defaultFeed;
  if (cloudUrl) {
    return syncProBuildsFromCloudFeed(cloudUrl, opts);
  }

  const key = config.riotApiKey?.trim();
  if (!key) {
    try {
      await refreshDDragonCache();
    } catch {
      // silencioso offline
    }
    const patch = getPatchVersion();
    lastMessage = `Meta Parche ${patch} al día · Builds Pro y OTP activas automáticamente.`;
    return getProSyncStatus();
  }

  const fetchImpl = opts?.fetchFn ?? fetch;
  const region: RiotRegion = config.region || 'KR';
  const platform = PLATFORM_MAP[region] || 'kr';
  const routing = ROUTING_MAP[region] || 'asia';

  syncing = true;
  try {
    const leagueRes = await fetchImpl(
      `https://${platform}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5`,
      { headers: { 'X-Riot-Token': key } }
    );
    if (!leagueRes.ok) {
      throw new Error(`Riot Challenger API HTTP ${leagueRes.status} (revisa tu API Key).`);
    }
    const league = (await leagueRes.json()) as {
      entries?: { puuid?: string; summonerId?: string; leaguePoints?: number }[];
    };
    const topEntries = (league.entries || [])
      .slice()
      .sort((a, b) => (b.leaguePoints || 0) - (a.leaguePoints || 0))
      .slice(0, 6);

    const collected: LiveProMatchBuild[] = [];
    for (let i = 0; i < topEntries.length; i++) {
      const entry = topEntries[i];
      const puuid = entry.puuid;
      if (!puuid) continue;

      const idsRes = await fetchImpl(
        `https://${routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?queue=420&count=3`,
        { headers: { 'X-Riot-Token': key } }
      );
      if (!idsRes.ok) continue;
      const ids = (await idsRes.json()) as string[];

      for (const matchId of ids.slice(0, 2)) {
        const mRes = await fetchImpl(
          `https://${routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
          { headers: { 'X-Riot-Token': key } }
        );
        if (!mRes.ok) continue;
        const detail = (await mRes.json()) as RawMatchV5ForPro;
        const me = detail.info?.participants?.find((p) => p.puuid === puuid);
        const label = me?.riotIdGameName || `Challenger #${i + 1}`;
        const extracted = extractLiveProBuildFromMatch(
          detail,
          puuid,
          label,
          region.replace(/\d+$/, '') + ' CH',
          'Riot Match-V5'
        );
        if (extracted) collected.push(extracted);
      }
    }

    if (collected.length > 0) {
      mergeRecords(collected, 'riot_api');
      lastMessage = `Rastreadas ${collected.length} partidas reales Challenger/Pro (${region}).`;
    } else {
      lastMessage = 'No se encontraron partidas Ranked Solo recientes con ítems completos.';
    }
  } catch (err) {
    lastMessage = err instanceof Error ? err.message : 'Error sincronizando partidas Pro.';
  } finally {
    syncing = false;
  }
  return getProSyncStatus();
}

export async function autoSyncProBuildsOnStartup(config: UserConfig): Promise<void> {
  const defaultFeed = getCloudBaseUrl() ? `${getCloudBaseUrl()}/pro-builds.json` : '';
  const cloudUrl = process.env.PRIO_META_FEED_URL?.trim() || defaultFeed;
  if (cloudUrl) {
    await syncProBuildsFromCloudFeed(cloudUrl);
    return;
  }
  if (config.riotApiKey?.trim()) {
    await syncProBuildsFromRiot(config);
    return;
  }
  const patch = getPatchVersion();
  lastMessage = `Meta Parche ${patch} al día · Builds Pro y OTP activas automáticamente.`;
}

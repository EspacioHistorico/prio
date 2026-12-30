import type { MatchSummary, RiotRegion, Role, UserConfig } from '../../../shared/types.js';
import { getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';
import { isRemake, mapQueueGroup, STANDARD_ROLES } from '../engines/statsEngine.js';
import {
  type RiotMatchDetail,
  type RiotTimelineData,
} from '../engines/timelineEngine.js';
import { canonicalGameId } from '../store/matchStore.js';

function getRegionalRouting(region: RiotRegion): 'americas' | 'europe' | 'asia' {
  if (region === 'EUW1') return 'europe';
  if (region === 'KR') return 'asia';
  return 'americas';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function riotFetch<T>(url: string, apiKey: string, retries = 1): Promise<T> {
  const res = await fetch(url, {
    headers: { 'X-Riot-Token': apiKey },
  });
  if (res.status === 429 && retries > 0) {
    const retryAfter = Number(res.headers.get('retry-after') || '2');
    const waitMs = Math.min(10_000, Math.max(500, retryAfter * 1000));
    await sleep(waitMs);
    return riotFetch<T>(url, apiKey, retries - 1);
  }
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      throw new Error('Riot API Key inválida o expirada (recuerda que las Development Keys duran 24h).');
    }
    if (res.status === 404) {
      throw new Error('No se encontró ese Riot ID o partida en la región seleccionada.');
    }
    throw new Error(`Riot API HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
  return (await res.json()) as T;
}

async function runWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = [];
  let index = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (index < items.length) {
      const current = index++;
      results[current] = await worker(items[current]);
    }
  });
  await Promise.all(runners);
  return results;
}

export async function fetchRiotAccountPuuid(
  config: UserConfig,
  riotIdOverride?: string
): Promise<string> {
  const key = config.riotApiKey.trim();
  if (!key) {
    throw new Error('Configura tu Riot API Key en Ajustes.');
  }
  const riotId = (riotIdOverride || config.summonerName || '').trim();
  const [gameName, tagLine] = riotId.split('#').map((s) => s.trim());
  if (!gameName || !tagLine) {
    throw new Error('Riot ID inválido (formato requerido: Nombre#TAG).');
  }
  const routing = getRegionalRouting(config.region);
  const base = `https://${routing}.api.riotgames.com`;
  const account = await riotFetch<{ puuid: string }>(
    `${base}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    key
  );
  return account.puuid;
}

interface RawMatchV5Participant {
  puuid: string;
  championId?: number;
  championName: string;
  teamPosition?: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  visionScore?: number;
  physicalDamageDealtToChampions?: number;
  magicDamageDealtToChampions?: number;
  gameEndedInEarlySurrender?: boolean;
  participantId: number;
  teamId: number;
  item0?: number;
  item1?: number;
  item2?: number;
  item3?: number;
  item4?: number;
  item5?: number;
  item6?: number;
}

interface RawMatchV5Detail {
  metadata: { matchId: string };
  info: {
    gameDuration: number;
    gameCreation?: number;
    mapId?: number;
    queueId?: number;
    participants: RawMatchV5Participant[];
  };
}

function matchV5ToSummary(raw: RawMatchV5Detail, puuid: string): MatchSummary | null {
  const me = raw.info.participants.find((p) => p.puuid === puuid);
  if (!me) return null;

  const durationSec = raw.info.gameDuration || 0;
  const mins = Math.max(1, durationSec / 60);
  const cs = (me.totalMinionsKilled || 0) + (me.neutralMinionsKilled || 0);
  const resolved = resolveChampion(me.championId || me.championName, { warn: false });
  const champKey = resolved?.id || me.championName;
  const champName = resolved?.name || me.championName;
  const tp = (me.teamPosition || '').toUpperCase();
  const role: Role | null = STANDARD_ROLES.includes(tp as Role) ? (tp as Role) : null;
  const queueId = raw.info.queueId ?? 0;

  return {
    gameId: canonicalGameId(raw.metadata.matchId),
    playedAt: raw.info.gameCreation
      ? new Date(raw.info.gameCreation).toISOString()
      : new Date().toISOString(),
    queueId,
    queueGroup: mapQueueGroup(queueId),
    mapId: raw.info.mapId ?? 11,
    championId: me.championId || resolved?.key || 0,
    championKey: champKey,
    championName: champName,
    championIconUrl: champKey ? getChampionIconUrl(champKey) : '',
    role,
    roleConfidence: role ? 'high' : 'low',
    result: isRemake(durationSec, me.gameEndedInEarlySurrender)
      ? 'REMAKE'
      : me.win
        ? 'WIN'
        : 'LOSS',
    durationSec,
    kills: me.kills,
    deaths: me.deaths,
    assists: me.assists,
    cs,
    csPerMin: Number((cs / mins).toFixed(1)),
    visionScore: me.visionScore ?? 0,
    physicalDamageToChampions: me.physicalDamageDealtToChampions ?? 0,
    magicDamageToChampions: me.magicDamageDealtToChampions ?? 0,
    itemIds: [
      me.item0 ?? 0,
      me.item1 ?? 0,
      me.item2 ?? 0,
      me.item3 ?? 0,
      me.item4 ?? 0,
      me.item5 ?? 0,
      me.item6 ?? 0,
    ].filter((id) => id > 0),
    source: 'riot_api',
  };
}

export async function fetchRiotMatchSummaries(
  config: UserConfig,
  count = 20,
  riotIdOverride?: string
): Promise<{ puuid: string; matches: MatchSummary[] }> {
  const key = config.riotApiKey.trim();
  const puuid = await fetchRiotAccountPuuid(config, riotIdOverride);
  const routing = getRegionalRouting(config.region);
  const base = `https://${routing}.api.riotgames.com`;

  const matchIds = await riotFetch<string[]>(
    `${base}/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?start=0&count=${count}`,
    key
  );

  // Máximo 4 peticiones simultáneas y respeto a Retry-After en 429
  const details = await runWithConcurrency(matchIds, 4, (id) =>
    riotFetch<RawMatchV5Detail>(`${base}/lol/match/v5/matches/${id}`, key).catch(() => null)
  );

  const matches = details
    .filter((d): d is RawMatchV5Detail => d !== null)
    .map((d) => matchV5ToSummary(d, puuid))
    .filter((m): m is MatchSummary => m !== null)
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));

  return { puuid, matches };
}

export async function fetchRiotGameDetailAndTimeline(
  config: UserConfig,
  gameId: string,
  puuid: string
): Promise<{ detail: RiotMatchDetail; timeline: RiotTimelineData } | null> {
  const key = config.riotApiKey.trim();
  if (!key) return null;
  const routing = getRegionalRouting(config.region);
  const base = `https://${routing}.api.riotgames.com`;
  const cleanId = canonicalGameId(gameId);
  const fullMatchId = `${config.region}_${cleanId}`;

  try {
    const [detail, timeline] = await Promise.all([
      riotFetch<RiotMatchDetail>(`${base}/lol/match/v5/matches/${fullMatchId}`, key),
      riotFetch<RiotTimelineData>(`${base}/lol/match/v5/matches/${fullMatchId}/timeline`, key).catch(
        () => ({ info: { frames: [] } })
      ),
    ]);
    if (!detail.info.participants.some((p) => p.puuid === puuid)) {
      return null;
    }
    return { detail, timeline };
  } catch {
    return null;
  }
}

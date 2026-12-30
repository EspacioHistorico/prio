import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import type {
  ApiErrorCode,
  ChampSelectState,
  ClientPhase,
  Role,
  RunePagePayload,
  TimelineAutopsy,
} from '../../../shared/types.js';
import { getChampionByNumericKey } from '../ddragon.js';
import {
  analyzeTimeline,
  type RiotMatchDetail,
  type RiotMatchParticipant,
  type RiotTimelineData,
  type RiotTimelineFrame,
} from '../engines/timelineEngine.js';

interface LcuCredentials {
  port: number;
  password: string;
  protocol: string;
}

const localHttpsAgent = new https.Agent({ rejectUnauthorized: false });

function readLockfile(lolInstallPath: string): LcuCredentials | null {
  try {
    const lockPath = path.join(lolInstallPath, 'lockfile');
    if (!fs.existsSync(lockPath)) return null;
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
    // Formato: LeagueClient:pid:port:password:protocol
    const parts = raw.split(':');
    if (parts.length < 5) return null;
    const port = Number(parts[2]);
    const password = parts[3];
    const protocol = parts[4] || 'https';
    if (!port || !password) return null;
    return { port, password, protocol };
  } catch {
    return null;
  }
}

export function lcuRequest<T = unknown>(
  creds: LcuCredentials,
  method: string,
  endpoint: string,
  body?: unknown
): Promise<T> {
  return new Promise((resolve, reject) => {
    const auth = Buffer.from(`riot:${creds.password}`).toString('base64');
    const payload = body ? JSON.stringify(body) : undefined;
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: creds.port,
        path: endpoint,
        method,
        agent: localHttpsAgent,
        timeout: 2500,
        headers: {
          Authorization: `Basic ${auth}`,
          Accept: 'application/json',
          ...(payload
            ? {
                'Content-Type': 'application/json',
                'Content-Length': Buffer.byteLength(payload),
              }
            : {}),
        },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        res.on('end', () => {
          const text = Buffer.concat(chunks).toString('utf8');
          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`LCU ${res.statusCode}: ${text.slice(0, 140)}`));
            return;
          }
          if (!text) {
            resolve(undefined as T);
            return;
          }
          try {
            resolve(JSON.parse(text) as T);
          } catch {
            resolve(text as unknown as T);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => {
      req.destroy(new Error('LCU timeout'));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

function mapPosition(pos?: string): Role {
  const upper = (pos || '').toUpperCase();
  if (upper === 'TOP') return 'TOP';
  if (upper === 'JUNGLE') return 'JUNGLE';
  if (upper === 'MIDDLE' || upper === 'MID') return 'MIDDLE';
  if (upper === 'BOTTOM' || upper === 'ADC') return 'BOTTOM';
  if (upper === 'UTILITY' || upper === 'SUPPORT') return 'UTILITY';
  return 'MIDDLE';
}

function championNameFromId(id: number): string {
  if (!id || id <= 0) return '';
  const found = getChampionByNumericKey(id);
  return found?.name || `Champ#${id}`;
}

export interface LcuPollResult {
  connected: boolean;
  phase: ClientPhase;
  summonerDisplay?: string;
  summonerLevel?: number;
  rankedSummary?: string;
  topMasteryChampions?: string[];
  champSelect: ChampSelectState | null;
  error?: string;
}

interface RawChampSelectSession {
  localPlayerCellId: number;
  myTeam: { cellId: number; championId: number; championPickIntent: number; assignedPosition?: string }[];
  theirTeam: { cellId: number; championId: number; assignedPosition?: string }[];
  bans?: { myTeamBans?: number[]; theirTeamBans?: number[] };
  timer?: { phase?: string; adjustedTimeLeftInPhase?: number };
}

interface RawSummoner {
  gameName?: string;
  tagLine?: string;
  displayName?: string;
  summonerLevel?: number;
  puuid?: string;
  summonerId?: number;
}

interface RawRankedStats {
  queueMap?: {
    RANKED_SOLO_5x5?: {
      tier?: string;
      division?: string;
      leaguePoints?: number;
    };
    RANKED_FLEX_SR?: {
      tier?: string;
      division?: string;
      leaguePoints?: number;
    };
  };
}

interface RawMasteryEntry {
  championId: number;
  championPoints: number;
}

const TIER_ES: Record<string, string> = {
  IRON: 'Hierro',
  BRONZE: 'Bronce',
  SILVER: 'Plata',
  GOLD: 'Oro',
  PLATINUM: 'Platino',
  EMERALD: 'Esmeralda',
  DIAMOND: 'Diamante',
  MASTER: 'Master',
  GRANDMASTER: 'Gran Maestro',
  CHALLENGER: 'Challenger',
};

function formatRankedSummary(stats?: RawRankedStats): string | undefined {
  const solo = stats?.queueMap?.RANKED_SOLO_5x5;
  const flex = stats?.queueMap?.RANKED_FLEX_SR;
  const chosen = solo?.tier && solo.tier !== 'NONE' ? solo : flex?.tier && flex.tier !== 'NONE' ? flex : null;
  if (!chosen || !chosen.tier) return 'Sin clasificar';
  const tierName = TIER_ES[chosen.tier.toUpperCase()] || chosen.tier;
  const div = chosen.division && chosen.division !== 'NA' ? ` ${chosen.division}` : '';
  const lp = typeof chosen.leaguePoints === 'number' ? ` · ${chosen.leaguePoints} LP` : '';
  return `${tierName}${div}${lp}`;
}

export async function pollLcu(lolInstallPath: string): Promise<LcuPollResult> {
  const creds = readLockfile(lolInstallPath);
  if (!creds) {
    return { connected: false, phase: 'Disconnected', champSelect: null };
  }

  try {
    const rawPhase = await lcuRequest<string>(creds, 'GET', '/lol-gameflow/v1/gameflow-phase');
    const phase = (rawPhase || 'None') as ClientPhase;

    let summonerDisplay: string | undefined;
    let summonerLevel: number | undefined;
    let rankedSummary: string | undefined;
    let topMasteryChampions: string[] | undefined;

    try {
      const sum = await lcuRequest<RawSummoner>(creds, 'GET', '/lol-summoner/v1/current-summoner');
      summonerDisplay =
        sum.gameName && sum.tagLine
          ? `${sum.gameName}#${sum.tagLine}`
          : sum.displayName || undefined;
      summonerLevel = sum.summonerLevel;
    } catch {
      // No fatal si aún está cargando
    }

    try {
      const ranked = await lcuRequest<RawRankedStats>(creds, 'GET', '/lol-ranked/v1/current-ranked-stats');
      rankedSummary = formatRankedSummary(ranked);
    } catch {
      // No fatal
    }

    try {
      const mastery = await lcuRequest<RawMasteryEntry[]>(
        creds,
        'GET',
        '/lol-champion-mastery/v1/local-player/champion-mastery'
      );
      if (Array.isArray(mastery) && mastery.length > 0) {
        topMasteryChampions = mastery
          .slice()
          .sort((a, b) => (b.championPoints || 0) - (a.championPoints || 0))
          .slice(0, 5)
          .map((m) => championNameFromId(m.championId))
          .filter((name) => name && !name.startsWith('Champ#'));
      }
    } catch {
      // No fatal
    }

    let champSelect: ChampSelectState | null = null;
    if (phase === 'ChampSelect') {
      try {
        const session = await lcuRequest<RawChampSelectSession>(
          creds,
          'GET',
          '/lol-champ-select/v1/session'
        );
        const me = session.myTeam.find((m) => m.cellId === session.localPlayerCellId);
        const playerRole = mapPosition(me?.assignedPosition);
        const allies = session.myTeam.map((m) => {
          const cid = m.championId || m.championPickIntent || 0;
          return {
            championId: cid,
            championName: championNameFromId(cid),
            role: mapPosition(m.assignedPosition),
            isPlayer: m.cellId === session.localPlayerCellId,
          };
        });
        const enemies = session.theirTeam.map((e) => ({
          championId: e.championId || 0,
          championName: championNameFromId(e.championId || 0),
          role: mapPosition(e.assignedPosition),
        }));
        const allBans = [
          ...(session.bans?.myTeamBans || []),
          ...(session.bans?.theirTeamBans || []),
        ]
          .filter((b) => b > 0)
          .map(championNameFromId)
          .filter(Boolean);

        champSelect = {
          phase: session.timer?.phase || 'PLANNING',
          playerRole,
          allies,
          enemies,
          bans: allBans,
          timerRemainingSec: session.timer?.adjustedTimeLeftInPhase
            ? Math.max(0, Math.round(session.timer.adjustedTimeLeftInPhase / 1000))
            : undefined,
        };
      } catch {
        // Sesión transitoria
      }
    }

    return {
      connected: true,
      phase,
      summonerDisplay,
      summonerLevel,
      rankedSummary,
      topMasteryChampions,
      champSelect,
    };
  } catch (err) {
    return {
      connected: false,
      phase: 'Disconnected',
      champSelect: null,
      error: err instanceof Error ? err.message : 'No se pudo conectar al cliente de LoL',
    };
  }
}

interface RawLcuParticipantIdentity {
  participantId: number;
  player?: {
    puuid?: string;
    summonerId?: number;
  };
}

interface RawLcuParticipant {
  participantId: number;
  teamId: number;
  championId: number;
  timeline?: { lane?: string; role?: string };
  stats?: {
    win?: boolean;
    kills?: number;
    deaths?: number;
    assists?: number;
    totalMinionsKilled?: number;
    neutralMinionsKilled?: number;
  };
}

interface RawLcuGame {
  gameId: number;
  gameDuration?: number;
  participants?: RawLcuParticipant[];
  participantIdentities?: RawLcuParticipantIdentity[];
}

function inferRole(lane?: string, role?: string): string {
  const l = (lane || '').toUpperCase();
  if (l === 'TOP' || l === 'JUNGLE' || l === 'MIDDLE') return l;
  if (l === 'BOTTOM') {
    return (role || '').toUpperCase().includes('SUPPORT') ? 'UTILITY' : 'BOTTOM';
  }
  return 'MIDDLE';
}

export function normalizeLcuGame(
  raw: RawLcuGame,
  puuid: string,
  summonerId?: number
): RiotMatchDetail | null {
  if (!raw || !Array.isArray(raw.participants) || raw.participants.length === 0) return null;

  const idMap = new Map<number, RawLcuParticipantIdentity['player']>();
  for (const ident of raw.participantIdentities || []) {
    idMap.set(ident.participantId, ident.player);
  }

  const participants: RiotMatchParticipant[] = raw.participants.map((p) => {
    const playerInfo = idMap.get(p.participantId);
    const isMe =
      (Boolean(puuid) && playerInfo?.puuid === puuid) ||
      (Boolean(summonerId) && playerInfo?.summonerId === summonerId);
    return {
      puuid: isMe ? puuid : playerInfo?.puuid || `lcu-${p.participantId}`,
      championName: championNameFromId(p.championId),
      teamPosition: inferRole(p.timeline?.lane, p.timeline?.role),
      win: Boolean(p.stats?.win),
      kills: p.stats?.kills ?? 0,
      deaths: p.stats?.deaths ?? 0,
      assists: p.stats?.assists ?? 0,
      totalMinionsKilled: p.stats?.totalMinionsKilled ?? 0,
      neutralMinionsKilled: p.stats?.neutralMinionsKilled ?? 0,
      participantId: p.participantId,
      teamId: p.teamId || 100,
    };
  });

  if (!participants.some((p) => p.puuid === puuid)) {
    if (participants.length === 1) {
      participants[0].puuid = puuid;
    } else {
      return null;
    }
  }

  return {
    metadata: { matchId: `LOL_${raw.gameId}` },
    info: {
      gameDuration: raw.gameDuration || 1800,
      participants,
    },
  };
}

export async function fetchLcuRecentAutopsy(
  lolInstallPath: string,
  targetElo: string
): Promise<TimelineAutopsy | null> {
  const creds = readLockfile(lolInstallPath);
  if (!creds) return null;

  try {
    const sum = await lcuRequest<RawSummoner>(creds, 'GET', '/lol-summoner/v1/current-summoner');
    const puuid = sum.puuid || 'local-player';
    const summonerId = sum.summonerId;

    const history = await lcuRequest<
      RawLcuGame[] | { games?: RawLcuGame[] | { games?: RawLcuGame[] } }
    >(creds, 'GET', '/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=10');

    let games: RawLcuGame[] = [];
    if (Array.isArray(history)) {
      games = history;
    } else if (Array.isArray(history?.games)) {
      games = history.games;
    } else if (Array.isArray(history?.games?.games)) {
      games = history.games.games;
    }

    if (games.length === 0) return null;

    games.sort((a, b) => (b.gameId || 0) - (a.gameId || 0));

    const normalizedMatches = games
      .map((g) => normalizeLcuGame(g, puuid, summonerId))
      .filter((m): m is RiotMatchDetail => m !== null);

    if (normalizedMatches.length === 0) return null;

    const latestRaw = games[0];
    let latestDetail = normalizedMatches[0];
    try {
      const fullGame = await lcuRequest<RawLcuGame>(
        creds,
        'GET',
        `/lol-match-history/v1/games/${latestRaw.gameId}`
      );
      const normFull = normalizeLcuGame(fullGame, puuid, summonerId);
      if (normFull) {
        latestDetail = normFull;
        normalizedMatches[0] = normFull;
      }
    } catch {
      // Usar resumen si el endpoint de detalle no responde
    }

    let timelineData: RiotTimelineData = { info: { frames: [] } };
    try {
      const rawTl = await lcuRequest<{ frames?: RiotTimelineFrame[] }>(
        creds,
        'GET',
        `/lol-match-history/v1/game-timelines/${latestRaw.gameId}`
      );
      if (rawTl && Array.isArray(rawTl.frames)) {
        timelineData = { info: { frames: rawTl.frames } };
      }
    } catch {
      // Modos especiales o partidas antiguas pueden no tener timeline
    }

    return analyzeTimeline(
      latestDetail,
      timelineData,
      puuid,
      targetElo,
      normalizedMatches,
      'lcu_local'
    );
  } catch (err) {
    console.warn('[lcu] Error obteniendo historial local:', err instanceof Error ? err.message : err);
    return null;
  }
}

export interface RawLcuPerkPage {
  id: number;
  name: string;
  isEditable: boolean;
  current: boolean;
  primaryStyleId?: number;
  subStyleId?: number;
  selectedPerkIds?: number[];
}

export interface ImportRunePageResult {
  ok: boolean;
  code?: ApiErrorCode;
  message: string;
}

export interface ImportRunePageDeps {
  creds?: LcuCredentials | null;
  requestFn?: <T = unknown>(
    creds: LcuCredentials,
    method: string,
    endpoint: string,
    body?: unknown
  ) => Promise<T>;
}

export async function importRunePageToLcu(
  lolInstallPath: string,
  runePage: RunePagePayload,
  deps?: ImportRunePageDeps
): Promise<ImportRunePageResult> {
  const creds = deps && 'creds' in deps ? deps.creds : readLockfile(lolInstallPath);
  if (!creds) {
    return {
      ok: false,
      code: 'LCU_OFFLINE',
      message: 'Cliente de LoL no detectado. Ábrelo primero para importar runas.',
    };
  }

  const req = deps?.requestFn ?? lcuRequest;

  let pages: RawLcuPerkPage[];
  try {
    pages = await req<RawLcuPerkPage[]>(creds, 'GET', '/lol-perks/v1/pages');
  } catch (err) {
    return {
      ok: false,
      code: 'INTERNAL',
      message: err instanceof Error ? err.message : 'No se pudieron leer tus páginas de runas.',
    };
  }

  const existingPrio = pages.find((p) => p.isEditable && p.name.startsWith('Prio - '));
  let backup: {
    name: string;
    primaryStyleId: number;
    subStyleId: number;
    selectedPerkIds: number[];
    current: boolean;
  } | null = null;

  if (existingPrio) {
    if (
      typeof existingPrio.primaryStyleId === 'number' &&
      typeof existingPrio.subStyleId === 'number' &&
      Array.isArray(existingPrio.selectedPerkIds)
    ) {
      backup = {
        name: existingPrio.name,
        primaryStyleId: existingPrio.primaryStyleId,
        subStyleId: existingPrio.subStyleId,
        selectedPerkIds: existingPrio.selectedPerkIds,
        current: existingPrio.current,
      };
    }

    try {
      await req(creds, 'DELETE', `/lol-perks/v1/pages/${existingPrio.id}`);
    } catch (err) {
      return {
        ok: false,
        code: 'INTERNAL',
        message: err instanceof Error ? err.message : 'No se pudo reemplazar la página anterior de Prio.',
      };
    }
  }

  try {
    await req(creds, 'POST', '/lol-perks/v1/pages', {
      name: runePage.name,
      primaryStyleId: runePage.primaryStyleId,
      subStyleId: runePage.subStyleId,
      selectedPerkIds: runePage.selectedPerkIds,
      current: true,
    });

    return { ok: true, message: `Página "${runePage.name}" importada al cliente de LoL.` };
  } catch (err) {
    if (backup) {
      try {
        await req(creds, 'POST', '/lol-perks/v1/pages', backup);
      } catch {
        // Si falla restaurar, reportar el error original
      }
      return {
        ok: false,
        code: 'INTERNAL',
        message:
          err instanceof Error
            ? `${err.message} (Se restauró tu página anterior de Prio.)`
            : 'No se pudo crear la nueva página. Se restauró la anterior de Prio.',
      };
    }

    return {
      ok: false,
      code: 'NO_SLOT',
      message: 'No tienes espacio para otra página. Borra una en LoL y vuelve a intentarlo.',
    };
  }
}

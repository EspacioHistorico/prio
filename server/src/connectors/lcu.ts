import crypto from 'node:crypto';
import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import type {
  ApiErrorCode,
  ChampSelectState,
  ClientPhase,
  MatchSummary,
  RankedQueueInfo,
  Role,
  RunePagePayload,
  UserConfig,
} from '../../../shared/types.js';
import { getDataDir } from '../config.js';
import { getChampionByNumericKey, getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';
import {
  inferRoleFromList,
  isRemake,
  mapQueueGroup,
  resolveTeamRoles,
} from '../engines/statsEngine.js';
import {
  type RiotMatchDetail,
  type RiotMatchParticipant,
  type RiotTimelineData,
  type RiotTimelineFrame,
} from '../engines/timelineEngine.js';
import { canonicalGameId } from '../store/matchStore.js';
import { lcuWrite } from './lcuWrite.js';

export interface LcuCredentials {
  port: number;
  password: string;
  protocol: string;
}

export const localHttpsAgent = new https.Agent({ rejectUnauthorized: false });

export function sanitizeLcuText(text: string, password?: string): string {
  let out = String(text || '');
  if (password && password.length > 0) {
    out = out.split(password).join('[redacted]');
    const basicToken = Buffer.from(`riot:${password}`).toString('base64');
    out = out.split(basicToken).join('[redacted]');
  }
  out = out.replace(/Basic\s+[A-Za-z0-9+/=]+/gi, 'Basic [redacted]');
  return out;
}

const KNOWN_CLIENT_PHASES = new Set<ClientPhase>([
  'Disconnected',
  'None',
  'Lobby',
  'Matchmaking',
  'ReadyCheck',
  'ChampSelect',
  'GameStart',
  'InProgress',
  'Reconnect',
  'WaitingForStats',
  'PreEndOfGame',
  'EndOfGame',
  'TerminatedInError',
]);

export function normalizeClientPhase(raw: unknown): ClientPhase {
  if (typeof raw !== 'string') return 'None';
  const trimmed = raw.trim() as ClientPhase;
  return KNOWN_CLIENT_PHASES.has(trimmed) ? trimmed : 'None';
}

export function readLockfile(lolInstallPath: string): LcuCredentials | null {
  try {
    const lockPath = path.join(lolInstallPath, 'lockfile');
    if (!fs.existsSync(lockPath)) return null;
    const raw = fs.readFileSync(lockPath, 'utf8').trim();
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
        timeout: 3000,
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
            reject(new Error(sanitizeLcuText(`LCU ${res.statusCode}: ${text.slice(0, 140)}`, creds.password)));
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
    req.on('error', (err) => {
      reject(new Error(sanitizeLcuText(err instanceof Error ? err.message : String(err), creds.password)));
    });
    req.on('timeout', () => {
      req.destroy(new Error('LCU timeout'));
    });
    if (payload) req.write(payload);
    req.end();
  });
}

export function mapPosition(pos?: string): Role | null {
  const upper = (pos || '').trim().toUpperCase();
  if (upper === 'TOP') return 'TOP';
  if (upper === 'JUNGLE') return 'JUNGLE';
  if (upper === 'MIDDLE' || upper === 'MID') return 'MIDDLE';
  if (upper === 'BOTTOM' || upper === 'ADC') return 'BOTTOM';
  if (upper === 'UTILITY' || upper === 'SUPPORT') return 'UTILITY';
  return null;
}

function championNameFromId(id: number): string {
  if (!id || id <= 0) return '';
  const found = getChampionByNumericKey(id);
  return found?.name || '';
}

export interface LcuPollResult {
  connected: boolean;
  phase: ClientPhase;
  puuid?: string;
  summonerId?: number;
  summonerDisplay?: string;
  summonerLevel?: number;
  rankedSummary?: string;
  solo?: RankedQueueInfo | null;
  flex?: RankedQueueInfo | null;
  topMasteryChampions?: string[];
  champSelect: ChampSelectState | null;
  error?: string;
}

export interface RawChampSelectAction {
  id?: number;
  actorCellId?: number;
  championId?: number;
  type?: string;
  completed?: boolean;
  isInProgress?: boolean;
}

export interface RawChampSelectSession {
  gameId?: number;
  localPlayerCellId: number;
  myTeam: {
    cellId: number;
    championId: number;
    championPickIntent: number;
    assignedPosition?: string;
    spell1Id?: number;
    spell2Id?: number;
  }[];
  theirTeam: { cellId: number; championId: number; assignedPosition?: string }[];
  actions?: RawChampSelectAction[][];
  bans?: { myTeamBans?: number[]; theirTeamBans?: number[] };
  timer?: { phase?: string; adjustedTimeLeftInPhase?: number };
}

export function normalizeChampSelect(
  session: RawChampSelectSession,
  configOrRole: Pick<UserConfig, 'primaryRole'> | Role = 'MIDDLE',
  opts?: { fallbackSessionKey?: string; nowMs?: number }
): ChampSelectState {
  const primaryRole: Role =
    typeof configOrRole === 'string' ? configOrRole : configOrRole.primaryRole;
  const me = session.myTeam.find((m) => m.cellId === session.localPlayerCellId);
  const assignedPos = mapPosition(me?.assignedPosition);
  const playerRole = assignedPos ?? primaryRole;
  const allies = session.myTeam.map((m) => {
    const cid = m.championId || m.championPickIntent || 0;
    const isPlayer = m.cellId === session.localPlayerCellId;
    return {
      championId: cid,
      championName: championNameFromId(cid),
      role: isPlayer ? (mapPosition(m.assignedPosition) ?? playerRole) : mapPosition(m.assignedPosition),
      isPlayer,
    };
  });
  const enemies = session.theirTeam.map((e) => ({
    championId: e.championId || 0,
    championName: championNameFromId(e.championId || 0),
    role: mapPosition(e.assignedPosition),
  }));
  const flatActionsForBans = Array.isArray(session.actions) ? session.actions.flat() : [];
  const myCellIds = new Set(session.myTeam.map((m) => m.cellId));
  const theirCellIds = new Set(session.theirTeam.map((m) => m.cellId));
  const banIdsByTeam = (team: 'mine' | 'theirs'): number[] => {
    const fromSession =
      (team === 'mine' ? session.bans?.myTeamBans : session.bans?.theirTeamBans) || [];
    const fromActions = flatActionsForBans
      .filter(
        (act) =>
          act &&
          act.type === 'ban' &&
          act.completed === true &&
          typeof act.championId === 'number' &&
          act.championId > 0 &&
          typeof act.actorCellId === 'number' &&
          (team === 'mine' ? myCellIds : theirCellIds).has(act.actorCellId)
      )
      .map((act) => act.championId as number);
    return Array.from(new Set([...fromSession, ...fromActions].filter((b) => b > 0)));
  };
  const myTeamBanIds = banIdsByTeam('mine');
  const theirTeamBanIds = banIdsByTeam('theirs');
  const allBans = Array.from(new Set([...myTeamBanIds, ...theirTeamBanIds]))
    .map(championNameFromId)
    .filter(Boolean);

  const sessionKey =
    typeof session.gameId === 'number' && session.gameId > 0
      ? String(session.gameId)
      : opts?.fallbackSessionKey || crypto.randomUUID();

  const playerSpells =
    me &&
    typeof me.spell1Id === 'number' &&
    typeof me.spell2Id === 'number' &&
    (me.spell1Id > 0 || me.spell2Id > 0)
      ? { d: me.spell1Id, f: me.spell2Id }
      : null;

  const flatActions = Array.isArray(session.actions) ? session.actions.flat() : [];
  const myActiveAction = flatActions.find(
    (act) =>
      act &&
      act.actorCellId === session.localPlayerCellId &&
      act.isInProgress === true &&
      !act.completed
  );
  const isMyTurn = Boolean(myActiveAction);
  const myTurnType: 'ban' | 'pick' | null =
    myActiveAction?.type === 'ban'
      ? 'ban'
      : myActiveAction?.type === 'pick'
        ? 'pick'
        : null;

  const hasInProgressBan = flatActions.some(
    (act) => act?.isInProgress && !act.completed && act.type === 'ban'
  );
  const hasInProgressPick = flatActions.some(
    (act) => act?.isInProgress && !act.completed && act.type === 'pick'
  );
  const hasCompletedPick = flatActions.some(
    (act) => act?.type === 'pick' && act.completed
  );
  const hasCompletedBan = flatActions.some(
    (act) => act?.type === 'ban' && act.completed
  );
  const myBanCompleted = flatActions.some(
    (act) =>
      act &&
      act.actorCellId === session.localPlayerCellId &&
      act.type === 'ban' &&
      act.completed === true
  );

  const timerPhase = (session.timer?.phase || '').toUpperCase();
  const subPhase: ChampSelectState['subPhase'] =
    timerPhase === 'FINALIZATION'
      ? 'FINALIZATION'
      : timerPhase === 'PLANNING'
        ? 'PLANNING'
        : myTurnType === 'pick'
          ? 'PICK'
          : myTurnType === 'ban'
            ? 'BAN'
            : hasInProgressBan && !myBanCompleted
              ? 'BAN'
              : hasInProgressPick
                ? 'PICK'
                : myBanCompleted || hasCompletedPick || hasCompletedBan
                  ? 'PICK'
                  : 'PLANNING';

  const hoveredChampionId = me ? me.championId || me.championPickIntent || 0 : 0;

  const completedPick = flatActions.find(
    (act) =>
      act &&
      act.actorCellId === session.localPlayerCellId &&
      act.type === 'pick' &&
      act.completed === true &&
      typeof act.championId === 'number' &&
      act.championId > 0
  );

  const lockedByFinalization =
    !completedPick && timerPhase === 'FINALIZATION' && Boolean(me?.championId && me.championId > 0);
  const playerLock = completedPick
    ? {
        championId: me?.championId && me.championId > 0 ? me.championId : completedPick.championId!,
        locked: true,
      }
    : lockedByFinalization
      ? {
          championId: me!.championId,
          locked: true,
        }
      : {
          championId: me?.championId || me?.championPickIntent || 0,
          locked: false,
        };

  const timerEndsAt =
    typeof session.timer?.adjustedTimeLeftInPhase === 'number' &&
    session.timer.adjustedTimeLeftInPhase > 0
      ? (opts?.nowMs ?? Date.now()) + Math.round(session.timer.adjustedTimeLeftInPhase)
      : undefined;

  return {
    phase: session.timer?.phase || 'PLANNING',
    subPhase,
    isMyTurn,
    myTurnType,
    myActionId:
      typeof myActiveAction?.id === 'number' && myActiveAction.id >= 0 ? myActiveAction.id : null,
    myTeamBanIds,
    theirTeamBanIds,
    hoveredChampionId,
    playerRole,
    roleAssignedByClient: assignedPos !== null,
    allies,
    enemies,
    bans: allBans,
    sessionKey,
    ...(timerEndsAt !== undefined ? { timerEndsAt } : {}),
    playerSpells,
    playerLock,
  };
}

export function normalizeChampSelectSession(
  session: RawChampSelectSession,
  primaryRole: Role = 'MIDDLE'
): ChampSelectState {
  return normalizeChampSelect(session, primaryRole);
}

export interface RawSummoner {
  gameName?: string;
  tagLine?: string;
  displayName?: string;
  summonerLevel?: number;
  puuid?: string;
  summonerId?: number;
}

interface RawRankedQueue {
  tier?: string;
  division?: string;
  leaguePoints?: number;
  wins?: number;
  losses?: number;
}

interface RawRankedStats {
  queueMap?: {
    RANKED_SOLO_5x5?: RawRankedQueue;
    RANKED_FLEX_SR?: RawRankedQueue;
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

function parseRankedQueue(q?: RawRankedQueue): RankedQueueInfo | null {
  if (!q?.tier || q.tier === 'NONE') return null;
  return {
    tier: TIER_ES[q.tier.toUpperCase()] || q.tier,
    division: q.division && q.division !== 'NA' ? q.division : null,
    lp: typeof q.leaguePoints === 'number' ? q.leaguePoints : 0,
    wins: q.wins ?? 0,
    losses: q.losses ?? 0,
  };
}

function formatRankedSummary(solo: RankedQueueInfo | null, flex: RankedQueueInfo | null): string {
  const chosen = solo || flex;
  if (!chosen) return 'Sin clasificar';
  const div = chosen.division ? ` ${chosen.division}` : '';
  return `${chosen.tier}${div} · ${chosen.lp} LP`;
}

// Caché de rango y maestría (60 s) para no consultar en cada sondeo de 2.5 s
let cachedSlowPuuid = '';
let cachedSlowAt = 0;
let cachedSolo: RankedQueueInfo | null = null;
let cachedFlex: RankedQueueInfo | null = null;
let cachedRankedSummary: string | undefined;
let cachedMastery: string[] | undefined;

export async function pollLcu(
  lolInstallPath: string,
  options?: { forceRefreshSlow?: boolean; primaryRole?: Role; fallbackSessionKey?: string }
): Promise<LcuPollResult> {
  const creds = readLockfile(lolInstallPath);
  if (!creds) {
    cachedSlowPuuid = '';
    cachedSlowAt = 0;
    return { connected: false, phase: 'Disconnected', champSelect: null };
  }

  try {
    const rawPhase = await lcuRequest<string>(creds, 'GET', '/lol-gameflow/v1/gameflow-phase');
    const phase = normalizeClientPhase(rawPhase);

    let puuid: string | undefined;
    let summonerId: number | undefined;
    let summonerDisplay: string | undefined;
    let summonerLevel: number | undefined;

    try {
      const sum = await lcuRequest<RawSummoner>(creds, 'GET', '/lol-summoner/v1/current-summoner');
      puuid = sum.puuid;
      summonerId = sum.summonerId;
      summonerDisplay =
        sum.gameName && sum.tagLine
          ? `${sum.gameName}#${sum.tagLine}`
          : sum.displayName || undefined;
      summonerLevel = sum.summonerLevel;
    } catch {
      // No fatal si aún está cargando
    }

    const slowExpired =
      options?.forceRefreshSlow ||
      (puuid && puuid !== cachedSlowPuuid) ||
      Date.now() - cachedSlowAt > 60_000;

    if (slowExpired) {
      cachedSlowAt = Date.now();
      cachedSlowPuuid = puuid || '';

      try {
        const ranked = await lcuRequest<RawRankedStats>(creds, 'GET', '/lol-ranked/v1/current-ranked-stats');
        cachedSolo = parseRankedQueue(ranked?.queueMap?.RANKED_SOLO_5x5);
        cachedFlex = parseRankedQueue(ranked?.queueMap?.RANKED_FLEX_SR);
        cachedRankedSummary = formatRankedSummary(cachedSolo, cachedFlex);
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
          cachedMastery = mastery
            .slice()
            .sort((a, b) => (b.championPoints || 0) - (a.championPoints || 0))
            .slice(0, 5)
            .map((m) => championNameFromId(m.championId))
            .filter(Boolean);
        }
      } catch {
        // No fatal
      }
    }

    let champSelect: ChampSelectState | null = null;
    if (phase === 'ChampSelect') {
      try {
        const session = await lcuRequest<RawChampSelectSession>(
          creds,
          'GET',
          '/lol-champ-select/v1/session'
        );
        champSelect = normalizeChampSelect(session, options?.primaryRole ?? 'MIDDLE', {
          fallbackSessionKey: options?.fallbackSessionKey,
        });
      } catch {
        // Sesión transitoria
      }
    }

    return {
      connected: true,
      phase,
      puuid,
      summonerId,
      summonerDisplay,
      summonerLevel,
      rankedSummary: cachedRankedSummary,
      solo: cachedSolo,
      flex: cachedFlex,
      topMasteryChampions: cachedMastery,
      champSelect,
    };
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'No se pudo conectar al cliente de LoL';
    return {
      connected: false,
      phase: 'Disconnected',
      champSelect: null,
      error: sanitizeLcuText(rawMsg, creds.password),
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
  spell1Id?: number;
  spell2Id?: number;
  timeline?: { lane?: string; role?: string };
  stats?: {
    win?: boolean;
    kills?: number;
    deaths?: number;
    assists?: number;
    totalMinionsKilled?: number;
    neutralMinionsKilled?: number;
    visionScore?: number;
    physicalDamageDealtToChampions?: number;
    magicDamageDealtToChampions?: number;
    gameEndedInEarlySurrender?: boolean;
    item0?: number;
    item1?: number;
    item2?: number;
    item3?: number;
    item4?: number;
    item5?: number;
    item6?: number;
  };
}

interface RawLcuGame {
  gameId: number;
  gameCreation?: number;
  gameDuration?: number;
  queueId?: number;
  mapId?: number;
  participants?: RawLcuParticipant[];
  participantIdentities?: RawLcuParticipantIdentity[];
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

  // Resolver roles usando hechizo de Castigo y deducción de los 5 aliados por equipo
  const roleByPid = new Map<number, { role: Role | null; roleConfidence: 'high' | 'low' }>();
  const teams = new Map<number, RawLcuParticipant[]>();
  for (const p of raw.participants) {
    const tId = p.teamId || 100;
    const arr = teams.get(tId) || [];
    arr.push(p);
    teams.set(tId, arr);
  }
  for (const teamMembers of teams.values()) {
    const resolved = resolveTeamRoles(
      teamMembers.map((p) => ({
        mapId: raw.mapId ?? 11,
        spell1Id: p.spell1Id,
        spell2Id: p.spell2Id,
        lane: p.timeline?.lane,
        role: p.timeline?.role,
      }))
    );
    teamMembers.forEach((p, idx) => roleByPid.set(p.participantId, resolved[idx]));
  }

  const participants: RiotMatchParticipant[] = raw.participants.map((p) => {
    const playerInfo = idMap.get(p.participantId);
    const isMe =
      (Boolean(puuid) && playerInfo?.puuid === puuid) ||
      (Boolean(summonerId) && playerInfo?.summonerId === summonerId);
    const roleInfo = roleByPid.get(p.participantId);
    return {
      puuid: isMe ? puuid : playerInfo?.puuid || `lcu-${p.participantId}`,
      championName: championNameFromId(p.championId),
      teamPosition: roleInfo?.role || undefined,
      win: Boolean(p.stats?.win),
      kills: p.stats?.kills ?? 0,
      deaths: p.stats?.deaths ?? 0,
      assists: p.stats?.assists ?? 0,
      totalMinionsKilled: p.stats?.totalMinionsKilled ?? 0,
      neutralMinionsKilled: p.stats?.neutralMinionsKilled ?? 0,
      participantId: p.participantId,
      teamId: p.teamId || 100,
      gameEndedInEarlySurrender: Boolean(p.stats?.gameEndedInEarlySurrender),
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
    metadata: { matchId: canonicalGameId(raw.gameId) },
    info: {
      gameDuration: raw.gameDuration || 1800,
      gameCreation: raw.gameCreation,
      mapId: raw.mapId ?? 11,
      queueId: raw.queueId ?? 420,
      participants,
    },
  };
}

function lcuGameToMatchSummary(
  raw: RawLcuGame,
  puuid: string,
  summonerId?: number
): MatchSummary | null {
  if (!raw || !Array.isArray(raw.participants) || raw.participants.length === 0) return null;

  const idMap = new Map<number, RawLcuParticipantIdentity['player']>();
  for (const ident of raw.participantIdentities || []) {
    idMap.set(ident.participantId, ident.player);
  }

  let me = raw.participants.find((p) => {
    const info = idMap.get(p.participantId);
    return (
      (Boolean(puuid) && info?.puuid === puuid) ||
      (Boolean(summonerId) && info?.summonerId === summonerId)
    );
  });
  if (!me) {
    if (raw.participants.length === 1) me = raw.participants[0];
    else return null;
  }

  const durationSec = raw.gameDuration ?? 0;
  const mapId = raw.mapId ?? 11;
  const queueId = raw.queueId ?? 0;
  const stats = me.stats || {};
  const cs = (stats.totalMinionsKilled ?? 0) + (stats.neutralMinionsKilled ?? 0);
  const mins = Math.max(1, durationSec / 60);
  const resolved = resolveChampion(me.championId, { warn: false });
  const champKey = resolved?.id || '';
  const champName = resolved?.name || championNameFromId(me.championId) || '';
  const roleInfo = inferRoleFromList({
    mapId,
    spell1Id: me.spell1Id,
    spell2Id: me.spell2Id,
    lane: me.timeline?.lane,
    role: me.timeline?.role,
  });

  const itemIds = [
    stats.item0 ?? 0,
    stats.item1 ?? 0,
    stats.item2 ?? 0,
    stats.item3 ?? 0,
    stats.item4 ?? 0,
    stats.item5 ?? 0,
    stats.item6 ?? 0,
  ].filter((id) => id > 0);

  return {
    gameId: canonicalGameId(raw.gameId),
    playedAt: raw.gameCreation ? new Date(raw.gameCreation).toISOString() : new Date().toISOString(),
    queueId,
    queueGroup: mapQueueGroup(queueId),
    mapId,
    championId: me.championId,
    championKey: champKey,
    championName: champName,
    championIconUrl: champKey ? getChampionIconUrl(champKey) : '',
    role: roleInfo.role,
    roleConfidence: roleInfo.roleConfidence,
    result: isRemake(durationSec, stats.gameEndedInEarlySurrender)
      ? 'REMAKE'
      : stats.win
        ? 'WIN'
        : 'LOSS',
    durationSec,
    kills: stats.kills ?? 0,
    deaths: stats.deaths ?? 0,
    assists: stats.assists ?? 0,
    cs,
    csPerMin: Number((cs / mins).toFixed(1)),
    visionScore: stats.visionScore ?? 0,
    physicalDamageToChampions: stats.physicalDamageDealtToChampions ?? 0,
    magicDamageToChampions: stats.magicDamageDealtToChampions ?? 0,
    itemIds,
    source: 'lcu_local',
  };
}

export async function fetchLcuMatchList(
  lolInstallPath: string
): Promise<{ puuid: string; summonerId?: number; matches: MatchSummary[] } | null> {
  const creds = readLockfile(lolInstallPath);
  if (!creds) return null;

  try {
    const sum = await lcuRequest<RawSummoner>(creds, 'GET', '/lol-summoner/v1/current-summoner');
    if (!sum.puuid) return null;

    const history = await lcuRequest<
      RawLcuGame[] | { games?: RawLcuGame[] | { games?: RawLcuGame[] } }
    >(creds, 'GET', '/lol-match-history/v1/products/lol/current-summoner/matches?begIndex=0&endIndex=19');

    let games: RawLcuGame[] = [];
    if (Array.isArray(history)) games = history;
    else if (Array.isArray(history?.games)) games = history.games;
    else if (Array.isArray(history?.games?.games)) games = history.games.games;

    const matches = games
      .map((g) => lcuGameToMatchSummary(g, sum.puuid!, sum.summonerId))
      .filter((m): m is MatchSummary => m !== null)
      .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));

    return { puuid: sum.puuid, summonerId: sum.summonerId, matches };
  } catch (err) {
    console.warn('[lcu] Error leyendo lista de partidas:', err instanceof Error ? err.message : err);
    return null;
  }
}

export async function fetchLcuGameDetailAndTimeline(
  lolInstallPath: string,
  gameId: string
): Promise<{
  detail: RiotMatchDetail;
  timeline: RiotTimelineData;
  puuid: string;
  updatedSummary: MatchSummary | null;
} | null> {
  const creds = readLockfile(lolInstallPath);
  if (!creds) return null;

  const cleanId = canonicalGameId(gameId);
  if (!cleanId) return null;

  try {
    const sum = await lcuRequest<RawSummoner>(creds, 'GET', '/lol-summoner/v1/current-summoner');
    const puuid = sum.puuid || '';
    if (!puuid) return null;

    const rawGame = await lcuRequest<RawLcuGame>(
      creds,
      'GET',
      `/lol-match-history/v1/games/${cleanId}`
    );
    const detail = normalizeLcuGame(rawGame, puuid, sum.summonerId);
    if (!detail) return null;

    const mePart = detail.info.participants.find((p) => p.puuid === puuid);
    let updatedSummary = lcuGameToMatchSummary(rawGame, puuid, sum.summonerId);
    if (updatedSummary && mePart?.teamPosition) {
      updatedSummary = {
        ...updatedSummary,
        role: mePart.teamPosition as Role,
        roleConfidence: 'high',
      };
    }

    let timeline: RiotTimelineData = { info: { frames: [] } };
    try {
      const rawTl = await lcuRequest<{ frames?: RiotTimelineFrame[] }>(
        creds,
        'GET',
        `/lol-match-history/v1/game-timelines/${cleanId}`
      );
      if (rawTl && Array.isArray(rawTl.frames)) {
        timeline = { info: { frames: rawTl.frames } };
      }
    } catch {
      // Sin timeline disponible
    }

    return { detail, timeline, puuid, updatedSummary };
  } catch (err) {
    console.warn(`[lcu] Error leyendo detalle de partida ${cleanId}:`, err instanceof Error ? err.message : err);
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

export async function fetchGameflowMapId(
  lolInstallPath: string,
  deps?: { creds?: LcuCredentials | null; requestFn?: typeof lcuRequest }
): Promise<number | null> {
  const creds = deps && 'creds' in deps ? deps.creds : readLockfile(lolInstallPath);
  if (!creds) return null;
  const req = deps?.requestFn ?? lcuRequest;
  try {
    const session = await req<{
      gameData?: { queue?: { mapId?: number } };
      map?: { id?: number };
    }>(creds, 'GET', '/lol-gameflow/v1/session');
    const fromMap = session?.map?.id;
    if (typeof fromMap === 'number' && fromMap > 0) return fromMap;
    const fromQueue = session?.gameData?.queue?.mapId;
    if (typeof fromQueue === 'number' && fromQueue > 0) return fromQueue;
    return null;
  } catch {
    return null;
  }
}

export interface HoverChampionResult {
  ok: boolean;
  code?: ApiErrorCode;
  message: string;
}

/**
 * Marca (hover) un campeón en la acción de baneo/elección del propio jugador.
 * NO confirma: el jugador pulsa Bloquear/Banear en LoL. Pasa por la puerta única lcuWrite.
 */
export async function hoverChampionInLcu(
  lolInstallPath: string,
  actionId: number,
  championId: number,
  deps?: ImportRunePageDeps
): Promise<HoverChampionResult> {
  const creds = deps && 'creds' in deps ? deps.creds : readLockfile(lolInstallPath);
  if (!creds) {
    return { ok: false, code: 'LCU_OFFLINE', message: 'Cliente de LoL no detectado.' };
  }
  try {
    await lcuWrite(
      creds,
      'PATCH',
      `/lol-champ-select/v1/session/actions/${actionId}`,
      { championId },
      { requestFn: deps?.requestFn ?? lcuRequest }
    );
    return { ok: true, message: 'Campeón marcado en LoL. Confirma con el botón del juego.' };
  } catch (err) {
    return {
      ok: false,
      code: 'INTERNAL',
      message: err instanceof Error ? err.message : 'No se pudo marcar el campeón en LoL.',
    };
  }
}

function isNoSlotLcuError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err || '')).toLowerCase();
  return (
    msg.includes('max pages') ||
    msg.includes('max_pages') ||
    msg.includes('maximum number of pages') ||
    msg.includes('page limit') ||
    msg.includes('cannot add more pages') ||
    msg.includes('cant add more pages') ||
    msg.includes('no slot') ||
    msg.includes('too many pages')
  );
}

function backupOriginalRunePage(page: RawLcuPerkPage): void {
  try {
    const backupsDir = path.join(getDataDir(), 'backups');
    if (!fs.existsSync(backupsDir)) {
      fs.mkdirSync(backupsDir, { recursive: true });
    }
    const backupFile = path.join(backupsDir, 'rune-page-backup.json');
    if (fs.existsSync(backupFile)) return;
    const tmp = `${backupFile}.${process.pid}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(page, null, 2), 'utf8');
    fs.renameSync(tmp, backupFile);
  } catch {
    // No bloquear la importación si falla el respaldo local
  }
}

const VALID_OFFENSE_SHARDS = new Set([5008, 5005, 5007]);
const VALID_FLEX_SHARDS = new Set([5008, 5010, 5001]);
const VALID_DEFENSE_SHARDS = new Set([5011, 5013, 5001]);

export function sanitizeRunePerkIds(perkIds: number[]): number[] {
  const next = [...perkIds];
  if (next.length >= 9) {
    if (!VALID_OFFENSE_SHARDS.has(next[6])) next[6] = 5008;
    if (!VALID_FLEX_SHARDS.has(next[7])) next[7] = 5008;
    if (!VALID_DEFENSE_SHARDS.has(next[8])) next[8] = 5001;
  }
  return next;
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

  const safePerkIds = sanitizeRunePerkIds(runePage.selectedPerkIds);
  const existingPrio = pages.find((p) => p.isEditable && p.name.startsWith('Prio - '));
  let backup: {
    name: string;
    primaryStyleId: number;
    subStyleId: number;
    selectedPerkIds: number[];
    current: boolean;
  } | null = null;

  if (existingPrio) {
    // 1º Intentar actualización in-place con PUT (instantáneo y nunca pierde el slot)
    try {
      await lcuWrite(
        creds,
        'PUT',
        `/lol-perks/v1/pages/${existingPrio.id}`,
        {
          id: existingPrio.id,
          name: runePage.name,
          primaryStyleId: runePage.primaryStyleId,
          subStyleId: runePage.subStyleId,
          selectedPerkIds: safePerkIds,
          current: true,
        },
        { requestFn: req }
      );
      return { ok: true, message: `Página "${runePage.name}" actualizada en LoL.` };
    } catch {
      // Fallback seguro a DELETE + POST con respaldo en memoria
    }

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
      await lcuWrite(creds, 'DELETE', `/lol-perks/v1/pages/${existingPrio.id}`, undefined, {
        requestFn: req,
        verifiedPrioPageId: existingPrio.id,
        verifiedPrioPageName: existingPrio.name,
      });
    } catch (err) {
      return {
        ok: false,
        code: 'INTERNAL',
        message: err instanceof Error ? err.message : 'No se pudo reemplazar la página anterior de Prio.',
      };
    }
  }

  try {
    await lcuWrite(
      creds,
      'POST',
      '/lol-perks/v1/pages',
      {
        name: runePage.name,
        primaryStyleId: runePage.primaryStyleId,
        subStyleId: runePage.subStyleId,
        selectedPerkIds: safePerkIds,
        current: true,
      },
      { requestFn: req }
    );

    return { ok: true, message: `Página "${runePage.name}" importada al cliente de LoL.` };
  } catch (err) {
    if (backup) {
      try {
        await lcuWrite(creds, 'POST', '/lol-perks/v1/pages', backup, { requestFn: req });
      } catch {
        // Reportar error original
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

    // Si todos los espacios están ocupados (ej. 2/2 páginas), actualizar la página activa en lugar de mostrar error
    if (isNoSlotLcuError(err)) {
      const target =
        pages.find((p) => p.isEditable && p.current) ??
        pages.find((p) => p.isEditable);

      if (target) {
        backupOriginalRunePage(target);
        try {
          await lcuWrite(
            creds,
            'PUT',
            `/lol-perks/v1/pages/${target.id}`,
            {
              id: target.id,
              name: runePage.name,
              primaryStyleId: runePage.primaryStyleId,
              subStyleId: runePage.subStyleId,
              selectedPerkIds: safePerkIds,
              current: true,
            },
            { requestFn: req }
          );
          return {
            ok: true,
            message: `Página "${runePage.name}" aplicada en tu página activa.`,
          };
        } catch (putErr) {
          if (!isNoSlotLcuError(putErr)) {
            return {
              ok: false,
              code: 'INTERNAL',
              message:
                putErr instanceof Error
                  ? putErr.message
                  : 'No se pudo actualizar tu página de runas en LoL.',
            };
          }
        }
      }

      return {
        ok: false,
        code: 'NO_SLOT',
        message: 'No tienes espacio para otra página. Borra una en LoL y vuelve a intentarlo.',
      };
    }

    return {
      ok: false,
      code: 'INTERNAL',
      message:
        err instanceof Error
          ? err.message
          : 'No se pudo crear la página de runas en el cliente de LoL.',
    };
  }
}

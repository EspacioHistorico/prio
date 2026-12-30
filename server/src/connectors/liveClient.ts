import https from 'node:https';
import type {
  LiveGameState,
  LiveItem,
  LivePlayer,
  LiveStructureLoss,
  LiveTelemetry,
  TeamSide,
  TeleportAccess,
} from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';
import {
  LiveEventLedger,
  normalizeName,
  parseDragonKind,
  parseInhibId,
  parseStolen,
  parseTurretId,
  warnUnknownStructureOnce,
  type RawLiveEvent,
} from './liveEvents.js';

const liveAgent = new https.Agent({ rejectUnauthorized: false });

export interface RawLiveItem {
  itemID: number;
  displayName: string;
  price: number;
  count: number;
  slot?: number;
}

export interface RawLivePlayer {
  championName: string;
  rawChampionName?: string;
  riotIdGameName?: string;
  summonerName: string;
  team: 'ORDER' | 'CHAOS';
  position: string;
  level: number;
  isDead?: boolean;
  respawnTimer?: number;
  scores: {
    kills: number;
    deaths: number;
    assists: number;
    creepScore: number;
    wardScore?: number;
  };
  summonerSpells?: {
    summonerSpellOne?: { displayName?: string; rawDisplayName?: string };
    summonerSpellTwo?: { displayName?: string; rawDisplayName?: string };
  };
  items: RawLiveItem[];
}

export interface RawAllGameData {
  activePlayer: {
    riotIdGameName?: string;
    summonerName: string;
    level: number;
    currentGold: number;
  };
  allPlayers: RawLivePlayer[];
  events?: {
    Events?: RawLiveEvent[];
  };
  gameData?: {
    gameTime: number;
    gameMode: string;
  };
}

function fetchAllGameData(): Promise<RawAllGameData> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: 2999,
        path: '/liveclientdata/allgamedata',
        method: 'GET',
        agent: liveAgent,
        timeout: 1500,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(Buffer.from(c)));
        res.on('end', () => {
          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`LiveClient HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as RawAllGameData);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('LiveClient timeout')));
    req.end();
  });
}

export function normalizeItems(items: RawLiveItem[]): LiveItem[] {
  return (items || []).map((i) => {
    const info = getItemById(i.itemID);
    return {
      itemId: i.itemID,
      name: i.displayName || info.name,
      // Usar siempre coste total de DataDragon (no price de :2999)
      cost: info.cost > 0 ? info.cost : i.price,
      count: i.count,
      slot: typeof i.slot === 'number' ? i.slot : undefined,
      iconUrl: getItemIconUrl(i.itemID),
    };
  });
}

function spellRawNames(p: RawLivePlayer): string[] | null {
  if (!p.summonerSpells) return null;
  const s1 = p.summonerSpells.summonerSpellOne?.rawDisplayName || '';
  const s2 = p.summonerSpells.summonerSpellTwo?.rawDisplayName || '';
  if (!s1 && !s2) return null;
  return [s1, s2];
}

function resolveTeleport(p: RawLivePlayer): TeleportAccess | undefined {
  const raws = spellRawNames(p);
  if (!raws) return undefined;
  if (raws.some((r) => /SummonerTeleport/i.test(r))) return 'spell';
  if ((p.position || '').toUpperCase() === 'TOP') return 'role_possible';
  return 'none';
}

function resolveHasSmite(p: RawLivePlayer): boolean | undefined {
  const raws = spellRawNames(p);
  if (!raws) return undefined;
  return raws.some((r) => /Smite/i.test(r));
}

function buildTeamNameLookup(
  allPlayers: RawLivePlayer[],
  myTeam: 'ORDER' | 'CHAOS'
): Map<string, TeamSide | null> {
  const lookup = new Map<string, TeamSide | null>();
  const register = (rawName: string | undefined, side: TeamSide) => {
    const key = normalizeName(rawName);
    if (!key) return;
    if (!lookup.has(key)) {
      lookup.set(key, side);
    } else if (lookup.get(key) !== side) {
      // Mismo nombre en ambos equipos → ambiguo
      lookup.set(key, null);
    }
  };
  for (const p of allPlayers) {
    const side: TeamSide = p.team === myTeam ? 'ally' : 'enemy';
    register(p.summonerName, side);
    register(p.riotIdGameName, side);
  }
  return lookup;
}

function resolveSideByName(
  lookup: Map<string, TeamSide | null>,
  rawName?: string
): TeamSide | null {
  const key = normalizeName(rawName);
  if (!key) return null;
  return lookup.has(key) ? (lookup.get(key) ?? null) : null;
}

function resolveEpicTeam(
  lookup: Map<string, TeamSide | null>,
  ev: RawLiveEvent
): TeamSide | null {
  const fromKiller = resolveSideByName(lookup, ev.KillerName);
  if (fromKiller) return fromKiller;
  if (Array.isArray(ev.Assisters)) {
    for (const a of ev.Assisters) {
      const fromAssister = resolveSideByName(lookup, a);
      if (fromAssister) return fromAssister;
    }
  }
  return null;
}

export function normalizeLiveGame(
  raw: RawAllGameData,
  ledger?: LiveEventLedger
): LiveGameState | null {
  const gameTime = raw.gameData?.gameTime ?? 0;
  const mins = Math.max(1, gameTime / 60);
  const activeName = raw.activePlayer?.summonerName || '';
  const activeShort = raw.activePlayer?.riotIdGameName || activeName;
  const activeNorm = normalizeName(activeShort) || normalizeName(activeName);

  const rawPlayers = raw.allPlayers || [];
  if (rawPlayers.length === 0) return null;

  const provisionalMe =
    rawPlayers.find(
      (p) =>
        p.summonerName === activeName ||
        (!!p.riotIdGameName && p.riotIdGameName === raw.activePlayer.riotIdGameName)
    ) || rawPlayers[0];
  const myTeam: 'ORDER' | 'CHAOS' = provisionalMe.team || 'ORDER';

  const allNormalized: LivePlayer[] = rawPlayers.map((p) => {
    const isMe =
      p.summonerName === activeName ||
      (!!p.riotIdGameName && p.riotIdGameName === raw.activePlayer.riotIdGameName);
    const resolved =
      resolveChampion(p.rawChampionName, { warn: false }) ||
      resolveChampion(p.championName, { warn: false });
    const championName = resolved?.name || p.championName;
    const iconKey = resolved?.id || p.championName;
    const isAlly = p.team === myTeam;
    const player: LivePlayer = {
      championName,
      summonerName: p.riotIdGameName || p.summonerName,
      team: p.team,
      position: p.position || '',
      level: p.level || 1,
      kills: p.scores?.kills ?? 0,
      deaths: p.scores?.deaths ?? 0,
      assists: p.scores?.assists ?? 0,
      creepScore: p.scores?.creepScore ?? 0,
      items: normalizeItems(p.items),
      isActivePlayer: isMe,
      iconUrl: getChampionIconUrl(iconKey),
    };

    if (typeof p.isDead === 'boolean') player.isDead = p.isDead;
    if (typeof p.respawnTimer === 'number' && Number.isFinite(p.respawnTimer)) {
      player.respawnTimer = Math.max(0, p.respawnTimer);
    }
    // wardScore SOLO se rellena en aliados (guardrail de cumplimiento)
    if (isAlly && typeof p.scores?.wardScore === 'number' && Number.isFinite(p.scores.wardScore)) {
      player.wardScore = Math.max(0, p.scores.wardScore);
    }
    const tp = resolveTeleport(p);
    if (tp !== undefined) player.teleport = tp;
    const smite = resolveHasSmite(p);
    if (smite !== undefined) player.hasSmite = smite;

    return player;
  });

  const me = allNormalized.find((p) => p.isActivePlayer) || allNormalized[0];
  if (!me) return null;

  const allies = allNormalized.filter((p) => p.team === myTeam);
  const enemies = allNormalized.filter((p) => p.team !== myTeam);

  const rosterKey =
    rawPlayers
      .map((p) => `${p.team}:${p.championName}`)
      .sort()
      .join(',') + `|${activeNorm}`;

  const activeLedger = ledger ?? new LiveEventLedger();
  const dedupedEvents = activeLedger.ingest(raw.events?.Events || [], gameTime, rosterKey);
  const teamLookup = buildTeamNameLookup(rawPlayers, myTeam);

  const dragons: LiveTelemetry['dragons'] = [];
  const barons: LiveTelemetry['barons'] = [];
  const heralds: LiveTelemetry['heralds'] = [];
  const hordes: LiveTelemetry['hordes'] = [];
  const turretsLost: LiveStructureLoss[] = [];
  const inhibitorsLost: LiveStructureLoss[] = [];
  const aces: LiveTelemetry['aces'] = [];
  const kills: LiveTelemetry['kills'] = [];
  const deathTimes: number[] = [];

  for (const ev of dedupedEvents) {
    const time = ev.EventTime;
    if (ev.EventName === 'DragonKill') {
      dragons.push({
        by: resolveEpicTeam(teamLookup, ev),
        kind: parseDragonKind(ev.DragonType),
        stolen: parseStolen(ev.Stolen),
        time,
      });
    } else if (ev.EventName === 'BaronKill') {
      barons.push({
        by: resolveEpicTeam(teamLookup, ev),
        stolen: parseStolen(ev.Stolen),
        time,
      });
    } else if (ev.EventName === 'HeraldKill') {
      heralds.push({
        by: resolveEpicTeam(teamLookup, ev),
        time,
      });
    } else if (ev.EventName === 'HordeKill') {
      hordes.push({
        by: resolveEpicTeam(teamLookup, ev),
        time,
      });
    } else if (ev.EventName === 'TurretKilled') {
      const parsed = parseTurretId(ev.TurretKilled);
      if (parsed) {
        turretsLost.push({
          owner: parsed.ownerTeam === myTeam ? 'ally' : 'enemy',
          lane: parsed.lane,
          tier: parsed.tier,
          time,
        });
      } else {
        const killerSide = resolveSideByName(teamLookup, ev.KillerName);
        if (killerSide) {
          turretsLost.push({
            owner: killerSide === 'ally' ? 'enemy' : 'ally',
            lane: null,
            tier: null,
            time,
          });
        } else if (ev.TurretKilled) {
          warnUnknownStructureOnce(ev.TurretKilled);
        }
      }
    } else if (ev.EventName === 'InhibKilled') {
      const parsed = parseInhibId(ev.InhibKilled);
      if (parsed) {
        inhibitorsLost.push({
          owner: parsed.ownerTeam === myTeam ? 'ally' : 'enemy',
          lane: parsed.lane,
          tier: 'inhibitor',
          time,
        });
      } else {
        const killerSide = resolveSideByName(teamLookup, ev.KillerName);
        if (killerSide) {
          inhibitorsLost.push({
            owner: killerSide === 'ally' ? 'enemy' : 'ally',
            lane: null,
            tier: 'inhibitor',
            time,
          });
        } else if (ev.InhibKilled) {
          warnUnknownStructureOnce(ev.InhibKilled);
        }
      }
    } else if (ev.EventName === 'Ace') {
      const by: TeamSide | null =
        ev.AcingTeam === 'ORDER' || ev.AcingTeam === 'CHAOS'
          ? ev.AcingTeam === myTeam
            ? 'ally'
            : 'enemy'
          : resolveSideByName(teamLookup, ev.Acer);
      aces.push({ by, time });
    } else if (ev.EventName === 'ChampionKill') {
      const normVictim = normalizeName(ev.VictimName);
      const normKiller = normalizeName(ev.KillerName);
      const killerSide = resolveSideByName(teamLookup, ev.KillerName);
      kills.push({
        killerName: killerSide && normKiller ? normKiller : null,
        victimName: normVictim,
        by: killerSide,
        time,
      });
      if (
        activeNorm &&
        normVictim &&
        (normVictim === activeNorm || normVictim === normalizeName(activeName))
      ) {
        deathTimes.push(Math.round(time));
      }
    }
  }

  const epicFeed: LiveTelemetry['epicFeed'] =
    dragons.length + barons.length + heralds.length + hordes.length > 0 ? 'seen' : 'unseen';

  const allyWardScore: number | null =
    allies.length > 0 && allies.every((a) => typeof a.wardScore === 'number')
      ? allies.reduce((sum, a) => sum + (a.wardScore || 0), 0)
      : null;

  const telemetry: LiveTelemetry = {
    epicFeed,
    dragons,
    barons,
    heralds,
    hordes,
    turretsLost,
    inhibitorsLost,
    aces,
    kills,
    allyWardScore,
  };

  // objectives siempre recalculados desde telemetría deduplicada
  const objectives = {
    allyDragons: dragons.filter((d) => d.by === 'ally').length,
    enemyDragons: dragons.filter((d) => d.by === 'enemy').length,
    allyTowers: turretsLost.filter((t) => t.owner === 'enemy').length,
    enemyTowers: turretsLost.filter((t) => t.owner === 'ally').length,
    allyBarons: barons.filter((b) => b.by === 'ally').length,
    enemyBarons: barons.filter((b) => b.by === 'enemy').length,
  };

  return {
    gameTime,
    gameMode: raw.gameData?.gameMode || 'CLASSIC',
    activePlayer: {
      championName: me.championName,
      summonerName: activeShort,
      level: raw.activePlayer.level || me.level || 1,
      currentGold: raw.activePlayer.currentGold || 0,
      kills: me.kills,
      deaths: me.deaths,
      assists: me.assists,
      cs: me.creepScore,
      csPerMin: Number((me.creepScore / mins).toFixed(1)),
      items: me.items,
      deathTimes,
      iconUrl: me.iconUrl,
    },
    allies,
    enemies,
    events: dedupedEvents.slice(-12).map((e) => ({
      eventName: e.EventName,
      eventTime: e.EventTime,
    })),
    objectives,
    telemetry,
  };
}

export async function pollLiveClient(
  ledger?: LiveEventLedger
): Promise<{ connected: boolean; liveGame: LiveGameState | null }> {
  try {
    const raw = await fetchAllGameData();
    const liveGame = normalizeLiveGame(raw, ledger);
    return { connected: Boolean(liveGame), liveGame };
  } catch {
    return { connected: false, liveGame: null };
  }
}

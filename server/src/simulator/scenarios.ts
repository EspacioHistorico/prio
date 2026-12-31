import type {
  ChampSelectState,
  LiveGameState,
  LiveTelemetry,
  MatchSummary,
  PlayerProfile,
  TimelineAutopsy,
  UserConfig,
} from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';
import { analyzeTimeline, type RiotMatchDetail, type RiotTimelineData } from '../engines/timelineEngine.js';

function item(id: number) {
  const info = getItemById(id);
  return {
    itemId: id,
    name: info.name,
    cost: info.cost,
    iconUrl: getItemIconUrl(id),
  };
}

export function buildSimulatedChampSelect(config: UserConfig): ChampSelectState {
  const playerRole = config.primaryRole || 'MIDDLE';
  return {
    phase: 'FINALIZATION',
    playerRole,
    sessionKey: 'sim-session-1',
    timerRemainingSec: 24,
    playerSpells: { d: 14, f: 4 },
    playerLock: { championId: 0, locked: false },
    bans: ['Katarina', 'Darius', 'Caitlyn', 'Blitzcrank'],
    allies: [
      { championId: 157, championName: 'Yasuo', role: 'TOP', summonerName: 'VientoSur', recentWinrate: 44, recentGames: 25, streak: -3 },
      { championId: 234, championName: 'Viego', role: 'JUNGLE', summonerName: 'RuinaLAT', recentWinrate: 58, recentGames: 19, streak: 3 },
      { championId: 0, championName: '', role: playerRole, isPlayer: true, summonerName: config.summonerName || 'Tú' },
      { championId: 222, championName: 'Jinx', role: 'BOTTOM', summonerName: 'PowPow99', recentWinrate: 52, recentGames: 31, streak: 1 },
      { championId: 412, championName: 'Thresh', role: 'UTILITY', summonerName: 'LanternGod', recentWinrate: 46, recentGames: 15, streak: -2 },
    ],
    enemies: [
      { championId: 266, championName: 'Aatrox', role: 'TOP' },
      { championId: 154, championName: 'Zac', role: 'JUNGLE' },
      { championId: 238, championName: 'Zed', role: 'MIDDLE' },
      { championId: 145, championName: "Kai'Sa", role: 'BOTTOM' },
      { championId: 16, championName: 'Soraka', role: 'UTILITY' },
    ],
  };
}

export function buildSimulatedGameplanLobby(config: UserConfig): ChampSelectState {
  const cs = buildSimulatedChampSelect(config);
  const rawPlayerChamp = config.championPool[0] || 'Ahri';
  const resolved =
    resolveChampion(rawPlayerChamp, { warn: false }) ||
    resolveChampion('Ahri', { warn: false });
  const playerChampId = resolved?.key || 103;
  const playerChampName = resolved?.name || rawPlayerChamp;
  cs.allies = cs.allies.map((a) =>
    a.isPlayer ? { ...a, championId: playerChampId, championName: playerChampName } : a
  );
  cs.playerLock = { championId: playerChampId, locked: true };
  return cs;
}

export function buildSimulatedLiveGame(
  config: UserConfig,
  overrideGold?: number
): LiveGameState {
  const playerChamp = config.championPool[0] || 'Ahri';
  const currentGold = typeof overrideGold === 'number' ? overrideGold : 1350;

  return {
    gameTime: 860, // 14:20
    gameMode: 'CLASSIC',
    activePlayer: {
      championName: playerChamp,
      summonerName: config.summonerName || 'Tú',
      level: 10,
      currentGold,
      kills: 2,
      deaths: 2,
      assists: 3,
      cs: 102,
      csPerMin: 7.1,
      items: [item(1056), item(3118), item(3020)],
      deathTimes: [215, 620],
      iconUrl: getChampionIconUrl(playerChamp),
    },
    allies: [
      {
        championName: 'Yasuo', summonerName: 'VientoSur', team: 'ORDER', position: 'TOP',
        level: 10, kills: 1, deaths: 4, assists: 1, creepScore: 95,
        items: [item(6672), item(3006)], iconUrl: getChampionIconUrl('Yasuo'),
      },
      {
        championName: 'Viego', summonerName: 'RuinaLAT', team: 'ORDER', position: 'JUNGLE',
        level: 10, kills: 4, deaths: 2, assists: 2, creepScore: 88,
        items: [item(6672), item(3047)], iconUrl: getChampionIconUrl('Viego'),
      },
      {
        championName: playerChamp, summonerName: config.summonerName || 'Tú', team: 'ORDER', position: 'MIDDLE',
        level: 10, kills: 2, deaths: 2, assists: 3, creepScore: 102, isActivePlayer: true,
        items: [item(1056), item(3118), item(3020)], iconUrl: getChampionIconUrl(playerChamp),
      },
      {
        championName: 'Jinx', summonerName: 'PowPow99', team: 'ORDER', position: 'BOTTOM',
        level: 9, kills: 2, deaths: 2, assists: 3, creepScore: 110,
        items: [item(3031), item(3006)], iconUrl: getChampionIconUrl('Jinx'),
      },
      {
        championName: 'Thresh', summonerName: 'LanternGod', team: 'ORDER', position: 'UTILITY',
        level: 8, kills: 0, deaths: 3, assists: 6, creepScore: 19,
        items: [item(3190), item(3158)], iconUrl: getChampionIconUrl('Thresh'),
      },
    ],
    enemies: [
      {
        championName: 'Aatrox', summonerName: 'DarkinKing', team: 'CHAOS', position: 'TOP',
        level: 11, kills: 3, deaths: 1, assists: 1, creepScore: 118,
        items: [item(6692), item(3047), item(1057)], iconUrl: getChampionIconUrl('Aatrox'),
      },
      {
        championName: 'Zac', summonerName: 'BlobJump', team: 'CHAOS', position: 'JUNGLE',
        level: 9, kills: 1, deaths: 2, assists: 7, creepScore: 76,
        items: [item(3068), item(3111), item(1057)], iconUrl: getChampionIconUrl('Zac'),
      },
      {
        championName: 'Zed', summonerName: 'ShadowDiff', team: 'CHAOS', position: 'MIDDLE',
        level: 11, kills: 5, deaths: 1, assists: 2, creepScore: 121,
        items: [item(3142), item(6697), item(3158)], iconUrl: getChampionIconUrl('Zed'),
      },
      {
        championName: "Kai'Sa", summonerName: 'VoidADC', team: 'CHAOS', position: 'BOTTOM',
        level: 9, kills: 2, deaths: 2, assists: 3, creepScore: 108,
        items: [item(6672), item(3006)], iconUrl: getChampionIconUrl("Kai'Sa"),
      },
      {
        championName: 'Soraka', summonerName: 'HealBot', team: 'CHAOS', position: 'UTILITY',
        level: 8, kills: 0, deaths: 2, assists: 8, creepScore: 14,
        items: [item(6617), item(3158), item(1033)], iconUrl: getChampionIconUrl('Soraka'),
      },
    ],
    events: [
      { eventName: 'DragonKill', eventTime: 495 },
      { eventName: 'TurretKilled', eventTime: 780 },
    ],
  };
}

export type DemoBrainCase =
  | 'parejo'
  | 'ventaja_5v4'
  | 'remontada'
  | 'baron_activo'
  | 'alma_rival'
  | 'inferioridad';

export const VALID_DEMO_BRAIN_CASES: readonly DemoBrainCase[] = [
  'parejo',
  'ventaja_5v4',
  'remontada',
  'baron_activo',
  'alma_rival',
  'inferioridad',
];

function emptySeenTelemetry(): LiveTelemetry {
  return {
    epicFeed: 'seen',
    dragons: [],
    barons: [],
    heralds: [],
    hordes: [],
    turretsLost: [],
    inhibitorsLost: [],
    aces: [],
    kills: [],
    allyWardScore: null,
  };
}

export function applyDemoBrainCase(
  base: LiveGameState,
  brainCase: DemoBrainCase
): LiveGameState {
  const live: LiveGameState = {
    ...base,
    activePlayer: { ...base.activePlayer },
    allies: base.allies.map((a) => ({
      ...a,
      isDead: false,
      respawnTimer: 0,
      hasSmite: a.position === 'JUNGLE',
    })),
    enemies: base.enemies.map((e) => ({
      ...e,
      isDead: false,
      respawnTimer: 0,
      hasSmite: e.position === 'JUNGLE',
    })),
    events: [...base.events],
  };

  const telemetry = emptySeenTelemetry();
  let allyDragons = 0;
  let enemyDragons = 0;
  let allyTowers = 0;
  let enemyTowers = 0;
  let allyBarons = 0;
  let enemyBarons = 0;

  switch (brainCase) {
    case 'parejo': {
      // 18:00, 5v5, even kills/towers, dragon recently taken (next in 180 s), baron not yet spawned
      live.gameTime = 1080;
      live.allies = live.allies.map((a, idx) => ({
        ...a,
        kills: idx === 2 ? 2 : 1,
        deaths: 1,
        assists: 2,
        level: 11,
        creepScore: a.position === 'UTILITY' ? 24 : 135,
      }));
      live.enemies = live.enemies.map((e, idx) => ({
        ...e,
        kills: idx === 2 ? 2 : 1,
        deaths: 1,
        assists: 2,
        level: 11,
        creepScore: e.position === 'UTILITY' ? 22 : 134,
      }));
      live.activePlayer.kills = 2;
      live.activePlayer.deaths = 1;
      live.activePlayer.assists = 2;
      telemetry.dragons = [
        { time: 600, by: 'ally', kind: 'fire', stolen: false },
        { time: 960, by: 'enemy', kind: 'earth', stolen: false },
      ];
      allyDragons = 1;
      enemyDragons = 1;
      allyTowers = 1;
      enemyTowers = 1;
      break;
    }

    case 'ventaja_5v4': {
      // 27:00, 5v4 with enemy jungler dead 38 s, Baron alive, dragon recently killed
      live.gameTime = 1620;
      live.allies = live.allies.map((a, idx) => ({
        ...a,
        kills: idx === 1 ? 5 : 3,
        deaths: 2,
        assists: 4,
        level: 15,
        creepScore: a.position === 'UTILITY' ? 35 : 195,
      }));
      live.enemies = live.enemies.map((e) => {
        const isJg = e.position === 'JUNGLE';
        return {
          ...e,
          kills: 2,
          deaths: isJg ? 4 : 3,
          assists: 2,
          level: 14,
          creepScore: e.position === 'UTILITY' ? 30 : 175,
          isDead: isJg,
          respawnTimer: isJg ? 38 : 0,
        };
      });
      live.activePlayer.kills = 3;
      live.activePlayer.deaths = 2;
      live.activePlayer.assists = 4;
      telemetry.dragons = [
        { time: 720, by: 'ally', kind: 'water', stolen: false },
        { time: 1080, by: 'enemy', kind: 'air', stolen: false },
        { time: 1450, by: 'ally', kind: 'hextech', stolen: false },
      ];
      allyDragons = 2;
      enemyDragons = 1;
      allyTowers = 4;
      enemyTowers = 2;
      break;
    }

    case 'remontada': {
      // 18:00, behind, enemy Zed on a 4-kill streak, no objective <= 60 s -> hunt_streak + enemy_streak alert
      live.gameTime = 1080;
      live.allies = live.allies.map((a) => ({
        ...a,
        kills: a.isActivePlayer ? 2 : 1,
        deaths: 4,
        assists: 2,
        level: 10,
        creepScore: a.position === 'UTILITY' ? 22 : 118,
      }));
      live.enemies = live.enemies.map((e) => {
        const isZed = e.championName === 'Zed';
        return {
          ...e,
          kills: isZed ? 8 : 3,
          deaths: isZed ? 1 : 2,
          assists: 3,
          level: isZed ? 13 : 11,
          creepScore: e.position === 'UTILITY' ? 26 : 150,
        };
      });
      live.activePlayer.kills = 2;
      live.activePlayer.deaths = 4;
      live.activePlayer.assists = 2;
      telemetry.dragons = [
        { time: 600, by: 'enemy', kind: 'fire', stolen: false },
        { time: 960, by: 'enemy', kind: 'earth', stolen: false },
      ];
      telemetry.kills = [
        { time: 700, killerName: 'ShadowDiff', victimName: base.activePlayer.summonerName, by: 'enemy' },
        { time: 800, killerName: 'ShadowDiff', victimName: 'RuinaLAT', by: 'enemy' },
        { time: 900, killerName: 'ShadowDiff', victimName: base.activePlayer.summonerName, by: 'enemy' },
        { time: 1000, killerName: 'ShadowDiff', victimName: 'LanternGod', by: 'enemy' },
      ];
      allyDragons = 0;
      enemyDragons = 2;
      allyTowers = 1;
      enemyTowers = 4;
      break;
    }

    case 'baron_activo': {
      // 28:00, ally Baron killed 40 s ago (140 s remaining), ahead -> baron_lanes + ally_baron
      live.gameTime = 1680;
      live.allies = live.allies.map((a, idx) => ({
        ...a,
        kills: idx === 2 ? 6 : 4,
        deaths: 2,
        assists: 5,
        level: 15,
        creepScore: a.position === 'UTILITY' ? 40 : 210,
      }));
      live.enemies = live.enemies.map((e) => ({
        ...e,
        kills: 2,
        deaths: 4,
        assists: 2,
        level: 13,
        creepScore: e.position === 'UTILITY' ? 32 : 175,
      }));
      live.activePlayer.kills = 6;
      live.activePlayer.deaths = 2;
      live.activePlayer.assists = 5;
      telemetry.barons = [{ time: 1640, by: 'ally', stolen: false }];
      telemetry.dragons = [
        { time: 720, by: 'ally', kind: 'fire', stolen: false },
        { time: 1140, by: 'ally', kind: 'water', stolen: false },
        { time: 1560, by: 'enemy', kind: 'air', stolen: false },
      ];
      allyBarons = 1;
      allyDragons = 2;
      enemyDragons = 1;
      allyTowers = 5;
      enemyTowers = 2;
      break;
    }

    case 'alma_rival': {
      // 26:00, enemy at 3 dragons (last at 1320 -> next in 60 s), slightly behind -> deny_soul
      live.gameTime = 1560;
      live.allies = live.allies.map((a) => ({
        ...a,
        kills: 2,
        deaths: 3,
        assists: 3,
        level: 14,
        creepScore: a.position === 'UTILITY' ? 34 : 185,
      }));
      live.enemies = live.enemies.map((e) => ({
        ...e,
        kills: 3,
        deaths: 2,
        assists: 3,
        level: 14,
        creepScore: e.position === 'UTILITY' ? 34 : 192,
      }));
      live.activePlayer.kills = 2;
      live.activePlayer.deaths = 3;
      live.activePlayer.assists = 3;
      telemetry.dragons = [
        { time: 420, by: 'enemy', kind: 'fire', stolen: false },
        { time: 840, by: 'enemy', kind: 'earth', stolen: false },
        { time: 1320, by: 'enemy', kind: 'water', stolen: false },
      ];
      allyDragons = 0;
      enemyDragons = 3;
      allyTowers = 2;
      enemyTowers = 3;
      break;
    }

    case 'inferioridad': {
      // 23:00, 3v5 for 28 s -> give_ground critical + numbers_down alert
      live.gameTime = 1380;
      live.allies = live.allies.map((a, idx) => {
        const dead = idx === 0 || idx === 4;
        return {
          ...a,
          kills: 2,
          deaths: dead ? 4 : 2,
          assists: 2,
          level: 13,
          creepScore: a.position === 'UTILITY' ? 28 : 165,
          isDead: dead,
          respawnTimer: idx === 0 ? 28 : idx === 4 ? 35 : 0,
        };
      });
      live.enemies = live.enemies.map((e) => ({
        ...e,
        kills: 3,
        deaths: 2,
        assists: 3,
        level: 13,
        creepScore: e.position === 'UTILITY' ? 28 : 172,
      }));
      live.activePlayer.kills = 2;
      live.activePlayer.deaths = 2;
      live.activePlayer.assists = 2;
      telemetry.dragons = [
        { time: 660, by: 'ally', kind: 'air', stolen: false },
        { time: 1100, by: 'enemy', kind: 'hextech', stolen: false },
      ];
      allyDragons = 1;
      enemyDragons = 1;
      allyTowers = 2;
      enemyTowers = 3;
      break;
    }
  }

  live.telemetry = telemetry;
  live.objectives = {
    allyDragons,
    enemyDragons,
    allyTowers,
    enemyTowers,
    allyBarons,
    enemyBarons,
  };
  return live;
}

export type DemoPhaseOverride = 'auto' | 'early' | 'mid' | 'late';

export const VALID_DEMO_PHASES: readonly DemoPhaseOverride[] = [
  'auto',
  'early',
  'mid',
  'late',
];

export function applyDemoPhaseOverride(
  live: LiveGameState,
  phase: DemoPhaseOverride
): LiveGameState {
  if (phase === 'auto') return live;

  const targetTime = phase === 'early' ? 480 : phase === 'mid' ? 1080 : 1740;
  const targetLv = phase === 'early' ? 6 : phase === 'mid' ? 11 : 15;
  const targetCs = phase === 'early' ? 58 : phase === 'mid' ? 135 : 215;

  const next: LiveGameState = {
    ...live,
    gameTime: targetTime,
    activePlayer: {
      ...live.activePlayer,
      level: targetLv,
      cs: targetCs,
      csPerMin: Number((targetCs / Math.max(1, targetTime / 60)).toFixed(1)),
    },
    allies: live.allies.map((a) => ({
      ...a,
      level: a.position === 'UTILITY' ? Math.max(4, targetLv - 2) : targetLv,
      creepScore: a.position === 'UTILITY' ? Math.round(targetCs * 0.2) : targetCs,
    })),
    enemies: live.enemies.map((e) => ({
      ...e,
      level: e.position === 'UTILITY' ? Math.max(4, targetLv - 2) : targetLv,
      creepScore: e.position === 'UTILITY' ? Math.round(targetCs * 0.2) : targetCs,
    })),
  };

  if (next.telemetry) {
    // Keep Baron buff active if we jumped into late/baron_activo scenario
    const hasBaron = next.telemetry.barons.some((b) => b.by === 'ally');
    if (hasBaron && phase === 'late') {
      next.telemetry = {
        ...next.telemetry,
        barons: next.telemetry.barons.map((b) =>
          b.by === 'ally' ? { ...b, time: targetTime - 40 } : b
        ),
      };
    } else if (hasBaron && phase === 'early') {
      next.telemetry = { ...next.telemetry, barons: [] };
    }
  }

  return next;
}

export function buildSimulatedProfile(config: UserConfig): PlayerProfile {
  const champ = resolveChampion(config.championPool[0] || 'Ahri', { warn: false });
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const simPoints = [
    { daysAgo: 26, tier: 'Oro', division: 'II', lp: 32, score: 1432, wins: 16, losses: 17 },
    { daysAgo: 24, tier: 'Oro', division: 'II', lp: 64, score: 1464, wins: 17, losses: 17 },
    { daysAgo: 22, tier: 'Oro', division: 'I', lp: 12, score: 1512, wins: 19, losses: 17 },
    { daysAgo: 20, tier: 'Oro', division: 'I', lp: 58, score: 1558, wins: 20, losses: 17 },
    { daysAgo: 18, tier: 'Platino', division: 'IV', lp: 14, score: 1614, wins: 21, losses: 18 },
    { daysAgo: 16, tier: 'Platino', division: 'IV', lp: 72, score: 1672, wins: 23, losses: 18 },
    { daysAgo: 14, tier: 'Platino', division: 'III', lp: 28, score: 1728, wins: 24, losses: 19 },
    { daysAgo: 12, tier: 'Platino', division: 'II', lp: 45, score: 1845, wins: 25, losses: 20 },
    { daysAgo: 10, tier: 'Platino', division: 'I', lp: 88, score: 1988, wins: 26, losses: 21 },
    { daysAgo: 8, tier: 'Esmeralda', division: 'IV', lp: 79, score: 2079, wins: 27, losses: 21 },
    { daysAgo: 6, tier: 'Esmeralda', division: 'IV', lp: 36, score: 2036, wins: 27, losses: 22 },
    { daysAgo: 4, tier: 'Esmeralda', division: 'IV', lp: 18, score: 2018, wins: 27, losses: 23 },
    { daysAgo: 2, tier: 'Esmeralda', division: 'IV', lp: 62, score: 2062, wins: 28, losses: 23 },
    { daysAgo: 0, tier: 'Esmeralda', division: 'IV', lp: 44, score: 2044, wins: 28, losses: 24 },
  ];
  return {
    riotId: config.summonerName || 'Demo#LAS',
    level: 142,
    solo: { tier: 'Esmeralda', division: 'IV', lp: 44, wins: 28, losses: 24 },
    flex: { tier: 'Platino', division: 'II', lp: 18, wins: 9, losses: 7 },
    splashChampionKey: champ?.id || 'Ahri',
    storedMatches: 20,
    lastSyncAt: new Date(now).toISOString(),
    source: 'simulator',
    lpHistory: simPoints.map((p) => ({
      recordedAt: new Date(now - p.daysAgo * dayMs).toISOString(),
      tier: p.tier,
      division: p.division,
      lp: p.lp,
      score: p.score,
      wins: p.wins,
      losses: p.losses,
    })),
  };
}

export function buildSimulatedHistory(config: UserConfig): MatchSummary[] {
  const now = Date.now();
  const champs = ['Ahri', 'Orianna', 'Syndra', 'Lux', 'Viktor'];
  const pool = config.championPool.length >= 2 ? config.championPool : champs;
  const results: ('WIN' | 'LOSS')[] = [
    'LOSS', 'LOSS', 'WIN', 'WIN', 'WIN',
    'LOSS', 'WIN', 'LOSS', 'WIN', 'WIN',
    'LOSS', 'LOSS', 'WIN', 'WIN', 'LOSS',
    'WIN', 'WIN', 'LOSS', 'WIN', 'LOSS',
  ];

  return results.map((res, idx) => {
    const rawName = pool[idx % pool.length] || 'Ahri';
    const meta = resolveChampion(rawName, { warn: false });
    const key = meta?.id || 'Ahri';
    const isWin = res === 'WIN';
    const durationSec = 1520 + (idx % 6) * 140;
    const cs = isWin ? 195 + (idx % 5) * 12 : 158 + (idx % 4) * 10;
    const isAP = (meta?.damageType ?? 'AP') !== 'AD';
    return {
      gameId: String(900000100 - idx),
      playedAt: new Date(now - idx * 3 * 60 * 60 * 1000).toISOString(),
      queueId: idx % 5 === 4 ? 440 : 420,
      queueGroup: idx % 5 === 4 ? 'ranked_flex' : 'ranked_solo',
      mapId: 11,
      championId: meta?.key || 103,
      championKey: key,
      championName: meta?.name || rawName,
      championIconUrl: getChampionIconUrl(key),
      role: config.primaryRole || 'MIDDLE',
      roleConfidence: 'high',
      result: res,
      durationSec,
      kills: isWin ? 6 + (idx % 4) : 2 + (idx % 3),
      deaths: isWin ? 2 + (idx % 2) : 5 + (idx % 3),
      assists: isWin ? 7 + (idx % 5) : 3 + (idx % 4),
      cs,
      csPerMin: Number((cs / (durationSec / 60)).toFixed(1)),
      visionScore: 18 + (idx % 12),
      physicalDamageToChampions: isAP ? 2400 : 19500,
      magicDamageToChampions: isAP ? 21000 : 1800,
      itemIds: isAP ? [3118, 3020, 4645, 3157] : [3142, 3158, 6697, 6694],
      source: 'simulator',
    };
  });
}

export function buildSimulatedAutopsy(config: UserConfig): TimelineAutopsy {
  const puuid = 'sim-player-puuid';
  const champ = config.championPool[0] || 'Ahri';

  const makeSimpleMatch = (id: string, win: boolean, champName: string): RiotMatchDetail => ({
    metadata: { matchId: id },
    info: {
      gameDuration: 1680,
      mapId: 11,
      queueId: 420,
      participants: [
        {
          puuid,
          championName: champName,
          teamPosition: config.primaryRole,
          win,
          kills: win ? 7 : 3,
          deaths: win ? 2 : 6,
          assists: win ? 8 : 4,
          totalMinionsKilled: win ? 205 : 162,
          neutralMinionsKilled: 8,
          participantId: 1,
          teamId: 100,
        },
        {
          puuid: 'ally-top', championName: 'Yasuo', teamPosition: 'TOP', win,
          kills: 3, deaths: 4, assists: 2, totalMinionsKilled: 170, neutralMinionsKilled: 4,
          participantId: 2, teamId: 100,
        },
        {
          puuid: 'ally-jg', championName: 'Viego', teamPosition: 'JUNGLE', win,
          kills: 4, deaths: 3, assists: 6, totalMinionsKilled: 25, neutralMinionsKilled: 130,
          participantId: 3, teamId: 100,
        },
        {
          puuid: 'ally-adc', championName: 'Jinx', teamPosition: 'BOTTOM', win,
          kills: 5, deaths: 3, assists: 5, totalMinionsKilled: 205, neutralMinionsKilled: 6,
          participantId: 4, teamId: 100,
        },
        {
          puuid: 'ally-sup', championName: 'Thresh', teamPosition: 'UTILITY', win,
          kills: 1, deaths: 4, assists: 11, totalMinionsKilled: 30, neutralMinionsKilled: 0,
          participantId: 5, teamId: 100,
        },
        {
          puuid: 'enemy-mid',
          championName: 'Zed',
          teamPosition: 'MIDDLE',
          win: !win,
          kills: win ? 3 : 9,
          deaths: win ? 6 : 2,
          assists: 4,
          totalMinionsKilled: 185,
          neutralMinionsKilled: 4,
          participantId: 6,
          teamId: 200,
        },
        {
          puuid: 'enemy-jg',
          championName: 'Zac',
          teamPosition: 'JUNGLE',
          win: !win,
          kills: 2,
          deaths: 3,
          assists: 11,
          totalMinionsKilled: 30,
          neutralMinionsKilled: 120,
          participantId: 7,
          teamId: 200,
        },
        {
          puuid: 'enemy-top', championName: 'Aatrox', teamPosition: 'TOP', win: !win,
          kills: 5, deaths: 2, assists: 4, totalMinionsKilled: 190, neutralMinionsKilled: 4,
          participantId: 8, teamId: 200,
        },
        {
          puuid: 'enemy-adc', championName: "Kai'Sa", teamPosition: 'BOTTOM', win: !win,
          kills: 4, deaths: 3, assists: 6, totalMinionsKilled: 198, neutralMinionsKilled: 4,
          participantId: 9, teamId: 200,
        },
        {
          puuid: 'enemy-sup', championName: 'Soraka', teamPosition: 'UTILITY', win: !win,
          kills: 0, deaths: 2, assists: 14, totalMinionsKilled: 22, neutralMinionsKilled: 0,
          participantId: 10, teamId: 200,
        },
      ],
    },
  });

  const latestMatch = makeSimpleMatch('900000100', false, champ);
  const now = Date.now();
  const recentMatches: RiotMatchDetail[] = [
    latestMatch,
    makeSimpleMatch('900000099', false, 'Orianna'),
    makeSimpleMatch('900000098', true, champ),
    makeSimpleMatch('900000097', true, champ),
    makeSimpleMatch('900000096', true, 'Lux'),
    makeSimpleMatch('900000095', false, 'Syndra'),
    makeSimpleMatch('900000094', false, champ),
    makeSimpleMatch('900000093', true, champ),
  ].map((m, i) => ({
    ...m,
    info: { ...m.info, gameCreation: now - i * 45 * 60 * 1000 },
  }));

  const goldTrajectory = [
    500, 720, 1080, 1460, 1850, 2120, 2400, 2790, 3150, 3510,
    3890, 4200, 4520, 4800, 5100, 5350, 5600, 5880, 6220, 6500,
    6810, 7100, 7420, 7700, 7950, 8250, 8550, 8900,
  ];
  const oppTrajectory = [
    500, 760, 1120, 1520, 2020, 2380, 2760, 3120, 3500, 3920,
    4380, 4810, 5200, 5580, 6020, 6410, 6800, 7180, 7650, 8040,
    8460, 8820, 9220, 9650, 10020, 10440, 10820, 11200,
  ];

  const timeline: RiotTimelineData = {
    info: {
      frames: goldTrajectory.map((totalGold, idx) => {
        const events = [];
        if (idx === 4) {
          events.push({
            type: 'CHAMPION_KILL',
            timestamp: 235000, // 03:55
            killerId: 7,
            victimId: 1,
            assistingParticipantIds: [6],
            position: { x: 6420, y: 7850 },
          });
        }
        if (idx === 10) {
          events.push({
            type: 'CHAMPION_KILL',
            timestamp: 618000, // 10:18
            killerId: 6,
            victimId: 1,
            assistingParticipantIds: [],
            position: { x: 8950, y: 6900 },
          });
        }
        if (idx === 14) {
          events.push({
            type: 'ELITE_MONSTER_KILL',
            timestamp: 845000, // 14:05
            killerId: 7,
            monsterType: 'DRAGON',
            position: { x: 9866, y: 4414 },
          });
          events.push({
            type: 'BUILDING_KILL',
            timestamp: 875000, // 14:35 — ally trades top tower for dragon
            teamId: 200,
            buildingType: 'TOWER_BUILDING',
            laneType: 'TOP_LANE',
          });
        }
        if (idx === 18) {
          events.push({
            type: 'CHAMPION_KILL',
            timestamp: 1095000, // 18:15
            killerId: 6,
            victimId: 1,
            assistingParticipantIds: [7],
            position: { x: 10120, y: 4950 },
          });
        }
        if (idx === 23) {
          events.push({
            type: 'ELITE_MONSTER_KILL',
            timestamp: 1390000, // 23:10
            killerId: 6,
            monsterType: 'BARON_NASHOR',
            position: { x: 5007, y: 10471 },
          });
          events.push({
            type: 'CHAMPION_KILL',
            timestamp: 1378000, // 22:58
            killerId: 6,
            victimId: 1,
            assistingParticipantIds: [],
            position: { x: 5600, y: 9850 },
          });
          events.push({
            type: 'BUILDING_KILL',
            timestamp: 1415000, // 23:35 — enemy pushes mid tower with Baron
            teamId: 100,
            buildingType: 'TOWER_BUILDING',
            laneType: 'MID_LANE',
          });
        }
        // Build 10-player participantFrames with a realistic early lead thrown after Baron
        const teamBonus = idx <= 15 ? idx * 140 : idx <= 20 ? 2240 - (idx - 15) * 180 : 1340 - (idx - 20) * 520;
        const pf: Record<string, { participantId: number; totalGold: number; xp: number; minionsKilled: number; jungleMinionsKilled: number }> = {
          '1': { participantId: 1, totalGold, xp: idx * 450, minionsKilled: idx * 6, jungleMinionsKilled: 0 },
          '2': { participantId: 2, totalGold: Math.round(totalGold + teamBonus * 0.35), xp: idx * 440, minionsKilled: idx * 6, jungleMinionsKilled: 0 },
          '3': { participantId: 3, totalGold: Math.round(totalGold + teamBonus * 0.25), xp: idx * 430, minionsKilled: idx, jungleMinionsKilled: idx * 4 },
          '4': { participantId: 4, totalGold: Math.round(totalGold + teamBonus * 0.4), xp: idx * 445, minionsKilled: idx * 7, jungleMinionsKilled: 0 },
          '5': { participantId: 5, totalGold: Math.round(totalGold * 0.72), xp: idx * 360, minionsKilled: idx, jungleMinionsKilled: 0 },
          '6': { participantId: 6, totalGold: oppTrajectory[idx], xp: idx * 480, minionsKilled: idx * 7, jungleMinionsKilled: 0 },
          '7': { participantId: 7, totalGold: Math.round(oppTrajectory[idx] * 0.92), xp: idx * 430, minionsKilled: idx, jungleMinionsKilled: idx * 4 },
          '8': { participantId: 8, totalGold: Math.round(oppTrajectory[idx] * 0.98), xp: idx * 465, minionsKilled: idx * 6, jungleMinionsKilled: 0 },
          '9': { participantId: 9, totalGold: Math.round(oppTrajectory[idx] * 0.95), xp: idx * 450, minionsKilled: idx * 7, jungleMinionsKilled: 0 },
          '10': { participantId: 10, totalGold: Math.round(oppTrajectory[idx] * 0.68), xp: idx * 355, minionsKilled: idx, jungleMinionsKilled: 0 },
        };
        return {
          timestamp: idx * 60000,
          participantFrames: pf,
          events,
        };
      }),
    },
  };

  return analyzeTimeline(
    latestMatch,
    timeline,
    puuid,
    config.targetElo,
    recentMatches,
    'simulator'
  );
}

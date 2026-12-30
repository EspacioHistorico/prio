import type {
  ChampSelectState,
  LiveGameState,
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
        }
        return {
          timestamp: idx * 60000,
          participantFrames: {
            '1': {
              participantId: 1,
              totalGold,
              xp: idx * 450,
              minionsKilled: idx * 6,
              jungleMinionsKilled: 0,
            },
            '6': {
              participantId: 6,
              totalGold: oppTrajectory[idx],
              xp: idx * 480,
              minionsKilled: idx * 7,
              jungleMinionsKilled: 0,
            },
          },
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

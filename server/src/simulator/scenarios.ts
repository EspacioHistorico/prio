import type {
  ChampSelectState,
  LiveGameState,
  TimelineAutopsy,
  UserConfig,
} from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl } from '../ddragon.js';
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
    timerRemainingSec: 24,
    bans: ['Katarina', 'Darius', 'Caitlyn', 'Blitzcrank'],
    allies: [
      { championId: 157, championName: 'Yasuo', role: 'TOP', summonerName: 'VientoSur', recentWinrate: 44, recentGames: 25, streak: -3 },
      { championId: 234, championName: 'Viego', role: 'JUNGLE', summonerName: 'RuinaLAT', recentWinrate: 58, recentGames: 19, streak: 3 },
      { championId: 103, championName: '', role: playerRole, isPlayer: true, summonerName: config.summonerName || 'Tú' },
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
  const playerChamp = config.championPool[0] || 'Ahri';
  cs.allies = cs.allies.map((a) =>
    a.isPlayer ? { ...a, championName: playerChamp } : a
  );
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
        items: [item(6698), item(6692), item(3158)], iconUrl: getChampionIconUrl('Zed'),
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

export function buildSimulatedAutopsy(config: UserConfig): TimelineAutopsy {
  const puuid = 'sim-player-puuid';
  const champ = config.championPool[0] || 'Ahri';

  const makeSimpleMatch = (id: string, win: boolean, champName: string): RiotMatchDetail => ({
    metadata: { matchId: id },
    info: {
      gameDuration: 1680,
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

  const latestMatch = makeSimpleMatch('LA2_SIM_1001', false, champ);
  const recentMatches: RiotMatchDetail[] = [
    latestMatch, // L (más reciente)
    makeSimpleMatch('LA2_SIM_1000', false, 'Orianna'), // L
    makeSimpleMatch('LA2_SIM_0999', true, champ), // W
    makeSimpleMatch('LA2_SIM_0998', true, champ), // W
    makeSimpleMatch('LA2_SIM_0997', true, 'Lux'), // W
    makeSimpleMatch('LA2_SIM_0996', false, 'Syndra'), // L
    makeSimpleMatch('LA2_SIM_0995', false, champ), // L
    makeSimpleMatch('LA2_SIM_0994', true, champ), // W
  ];

  const goldTrajectory = [
    500, 720, 1080, 1460, 1850, 2120, 2400, 2790, 3150, 3510,
    3890, 4200, 4520, 4800, 5100, 5350, 5600, 5880, 6220, 6500,
    6810, 7100, 7420, 7700, 7950, 8250, 8550, 8900,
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

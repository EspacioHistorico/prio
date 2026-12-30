import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { MatchSummary } from '../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  canonicalGameId,
  loadProfileStore,
  mergeMatches,
  profileHash,
  saveProfileStoreAtomic,
} from '../../store/matchStore.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import {
  computeChampionStats,
  inferRoleFromList,
  isRemake,
  mapQueueGroup,
} from '../statsEngine.js';
import {
  analyzeTiltPatternsFromSummaries,
  analyzeTimeline,
  buildMissionFromAutopsy,
} from '../timelineEngine.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';

function makeMatch(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    gameId: '1000',
    playedAt: '2026-12-30T10:00:00.000Z',
    queueId: 420,
    queueGroup: 'ranked_solo',
    mapId: 11,
    championId: 35,
    championKey: 'Shaco',
    championName: 'Shaco',
    championIconUrl: '',
    role: 'JUNGLE',
    roleConfidence: 'high',
    result: 'WIN',
    durationSec: 1800,
    kills: 6,
    deaths: 2,
    assists: 8,
    cs: 150,
    csPerMin: 5.0,
    visionScore: 22,
    physicalDamageToChampions: 14000,
    magicDamageToChampions: 4000,
    itemIds: [3142],
    source: 'lcu_local',
    ...overrides,
  };
}

describe('F2 — matchStore (persistencia multi-jugador)', () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PRIO_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-f2-'));
    process.env.PRIO_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir !== undefined) process.env.PRIO_DATA_DIR = prevDataDir;
    else delete process.env.PRIO_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('fusiona 11 + 11 partidas con 2 solapadas dejando 20 sin duplicados y ordenadas', () => {
    const baseTime = Date.parse('2026-12-20T12:00:00.000Z');
    const batch1 = Array.from({ length: 11 }, (_, i) =>
      makeMatch({
        gameId: `LA2_${100 + i}`,
        playedAt: new Date(baseTime + i * 3600_000).toISOString(),
      })
    );
    const batch2 = Array.from({ length: 11 }, (_, i) =>
      makeMatch({
        gameId: String(109 + i), // 109 y 110 se solapan con batch1
        playedAt: new Date(baseTime + (9 + i) * 3600_000).toISOString(),
      })
    );

    const first = mergeMatches([], batch1);
    expect(first.added).toBe(11);
    const second = mergeMatches(first.matches, batch2);
    expect(second.added).toBe(9);
    expect(second.matches.length).toBe(20);
    expect(second.matches[0].gameId).toBe('119');
    expect(second.matches[19].gameId).toBe('100');
  });

  it('unifica LA2_123 y 123 como la misma partida', () => {
    expect(canonicalGameId('LA2_123')).toBe('123');
    expect(canonicalGameId('LOL_123')).toBe('123');
    expect(canonicalGameId('123')).toBe('123');
  });

  it('no mezcla historiales entre cuentas distintas y renombra archivos corruptos', () => {
    saveProfileStoreAtomic('account-A', {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      profile: null,
      matches: [makeMatch({ gameId: '1' })],
    });
    saveProfileStoreAtomic('account-B', {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      profile: null,
      matches: [makeMatch({ gameId: '2' })],
    });

    expect(loadProfileStore('account-A').matches.map((m) => m.gameId)).toEqual(['1']);
    expect(loadProfileStore('account-B').matches.map((m) => m.gameId)).toEqual(['2']);

    const corruptPath = path.join(tmpDir, 'profiles', `${profileHash('account-C')}.json`);
    fs.mkdirSync(path.dirname(corruptPath), { recursive: true });
    fs.writeFileSync(corruptPath, '{ json invalido', 'utf8');

    const loaded = loadProfileStore('account-C');
    expect(loaded.matches).toEqual([]);
    expect(fs.existsSync(`${corruptPath}.corrupt`)).toBe(true);
  });
});

describe('F2 — statsEngine (roles, remakes, fórmulas y LP Guard)', () => {
  it('no clasifica JUNGLE sin Castigo como jungla', () => {
    expect(
      inferRoleFromList({ mapId: 11, spell1Id: 4, spell2Id: 14, lane: 'JUNGLE', role: 'NONE' })
    ).toEqual({ role: 'TOP', roleConfidence: 'low' });

    expect(
      inferRoleFromList({ mapId: 11, spell1Id: 11, spell2Id: 4, lane: 'TOP', role: 'NONE' })
    ).toEqual({ role: 'JUNGLE', roleConfidence: 'high' });

    expect(mapQueueGroup(420)).toBe('ranked_solo');
    expect(mapQueueGroup(450)).toBe('aram');
    expect(isRemake(200, false)).toBe(true);
    expect(isRemake(900, true)).toBe(true);
  });

  it('calcula KDA con 0 muertes, WR y CS/min sobre totales excluyendo remakes', () => {
    const matches: MatchSummary[] = [
      makeMatch({ gameId: '1', result: 'WIN', kills: 4, deaths: 0, assists: 6, cs: 150, durationSec: 1800 }),
      makeMatch({ gameId: '2', result: 'LOSS', kills: 2, deaths: 0, assists: 4, cs: 90, durationSec: 1200 }),
      makeMatch({ gameId: '3', result: 'REMAKE', kills: 0, deaths: 5, assists: 0, cs: 0, durationSec: 180 }),
    ];

    const stats = computeChampionStats(matches, { queue: 'ranked' });
    expect(stats.length).toBe(1);
    expect(stats[0].games).toBe(2);
    expect(stats[0].winrate).toBe(0.5);
    expect(stats[0].kda).toBe(16); // (6 + 10) / max(1, 0)
    expect(stats[0].csPerMin).toBe(4.8); // 240 / 50 min
    expect(stats[0].sample).toBe('insufficient');
  });

  it('LP Guard ignora ARAM y remakes, corta racha tras 24 h y devuelve null con <5 muestras', () => {
    const now = Date.parse('2026-12-30T12:00:00.000Z');
    const matches: MatchSummary[] = [
      makeMatch({ gameId: '1', result: 'LOSS', queueGroup: 'ranked_solo', playedAt: new Date(now).toISOString() }),
      makeMatch({ gameId: '2', result: 'LOSS', queueGroup: 'ranked_solo', playedAt: new Date(now - 2 * 3600_000).toISOString() }),
      makeMatch({ gameId: '3', result: 'WIN', queueGroup: 'aram', playedAt: new Date(now - 3 * 3600_000).toISOString() }),
      makeMatch({ gameId: '4', result: 'LOSS', queueGroup: 'ranked_solo', playedAt: new Date(now - 40 * 3600_000).toISOString() }),
    ];

    const tilt = analyzeTiltPatternsFromSummaries(matches);
    expect(tilt.recentStreak).toBe(-2); // cortada por >24h antes de gameId 4
    expect(tilt.winrateAfterLoss).toBeNull(); // <5 tras derrota
    expect(tilt.winrateOptimal).toBeNull();
  });
});

describe('F2 — Autopsia honesta y misión temprana', () => {
  it('usa rival de línea real en timeline y nunca asigna oro inventado a objetivos', () => {
    const autopsy = analyzeTimeline(
      {
        metadata: { matchId: '500' },
        info: {
          gameDuration: 900,
          mapId: 11,
          queueId: 420,
          participants: [
            { puuid: 'me', championName: 'Ahri', teamPosition: 'MIDDLE', win: true, kills: 3, deaths: 1, assists: 2, totalMinionsKilled: 100, neutralMinionsKilled: 0, participantId: 1, teamId: 100 },
            { puuid: 'opp', championName: 'Zed', teamPosition: 'MIDDLE', win: false, kills: 1, deaths: 3, assists: 0, totalMinionsKilled: 80, neutralMinionsKilled: 0, participantId: 6, teamId: 200 },
          ],
        },
      },
      {
        info: {
          frames: [
            {
              timestamp: 600000,
              participantFrames: {
                '1': { participantId: 1, totalGold: 4200, xp: 5000, minionsKilled: 80, jungleMinionsKilled: 0 },
                '6': { participantId: 6, totalGold: 3200, xp: 4500, minionsKilled: 65, jungleMinionsKilled: 0 },
              },
              events: [
                {
                  type: 'ELITE_MONSTER_KILL',
                  timestamp: 605000,
                  killerId: 1,
                  monsterType: 'DRAGON',
                  monsterSubType: 'FIRE_DRAGON',
                },
              ],
            },
          ],
        },
      },
      'me',
      'Esmeralda',
      [],
      'lcu_local'
    );

    expect(autopsy.hasTimeline).toBe(true);
    expect(autopsy.referenceKind).toBe('lane_opponent');
    expect(autopsy.referenceChampion).toBe('Zed');
    expect(autopsy.goldLeak[0].referenceGold).toBe(3200);
    const dragonTp = autopsy.turningPoints.find((t) => t.title.includes('Dragón'));
    expect(dragonTp?.goldSwing).toBeNull();
  });

  it('sin timeline devuelve hasTimeline: false sin errores', () => {
    const autopsy = analyzeTimeline(
      {
        metadata: { matchId: '501' },
        info: {
          gameDuration: 900,
          mapId: 11,
          participants: [
            { puuid: 'me', championName: 'Ahri', teamPosition: 'MIDDLE', win: false, kills: 1, deaths: 2, assists: 1, totalMinionsKilled: 60, neutralMinionsKilled: 0, participantId: 1, teamId: 100 },
          ],
        },
      },
      { info: { frames: [] } },
      'me',
      'Esmeralda'
    );
    expect(autopsy.hasTimeline).toBe(false);
    expect(autopsy.referenceKind).toBe('none');
    expect(autopsy.goldLeak).toEqual([]);
  });

  it('support nunca recibe misión de CS', () => {
    const mission = buildMissionFromAutopsy({
      gameId: '777',
      role: 'UTILITY',
      deaths: [],
      csPerMin: 1.2,
      targetElo: 'Esmeralda',
    });
    expect(mission.category).not.toBe('cs');
    expect(mission.category).toBe('survival');
  });

  it('una muerte en minuto 20 no incumple la misión de 0 muertes antes del min 6', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
    live.activePlayer.deaths = 1;
    live.activePlayer.deathTimes = [1200]; // minuto 20:00

    const advice = computeAdaptiveBuild(live, {
      id: 'early-test',
      title: 'Sobrevive al early (0 muertes antes del min 6)',
      target: 0,
      unit: 'muertes tempranas',
      why: 'test',
      category: 'survival',
      untilSec: 360,
    });

    expect(advice.activeMissionProgress.current).toBe(0);
    expect(advice.activeMissionProgress.onTrack).toBe(true);
  });
});

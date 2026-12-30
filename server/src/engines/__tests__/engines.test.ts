import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { analyzeDraft } from '../draftEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';
import { analyzeTiltPatterns, analyzeTimeline } from '../timelineEngine.js';
import {
  buildSimulatedAutopsy,
  buildSimulatedChampSelect,
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
} from '../../simulator/scenarios.js';

describe('draftEngine', () => {
  it('detecta composición full AD y recomienda un pick AP del pool del usuario', () => {
    const cs = buildSimulatedChampSelect(DEFAULT_CONFIG);
    const result = analyzeDraft(cs, DEFAULT_CONFIG);

    expect(result.compAnalysis.adPct).toBeGreaterThanOrEqual(75);
    expect(result.compAnalysis.warnings.length).toBeGreaterThan(0);
    expect(result.recommendations.length).toBe(3);
    expect(result.recommendations[0].inUserPool).toBe(true);
    expect(result.recommendations[0].runePage.name).toMatch(/^Prio - /);
    expect(result.recommendations[0].score).toBeGreaterThanOrEqual(result.recommendations[1].score);
  });
});

describe('gameplanEngine', () => {
  it('genera alerts de curación y filtra aliados negativos cuando Modo Zen está ON', () => {
    const lobby = buildSimulatedGameplanLobby(DEFAULT_CONFIG);
    const gpZen = generateGameplan30s(lobby, { ...DEFAULT_CONFIG, zenMode: true });
    expect(gpZen).not.toBeNull();

    expect(gpZen!.zenModeActive).toBe(true);
    expect(gpZen!.criticalAlerts.some((a) => a.title.toLowerCase().includes('cortacuras'))).toBe(true);
    // Yasuo tiene 44% WR y racha -3 en el escenario simulado
    const yasuoZen = gpZen!.zenFilteredAllies.find((a) => a.championName === 'Yasuo');
    expect(yasuoZen?.hiddenByZen).toBe(true);

    const gpNoZen = generateGameplan30s(lobby, { ...DEFAULT_CONFIG, zenMode: false });
    expect(gpNoZen).not.toBeNull();
    const yasuoNoZen = gpNoZen!.zenFilteredAllies.find((a) => a.championName === 'Yasuo');
    expect(yasuoNoZen?.hiddenByZen).toBe(false);
    expect(yasuoNoZen?.statText).toContain('44%');
  });
});

describe('adaptiveBuildEngine', () => {
  it('prioriza pivote defensivo y Cortacuras cuando Zed va 5/1 y hay >=2 curadores', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1350);
    const advice = computeAdaptiveBuild(live, {
      id: 'm1',
      title: 'Mantén 7.0 CS/min',
      target: 7.0,
      unit: 'CS/min',
      why: 'test',
      category: 'cs',
    });

    expect(advice.enemyThreats[0].championName).toBe('Zed');
    expect(advice.enemyThreats[0].threatLevel).toBe('EXTREMA');
    expect(advice.antiHealNeeded).toBe(true);
    expect(advice.nextBack.urgentPivot).toContain('Zed');
    expect(advice.nextBack.totalSpend).toBeLessThanOrEqual(1350);
    expect(advice.nextBack.recommendedBuys.length).toBeGreaterThan(0);
    expect(advice.activeMissionProgress.onTrack).toBe(true);
  });

  it('detecta necesidad de penetración cuando el enemigo acumula >=3 ítems de RM', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 2500);
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.penetrationNeeded).toBe(true);
    expect(advice.penetrationReason).toBeTruthy();
  });
});

describe('timelineEngine', () => {
  it('extrae Turning Points, Gold Leak, muertes y genera 1 Misión', () => {
    const autopsy = buildSimulatedAutopsy(DEFAULT_CONFIG);
    expect(autopsy.turningPoints.length).toBe(2);
    expect(autopsy.goldLeak.length).toBeGreaterThan(10);
    expect(autopsy.deaths.length).toBeGreaterThan(0);
    expect(autopsy.nextMission.title.length).toBeGreaterThan(5);
    expect(autopsy.tiltAnalysis.recentStreak).toBe(-2);
    expect(['caution', 'tilt_risk']).toContain(autopsy.tiltAnalysis.status);
  });

  it('maneja historial vacío en analyzeTiltPatterns sin errores', () => {
    const res = analyzeTiltPatterns([], 'missing-puuid');
    expect(res.status).toBe('optimal');
    expect(res.recentStreak).toBe(0);
  });

  it('analyzeTimeline calcula csPerMin y marca muertes tempranas como evitables', () => {
    const res = analyzeTimeline(
      {
        metadata: { matchId: 'TEST_1' },
        info: {
          gameDuration: 600,
          participants: [
            {
              puuid: 'p1',
              championName: 'Ahri',
              teamPosition: 'MIDDLE',
              win: false,
              kills: 0,
              deaths: 1,
              assists: 0,
              totalMinionsKilled: 50,
              neutralMinionsKilled: 0,
              participantId: 1,
              teamId: 100,
            },
            {
              puuid: 'p2',
              championName: 'Zed',
              teamPosition: 'MIDDLE',
              win: true,
              kills: 1,
              deaths: 0,
              assists: 0,
              totalMinionsKilled: 60,
              neutralMinionsKilled: 0,
              participantId: 6,
              teamId: 200,
            },
          ],
        },
      },
      {
        info: {
          frames: [
            {
              timestamp: 180000,
              participantFrames: {
                '1': { participantId: 1, totalGold: 1100, xp: 1000, minionsKilled: 20, jungleMinionsKilled: 0 },
              },
              events: [
                {
                  type: 'CHAMPION_KILL',
                  timestamp: 175000,
                  killerId: 6,
                  victimId: 1,
                  assistingParticipantIds: [],
                  position: { x: 7000, y: 7000 },
                },
              ],
            },
          ],
        },
      },
      'p1',
      'Esmeralda'
    );

    expect(res.csPerMin).toBe(5);
    expect(res.deaths[0].avoidable).toBe(true);
    expect(res.nextMission.category).toBe('survival');
  });
});

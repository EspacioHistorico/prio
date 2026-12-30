import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { getSkillOrderPlan } from '../../../../shared/skillOrder.js';
import { analyzeDraft } from '../draftEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';
import { getBestCountersForEnemy, getMatchupCounterInfo } from '../matchupCounters.js';
import type { ChampSelectState } from '../../../../shared/types.js';

describe('matchupCounters + draft counterpicks', () => {
  it('detecta Kled y Malphite como counters directos contra Tryndamere', () => {
    const counters = getBestCountersForEnemy('Tryndamere', 'TOP').map((c) => c.champion);
    expect(counters).toContain('Kled');
    expect(counters).toContain('Malphite');

    const kledInfo = getMatchupCounterInfo('Kled', 'Tryndamere');
    expect(kledInfo?.isCounter).toBe(true);
    expect(kledInfo?.counterItemIds.length).toBeGreaterThan(0);
  });

  it('prioriza counterpick vs Tryndamere en analyzeDraft con buildPreview y enemyCompAnalysis', () => {
    const cs: ChampSelectState = {
      phase: 'PLANNING',
      playerRole: 'TOP',
      sessionKey: 'test-trynda',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: 0, locked: false },
      bans: [],
      allies: [
        { championId: 0, championName: '', role: 'TOP', isPlayer: true },
        { championId: 0, championName: 'Viego', role: 'JUNGLE' },
        { championId: 0, championName: 'Ahri', role: 'MIDDLE' },
      ],
      enemies: [
        { championId: 0, championName: 'Tryndamere', role: 'TOP' },
        { championId: 0, championName: 'Zed', role: 'MIDDLE' },
      ],
    };

    const result = analyzeDraft(cs, { ...DEFAULT_CONFIG, primaryRole: 'TOP', championPool: ['Darius'] });
    expect(result.detectedEnemyLaner?.champName).toBe('Tryndamere');
    expect(result.enemyCompAnalysis).toBeDefined();
    expect(result.availableForRole?.[0].counterVs?.enemyName).toBe('Tryndamere');
    expect(result.availableForRole?.[0].buildPreview?.core.length).toBeGreaterThan(0);
  });
});

describe('getSkillOrderPlan', () => {
  it('devuelve progresión válida de 18 niveles con R en 6/11/16', () => {
    for (const champ of ['Kled', 'Tryndamere', 'Ahri', 'CampeonDesconocido']) {
      const plan = getSkillOrderPlan(champ);
      expect(plan.levels).toHaveLength(18);
      expect(plan.levels[5]).toBe('R');
      expect(plan.levels[10]).toBe('R');
      expect(plan.levels[15]).toBe('R');
      expect(plan.levels.filter((k) => k === 'Q')).toHaveLength(5);
      expect(plan.levels.filter((k) => k === 'W')).toHaveLength(5);
      expect(plan.levels.filter((k) => k === 'E')).toHaveLength(5);
      expect(plan.levels.filter((k) => k === 'R')).toHaveLength(3);
    }
  });
});

describe('generateGameplan30s scoutingBoard 5v5', () => {
  it('incluye aliados (respetando Modo Zen) y enemigos con tipo de daño y rival de línea', () => {
    const cs: ChampSelectState = {
      phase: 'FINALIZATION',
      playerRole: 'TOP',
      sessionKey: 'test-scout',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: 240, locked: true },
      bans: [],
      allies: [
        { championId: 0, championName: 'Kled', role: 'TOP', isPlayer: true, summonerName: 'Grim#DUSK' },
        { championId: 0, championName: 'Viego', role: 'JUNGLE', recentWinrate: 42, streak: -3, summonerName: 'ColdJg' },
        { championId: 0, championName: 'Ahri', role: 'MIDDLE', recentWinrate: 58, streak: 3, summonerName: 'HotMid' },
      ],
      enemies: [
        { championId: 0, championName: 'Tryndamere', role: 'TOP', summonerName: 'TryndaOTP' },
        { championId: 0, championName: 'Zed', role: 'MIDDLE', summonerName: 'ZedMain' },
      ],
    };

    const plan = generateGameplan30s(cs, { ...DEFAULT_CONFIG, primaryRole: 'TOP', zenMode: true });
    expect(plan?.scoutingBoard).toBeDefined();
    expect(plan?.scoutingBoard?.allies).toHaveLength(3);
    expect(plan?.scoutingBoard?.enemies).toHaveLength(2);

    const playerCard = plan?.scoutingBoard?.allies.find((a) => a.isPlayer);
    expect(playerCard?.tag).toBe('TÚ');

    const coldAlly = plan?.scoutingBoard?.allies.find((a) => a.summonerName === 'ColdJg');
    expect(coldAlly?.hiddenByZen).toBe(true);

    const trynda = plan?.scoutingBoard?.enemies.find((e) => e.championName === 'Tryndamere');
    expect(trynda?.isLaneOpponent).toBe(true);
    expect(trynda?.damageType).toBe('AD');
  });
});

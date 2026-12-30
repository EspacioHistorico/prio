import { describe, expect, it } from 'vitest';
import type { AppSnapshot, LiveGameState, TabHudMode } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { sanitizeConfigUpdate, toPublicConfig } from '../../security.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { buildTabHudSnapshot } from '../tabStrategyEngine.js';

function makeLiveSnapshot(
  live: LiveGameState,
  tabHudMode: TabHudMode = 'team',
  tabHudEnabled = true
): AppSnapshot {
  const cfg = toPublicConfig({
    ...DEFAULT_CONFIG,
    overlay: {
      ...DEFAULT_CONFIG.overlay,
      enabled: true,
      tabHudEnabled,
      tabHudMode,
    },
  });
  const mission = {
    id: 'm1',
    title: 'Mantén 7.0 CS/min',
    target: 7,
    unit: 'CS/min',
    why: 'test',
    category: 'cs' as const,
  };
  return {
    mode: 'simulator',
    simulatorScenario: 'live_in_game',
    phase: 'InProgress',
    connection: {
      lcuConnected: false,
      liveClientConnected: true,
      riotApiConfigured: false,
      patchVersion: '16.24.1',
    },
    config: cfg,
    champSelect: null,
    draftAnalysis: null,
    gameplan: null,
    liveGame: live,
    adaptiveBuild: computeAdaptiveBuild(live, mission),
    autopsy: null,
    activeMission: mission,
    profile: null,
    loadout: null,
    historyRevision: 1,
    lastUpdated: new Date().toISOString(),
  };
}

describe('Tab Tactical HUD — tabStrategyEngine', () => {
  it('genera plan para CERRAR PARTIDA en modo Equipo cuando hay ventaja', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1400);
    live.gameTime = 20 * 60;
    live.allies = live.allies.map((a, i) => ({
      ...a,
      kills: i === 0 ? 8 : 3,
      deaths: 1,
      level: 13,
      creepScore: 170,
    }));
    live.enemies = live.enemies.map((e) => ({
      ...e,
      kills: 1,
      deaths: 4,
      level: 11,
      creepScore: 110,
    }));
    live.objectives = {
      allyDragons: 3,
      enemyDragons: 0,
      allyTowers: 5,
      enemyTowers: 1,
      allyBarons: 1,
      enemyBarons: 0,
    };

    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'team'), true);
    expect(hud.mode).toBe('team');
    expect(hud.gameState).toBe('ahead');
    expect(hud.macroPlan.badge).toContain('CERRAR PARTIDA');
    expect(hud.enemyCounters.exploitableEnemy).toBeNull();
    expect(hud.scoreSummary.allyDragons).toBe(3);
    expect(hud.scoreSummary.allyTowers).toBe(5);
    expect(hud.macroPlan.directives.length).toBe(2);
    expect(hud.allySynergy.carryHighlight).not.toBeNull();
    expect(hud.personalBack).not.toBeNull();
    expect(hud.personalBack?.currentGold).toBe(1400);
  });

  it('genera plan para REMONTAR en modo Equipo cuando hay desventaja', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 650);
    live.gameTime = 27 * 60;
    live.allies = live.allies.map((a) => ({
      ...a,
      kills: 1,
      deaths: 5,
      level: 13,
      creepScore: 150,
    }));
    live.enemies = live.enemies.map((e, i) => ({
      ...e,
      kills: i === 0 ? 9 : 4,
      deaths: 1,
      level: 16,
      creepScore: 220,
    }));
    live.objectives = {
      allyDragons: 0,
      enemyDragons: 3,
      allyTowers: 1,
      enemyTowers: 7,
      allyBarons: 0,
      enemyBarons: 1,
    };

    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'team'), true);
    expect(hud.gameState).toBe('behind');
    expect(hud.macroPlan.badge).toContain('REMONTAR');
    expect(hud.macroPlan.phaseLabel).toContain('Late');
    expect(hud.enemyCounters.threats.length).toBeGreaterThan(0);
    expect(hud.enemyCounters.threats.every((t) => t.counterTip.length > 10)).toBe(true);
  });

  it('modo Solo Q detecta modo 1v9 puro cuando ningún otro aliado va por delante y marca rival explotable', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 800);
    live.gameTime = 18 * 60;
    live.allies = live.allies.map((a) => ({
      ...a,
      kills: a.isActivePlayer ? 4 : 0,
      assists: a.isActivePlayer ? 2 : 1,
      deaths: a.isActivePlayer ? 1 : 5,
      level: a.isActivePlayer ? 12 : 9,
      creepScore: a.isActivePlayer ? 140 : 80,
    }));
    live.enemies = live.enemies.map((e, i) => ({
      ...e,
      kills: i === 0 ? 8 : i === 1 ? 0 : 2,
      deaths: i === 1 ? 5 : 1,
      assists: 1,
      level: i === 1 ? 9 : 13,
      creepScore: i === 1 ? 75 : 150,
    }));
    live.objectives = {
      allyDragons: 0,
      enemyDragons: 2,
      allyTowers: 1,
      enemyTowers: 4,
      allyBarons: 0,
      enemyBarons: 0,
    };

    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'soloq'), true);
    expect(hud.mode).toBe('soloq');
    expect(hud.gameState).toBe('behind');
    expect(hud.macroPlan.badge).toContain('SOLO Q');
    expect(hud.macroPlan.badge).toContain('REMONTAR SOLO');
    expect(hud.allySynergy.pure1v9).toBe(true);
    expect(hud.allySynergy.carryHighlight?.isPlayer).toBe(true);
    expect(hud.enemyCounters.exploitableEnemy).not.toBeNull();
    expect(hud.enemyCounters.exploitableEnemy?.championName).toBe(live.enemies[1].championName);
  });

  it('modo Solo Q destaca al único aliado fiable cuando uno sí va fuerte', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1100);
    live.gameTime = 21 * 60;
    live.allies = live.allies.map((a, i) => ({
      ...a,
      kills: !a.isActivePlayer && i === 1 ? 7 : 1,
      assists: !a.isActivePlayer && i === 1 ? 4 : 1,
      deaths: !a.isActivePlayer && i === 1 ? 1 : 3,
      level: 13,
      creepScore: 140,
    }));
    live.enemies = live.enemies.map((e) => ({
      ...e,
      kills: 2,
      deaths: 3,
      level: 12,
      creepScore: 120,
    }));
    live.objectives = {
      allyDragons: 2,
      enemyDragons: 0,
      allyTowers: 4,
      enemyTowers: 1,
      allyBarons: 0,
      enemyBarons: 0,
    };

    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'soloq'), true);
    expect(hud.mode).toBe('soloq');
    expect(hud.macroPlan.badge).toContain('CERRAR 1V9');
    expect(hud.allySynergy.pure1v9).toBe(false);
    expect(hud.allySynergy.carryHighlight?.isPlayer).toBe(false);
    expect(hud.allySynergy.carryHighlight?.note).toContain('Único socio fiable');
  });

  it('genera estado PAREJO en partida equilibrada y resalta al jugador si es el carry', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 900);
    live.gameTime = 12 * 60;
    live.allies = live.allies.map((a) => ({
      ...a,
      kills: a.isActivePlayer ? 3 : 1,
      deaths: 1,
      assists: 2,
      level: 9,
      creepScore: 95,
    }));
    live.enemies = live.enemies.map((e) => ({
      ...e,
      kills: 1,
      deaths: 1,
      assists: 1,
      level: 9,
      creepScore: 95,
    }));
    live.objectives = {
      allyDragons: 1,
      enemyDragons: 1,
      allyTowers: 0,
      enemyTowers: 0,
      allyBarons: 0,
      enemyBarons: 0,
    };

    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'team'), true);
    expect(hud.gameState).toBe('even');
    expect(hud.allySynergy.carryHighlight?.isPlayer).toBe(true);
    expect(hud.allySynergy.carryHighlight?.note).toContain('Eres la condición de victoria');
  });

  it('respeta liveAllowed=false devolviendo paneles en vivo vacíos', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
    const hud = buildTabHudSnapshot(makeLiveSnapshot(live, 'soloq'), false);
    expect(hud.liveAllowed).toBe(false);
    expect(hud.personalBack).toBeNull();
    expect(hud.enemyCounters.threats).toEqual([]);
    expect(hud.enemyCounters.exploitableEnemy).toBeNull();
    expect(hud.allySynergy.tips).toEqual([]);
    expect(hud.macroPlan.directives).toEqual([]);
  });

  it('sanitizeConfigUpdate valida overlay.tabHudEnabled, overlay.tabHudMode y overlay.tabHudScale', () => {
    const off = sanitizeConfigUpdate({ overlay: { tabHudEnabled: false } }, DEFAULT_CONFIG);
    expect(off.overlay.tabHudEnabled).toBe(false);

    const on = sanitizeConfigUpdate({ overlay: { tabHudEnabled: true } }, off);
    expect(on.overlay.tabHudEnabled).toBe(true);

    const team = sanitizeConfigUpdate({ overlay: { tabHudMode: 'team' } }, on);
    expect(team.overlay.tabHudMode).toBe('team');

    const soloq = sanitizeConfigUpdate({ overlay: { tabHudMode: 'soloq' } }, team);
    expect(soloq.overlay.tabHudMode).toBe('soloq');

    const invalid = sanitizeConfigUpdate({ overlay: { tabHudMode: 'aram' } }, soloq);
    expect(invalid.overlay.tabHudMode).toBe('soloq');

    const tooSmall = sanitizeConfigUpdate({ overlay: { tabHudScale: 0.5 } }, soloq);
    expect(tooSmall.overlay.tabHudScale).toBe(0.8);

    const tooBig = sanitizeConfigUpdate({ overlay: { tabHudScale: 1.8 } }, soloq);
    expect(tooBig.overlay.tabHudScale).toBe(1.3);

    const customScale = sanitizeConfigUpdate({ overlay: { tabHudScale: 1.15 } }, soloq);
    expect(customScale.overlay.tabHudScale).toBe(1.15);

    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 900);
    const snap = makeLiveSnapshot(live, 'soloq');
    snap.config.overlay.tabHudScale = 1.15;
    expect(buildTabHudSnapshot(snap, true).tabHudScale).toBe(1.15);
  });
});

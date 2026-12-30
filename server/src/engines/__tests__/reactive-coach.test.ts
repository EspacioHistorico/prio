import { describe, expect, it } from 'vitest';
import {
  getAllCuratedCoachingEntries,
  getChampionComboGuide,
  getChampionCounterplay,
} from '../../../../shared/championCoaching.js';
import type { AppSnapshot, LiveGameState } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { toPublicConfig } from '../../security.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { getChampionCatalog } from '../championMeta.js';
import { evaluateReactiveLiveCoach } from '../liveCoachReactiveEngine.js';
import { buildTabHudSnapshot } from '../tabStrategyEngine.js';

const FORBIDDEN =
  /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i;

function makeLiveWithEnemies(override: Partial<LiveGameState> = {}): LiveGameState {
  const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
  return {
    ...base,
    gameTime: 900,
    ...override,
  };
}

describe('Fase A+B — Base local de Combos, Contrajugadas y Coach Reactivo', () => {
  it('cubre los 173 campeones sin strings vacíos ni palabras prohibidas', () => {
    const catalog = getChampionCatalog();
    expect(catalog.length).toBeGreaterThan(150);

    for (const champ of catalog) {
      const combo = getChampionComboGuide(champ.championKey, {
        name: champ.championName,
      });
      expect(combo.comboLv3.length).toBeGreaterThan(8);
      expect(combo.comboLv6.length).toBeGreaterThan(8);
      expect(combo.comboTeamfight.length).toBeGreaterThan(8);
      expect(combo.bronzeToPlatTip.length).toBeGreaterThan(8);

      const cp = getChampionCounterplay(champ.championKey, {
        name: champ.championName,
      });
      expect(cp.signatureSpell.length).toBeGreaterThan(5);
      expect(cp.howToAvoid.length).toBeGreaterThan(8);
      expect(cp.punishWindow.length).toBeGreaterThan(8);
      expect(cp.repeatedDeathAdvice.length).toBeGreaterThan(8);
    }

    const { combos, counterplay } = getAllCuratedCoachingEntries();
    for (const [k, v] of Object.entries(combos)) {
      for (const s of Object.values(v)) {
        expect(FORBIDDEN.test(s), `combo ${k}: ${s}`).toBe(false);
      }
    }
    for (const [k, v] of Object.entries(counterplay)) {
      for (const s of Object.values(v)) {
        expect(FORBIDDEN.test(s), `counterplay ${k}: ${s}`).toBe(false);
      }
    }
  });

  it('Fiddlesticks mata 2 veces al jugador → alerta urgente específica de su R', () => {
    const live = makeLiveWithEnemies();
    live.enemies = live.enemies.map((e, idx) =>
      idx === 1 ? { ...e, championName: 'Fiddlesticks', summonerName: 'CrowKing' } : e
    );
    live.telemetry = {
      epicFeed: 'seen',
      dragons: [],
      barons: [],
      heralds: [],
      hordes: [],
      turretsLost: [],
      inhibitorsLost: [],
      aces: [],
      allyWardScore: null,
      kills: [
        { time: 420, killerName: 'CrowKing', victimName: live.activePlayer.summonerName, by: 'enemy' },
        { time: 650, killerName: 'CrowKing', victimName: live.activePlayer.summonerName, by: 'enemy' },
      ],
    };

    const res = evaluateReactiveLiveCoach(live, 'MIDDLE');
    const repeated = res.alerts.find((a) => a.kind === 'repeated_killer');
    expect(repeated).toBeDefined();
    expect(repeated?.severity).toBe('urgent');
    expect(repeated?.title).toContain('Fiddlesticks');
    expect(repeated?.title).toContain('2 veces');
    expect(repeated?.detail).toContain('muros');
    expect(res.killerCounts.get('Fiddlesticks')).toBe(2);
  });

  it('detecta pico de ítem enemigo por delante del jugador', () => {
    const live = makeLiveWithEnemies();
    live.activePlayer.items = [];
    live.enemies = live.enemies.map((e, idx) =>
      idx === 2
        ? { ...e, kills: 5, items: [{ itemId: 3142, name: 'Espada Fantasma de Youmuu', cost: 2800 }] }
        : e
    );
    const res = evaluateReactiveLiveCoach(live, 'MIDDLE');
    const spike = res.alerts.find((a) => a.kind === 'enemy_item_spike');
    expect(spike).toBeDefined();
    expect(spike?.title).toContain('Youmuu');
  });

  it('detecta muertes tempranas (< min 10) y CS bajo para Mid, pero no CS bajo para Support', () => {
    const live = makeLiveWithEnemies({ gameTime: 520 });
    live.activePlayer.deaths = 2;
    live.activePlayer.csPerMin = 4.1;

    const midRes = evaluateReactiveLiveCoach(live, 'MIDDLE');
    expect(midRes.alerts.some((a) => a.kind === 'early_deaths')).toBe(true);
    expect(midRes.alerts.some((a) => a.kind === 'cs_drop')).toBe(true);

    const supRes = evaluateReactiveLiveCoach(live, 'UTILITY');
    expect(supRes.alerts.some((a) => a.kind === 'cs_drop')).toBe(false);
  });

  it('Herramienta de Práctica activa guía de combos por nivel', () => {
    const live = makeLiveWithEnemies({ gameMode: 'PRACTICETOOL', enemies: [] });
    live.activePlayer.level = 7;

    const res = evaluateReactiveLiveCoach(live, 'MIDDLE');
    expect(res.practiceCoach).not.toBeNull();
    expect(res.practiceCoach?.stageLabel).toBe('All-In Nivel 6');
    expect(res.alerts.some((a) => a.kind === 'practice_mode')).toBe(true);
  });

  it('buildTabHudSnapshot devuelve los 5 enemigos completos con signatureSpell y killedPlayerCount', () => {
    const live = makeLiveWithEnemies();
    live.telemetry = {
      epicFeed: 'seen',
      dragons: [],
      barons: [],
      heralds: [],
      hordes: [],
      turretsLost: [],
      inhibitorsLost: [],
      aces: [],
      allyWardScore: null,
      kills: [
        { time: 400, killerName: 'ShadowDiff', victimName: live.activePlayer.summonerName, by: 'enemy' },
        { time: 580, killerName: 'ShadowDiff', victimName: live.activePlayer.summonerName, by: 'enemy' },
      ],
    };
    const mission = { id: 'm', title: 'CS', target: 7, unit: 'CS/min', why: 't', category: 'cs' as const };
    const snap: AppSnapshot = {
      mode: 'simulator',
      simulatorScenario: 'live_in_game',
      phase: 'InProgress',
      connection: { lcuConnected: false, liveClientConnected: true, riotApiConfigured: false, patchVersion: '16.24.1' },
      config: toPublicConfig({ ...DEFAULT_CONFIG, overlay: { ...DEFAULT_CONFIG.overlay, tabHudEnabled: true, tabHudMode: 'soloq' } }),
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

    const hud = buildTabHudSnapshot(snap, true);
    expect(hud.enemyCounters.threats.length).toBe(5);
    expect(hud.enemyCounters.threats.every((t) => Boolean(t.signatureSpell))).toBe(true);
    const zed = hud.enemyCounters.threats.find((t) => t.championName === 'Zed');
    expect(zed?.killedPlayerCount).toBe(2);
    expect(hud.comboGuide).not.toBeNull();
    expect(hud.liveAlerts?.some((a) => a.kind === 'repeated_killer')).toBe(true);
  });
});

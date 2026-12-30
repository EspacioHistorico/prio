import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeOverlayVisibility,
  resolveOverlayAnchorBounds,
  validateOverlayHotkey,
} from '../../../../shared/overlayPolicy.js';
import type { AppSnapshot } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { readLolWindowMode } from '../../connectors/gameCfg.js';
import { sanitizeConfigUpdate, toPublicConfig } from '../../security.js';
import {
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
} from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';
import { buildOverlaySnapshot } from '../overlayBuilder.js';

function makeSnapshot(overrides: Partial<AppSnapshot> = {}): AppSnapshot {
  const lobby = buildSimulatedGameplanLobby(DEFAULT_CONFIG);
  const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1350);
  const mission = {
    id: 'm1',
    title: 'Sobrevive al early (0 muertes antes del min 6)',
    target: 0,
    unit: 'muertes tempranas',
    why: 'test',
    category: 'survival' as const,
    untilSec: 360,
  };
  return {
    mode: 'simulator',
    simulatorScenario: 'live_in_game',
    phase: 'InProgress',
    connection: {
      lcuConnected: false,
      liveClientConnected: false,
      riotApiConfigured: false,
      patchVersion: '16.24.1',
    },
    config: toPublicConfig(DEFAULT_CONFIG),
    champSelect: lobby,
    draftAnalysis: null,
    gameplan: generateGameplan30s(lobby, DEFAULT_CONFIG),
    liveGame: live,
    adaptiveBuild: computeAdaptiveBuild(live, mission),
    autopsy: null,
    activeMission: mission,
    profile: null,
    loadout: null,
    historyRevision: 1,
    lastUpdated: new Date().toISOString(),
    ...overrides,
  };
}

describe('S2-F5 — Atajos, game.cfg, visibilidad y payload mínimo del Overlay', () => {
  it('validateOverlayHotkey acepta combinaciones válidas y rechaza teclas de LoL con Alt', () => {
    expect(validateOverlayHotkey('Alt+P')).toEqual({ ok: true, normalized: 'Alt+P' });
    expect(validateOverlayHotkey('alt+z')).toEqual({ ok: true, normalized: 'Alt+Z' });
    expect(validateOverlayHotkey('Ctrl+Shift+O')).toEqual({ ok: true, normalized: 'Control+Shift+O' });

    expect(validateOverlayHotkey('P').ok).toBe(false);
    for (const k of ['Q', 'W', 'E', 'R', 'D', 'F', 'V', '1', '2', '3', '4', '5', '6', '7']) {
      expect(validateOverlayHotkey(`Alt+${k}`).ok, `Alt+${k}`).toBe(false);
    }
  });

  it('readLolWindowMode es estrictamente solo lectura y detecta pantalla completa vs sin bordes', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-gamecfg-'));
    try {
      const cfgDir = path.join(tmp, 'Config');
      fs.mkdirSync(cfgDir, { recursive: true });
      const cfgPath = path.join(cfgDir, 'game.cfg');

      fs.writeFileSync(cfgPath, '[General]\nWindowMode=0\n', 'utf8');
      expect(readLolWindowMode(tmp)).toEqual({ windowMode: 0, needsBorderless: true });

      fs.writeFileSync(cfgPath, '[General]\nWindowMode=2\n', 'utf8');
      expect(readLolWindowMode(tmp)).toEqual({ windowMode: 2, needsBorderless: false });

      expect(fs.readFileSync(cfgPath, 'utf8')).toBe('[General]\nWindowMode=2\n');
      expect(readLolWindowMode(path.join(tmp, 'missing'))).toEqual({
        windowMode: null,
        needsBorderless: false,
      });
    } finally {
      fs.rmSync(tmp, { recursive: true, force: true });
    }
  });

  it('computeOverlayVisibility oculta tras 1:30 y fuera de partida, y respeta el toggle manual', () => {
    expect(computeOverlayVisibility({ enabled: false, phase: 'InProgress', gameTimeSec: 30, manualOverride: null })).toBe(false);
    expect(computeOverlayVisibility({ enabled: true, phase: 'Lobby', gameTimeSec: 0, manualOverride: true })).toBe(false);
    expect(computeOverlayVisibility({ enabled: true, phase: 'GameStart', gameTimeSec: 0, manualOverride: null })).toBe(true);
    expect(computeOverlayVisibility({ enabled: true, phase: 'InProgress', gameTimeSec: 45, manualOverride: null })).toBe(true);
    expect(computeOverlayVisibility({ enabled: true, phase: 'InProgress', gameTimeSec: 95, manualOverride: null })).toBe(false);
    expect(computeOverlayVisibility({ enabled: true, phase: 'InProgress', gameTimeSec: 300, manualOverride: true })).toBe(true);
  });

  it('buildOverlaySnapshot nunca filtra amenazas, KDA enemigo, winrates ni avisos de gank', () => {
    const snap = makeSnapshot();
    const ovLevel1 = buildOverlaySnapshot(snap, true);
    expect(ovLevel1.liveBackData).toBeNull();
    expect(ovLevel1.plan?.championName).toBe('Ahri');
    expect(ovLevel1.plan?.coreItems.length).toBe(3);

    const serialized1 = JSON.stringify(ovLevel1);
    expect(serialized1).not.toContain('threatScore');
    expect(serialized1).not.toContain('enemyThreats');
    expect(serialized1).not.toContain('Gank');
    expect(serialized1).not.toContain('winrate');
    expect(serialized1).not.toContain('5/1/2');

    // Con liveAllowed=false, incluso con liveBack=true, NO envía datos en vivo
    const liveConfig = toPublicConfig({
      ...DEFAULT_CONFIG,
      overlay: { ...DEFAULT_CONFIG.overlay, enabled: true, liveBack: true },
    });
    const ovBlocked = buildOverlaySnapshot(makeSnapshot({ config: liveConfig }), false);
    expect(ovBlocked.liveBackData).toBeNull();

    // Con liveAllowed=true y liveBack=true, envía solo oro propio y hasta 2 opciones
    const ovLevel2 = buildOverlaySnapshot(makeSnapshot({ config: liveConfig }), true);
    expect(ovLevel2.liveBackData?.currentGold).toBe(1350);
    expect(ovLevel2.liveBackData?.options.length).toBeLessThanOrEqual(2);
    expect(ovLevel2.liveBackData?.buildTrack.length).toBeGreaterThanOrEqual(3);
    const serialized2 = JSON.stringify(ovLevel2);
    expect(serialized2).not.toContain('enemyThreats');
    expect(serialized2).not.toContain('threatScore');
    expect(serialized2).not.toContain('5/1/2');
  });

  it('computeOverlayVisibility respeta stayVisible y sigue ocultando con toggle manual o fuera de partida', () => {
    expect(
      computeOverlayVisibility({
        enabled: true,
        phase: 'InProgress',
        gameTimeSec: 300,
        manualOverride: null,
        stayVisible: true,
      })
    ).toBe(true);
    expect(
      computeOverlayVisibility({
        enabled: true,
        phase: 'InProgress',
        gameTimeSec: 300,
        manualOverride: false,
        stayVisible: true,
      })
    ).toBe(false);
    expect(
      computeOverlayVisibility({
        enabled: true,
        phase: 'Lobby',
        gameTimeSec: 0,
        manualOverride: null,
        stayVisible: true,
      })
    ).toBe(false);
  });

  it('resolveOverlayAnchorBounds calcula los 5 anclajes y cae a bottom-left si custom sale de pantalla', () => {
    const wa = { x: 0, y: 0, width: 1920, height: 1080 };
    const size = { width: 360, height: 228 };

    expect(resolveOverlayAnchorBounds('bottom-left', wa, size)).toEqual({
      x: 14,
      y: 1080 - 228 - 265,
    });
    expect(resolveOverlayAnchorBounds('bottom-right', wa, size)).toEqual({
      x: 1920 - 360 - 14,
      y: 1080 - 228 - 295,
    });
    expect(resolveOverlayAnchorBounds('left-center', wa, size)).toEqual({
      x: 14,
      y: Math.round((1080 - 228) / 2),
    });
    expect(resolveOverlayAnchorBounds('top-left', wa, size)).toEqual({
      x: 14,
      y: 84,
    });
    expect(resolveOverlayAnchorBounds('custom', wa, size, { x: 200, y: 300 })).toEqual({
      x: 200,
      y: 300,
    });
    expect(resolveOverlayAnchorBounds('custom', wa, size, { x: 5000, y: 5000 })).toEqual({
      x: 14,
      y: 1080 - 228 - 265,
    });
  });

  it('buildOverlaySnapshot construye plan, buildTrack y nextTarget en mitad de partida sin gameplan', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 25);
    live.activePlayer.items = [];
    const liveConfig = toPublicConfig({
      ...DEFAULT_CONFIG,
      overlay: { ...DEFAULT_CONFIG.overlay, enabled: true, liveBack: true, stayVisible: true, anchor: 'bottom-right' },
    });
    const snap = makeSnapshot({
      config: liveConfig,
      gameplan: null,
      liveGame: live,
      adaptiveBuild: computeAdaptiveBuild(live, null),
    });

    const ov = buildOverlaySnapshot(snap, true);
    expect(ov.plan).not.toBeNull();
    expect(ov.plan?.championName).toBe(live.activePlayer.championName);
    expect(ov.plan?.championIconUrl).toContain('ddragon.leagueoflegends.com');
    expect(ov.stayVisible).toBe(true);
    expect(ov.liveBackData?.currentGold).toBe(25);
    expect(ov.liveBackData?.buildTrack.length).toBeGreaterThanOrEqual(3);
    expect(ov.liveBackData?.options.length).toBe(0);
    expect(ov.liveBackData?.nextTarget).not.toBeNull();

    const serialized = JSON.stringify(ov);
    expect(serialized).not.toContain('enemyThreats');
    expect(serialized).not.toContain('threatScore');
    expect(serialized).not.toContain('winrate');
  });

  it('sanitizeConfigUpdate valida overlay.stayVisible, overlay.anchor, overlay.scale y overlay.locked', () => {
    const updated = sanitizeConfigUpdate(
      { overlay: { stayVisible: true, anchor: 'bottom-right', scale: 0.85, locked: true } },
      DEFAULT_CONFIG
    );
    expect(updated.overlay.stayVisible).toBe(true);
    expect(updated.overlay.anchor).toBe('bottom-right');
    expect(updated.overlay.scale).toBe(0.85);
    expect(updated.overlay.locked).toBe(true);

    const tooSmall = sanitizeConfigUpdate({ overlay: { scale: 0.5 } }, updated);
    expect(tooSmall.overlay.scale).toBe(0.7);

    const tooBig = sanitizeConfigUpdate({ overlay: { scale: 1.8 } }, updated);
    expect(tooBig.overlay.scale).toBe(1.25);

    const invalid = sanitizeConfigUpdate(
      { overlay: { anchor: 'invalid-corner', locked: 'yes' } },
      updated
    );
    expect(invalid.overlay.anchor).toBe('bottom-right');
    expect(invalid.overlay.locked).toBe(true);

    const ov = buildOverlaySnapshot(makeSnapshot({ config: toPublicConfig(updated) }), true);
    expect(ov.scale).toBe(0.85);
    expect(ov.locked).toBe(true);
  });
});

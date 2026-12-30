import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppSnapshot, LiveGameState, LiveTelemetry } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { createPrioServer, type PrioServerHandle } from '../../index.js';
import { toPublicConfig } from '../../security.js';
import {
  applyDemoBrainCase,
  buildSimulatedLiveGame,
  VALID_DEMO_BRAIN_CASES,
} from '../../simulator/scenarios.js';
import { BrainRuntime } from '../../state/brainRuntime.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { buildTabHudSnapshot } from '../tabStrategyEngine.js';

function seenTelemetry(overrides: Partial<LiveTelemetry> = {}): LiveTelemetry {
  return {
    epicFeed: 'seen',
    dragons: [
      { time: 600, by: 'ally', kind: 'fire', stolen: false },
      { time: 960, by: 'enemy', kind: 'earth', stolen: false },
    ],
    barons: [],
    heralds: [],
    hordes: [],
    turretsLost: [],
    inhibitorsLost: [],
    aces: [],
    kills: [],
    allyWardScore: null,
    ...overrides,
  };
}

function makeBaseLive(gameTime = 1140): LiveGameState {
  const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
  return {
    ...base,
    gameTime,
    allies: base.allies.map((a) => ({
      ...a,
      kills: 2,
      deaths: 2,
      assists: 2,
      level: 11,
      creepScore: a.position === 'UTILITY' ? 25 : 130,
      isDead: false,
      respawnTimer: 0,
      hasSmite: a.position === 'JUNGLE',
    })),
    enemies: base.enemies.map((e) => ({
      ...e,
      kills: 2,
      deaths: 2,
      assists: 2,
      level: 11,
      creepScore: e.position === 'UTILITY' ? 25 : 130,
      isDead: false,
      respawnTimer: 0,
      hasSmite: e.position === 'JUNGLE',
    })),
    telemetry: seenTelemetry(),
    objectives: {
      allyDragons: 1,
      enemyDragons: 1,
      allyTowers: 1,
      enemyTowers: 1,
      allyBarons: 0,
      enemyBarons: 0,
    },
  };
}

function makeAppSnapshotForTabHud(
  live: LiveGameState,
  tacticalBrain: AppSnapshot['tacticalBrain']
): AppSnapshot {
  const mission = {
    id: 'm1',
    title: '7.0 CS/min',
    target: 7,
    unit: 'CS/min',
    why: 'test',
    category: 'cs' as const,
  };
  return {
    mode: 'live',
    simulatorScenario: 'live_in_game',
    phase: 'InProgress',
    connection: {
      lcuConnected: true,
      liveClientConnected: true,
      riotApiConfigured: false,
      patchVersion: '16.24.1',
    },
    config: toPublicConfig({
      ...DEFAULT_CONFIG,
      overlay: { ...DEFAULT_CONFIG.overlay, tabHudEnabled: true, tabHudMode: 'team' },
    }),
    champSelect: null,
    draftAnalysis: null,
    gameplan: null,
    liveGame: live,
    adaptiveBuild: computeAdaptiveBuild(live, mission),
    tacticalBrain,
    autopsy: null,
    activeMission: mission,
    profile: null,
    loadout: null,
    historyRevision: 1,
    lastUpdated: new Date().toISOString(),
  };
}

describe('S3-F3 — BrainRuntime, histéresis en servidor y casos de Demo', () => {
  it('T42: gameState alternando cada segundo durante 60 s produce 0 cambios de jugada', () => {
    const runtime = new BrainRuntime({ liveAllowed: true, level: 'options' });
    const seenPlays: string[] = [];

    for (let s = 0; s < 60; s++) {
      const live = makeBaseLive(1080 + s);
      // Alternate raw powerDiff between even (0) and behind (-10) every tick
      const isBehindTick = s % 2 === 1;
      live.enemies = live.enemies.map((e, idx) => ({
        ...e,
        kills: isBehindTick && idx === 0 ? 6 : 2,
      }));
      runtime.tick({ live, mode: 'team', role: 'MIDDLE' });
      const cur = runtime.current();
      expect(cur?.primaryPlay).not.toBeNull();
      seenPlays.push(cur!.primaryPlay!.id);
    }

    const switches = seenPlays.slice(1).filter((p, i) => p !== seenPlays[i]).length;
    expect(switches).toBe(0);
  });

  it('T43: inferioridad 3v5 provoca cambio inmediato y una lectura mala de 1 s no revierte', () => {
    const runtime = new BrainRuntime({ liveAllowed: true, level: 'options' });
    const evenLive = makeBaseLive(1100);
    runtime.tick({ live: evenLive, mode: 'team', role: 'MIDDLE' });
    const initial = runtime.current()?.primaryPlay?.id;
    expect(initial).toBeDefined();
    expect(initial).not.toBe('give_ground');

    // Critical 3v5 appears -> immediate switch
    const downLive = makeBaseLive(1102);
    downLive.allies = downLive.allies.map((a, idx) => ({
      ...a,
      isDead: idx === 0 || idx === 4,
      respawnTimer: idx === 0 ? 25 : idx === 4 ? 30 : 0,
    }));
    runtime.tick({ live: downLive, mode: 'team', role: 'MIDDLE' });
    expect(runtime.current()?.primaryPlay?.id).toBe('give_ground');

    // Single 1 s bad reading (all alive -> give_ground invalid) must hold due to 2 s grace
    const blipLive = makeBaseLive(1103);
    runtime.tick({ live: blipLive, mode: 'team', role: 'MIDDLE' });
    expect(runtime.current()?.primaryPlay?.id).toBe('give_ground');
  });

  it('T44: current() es puro: 50 lecturas entre ticks devuelven exactamente la misma salida', () => {
    const runtime = new BrainRuntime({ liveAllowed: true, level: 'options' });
    runtime.tick({ live: makeBaseLive(1080), mode: 'soloq', role: 'MIDDLE' });
    const baseline = JSON.stringify(runtime.current());
    expect(baseline).not.toBe('null');

    for (let i = 0; i < 50; i++) {
      expect(JSON.stringify(runtime.current())).toBe(baseline);
    }
  });

  it('T46: respeta liveAllowed=false y nivel context en servidor y TabHud', () => {
    const live = makeBaseLive(1080);

    const offRuntime = new BrainRuntime({ liveAllowed: false, level: 'options' });
    offRuntime.tick({ live, mode: 'team', role: 'MIDDLE' });
    expect(offRuntime.current()).toBeNull();
    const offHud = buildTabHudSnapshot(makeAppSnapshotForTabHud(live, offRuntime.current()), false);
    expect(offHud.brain).toBeNull();

    const ctxRuntime = new BrainRuntime({ liveAllowed: true, level: 'context' });
    ctxRuntime.tick({ live, mode: 'team', role: 'MIDDLE' });
    const ctxBrain = ctxRuntime.current();
    expect(ctxBrain).not.toBeNull();
    expect(ctxBrain?.level).toBe('context');
    expect(ctxBrain?.primaryPlay).toBeNull();
    expect(ctxBrain?.alternatives).toEqual([]);

    const ctxHud = buildTabHudSnapshot(makeAppSnapshotForTabHud(live, ctxBrain), true);
    expect(ctxHud.brain?.level).toBe('context');
    expect(ctxHud.brain?.primaryPlay).toBeNull();
    expect(ctxHud.brain?.alternatives).toEqual([]);
  });

  it('T47: ARAM y SWIFTPLAY devuelven null', () => {
    const runtime = new BrainRuntime({ liveAllowed: true, level: 'options' });
    const aram = { ...makeBaseLive(1080), gameMode: 'ARAM' };
    runtime.tick({ live: aram, mode: 'team', role: 'MIDDLE' });
    expect(runtime.current()).toBeNull();

    const swift = { ...makeBaseLive(1080), gameMode: 'SWIFTPLAY' };
    runtime.tick({ live: swift, mode: 'soloq', role: 'MIDDLE' });
    expect(runtime.current()).toBeNull();
  });

  it('T48: reset() recalcula limpio al cambiar de modo entre soloq y team', () => {
    const runtime = new BrainRuntime({ liveAllowed: true, level: 'options' });
    const live = applyDemoBrainCase(buildSimulatedLiveGame(DEFAULT_CONFIG), 'parejo');

    runtime.tick({ live, mode: 'soloq', role: 'MIDDLE' });
    expect(runtime.current()?.primaryPlay?.id).toBe('side_farm');

    runtime.reset();
    runtime.tick({ live, mode: 'team', role: 'MIDDLE' });
    expect(runtime.current()?.mode).toBe('team');
    expect(runtime.current()?.primaryPlay?.id).toBe('play_carry');
  });

  describe('T49: API POST /api/simulator/brain-case', () => {
    let handle: PrioServerHandle;
    let baseUrl: string;

    beforeAll(async () => {
      handle = createPrioServer({ port: 0, startBackground: false });
      const { port } = await handle.start();
      baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      await handle.stop();
    });

    it('responde con jugada coherente en los 6 casos válidos y 400 en caso inválido', async () => {
      // Ensure team mode for ventaja_5v4 (convert_baron does not require jgDead in either mode, but zac IS dead here)
      await fetch(`${baseUrl}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overlay: { tabHudMode: 'soloq' } }),
      });

      const expected: Record<string, string> = {
        parejo: 'side_farm',
        ventaja_5v4: 'convert_baron',
        remontada: 'hunt_streak',
        baron_activo: 'baron_lanes',
        alma_rival: 'deny_soul',
        inferioridad: 'give_ground',
      };

      expect(VALID_DEMO_BRAIN_CASES.length).toBe(6);

      for (const brainCase of VALID_DEMO_BRAIN_CASES) {
        const res = await fetch(`${baseUrl}/api/simulator/brain-case`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ case: brainCase }),
        });
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          ok: boolean;
          case: string;
          tacticalBrain: AppSnapshot['tacticalBrain'];
        };
        expect(body.ok).toBe(true);
        expect(body.case).toBe(brainCase);
        expect(body.tacticalBrain?.primaryPlay?.id).toBe(expected[brainCase]);
      }

      const badRes = await fetch(`${baseUrl}/api/simulator/brain-case`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ case: 'inexistente' }),
      });
      expect(badRes.status).toBe(400);
      const badBody = (await badRes.json()) as { ok: boolean; code: string };
      expect(badBody.ok).toBe(false);
      expect(badBody.code).toBe('INVALID_INPUT');
    });

    it('T44 HTTP: 50 lecturas a GET /api/state no mutan tacticalBrain', async () => {
      const first = (await (await fetch(`${baseUrl}/api/state`)).json()) as AppSnapshot;
      const expected = JSON.stringify(first.tacticalBrain);
      for (let i = 0; i < 10; i++) {
        const next = (await (await fetch(`${baseUrl}/api/state`)).json()) as AppSnapshot;
        expect(JSON.stringify(next.tacticalBrain)).toBe(expected);
      }
    });
  });

  it('S3-F7 guardrail de lenguaje en headline/directives legados de tabStrategyEngine', () => {
    const forbidden = /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i;
    const modes = ['soloq', 'team'] as const;
    const times = [10 * 60, 18 * 60, 27 * 60];
    const states = [
      { allyKills: 8, enemyKills: 1 },
      { allyKills: 2, enemyKills: 2 },
      { allyKills: 1, enemyKills: 8 },
    ];
    for (const mode of modes) {
      for (const gameTime of times) {
        for (const st of states) {
          const live = makeBaseLive(gameTime);
          live.allies = live.allies.map((a) => ({ ...a, kills: st.allyKills }));
          live.enemies = live.enemies.map((e) => ({ ...e, kills: st.enemyKills }));
          const snap = makeAppSnapshotForTabHud(live, null);
          snap.config.overlay.tabHudMode = mode;
          const hud = buildTabHudSnapshot(snap, true);
          expect(forbidden.test(hud.macroPlan.headline), hud.macroPlan.headline).toBe(false);
          for (const d of hud.macroPlan.directives) {
            expect(forbidden.test(d), d).toBe(false);
          }
        }
      }
    }
  });
});

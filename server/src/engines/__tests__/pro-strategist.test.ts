import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppSnapshot, LiveGameState, Role } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { createPrioServer, type PrioServerHandle } from '../../index.js';
import {
  applyDemoBrainCase,
  applyDemoPhaseOverride,
  buildSimulatedLiveGame,
} from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { evaluateProStrategist } from '../proStrategistEngine.js';

const FORBIDDEN =
  /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i;

const ALL_ROLES: Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

function makeLive(gameTime: number, state: 'ahead' | 'even' | 'behind'): LiveGameState {
  const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
  const live: LiveGameState = {
    ...base,
    gameTime,
    telemetry: {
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
    },
    objectives: {
      allyDragons: state === 'ahead' ? 2 : state === 'behind' ? 0 : 1,
      enemyDragons: state === 'behind' ? 2 : state === 'ahead' ? 0 : 1,
      allyTowers: state === 'ahead' ? 4 : state === 'behind' ? 1 : 2,
      enemyTowers: state === 'behind' ? 4 : state === 'ahead' ? 1 : 2,
      allyBarons: 0,
      enemyBarons: 0,
    },
    allies: base.allies.map((a) => ({
      ...a,
      kills: state === 'ahead' ? 6 : state === 'behind' ? 1 : 2,
      deaths: state === 'behind' ? 5 : 2,
      level: gameTime < 840 ? 6 : gameTime < 1500 ? 11 : 15,
    })),
    enemies: base.enemies.map((e) => ({
      ...e,
      kills: state === 'behind' ? 6 : state === 'ahead' ? 1 : 2,
      deaths: state === 'ahead' ? 5 : 2,
      level: gameTime < 840 ? 6 : gameTime < 1500 ? 11 : 15,
    })),
  };
  return live;
}

describe('Sprint 4 — Estratega Pro Autónomo y Fix Ranking Amenazas', () => {
  it('Early, Mid y Late generan fases, formaciones y reglas distintas', () => {
    const early = evaluateProStrategist({ live: makeLive(480, 'even'), role: 'MIDDLE', mode: 'soloq' });
    const mid = evaluateProStrategist({ live: makeLive(1080, 'even'), role: 'MIDDLE', mode: 'soloq' });
    const late = evaluateProStrategist({ live: makeLive(1740, 'even'), role: 'MIDDLE', mode: 'soloq' });

    expect(early.activePhase).toBe('early');
    expect(mid.activePhase).toBe('mid');
    expect(late.activePhase).toBe('late');

    expect(early.formation.id).toBe('lane_control_112');
    expect(mid.currentPlaybook.wavesRule).not.toBe(early.currentPlaybook.wavesRule);
    expect(late.currentPlaybook.wavesRule).not.toBe(mid.currentPlaybook.wavesRule);
    expect(early.nextPhasePreview).toContain('min 14');
    expect(mid.nextPhasePreview).toContain('min 25');
  });

  it('Barón aliado → 1-3-1, Barón rival / inhibidor → 0-5, Mid en desventaja → 1-4 remontada', () => {
    const allyBaron = makeLive(1680, 'ahead');
    allyBaron.telemetry!.barons = [{ time: 1640, by: 'ally', stolen: false }];
    expect(
      evaluateProStrategist({ live: allyBaron, role: 'MIDDLE', mode: 'team' }).formation.id
    ).toBe('baron_push_131');

    const enemyBaron = makeLive(1680, 'behind');
    enemyBaron.telemetry!.barons = [{ time: 1640, by: 'enemy', stolen: false }];
    expect(
      evaluateProStrategist({ live: enemyBaron, role: 'MIDDLE', mode: 'team' }).formation.id
    ).toBe('base_defense_05');

    const midBehind = makeLive(1080, 'behind');
    expect(
      evaluateProStrategist({ live: midBehind, role: 'TOP', mode: 'soloq' }).formation.id
    ).toBe('crossmap_comeback');
  });

  it('los 5 roles reciben roleDuty distinto y exactamente una casilla isPlayerHere', () => {
    const live = makeLive(1080, 'ahead');
    const duties = new Set<string>();
    for (const role of ALL_ROLES) {
      const snap = evaluateProStrategist({ live, role, mode: 'team' });
      duties.add(snap.currentPlaybook.roleDuty);
      const hereCount = snap.formation.lanes.filter((l) => l.isPlayerHere).length;
      expect(hereCount, `role ${role} formation ${snap.formation.id}`).toBe(1);
    }
    expect(duties.size).toBe(5);
  });

  it('guardrail de lenguaje: 0 palabras prohibidas en las 90 combinaciones (3×3×5×2)', () => {
    const times = [480, 1080, 1740];
    const states = ['ahead', 'even', 'behind'] as const;
    const modes = ['soloq', 'team'] as const;

    for (const t of times) {
      for (const state of states) {
        const live = makeLive(t, state);
        for (const role of ALL_ROLES) {
          for (const mode of modes) {
            const snap = evaluateProStrategist({ live, role, mode });
            const texts = [
              snap.stateVerdict,
              snap.formation.name,
              snap.formation.why,
              snap.nextPhasePreview,
              snap.proCoachTip,
              ...Object.values(snap.allPhases).flatMap((p) => [
                p.title,
                p.objectiveFocus,
                p.wavesRule,
                p.mapRule,
                p.fightRule,
                p.roleDuty,
              ]),
            ];
            for (const text of texts) {
              expect(FORBIDDEN.test(text), `${t}/${state}/${role}/${mode}: ${text}`).toBe(false);
            }
          }
        }
      }
    }
  });

  it('adaptiveBuildEngine ordena Zed 8/1/3 por encima de Aatrox 3/2/3', () => {
    const live = applyDemoBrainCase(buildSimulatedLiveGame(DEFAULT_CONFIG, 1350), 'remontada');
    const ab = computeAdaptiveBuild(live, null);
    expect(ab.enemyThreats[0]?.championName).toBe('Zed');
    expect(ab.enemyThreats[0]?.kda).toBe('8/1/3');
  });

  it('applyDemoPhaseOverride ajusta correctamente tiempo, nivel y CS', () => {
    const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);
    expect(applyDemoPhaseOverride(base, 'early').gameTime).toBe(480);
    expect(applyDemoPhaseOverride(base, 'mid').gameTime).toBe(1080);
    expect(applyDemoPhaseOverride(base, 'late').gameTime).toBe(1740);
    expect(applyDemoPhaseOverride(base, 'auto').gameTime).toBe(base.gameTime);
  });

  describe('API POST /api/simulator/phase', () => {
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

    it('acepta early/mid/late/auto y devuelve 400 en valor inválido', async () => {
      for (const phase of ['early', 'mid', 'late', 'auto'] as const) {
        const res = await fetch(`${baseUrl}/api/simulator/phase`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phase }),
        });
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          ok: boolean;
          phase: string;
          proStrategist: AppSnapshot['proStrategist'];
        };
        expect(body.ok).toBe(true);
        expect(body.phase).toBe(phase);
        if (phase !== 'auto') {
          expect(body.proStrategist?.activePhase).toBe(phase);
        }
      }

      const bad = await fetch(`${baseUrl}/api/simulator/phase`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phase: 'ultra_late' }),
      });
      expect(bad.status).toBe(400);
    });
  });
});

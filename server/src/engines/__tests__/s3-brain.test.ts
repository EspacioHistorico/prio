import { describe, expect, it } from 'vitest';
import type { CompMatchup, LiveGameState, LivePlayer, LiveTelemetry, Role, TabHudMode } from '../../../../shared/types.js';
import { computeCompIdentity, computeCompMatchup } from '../compIdentityEngine.js';
import {
  ALL_PLAY_IDS,
  computeNumbers,
  createBrainMemory,
  evaluateBrain,
  playText,
} from '../tacticalBrainEngine.js';

function mkPlayer(overrides: Partial<LivePlayer> = {}): LivePlayer {
  return {
    championName: 'Ahri',
    summonerName: 'P',
    team: 'ORDER',
    position: 'MIDDLE',
    level: 12,
    kills: 2,
    deaths: 2,
    assists: 2,
    creepScore: 140,
    items: [],
    isDead: false,
    respawnTimer: 0,
    ...overrides,
  };
}

function mkTelemetry(overrides: Partial<LiveTelemetry> = {}): LiveTelemetry {
  return {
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
    ...overrides,
  };
}

function mkLive(overrides: Partial<LiveGameState> = {}): LiveGameState {
  const allies = overrides.allies || [
    mkPlayer({ championName: 'Ornn', summonerName: 'a1', position: 'TOP' }),
    mkPlayer({ championName: 'Viego', summonerName: 'a2', position: 'JUNGLE' }),
    mkPlayer({ championName: 'Ahri', summonerName: 'me', position: 'MIDDLE', isActivePlayer: true }),
    mkPlayer({ championName: 'Jinx', summonerName: 'a4', position: 'BOTTOM' }),
    mkPlayer({ championName: 'Lulu', summonerName: 'a5', position: 'UTILITY' }),
  ];
  const enemies = overrides.enemies || [
    mkPlayer({ championName: 'Garen', summonerName: 'e1', team: 'CHAOS', position: 'TOP' }),
    mkPlayer({ championName: 'LeeSin', summonerName: 'e2', team: 'CHAOS', position: 'JUNGLE' }),
    mkPlayer({ championName: 'Zed', summonerName: 'e3', team: 'CHAOS', position: 'MIDDLE' }),
    mkPlayer({ championName: 'Kaisa', summonerName: 'e4', team: 'CHAOS', position: 'BOTTOM' }),
    mkPlayer({ championName: 'Nautilus', summonerName: 'e5', team: 'CHAOS', position: 'UTILITY' }),
  ];
  return {
    gameTime: 1080,
    gameMode: 'CLASSIC',
    activePlayer: {
      championName: 'Ahri',
      summonerName: 'me',
      level: 12,
      currentGold: 1000,
      kills: 2,
      deaths: 2,
      assists: 2,
      cs: 140,
      csPerMin: 7.5,
      items: [],
      deathTimes: [],
    },
    allies,
    enemies,
    events: [],
    objectives: {
      allyDragons: 0,
      enemyDragons: 0,
      allyTowers: 0,
      enemyTowers: 0,
      allyBarons: 0,
      enemyBarons: 0,
    },
    telemetry: mkTelemetry(),
    ...overrides,
  };
}

function runOnce(
  live: LiveGameState,
  opts: { mode?: TabHudMode; role?: Role; matchup?: CompMatchup | null; level?: 'options' | 'context' | 'off' } = {}
) {
  return evaluateBrain(
    {
      live,
      mode: opts.mode ?? 'team',
      role: opts.role ?? 'MIDDLE',
      matchup: opts.matchup ?? null,
      level: opts.level ?? 'options',
    },
    createBrainMemory()
  ).snapshot;
}

describe('S3-F2 — tacticalBrainEngine (T20–T41 & T45)', () => {
  it('T20: 27:00 team 5v4 jungla rival muerto 38s y Barón vivo → convert_baron, alt convert_tower', () => {
    const live = mkLive({ gameTime: 1620 });
    live.enemies[1] = mkPlayer({ championName: 'LeeSin', summonerName: 'e2', team: 'CHAOS', position: 'JUNGLE', isDead: true, respawnTimer: 38 });
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).toBe('convert_baron');
    expect(snap?.alternatives[0]?.id).toBe('convert_tower');
  });

  it('T21: igual en soloq con jungla rival vivo → convert_tower y Barón no aparece', () => {
    const live = mkLive({ gameTime: 1620 });
    live.enemies[2] = mkPlayer({ championName: 'Zed', summonerName: 'e3', team: 'CHAOS', position: 'MIDDLE', isDead: true, respawnTimer: 38 });
    const snap = runOnce(live, { mode: 'soloq' });
    expect(snap?.primaryPlay?.id).toBe('convert_tower');
    expect(snap?.alternatives.some((a) => a.id === 'convert_baron')).toBe(false);
  });

  it('T22: 5v4 con solo 8s → sin conversión (tempo_waves)', () => {
    const live = mkLive({ gameTime: 1080 });
    live.enemies[2] = mkPlayer({ championName: 'Zed', summonerName: 'e3', team: 'CHAOS', position: 'MIDDLE', isDead: true, respawnTimer: 8 });
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).not.toBe('convert_baron');
    expect(snap?.primaryPlay?.id).not.toBe('convert_tower');
    expect(snap?.primaryPlay?.id).not.toBe('convert_dragon');
  });

  it('T23: 3v5 durante 30s con dragón vivo → give_ground crítica, alt cross_map', () => {
    const live = mkLive({ gameTime: 1080 });
    live.allies[0].isDead = true;
    live.allies[0].respawnTimer = 30;
    live.allies[3].isDead = true;
    live.allies[3].respawnTimer = 30;
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).toBe('give_ground');
    expect(snap?.alert?.kind).toBe('numbers_down');
  });

  it('T24: Barón aliado con 140s → baron_lanes y alerta ally_baron', () => {
    const live = mkLive({
      gameTime: 1440,
      telemetry: mkTelemetry({ barons: [{ by: 'ally', stolen: false, time: 1400 }] }),
      objectives: { allyDragons: 0, enemyDragons: 0, allyTowers: 0, enemyTowers: 0, allyBarons: 1, enemyBarons: 0 },
    });
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).toBe('baron_lanes');
    expect(snap?.alert?.kind).toBe('ally_baron');
  });

  it('T25: Barón 181s después o con 5 aliados caídos → sin baron_lanes', () => {
    const expired = mkLive({
      gameTime: 1581,
      telemetry: mkTelemetry({ barons: [{ by: 'ally', stolen: false, time: 1400 }] }),
    });
    expect(runOnce(expired)?.primaryPlay?.id).not.toBe('baron_lanes');

    const wiped = mkLive({
      gameTime: 1440,
      telemetry: mkTelemetry({
        barons: [{ by: 'ally', stolen: false, time: 1400 }],
        kills: ['a1', 'a2', 'me', 'a4', 'a5'].map((v, i) => ({
          killerName: 'e1',
          victimName: v,
          by: 'enemy',
          time: 1410 + i,
        })),
      }),
    });
    expect(runOnce(wiped)?.primaryPlay?.id).not.toBe('baron_lanes');
  });

  it('T26: Barón rival + inhibidor aliado caído → defend_base', () => {
    const live = mkLive({
      gameTime: 1500,
      telemetry: mkTelemetry({
        barons: [{ by: 'enemy', stolen: false, time: 1460 }],
        inhibitorsLost: [{ owner: 'ally', lane: 'MID', tier: 'inhibitor', time: 1480 }],
      }),
    });
    const snap = runOnce(live);
    expect(snap?.primaryPlay?.id).toBe('defend_base');
    expect(snap?.alert?.kind).toBe('enemy_baron');
  });

  it('T27: Alma rival próxima (3 dragones, 60s), vas detrás → deny_soul', () => {
    const live = mkLive({
      gameTime: 1440,
      telemetry: mkTelemetry({
        dragons: [
          { by: 'enemy', kind: 'fire', stolen: false, time: 400 },
          { by: 'enemy', kind: 'water', stolen: false, time: 800 },
          { by: 'enemy', kind: 'earth', stolen: false, time: 1200 },
        ],
      }),
      objectives: { allyDragons: 0, enemyDragons: 3, allyTowers: 0, enemyTowers: 2, allyBarons: 0, enemyBarons: 0 },
    });
    const snap = runOnce(live);
    expect(snap?.primaryPlay?.id).toBe('deny_soul');
    expect(snap?.alternatives.some((a) => a.id === 'cross_map')).toBe(false);
    expect(snap?.alert?.kind).toBe('enemy_soul_point');
  });

  it('T28: Alma propia próxima → secure_soul', () => {
    const live = mkLive({
      gameTime: 1440,
      telemetry: mkTelemetry({
        dragons: [
          { by: 'ally', kind: 'fire', stolen: false, time: 400 },
          { by: 'ally', kind: 'water', stolen: false, time: 800 },
          { by: 'ally', kind: 'earth', stolen: false, time: 1200 },
        ],
      }),
      objectives: { allyDragons: 3, enemyDragons: 0, allyTowers: 2, enemyTowers: 0, allyBarons: 0, enemyBarons: 0 },
    });
    expect(runOnce(live)?.primaryPlay?.id).toBe('secure_soul');
  });

  it('T29: detrás, dragón normal en 40s, escalas mejor, team → cross_map', () => {
    const f2b = computeCompIdentity(['Ornn', 'Sejuani', 'Orianna', 'Jinx', 'Lulu']);
    const pick = computeCompIdentity(['Shen', 'Elise', 'Ahri', 'Ashe', 'Blitzcrank']);
    const matchup = computeCompMatchup(f2b, pick);
    const live = mkLive({
      gameTime: 1060,
      telemetry: mkTelemetry({
        dragons: [{ by: 'enemy', kind: 'fire', stolen: false, time: 800 }],
      }),
      objectives: { allyDragons: 0, enemyDragons: 1, allyTowers: 0, enemyTowers: 2, allyBarons: 0, enemyBarons: 0 },
    });
    expect(runOnce(live, { mode: 'team', matchup })?.primaryPlay?.id).toBe('cross_map');
  });

  it('T30: Trampa ARAM 18:00 soloq parejo → side_farm', () => {
    const live = mkLive({
      gameTime: 1080,
      telemetry: mkTelemetry({
        dragons: [{ by: 'ally', kind: 'fire', stolen: false, time: 960 }], // próximo en 180s
      }),
    });
    expect(runOnce(live, { mode: 'soloq' })?.primaryPlay?.id).toBe('side_farm');
  });

  it('T31: igual en team → play_carry con side_farm de alternativa', () => {
    const live = mkLive({
      gameTime: 1080,
      telemetry: mkTelemetry({
        dragons: [{ by: 'ally', kind: 'fire', stolen: false, time: 960 }],
      }),
    });
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).toBe('play_carry');
    expect(snap?.alternatives.some((a) => a.id === 'side_farm')).toBe(true);
  });

  it('T32: Remontada con rival en racha, soloq → hunt_streak', () => {
    const live = mkLive({
      gameTime: 1080,
      telemetry: mkTelemetry({
        dragons: [{ by: 'enemy', kind: 'fire', stolen: false, time: 960 }],
      }),
      objectives: { allyDragons: 0, enemyDragons: 1, allyTowers: 0, enemyTowers: 2, allyBarons: 0, enemyBarons: 0 },
    });
    live.enemies[2].kills = 7;
    live.enemies[2].deaths = 1;
    const snap = runOnce(live, { mode: 'soloq' });
    expect(snap?.primaryPlay?.id).toBe('hunt_streak');
    expect(snap?.alert?.kind).toBe('enemy_streak');
  });

  it('T33: late pure1v9 → late_second_wave', () => {
    const live = mkLive({
      gameTime: 1700,
      telemetry: mkTelemetry({
        dragons: [{ by: 'ally', kind: 'fire', stolen: false, time: 1600 }],
        barons: [{ by: 'ally', stolen: false, time: 1500 }],
      }),
    });
    live.allies.forEach((a) => {
      if (a.isActivePlayer) {
        a.kills = 6;
        a.deaths = 1;
        a.assists = 3;
      } else {
        a.kills = 0;
        a.deaths = 5;
        a.assists = 1;
      }
    });
    const snap = runOnce(live, { mode: 'soloq' });
    expect(snap?.pivot.kind).toBe('pure1v9');
    expect(snap?.primaryPlay?.id).toBe('late_second_wave');
  });

  it('T34: late con aliado fuerte (parejo) → play_carry con su nombre', () => {
    const live = mkLive({
      gameTime: 1700,
      telemetry: mkTelemetry({
        dragons: [{ by: 'ally', kind: 'fire', stolen: false, time: 1600 }],
        barons: [{ by: 'ally', stolen: false, time: 1500 }],
      }),
    });
    live.allies[3].kills = 9;
    live.allies[3].deaths = 1;
    live.allies[3].assists = 5;
    live.enemies[2].kills = 9;
    live.enemies[2].deaths = 1;
    live.enemies[2].assists = 5;
    const snap = runOnce(live, { mode: 'soloq' });
    expect(snap?.pivot.kind).toBe('ally_carry');
    expect(snap?.primaryPlay?.id).toBe('play_carry');
    expect(snap?.primaryPlay?.title).toContain('Jinx');
  });

  it('T35: T20 pero epicFeed unseen → convert_tower y dataQuality partial', () => {
    const live = mkLive({
      gameTime: 1620,
      telemetry: mkTelemetry({ epicFeed: 'unseen' }),
    });
    live.enemies[1].isDead = true;
    live.enemies[1].respawnTimer = 38;
    const snap = runOnce(live, { mode: 'team' });
    expect(snap?.primaryPlay?.id).toBe('convert_tower');
    expect(snap?.dataQuality).toBe('partial');
  });

  it('T36: 5v2, primer rival en 35s, inhibidor rival caído, min 30 → close_game', () => {
    const live = mkLive({
      gameTime: 1800,
      telemetry: mkTelemetry({
        inhibitorsLost: [{ owner: 'enemy', lane: 'MID', tier: 'inhibitor', time: 1760 }],
      }),
    });
    live.enemies[0].isDead = true;
    live.enemies[0].respawnTimer = 35;
    live.enemies[1].isDead = true;
    live.enemies[1].respawnTimer = 40;
    live.enemies[2].isDead = true;
    live.enemies[2].respawnTimer = 45;
    expect(runOnce(live)?.primaryPlay?.id).toBe('close_game');
  });

  it('T37: min 10 Δ=+30 → scale_safe; Δ=-30 → force_tempo', () => {
    const f2b = computeCompIdentity(['Ornn', 'Sejuani', 'Orianna', 'Jinx', 'Lulu']);
    const pick = computeCompIdentity(['Shen', 'Elise', 'Ahri', 'Ashe', 'Blitzcrank']);
    const live = mkLive({
      gameTime: 600,
      telemetry: mkTelemetry({ dragons: [{ by: 'ally', kind: 'fire', stolen: false, time: 400 }] }),
    });
    expect(runOnce(live, { matchup: computeCompMatchup(f2b, pick) })?.primaryPlay?.id).toBe('scale_safe');
    expect(runOnce(live, { matchup: computeCompMatchup(pick, f2b) })?.primaryPlay?.id).toBe('force_tempo');
  });

  it('T38: computeNumbers calcula ventanas exactas', () => {
    expect(computeNumbers([0, 0, 0, 0, 20], [10, 30, 0, 0, 0])).toMatchObject({ a: 4, e: 3, win: 10 });
    expect(computeNumbers([12, 20, 0, 0, 0], [0, 0, 0, 0, 0])).toMatchObject({ a: 3, e: 5, win: 20 });
  });

  it('T39: falta isDead → numbers null; muerto sin respawnTimer → windowBucketSec null', () => {
    const liveNoDead = mkLive();
    liveNoDead.enemies[0].isDead = undefined;
    expect(runOnce(liveNoDead)?.numbers).toBeNull();

    const liveNoTimer = mkLive();
    liveNoTimer.enemies[0].isDead = true;
    liveNoTimer.enemies[0].respawnTimer = undefined;
    const snap = runOnce(liveNoTimer);
    expect(snap?.numbers?.label).toBe('5v4');
    expect(snap?.numbers?.windowBucketSec).toBeNull();
  });

  it('T40: ADC 0/5 y mid 6/1 soloq → ally_carry mid; jugador 0/7 sin aliados → stabilize', () => {
    const live = mkLive();
    live.allies[3].kills = 0;
    live.allies[3].deaths = 5;
    live.allies[3].assists = 0;
    live.allies[2].isActivePlayer = false;
    live.allies[2].kills = 6;
    live.allies[2].deaths = 1;
    live.allies[2].assists = 2;
    live.allies[0].isActivePlayer = true;
    expect(runOnce(live, { mode: 'soloq' })?.pivot).toMatchObject({ kind: 'ally_carry', championName: 'Ahri' });

    const bad = mkLive();
    bad.allies.forEach((a) => {
      a.kills = 0;
      a.deaths = 7;
      a.assists = 0;
    });
    expect(runOnce(bad, { mode: 'soloq' })?.pivot.kind).toBe('stabilize');
  });

  it('T41: barrido determinista de 5.000 estados → ≥1 alternativa, familias distintas y límites de texto', () => {
    let seed = 1337;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 0x100000000;
    };
    const modes: TabHudMode[] = ['soloq', 'team'];
    const roles: Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

    for (let i = 0; i < 5000; i += 1) {
      const gameTime = Math.floor(rand() * 2400);
      const live = mkLive({
        gameTime,
        telemetry: mkTelemetry({ epicFeed: rand() > 0.2 ? 'seen' : 'unseen' }),
        objectives: {
          allyDragons: Math.floor(rand() * 4),
          enemyDragons: Math.floor(rand() * 4),
          allyTowers: Math.floor(rand() * 6),
          enemyTowers: Math.floor(rand() * 6),
          allyBarons: Math.floor(rand() * 2),
          enemyBarons: Math.floor(rand() * 2),
        },
      });
      for (const p of [...live.allies, ...live.enemies]) {
        p.kills = Math.floor(rand() * 10);
        p.deaths = Math.floor(rand() * 10);
        p.assists = Math.floor(rand() * 12);
        p.isDead = rand() > 0.78;
        p.respawnTimer = p.isDead ? Math.floor(rand() * 55) + 1 : 0;
      }
      const snap = runOnce(live, {
        mode: modes[Math.floor(rand() * modes.length)],
        role: roles[Math.floor(rand() * roles.length)],
      });
      expect(snap).not.toBeNull();
      expect(snap?.primaryPlay).not.toBeNull();
      expect(snap!.alternatives.length).toBeGreaterThanOrEqual(1);
      expect(snap!.primaryPlay!.title.length).toBeLessThanOrEqual(34);
      expect(snap!.primaryPlay!.reason.length).toBeLessThanOrEqual(70);
      const fams = new Set([snap!.primaryPlay!.family, ...snap!.alternatives.map((a) => a.family)]);
      expect(fams.size).toBe(1 + snap!.alternatives.length);
      if (snap!.alert) {
        expect(snap!.alert.text.length).toBeLessThanOrEqual(40);
      }
    }
  });

  it('T45: guardrail de lenguaje — cero imperativos o términos prohibidos en todos los textos', () => {
    const forbidden = /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i;
    for (const id of ALL_PLAY_IDS) {
      for (const mode of ['soloq', 'team'] as const) {
        for (const objName of ['Dragón', 'Barón'] as const) {
          const txt = playText(id, {
            mode,
            objName,
            crossLane: 'Top',
            pivotName: 'Jinx',
            pivotIsPlayer: false,
          });
          expect(forbidden.test(txt.title), `Palabra prohibida en title ${id}: ${txt.title}`).toBe(false);
          expect(forbidden.test(txt.reason), `Palabra prohibida en reason ${id}: ${txt.reason}`).toBe(false);
        }
      }
    }
  });
});

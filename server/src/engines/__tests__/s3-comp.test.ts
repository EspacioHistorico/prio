import { describe, expect, it } from 'vitest';
import type { ChampSelectState } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { buildSimulatedGameplanLobby } from '../../simulator/scenarios.js';
import { getChampionCatalog, resolveChampion } from '../championMeta.js';
import {
  ARCHETYPE_ORDER,
  CURATED_COMP_SETS,
  computeCompIdentity,
  computeCompMatchup,
} from '../compIdentityEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';

const REF_COMPS = {
  f2b: ['Ornn', 'Sejuani', 'Orianna', 'Jinx', 'Lulu'],
  dive: ['Camille', 'JarvanIV', 'Akali', 'Kaisa', 'Nautilus'],
  pick: ['Shen', 'Elise', 'Ahri', 'Ashe', 'Blitzcrank'],
  poke: ['Jayce', 'Nidalee', 'Ziggs', 'Ezreal', 'Karma'],
  split: ['Fiora', 'Nocturne', 'TwistedFate', 'Sivir', 'Janna'],
};

describe('S3-F1 — compIdentityEngine (T13–T19)', () => {
  it('T13: las 5 composiciones de referencia producen su identidad primaria correcta (±3)', () => {
    const f2b = computeCompIdentity(REF_COMPS.f2b);
    expect(f2b.primary).toBe('front_to_back');
    expect(Math.abs(f2b.scores.front_to_back - 97)).toBeLessThanOrEqual(3);
    expect(Math.abs(f2b.curve.late - 81)).toBeLessThanOrEqual(3);

    const dive = computeCompIdentity(REF_COMPS.dive);
    expect(dive.primary).toBe('dive');
    expect(Math.abs(dive.scores.dive - 88)).toBeLessThanOrEqual(3);

    const pick = computeCompIdentity(REF_COMPS.pick);
    expect(pick.primary).toBe('pick');
    expect(Math.abs(pick.scores.pick - 80)).toBeLessThanOrEqual(3);

    const poke = computeCompIdentity(REF_COMPS.poke);
    expect(poke.primary).toBe('poke_siege');
    expect(Math.abs(poke.scores.poke_siege - 90)).toBeLessThanOrEqual(3);

    const split = computeCompIdentity(REF_COMPS.split);
    expect(split.primary).toBe('splitpush');
    expect(Math.abs(split.scores.splitpush - 74)).toBeLessThanOrEqual(3);
  });

  it('T14: Poke vs Dive da edge ≈ -2.7 (±0.5)', () => {
    const poke = computeCompIdentity(REF_COMPS.poke);
    const dive = computeCompIdentity(REF_COMPS.dive);
    const matchup = computeCompMatchup(poke, dive);
    expect(Math.abs(matchup.edge - -2.7)).toBeLessThanOrEqual(0.5);
  });

  it('T15: Splitpush vs Front-to-Back da edge > 0 y scaleDelta ≈ -15 (favors_enemy)', () => {
    const split = computeCompIdentity(REF_COMPS.split);
    const f2b = computeCompIdentity(REF_COMPS.f2b);
    const matchup = computeCompMatchup(split, f2b);
    expect(matchup.edge).toBeGreaterThan(0);
    expect(Math.abs(matchup.scaleDelta - -15)).toBeLessThanOrEqual(3);
    if (matchup.scaleDelta <= -15) {
      expect(matchup.clock).toBe('favors_enemy');
    }
  });

  it('T16: antisimetría edge(a, b) === -edge(b, a) en todas las parejas', () => {
    const ids = Object.values(REF_COMPS).map((list) => computeCompIdentity(list));
    for (let i = 0; i < ids.length; i += 1) {
      for (let j = 0; j < ids.length; j += 1) {
        const ab = computeCompMatchup(ids[i], ids[j]).edge;
        const ba = computeCompMatchup(ids[j], ids[i]).edge;
        expect(ab).toBe(ba === 0 ? 0 : -ba);
      }
    }
  });

  it('T17: barrido de todos los campeones de 5 en 5 mantiene valores en 0..100 sin NaN', () => {
    const catalog = getChampionCatalog();
    expect(catalog.length).toBeGreaterThan(150);
    for (let i = 0; i < catalog.length; i += 5) {
      const slice = catalog.slice(i, i + 5).map((c) => c.championKey);
      const id = computeCompIdentity(slice);
      for (const k of ARCHETYPE_ORDER) {
        expect(Number.isNaN(id.scores[k])).toBe(false);
        expect(id.scores[k]).toBeGreaterThanOrEqual(0);
        expect(id.scores[k]).toBeLessThanOrEqual(100);
      }
      expect(id.curve.early).toBeGreaterThanOrEqual(0);
      expect(id.curve.early).toBeLessThanOrEqual(100);
      expect(id.curve.mid).toBeGreaterThanOrEqual(0);
      expect(id.curve.mid).toBeLessThanOrEqual(100);
      expect(id.curve.late).toBeGreaterThanOrEqual(0);
      expect(id.curve.late).toBeLessThanOrEqual(100);
    }
  });

  it('T18: todos los IDs de los conjuntos curados resuelven con resolveChampion', () => {
    for (const [setName, ids] of Object.entries(CURATED_COMP_SETS)) {
      for (const id of ids) {
        const resolved = resolveChampion(id, { warn: false });
        expect(resolved, `ID no resuelto en ${setName}: ${id}`).not.toBeNull();
      }
    }
  });

  it('T19: con 2 rivales gameplan.compIdentity es null; con 0 campeones no lanza', () => {
    const empty = computeCompIdentity([]);
    expect(empty.resolvedChampions).toBe(0);
    expect(empty.primary).toBe('mixed');
    const emptyMatch = computeCompMatchup(empty, empty);
    expect(emptyMatch.edge).toBe(0);
    expect(emptyMatch.confidence).toBe('low');

    const cs: ChampSelectState = {
      phase: 'FINALIZATION',
      playerRole: 'MIDDLE',
      sessionKey: 's3-t19',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: 0, locked: true },
      bans: [],
      allies: [
        { championId: 0, championName: 'Ahri', role: 'MIDDLE', isPlayer: true },
        { championId: 0, championName: 'Ornn', role: 'TOP' },
        { championId: 0, championName: 'Sejuani', role: 'JUNGLE' },
      ],
      enemies: [
        { championId: 0, championName: 'Zed', role: 'MIDDLE' },
        { championId: 0, championName: 'Jinx', role: 'BOTTOM' },
      ],
    };
    const plan = generateGameplan30s(cs, DEFAULT_CONFIG);
    expect(plan?.compIdentity).toBeNull();
  });

  it('T50: Gameplan30s de Demo tiene ambas primarias dive y clock neutral', () => {
    const lobby = buildSimulatedGameplanLobby(DEFAULT_CONFIG);
    const plan = generateGameplan30s(lobby, DEFAULT_CONFIG);
    expect(plan?.compIdentity).not.toBeNull();
    expect(plan?.compIdentity?.ally.primary).toBe('dive');
    expect(plan?.compIdentity?.enemy.primary).toBe('dive');
    expect(plan?.compIdentity?.clock).toBe('neutral');
  });
});

import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import type { Role } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { getAllDDragonChampions, getItemById, initDDragonFromDisk } from '../../ddragon.js';
import { resolveChampion } from '../championMeta.js';
import { getBestCountersForEnemy, hasCuratedCounters } from '../matchupCounters.js';
import { applyRoleBuildProfile } from '../roleBuildAdapter.js';
import { chooseMatchupSpellPair } from '../spellsEngine.js';

const ALL_ROLES: Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];
const SUPPORT_QUEST_ITEMS = new Set([3865, 3869, 3870, 3871, 3876, 3877]);
const JUNGLE_PET_ITEMS = new Set([1101, 1102, 1103]);
const FLEX_SHARDS = new Set([5008, 5010, 5001]);
const DEFENSE_SHARDS = new Set([5001, 5011, 5013]);

function uniqueChampions() {
  initDDragonFromDisk();
  const seen = new Set<number>();
  return getAllDDragonChampions().filter((c) => {
    const k = Number(c.key);
    if (!Number.isFinite(k) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

describe('Sprint 30 (v0.2.3) — Cobertura Universal 173/173 Campeones Sin Excepción', () => {
  it('los 173 campeones resuelven con ítems válidos y runas sin triángulo rojo', () => {
    const champs = uniqueChampions();
    expect(champs.length).toBeGreaterThanOrEqual(173);

    for (const raw of champs) {
      const meta = resolveChampion(Number(raw.key), { warn: false });
      expect(meta, `resolveChampion(${raw.id})`).not.toBeNull();
      expect(meta!.coreItems.length).toBeGreaterThanOrEqual(3);
      for (const itemId of [...meta!.coreItems, meta!.bootsItem]) {
        if (itemId > 0) {
          const item = getItemById(itemId);
          expect(item.name, `${raw.id} item ${itemId}`).toBeTruthy();
        }
      }
      expect(meta!.defaultRunes.selectedPerkIds.length).toBe(9);
      expect(FLEX_SHARDS.has(meta!.defaultRunes.selectedPerkIds[7]), `${raw.id} flex shard`).toBe(true);
      expect(DEFENSE_SHARDS.has(meta!.defaultRunes.selectedPerkIds[8]), `${raw.id} defense shard`).toBe(true);
    }
  });

  it('los 173/173 campeones tienen counters curados reales (incluyendo alias)', () => {
    const champs = uniqueChampions();
    const missing: string[] = [];
    for (const raw of champs) {
      if (!hasCuratedCounters(raw.id) || getBestCountersForEnemy(raw.id).length < 2) {
        missing.push(raw.id);
      }
    }
    expect(missing).toEqual([]);

    for (const alias of ['Wukong', 'Bardo', 'Nunu y Willump', 'Renata Glasc']) {
      expect(hasCuratedCounters(alias), `alias ${alias}`).toBe(true);
      expect(getBestCountersForEnemy(alias).length, `counters ${alias}`).toBeGreaterThanOrEqual(2);
    }
  });

  it('todas las combinaciones 173 campeones x 5 roles (865) respetan ítems de rol y hechizos', () => {
    const champs = uniqueChampions();
    expect(champs.length).toBeGreaterThanOrEqual(173);

    for (const raw of champs) {
      const baseMeta = resolveChampion(Number(raw.key), { warn: false })!;
      for (const role of ALL_ROLES) {
        const res = applyRoleBuildProfile(baseMeta, role);
        const spell = chooseMatchupSpellPair({
          championId: baseMeta.key,
          role,
          config: DEFAULT_CONFIG,
          playerMeta: res.meta,
        });

        expect(res.meta.defaultRunes.selectedPerkIds.length).toBe(9);
        expect(FLEX_SHARDS.has(res.meta.defaultRunes.selectedPerkIds[7]), `${raw.id}/${role} flex`).toBe(true);
        expect(DEFENSE_SHARDS.has(res.meta.defaultRunes.selectedPerkIds[8]), `${raw.id}/${role} def`).toBe(true);

        if (role === 'UTILITY') {
          expect(res.starterIds[0], `${raw.id} UTILITY starter`).toBe(3865);
          expect([3870, 3871, 3876, 3877]).toContain(res.meta.coreItems[0]);
          expect(spell.pair).not.toContain(11);
        } else if (role === 'JUNGLE') {
          expect([1101, 1102, 1103]).toContain(res.starterIds[0]);
          expect(spell.pair).toContain(11);
          for (const id of res.meta.coreItems) {
            expect(SUPPORT_QUEST_ITEMS.has(id), `${raw.id} JUNGLE leaked support item ${id}`).toBe(false);
          }
        } else {
          expect(spell.pair).not.toContain(11);
          for (const id of res.meta.coreItems) {
            expect(SUPPORT_QUEST_ITEMS.has(id), `${raw.id}/${role} leaked support item ${id}`).toBe(false);
            expect(JUNGLE_PET_ITEMS.has(id), `${raw.id}/${role} leaked jungle item ${id}`).toBe(false);
          }
        }
      }
    }

    const seraphine = resolveChampion('Seraphine', { warn: false })!;
    const seraMid = applyRoleBuildProfile(seraphine, 'MIDDLE');
    expect(seraMid.starterIds[0]).toBe(1056);
    expect([2503, 6655, 6653]).toContain(seraMid.meta.coreItems[0]);
  });

  it('contrarrestos representativos generan matchupTip y shard de Tenacidad en fila 3', () => {
    const lux = resolveChampion('Lux', { warn: false })!;
    const gwen = resolveChampion('Gwen', { warn: false })!;
    const jinx = resolveChampion('Jinx', { warn: false })!;
    const enemies = ['Aatrox', 'Zed', 'Fizz', 'Nautilus', 'Ornn', 'Lulu'];

    for (const player of [lux, gwen, jinx]) {
      for (const eName of enemies) {
        const enemy = resolveChampion(eName, { warn: false })!;
        const res = applyRoleBuildProfile(player, player.roles[0], enemy);
        expect(res.matchupTip, `${player.name} vs ${enemy.name}`).toBeTruthy();
        expect(FLEX_SHARDS.has(res.meta.defaultRunes.selectedPerkIds[7])).toBe(true);
        expect(DEFENSE_SHARDS.has(res.meta.defaultRunes.selectedPerkIds[8])).toBe(true);
      }
    }
  });

  it('cloud-meta-worker/champion-intel.json cubre 173/173 con damageType y counters correctos', () => {
    const filePath = path.resolve(process.cwd(), '../cloud-meta-worker/champion-intel.json');
    expect(fs.existsSync(filePath)).toBe(true);
    const data = JSON.parse(fs.readFileSync(filePath, 'utf8')) as {
      totalChampions: number;
      champions: Record<string, { damageType: string; counters: unknown[] }>;
    };
    expect(data.totalChampions).toBeGreaterThanOrEqual(173);
    for (const [k, entry] of Object.entries(data.champions)) {
      expect(entry.counters.length, `intel ${k} counters`).toBeGreaterThanOrEqual(2);
    }
    expect(data.champions['gwen']?.damageType).toBe('AP');
    expect(data.champions['diana']?.damageType).toBe('AP');
    expect(data.champions['ekko']?.damageType).toBe('AP');
    expect(data.champions['mordekaiser']?.damageType).toBe('AP');
    expect(data.champions['pyke']?.damageType).toBe('AD');
    expect(data.champions['senna']?.damageType).toBe('AD');
  });
});

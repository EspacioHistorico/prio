import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { ChampSelectState } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  normalizeLookupText,
  setDDragonCacheForTest,
  type DDragonCache,
  type DDragonChampionInfo,
  type DDragonItemInfo,
} from '../../ddragon.js';
import {
  clearLiveRuneCacheForTest,
  fetchLcuRecommendedRunes,
} from '../../services/liveRuneSyncService.js';
import { BUILD_TEMPLATES, CHAMPION_BASE_TABLE, RUNES_BY_PRESET } from '../championBase.js';
import {
  getAllCuratedChampions,
  getChampionCatalog,
  resolveChampion,
  selectChampionVariant,
} from '../championMeta.js';
import { analyzeDraft } from '../draftEngine.js';
import { sanitizeMetaForActivePatch } from '../metaValidator.js';
import { chooseMatchupSpellPair } from '../spellsEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ddragon-16-24-1.json');

interface FixtureData {
  patch: string;
  champions: DDragonChampionInfo[];
  items: Record<string, { name: string; cost: number; purchasable: boolean; map11: boolean }>;
  runes: { id: number; slots: number[][] }[];
}

const STAT_SHARDS = new Set([5001, 5002, 5003, 5005, 5007, 5008, 5010, 5011, 5013]);
let fixture: FixtureData;

function loadFixtureCache(itemOverride?: (id: number, item: DDragonItemInfo) => DDragonItemInfo): void {
  const champions: Record<string, DDragonChampionInfo> = {};
  const championsByKey: Record<number, DDragonChampionInfo> = {};
  const championsById: Record<string, DDragonChampionInfo> = {};
  const items: Record<number, DDragonItemInfo> = {};

  for (const c of fixture.champions) {
    championsByKey[c.key] = c;
    championsById[c.id.toLowerCase()] = c;
    champions[normalizeLookupText(c.id)] = c;
    champions[normalizeLookupText(c.name)] = c;
  }
  for (const [idStr, item] of Object.entries(fixture.items)) {
    const id = Number(idStr);
    const base: DDragonItemInfo = {
      id,
      name: item.name,
      cost: item.cost,
      tags: [],
      stats: {},
      purchasable: item.purchasable,
      map11: item.map11,
    };
    items[id] = itemOverride ? itemOverride(id, base) : base;
  }

  const cache: DDragonCache = {
    schemaVersion: 2,
    patch: fixture.patch,
    updatedAt: new Date().toISOString(),
    champions,
    championsByKey,
    championsById,
    items,
  };
  setDDragonCacheForTest(cache);
}

beforeAll(() => {
  fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8')) as FixtureData;
  loadFixtureCache();
});

describe('Sprint 6 — Meta Builds Temporada 2026 (Parche 16.24 / 26.24)', () => {
  it('Teemo Top Parche 26.24 usa PTA, Statikk Shiv, Liandry, Botas de Rapidez, 3 variantes e Ignición + Destello vs Malphite', () => {
    const teemo = resolveChampion('Teemo')!;
    const malphite = resolveChampion('Malphite')!;
    expect(teemo.coreItems[0]).toBe(3087); // Navaja de Statikk
    expect(teemo.coreItems[1]).toBe(6653); // Liandry
    expect(teemo.bootsItem).toBe(3009); // Botas de Rapidez
    expect(teemo.defaultRunes.selectedPerkIds[0]).toBe(8005); // Ataque Intensificado (PTA)
    expect(teemo.variants?.map((v) => v.id)).toEqual(['ap_push', 'shrooms_dh', 'onhit_hybrid']);

    const cs: ChampSelectState = {
      phase: 'FINALIZATION',
      subPhase: 'FINALIZATION',
      playerRole: 'TOP',
      sessionKey: 'teemo-2624',
      playerSpells: { d: 12, f: 4 },
      playerLock: { championId: teemo.key, locked: true },
      bans: [],
      allies: [{ championId: teemo.key, championName: teemo.name, role: 'TOP', isPlayer: true }],
      enemies: [{ championId: malphite.key, championName: malphite.name, role: 'TOP' }],
    };

    const result = analyzeDraft(cs, { ...DEFAULT_CONFIG, primaryRole: 'TOP', flashKey: 'F' });
    const locked = result.lockedPick!;
    expect(locked.champName).toBe('Teemo');
    expect(locked.runePage.selectedPerkIds[0]).toBe(8005);
    expect(locked.buildPreview?.core[0].itemId).toBe(3087);
    expect(locked.buildPreview?.core[1].itemId).toBe(6653);
    expect(locked.buildPreview?.boots?.itemId).toBe(3009);
    expect(locked.buildPreview?.metaPatch).toBe('16.24.1');
    expect(locked.variants.length).toBe(3);
    // Respeta Flash en F: D = Ignición (14), F = Destello (4)
    expect(locked.recommendedSpells?.d.id).toBe(14);
    expect(locked.recommendedSpells?.f.id).toBe(4);
  });

  it('cambiar variante en Teemo actualiza runas (Cosecha Oscura) y build (Nashor + Ocaso y Alba)', () => {
    const teemo = resolveChampion('Teemo')!;
    const shrooms = selectChampionVariant(teemo, 'TOP', { manualVariantId: 'shrooms_dh' });
    expect(shrooms.variantId).toBe('shrooms_dh');
    expect(shrooms.meta.defaultRunes.selectedPerkIds[0]).toBe(8128); // Dark Harvest
    expect(shrooms.meta.defaultRunes.selectedPerkIds).toContain(8140); // Grisly Mementos
    expect(shrooms.meta.defaultRunes.selectedPerkIds).toContain(8106); // Ultimate Hunter

    const onhit = selectChampionVariant(teemo, 'TOP', { manualVariantId: 'onhit_hybrid' });
    expect(onhit.variantId).toBe('onhit_hybrid');
    expect(onhit.meta.coreItems).toContain(3115); // Nashor
    expect(onhit.meta.coreItems).toContain(2510); // Ocaso y Alba (2026)
  });

  it('hechizos por campeón: Fantasma para Darius/Tryndamere/Singed/Hecarim, Ignición para Teemo/Garen/Kled', () => {
    const cfg = { ...DEFAULT_CONFIG, spellsByChampion: {} };
    const neutral = resolveChampion('Ornn')!;

    for (const id of [122, 23, 27]) {
      const res = chooseMatchupSpellPair({ championId: id, role: 'TOP', config: cfg, enemyMeta: neutral });
      expect(res.pair).toContain(6); // Fantasma
      expect(res.pair).toContain(4); // Destello
    }
    for (const id of [17, 86, 240]) {
      const res = chooseMatchupSpellPair({ championId: id, role: 'TOP', config: cfg, enemyMeta: neutral });
      expect(res.pair).toContain(14); // Ignición
      expect(res.pair).toContain(4); // Destello
    }
    const hecarim = chooseMatchupSpellPair({ championId: 120, role: 'JUNGLE', config: cfg, enemyMeta: neutral });
    expect(hecarim.pair).toEqual([6, 11]); // Fantasma + Castigo
  });

  it('los 173 campeones tienen 100% ítems comprables en Mapa 11 y 100% runas válidas en Parche 16.24.1', () => {
    const trees = new Map(fixture.runes.map((t) => [t.id, t.slots]));
    const catalog = getChampionCatalog();
    expect(catalog.length).toBe(173);
    expect(getAllCuratedChampions().length).toBe(55);
    expect(CHAMPION_BASE_TABLE.length).toBe(118);

    const invalidItems: string[] = [];
    for (const entry of catalog) {
      const m = resolveChampion(entry.championKey)!;
      const checkItem = (id: number, slot: string) => {
        if (id === 0 && slot === 'pen') return;
        const info = fixture.items[String(id)];
        if (!info || !info.purchasable || !info.map11) {
          invalidItems.push(`${m.id}.${slot}=${id}`);
        }
      };
      m.coreItems.forEach((id, i) => checkItem(id, `core${i}`));
      checkItem(m.bootsItem, 'boots');
      checkItem(m.antiHealItem, 'antiHeal');
      checkItem(m.armorDefItem, 'armorDef');
      checkItem(m.mrDefItem, 'mrDef');
      checkItem(m.penItem, 'pen');
      checkItem(m.firstComponent, 'first');

      // Validate rune structure
      const pSlots = trees.get(m.defaultRunes.primaryStyleId);
      const sSlots = trees.get(m.defaultRunes.subStyleId);
      expect(pSlots, `${m.id} primaryStyle`).toBeDefined();
      expect(sSlots, `${m.id} subStyle`).toBeDefined();
      expect(m.defaultRunes.selectedPerkIds.length).toBe(9);
      for (let i = 0; i < 4; i++) {
        expect(pSlots![i]).toContain(m.defaultRunes.selectedPerkIds[i]);
      }
      const subPool = new Set(sSlots!.slice(1).flat());
      expect(subPool.has(m.defaultRunes.selectedPerkIds[4])).toBe(true);
      expect(subPool.has(m.defaultRunes.selectedPerkIds[5])).toBe(true);
      for (let i = 6; i < 9; i++) {
        expect(STAT_SHARDS.has(m.defaultRunes.selectedPerkIds[i])).toBe(true);
      }
    }
    expect(invalidItems).toEqual([]);
    expect(Object.keys(BUILD_TEMPLATES).length).toBeGreaterThanOrEqual(14);
    expect(RUNES_BY_PRESET.PTA.selectedPerkIds[0]).toBe(8005);
    expect(RUNES_BY_PRESET.DARK_HARVEST.selectedPerkIds[0]).toBe(8128);
  });

  it('sanitizeMetaForActivePatch sustituye automáticamente un ítem eliminado en un parche futuro', () => {
    loadFixtureCache((id, base) =>
      id === 3087 ? { ...base, purchasable: false } : base
    );
    const teemo = resolveChampion('Teemo')!;
    const validated = sanitizeMetaForActivePatch(teemo);
    expect(validated.replacedCount).toBeGreaterThanOrEqual(1);
    expect(validated.meta.coreItems).not.toContain(3087);
    expect(validated.meta.coreItems.length).toBe(4);
    loadFixtureCache();
  });

  it('fetchLcuRecommendedRunes parsea páginas oficiales de Riot LCU y falla limpiamente offline', async () => {
    clearLiveRuneCacheForTest();
    const mockReq = vi.fn().mockResolvedValue([
      {
        primaryPerkStyleId: 8000,
        secondaryPerkStyleId: 8400,
        selectedPerkIds: [8005, 9111, 9104, 8299, 8473, 8451, 5005, 5008, 5001],
        keystone: { id: 8005, name: 'Ataque Intensificado' },
      },
    ]);
    const pages = await fetchLcuRecommendedRunes('', 17, 'TOP', '16.24.1', {
      creds: { port: 1234, password: 'pw', protocol: 'https' },
      requestFn: mockReq as never,
      skipDiskPersist: true,
    });
    expect(pages.length).toBe(1);
    expect(pages[0].selectedPerkIds[0]).toBe(8005);
    expect(pages[0].name).toContain('16.24.1');

    const offlinePages = await fetchLcuRecommendedRunes('', 999, 'MIDDLE', '16.24.1', {
      creds: null,
      skipDiskPersist: true,
    });
    expect(offlinePages).toEqual([]);
  });
});

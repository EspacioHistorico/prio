import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  getChampionSplashUrl,
  normalizeLookupText,
  setDDragonCacheForTest,
  type DDragonCache,
  type DDragonChampionInfo,
  type DDragonItemInfo,
} from '../../ddragon.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { BUILD_TEMPLATES, CHAMPION_BASE_TABLE, RUNES_BY_PRESET } from '../championBase.js';
import { classifyChampionAuto } from '../championClassifier.js';
import {
  getAllCuratedChampions,
  getChampionCatalog,
  resolveChampion,
  selectChampionVariant,
} from '../championMeta.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ddragon-16-24-1.json');

interface FixtureData {
  patch: string;
  champions: DDragonChampionInfo[];
  items: Record<
    string,
    { name: string; cost: number; purchasable: boolean; map11: boolean }
  >;
  runes: { id: number; slots: number[][] }[];
}

const STAT_SHARDS = new Set([5001, 5002, 5003, 5005, 5007, 5008, 5010, 5011, 5013]);
let fixture: FixtureData;

beforeAll(() => {
  fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8')) as FixtureData;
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
    items[id] = {
      id,
      name: item.name,
      cost: item.cost,
      tags: [],
      stats: {},
      purchasable: item.purchasable,
      map11: item.map11,
    };
  }

  const cache: DDragonCache = {
    patch: fixture.patch,
    updatedAt: new Date().toISOString(),
    champions,
    championsByKey,
    championsById,
    items,
  };
  setDDragonCacheForTest(cache);
});

describe('F1 — Cobertura de los 173 campeones', () => {
  it('resuelve los 173 campeones por ID numérico, ID de DataDragon y nombre es_MX', () => {
    expect(fixture.champions.length).toBe(173);

    for (const c of fixture.champions) {
      const byKey = resolveChampion(c.key);
      const byId = resolveChampion(c.id);
      const byName = resolveChampion(c.name);
      expect(byKey?.id).toBe(c.id);
      expect(byId?.id).toBe(c.id);
      expect(byName?.id).toBe(c.id);
    }

    // Aliases y prefijos Live Client
    expect(resolveChampion('Maestro Yi')?.id).toBe('MasterYi');
    expect(resolveChampion('Bardo')?.id).toBe('Bard');
    expect(resolveChampion('Wukong')?.id).toBe('MonkeyKing');
    expect(resolveChampion('Nunu y Willump')?.id).toBe('Nunu');
    expect(resolveChampion('Renata Glasc')?.id).toBe('Renata');
    expect(resolveChampion("Kai'Sa")?.id).toBe('Kaisa');
    expect(resolveChampion("K'Sante")?.id).toBe('KSante');
    expect(resolveChampion('game_character_displayname_Shaco')?.id).toBe('Shaco');
  });

  it('tiene exactamente 55 curated, 118 base y 0 auto en el parche 16.24.1', () => {
    const catalog = getChampionCatalog();
    expect(catalog.length).toBe(173);
    expect(catalog.filter((c) => c.coverage === 'curated').length).toBe(55);
    expect(catalog.filter((c) => c.coverage === 'base').length).toBe(118);
    expect(catalog.filter((c) => c.coverage === 'auto').length).toBe(0);
    expect(getAllCuratedChampions().length).toBe(55);
    expect(CHAMPION_BASE_TABLE.length).toBe(118);
  });

  it('clasifica Draven, Riven, Tryndamere y Maestro Yi como AD', () => {
    for (const name of ['Draven', 'Riven', 'Tryndamere', 'Maestro Yi']) {
      const m = resolveChampion(name);
      expect(m?.damageType).toBe('AD');
      expect(m?.coverage).toBe('base');
    }
  });

  it('campeón inventado devuelve null y nunca Ahri', () => {
    expect(resolveChampion('CampeonQueNoExiste999', { warn: false })).toBeNull();
    expect(resolveChampion(999999, { warn: false })).toBeNull();
  });

  it('todos los ítems recomendados existen, son comprables y están en el mapa 11', () => {
    const invalid: string[] = [];
    const checkItem = (label: string, id: number) => {
      if (id === 0) return; // pen: 0 válido
      const info = fixture.items[String(id)];
      if (!info || !info.purchasable || !info.map11) {
        invalid.push(`${label}: ${id} (${info?.name ?? 'no existe'}, purchasable=${info?.purchasable}, map11=${info?.map11})`);
      }
    };

    for (const c of getAllCuratedChampions()) {
      for (const id of c.coreItems) checkItem(`${c.id}.core`, id);
      checkItem(`${c.id}.boots`, c.bootsItem);
      checkItem(`${c.id}.antiHeal`, c.antiHealItem);
      checkItem(`${c.id}.antiHealComp`, c.antiHealComponent);
      checkItem(`${c.id}.armorDef`, c.armorDefItem);
      checkItem(`${c.id}.armorDefComp`, c.armorDefComponent);
      checkItem(`${c.id}.mrDef`, c.mrDefItem);
      checkItem(`${c.id}.mrDefComp`, c.mrDefComponent);
      checkItem(`${c.id}.pen`, c.penItem);
      checkItem(`${c.id}.first`, c.firstComponent);
      for (const v of c.variants || []) {
        for (const id of v.coreItems) checkItem(`${c.id}.${v.id}.core`, id);
        checkItem(`${c.id}.${v.id}.boots`, v.bootsItem);
        checkItem(`${c.id}.${v.id}.antiHeal`, v.antiHealItem);
        checkItem(`${c.id}.${v.id}.antiHealComp`, v.antiHealComponent);
        checkItem(`${c.id}.${v.id}.armorDef`, v.armorDefItem);
        checkItem(`${c.id}.${v.id}.armorDefComp`, v.armorDefComponent);
        checkItem(`${c.id}.${v.id}.mrDef`, v.mrDefItem);
        checkItem(`${c.id}.${v.id}.mrDefComp`, v.mrDefComponent);
        checkItem(`${c.id}.${v.id}.pen`, v.penItem);
        checkItem(`${c.id}.${v.id}.first`, v.firstComponent);
      }
    }

    for (const t of Object.values(BUILD_TEMPLATES)) {
      for (const id of t.coreItems) checkItem(`template.${t.id}.core`, id);
      checkItem(`template.${t.id}.boots`, t.bootsItem);
      checkItem(`template.${t.id}.antiHeal`, t.antiHealItem);
      checkItem(`template.${t.id}.antiHealComp`, t.antiHealComponent);
      checkItem(`template.${t.id}.armorDef`, t.armorDefItem);
      checkItem(`template.${t.id}.armorDefComp`, t.armorDefComponent);
      checkItem(`template.${t.id}.mrDef`, t.mrDefItem);
      checkItem(`template.${t.id}.mrDefComp`, t.mrDefComponent);
      checkItem(`template.${t.id}.pen`, t.penItem);
      checkItem(`template.${t.id}.first`, t.firstComponent);
    }

    expect(invalid).toEqual([]);
  });

  it('todas las runas existen en su rama y fila correspondiente', () => {
    const trees = new Map(fixture.runes.map((t) => [t.id, t.slots]));
    const checkPage = (
      label: string,
      page: { primaryStyleId: number; subStyleId: number; selectedPerkIds: number[] }
    ) => {
      const primarySlots = trees.get(page.primaryStyleId);
      const subSlots = trees.get(page.subStyleId);
      expect(primarySlots, `${label} primaryStyleId ${page.primaryStyleId}`).toBeDefined();
      expect(subSlots, `${label} subStyleId ${page.subStyleId}`).toBeDefined();
      expect(page.selectedPerkIds.length).toBe(9);

      // Primeras 4: fila exacta del árbol primario
      for (let i = 0; i < 4; i++) {
        expect(
          primarySlots![i].includes(page.selectedPerkIds[i]),
          `${label} perk[${i}]=${page.selectedPerkIds[i]} en árbol ${page.primaryStyleId}`
        ).toBe(true);
      }
      // Siguientes 2: filas 1..3 del árbol secundario (sin repetir fila)
      const subNonKeystone = new Set(subSlots!.slice(1).flat());
      for (let i = 4; i < 6; i++) {
        expect(
          subNonKeystone.has(page.selectedPerkIds[i]),
          `${label} perk[${i}]=${page.selectedPerkIds[i]} en árbol secundario ${page.subStyleId}`
        ).toBe(true);
      }
      // Últimas 3: shards válidos
      for (let i = 6; i < 9; i++) {
        expect(STAT_SHARDS.has(page.selectedPerkIds[i]), `${label} shard=${page.selectedPerkIds[i]}`).toBe(true);
      }
    };

    for (const c of getAllCuratedChampions()) {
      checkPage(c.id, c.defaultRunes);
      for (const v of c.variants || []) {
        checkPage(`${c.id}.${v.id}`, v.runes);
      }
    }
    for (const [k, r] of Object.entries(RUNES_BY_PRESET)) {
      checkPage(`preset.${k}`, r);
    }
  });

  it('los 6 mains tienen playTip y Shaco elige variante según las 3 reglas', () => {
    for (const main of ['Shaco', 'Teemo', 'Shen', 'Heimerdinger', 'Yasuo', 'Ezreal']) {
      const m = resolveChampion(main);
      expect(m?.coverage).toBe('curated');
      expect(m?.playTip && m.playTip.length > 10).toBe(true);
    }

    const shaco = resolveChampion('Shaco')!;
    // Regla 3: default del rol
    expect(selectChampionVariant(shaco, 'JUNGLE').variantId).toBe('ad');
    expect(selectChampionVariant(shaco, 'UTILITY').variantId).toBe('ap');
    // Regla 2: >=3 partidas y magicShare
    expect(selectChampionVariant(shaco, 'JUNGLE', { gamesInRole: 4, magicShare: 0.72 }).variantId).toBe('ap');
    expect(selectChampionVariant(shaco, 'UTILITY', { gamesInRole: 5, magicShare: 0.25 }).variantId).toBe('ad');
    // Regla 1: manual gana a todo
    expect(
      selectChampionVariant(shaco, 'JUNGLE', {
        manualVariantId: 'ap',
        gamesInRole: 10,
        magicShare: 0.1,
      }).variantId
    ).toBe('ap');
  });

  it('con penItem === 0 nunca se recomienda penetración', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 2500);
    live.activePlayer.championName = 'Shen';
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.penetrationNeeded).toBe(false);
    expect(advice.penetrationReason).toBeUndefined();
    expect(advice.adaptiveItemOrder.some((s) => s.itemId === 3135 || s.itemId === 3036)).toBe(false);
  });

  it('clasificador automático etiqueta como auto y splash de Fiddlesticks usa FiddleSticks_0.jpg', () => {
    const synth = classifyChampionAuto({
      id: 'NuevoMago',
      key: 9999,
      name: 'Nuevo Mago',
      tags: ['Mage'],
      info: { attack: 2, defense: 3, magic: 9, difficulty: 5 },
      attackRange: 550,
      ultimateName: 'Tormenta Arcana',
      spellsTooltipHtml: [
        '<magicDamage>100</magicDamage> <status>aturde</status>',
        '<magicDamage>120</magicDamage> <status>inmoviliza</status>',
      ],
      passiveDescHtml: '<magicDamage>40</magicDamage>',
    });
    expect(synth.coverage).toBe('auto');
    expect(synth.damageType).toBe('AP');
    expect(synth.tags).toContain('heavyCC');
    expect(synth.keyThreatSpell).toContain('Tormenta Arcana');

    expect(getChampionSplashUrl('Fiddlesticks')).toBe(
      'https://ddragon.leagueoflegends.com/cdn/img/champion/centered/FiddleSticks_0.jpg'
    );
  });
});

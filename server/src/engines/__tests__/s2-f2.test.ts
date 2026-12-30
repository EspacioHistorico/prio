import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { normalizeItems } from '../../connectors/liveClient.js';
import {
  DDRAGON_SCHEMA_VERSION,
  setDDragonCacheForTest,
  type DDragonCache,
  type DDragonItemInfo,
} from '../../ddragon.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import {
  buildBackOptions,
  buildInventoryMap,
  canFitPurchase,
  countUsedSlots,
  isBuildComplete,
  ownsCompletedBoots,
  ownsOrUpgraded,
  quote,
} from '../purchaseEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ITEMS_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'items-16-24-1.json');

interface ItemsFixture {
  patch: string;
  schemaVersion: number;
  items: Record<string, DDragonItemInfo>;
}

let itemsFixture: ItemsFixture;

function inv(pairs: [number, number][]): Map<number, number> {
  return new Map(pairs);
}

beforeAll(() => {
  itemsFixture = JSON.parse(fs.readFileSync(ITEMS_FIXTURE_PATH, 'utf8')) as ItemsFixture;
});

beforeEach(() => {
  const cache: DDragonCache = {
    schemaVersion: DDRAGON_SCHEMA_VERSION,
    patch: itemsFixture.patch,
    updatedAt: new Date().toISOString(),
    champions: {},
    championsByKey: {},
    championsById: {},
    items: itemsFixture.items,
  };
  setDDragonCacheForTest(cache);
});

describe('S2-F2 — Tabla obligatoria de descuentos (parche 16.24.1)', () => {
  it('reproduce exactamente los 7 casos de la sección 4.2', () => {
    expect(quote(3157, inv([])).payNow).toBe(3250);
    expect(quote(3157, inv([[2420, 1]])).payNow).toBe(1650);
    expect(quote(3157, inv([[1052, 2], [1029, 1]])).payNow).toBe(2150);
    expect(quote(3157, inv([[1052, 1]])).payNow).toBe(2850);
    expect(quote(6655, inv([[3802, 1], [3145, 1]])).payNow).toBe(450);
    expect(quote(3089, inv([[1058, 1]])).payNow).toBe(2300);
    expect(quote(3020, inv([[1001, 1]])).payNow).toBe(800);
  });

  it('respeta duplicados tanto por count como por espacios repetidos y nunca gasta dos veces la misma unidad', () => {
    const mapFromSlots = buildInventoryMap([
      { itemId: 1052, name: 'Libro Amplificador', cost: 400, count: 1, slot: 0 },
      { itemId: 1052, name: 'Libro Amplificador', cost: 400, count: 1, slot: 1 },
      { itemId: 1029, name: 'Armadura de Tela', cost: 300, count: 1, slot: 2 },
    ]);
    expect(mapFromSlots.get(1052)).toBe(2);
    expect(quote(3157, mapFromSlots).payNow).toBe(2150);

    // Con 1 solo 1052, Zhonya solo puede descontarlo una vez (no 2 veces)
    const oneTome = quote(3157, inv([[1052, 1]]));
    expect(oneTome.consumed).toEqual([1052]);
    expect(oneTome.credit).toBe(400);
    expect(oneTome.payNow).toBe(2850);
    expect(oneTome.inventoryAfter.get(1052)).toBeUndefined();
  });

  it('propiedad: payNow >= 0 y payNow + crédito === fullCost en los 254 ítems comprables de la Grieta', () => {
    const purchasable = Object.values(itemsFixture.items).filter(
      (i) => i.purchasable && i.map11
    );
    expect(purchasable.length).toBe(254);

    for (const item of purchasable) {
      // Vacío
      const qEmpty = quote(item.id, inv([]));
      expect(qEmpty.payNow).toBeGreaterThanOrEqual(0);
      expect(qEmpty.payNow + qEmpty.credit).toBe(qEmpty.fullCost);

      // Con el primer componente si existe
      if (item.from && item.from.length > 0) {
        const qOne = quote(item.id, inv([[item.from[0], 1]]));
        expect(qOne.payNow).toBeGreaterThanOrEqual(0);
        expect(qOne.payNow + qOne.credit).toBe(qOne.fullCost);

        // Con todos sus componentes directos
        const allFrom = new Map<number, number>();
        for (const f of item.from) allFrom.set(f, (allFrom.get(f) ?? 0) + 1);
        const qAll = quote(item.id, allFrom);
        expect(qAll.payNow).toBeGreaterThanOrEqual(0);
        expect(qAll.payNow + qAll.credit).toBe(qAll.fullCost);
      }
    }
  });
});

describe('S2-F2 — Espacios, botas mejoradas, caché v1 y build completa', () => {
  it('reconoce botas mejoradas (3175) como botas completas y mejora de 3020', () => {
    const inventory = inv([[3175, 1]]);
    expect(ownsCompletedBoots(inventory)).toBe(true);
    expect(ownsOrUpgraded(3020, inventory)).toBe(true);
    expect(ownsOrUpgraded(1001, inventory)).toBe(true);
  });

  it('con 5 legendarios + Guardabrazo (2420), permite completar Zhonya (3157) pero rechaza un 7mo ítem suelto', () => {
    const inventory = inv([
      [3118, 1],
      [3020, 1],
      [4645, 1],
      [3089, 1],
      [3135, 1],
      [2420, 1],
    ]);
    expect(countUsedSlots(inventory)).toBe(6);

    const qZhonya = quote(3157, inventory);
    expect(qZhonya.payNow).toBe(1650);
    expect(canFitPurchase(3157, qZhonya)).toBe(true);

    const qWard = quote(2055, inventory);
    expect(canFitPurchase(2055, qWard)).toBe(false);
  });

  it('con 6 ítems completos devuelve buildComplete=true y sin opciones de compra', () => {
    const items = [
      { itemId: 3118, name: 'Maldad', cost: 2700, slot: 0 },
      { itemId: 3020, name: 'Botas del Hechicero', cost: 1100, slot: 1 },
      { itemId: 4645, name: 'Llama Sombría', cost: 3200, slot: 2 },
      { itemId: 3089, name: 'Rabadon', cost: 3500, slot: 3 },
      { itemId: 3157, name: 'Zhonya', cost: 3250, slot: 4 },
      { itemId: 3135, name: 'Báculo del Vacío', cost: 3000, slot: 5 },
      { itemId: 3340, name: 'Centinela Invisible', cost: 0, slot: 6 },
    ];
    expect(isBuildComplete(items)).toBe(true);

    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 4500);
    live.activePlayer.items = items;
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.nextBack.buildComplete).toBe(true);
    expect(advice.nextBack.options).toEqual([]);
    expect(advice.nextBack.recommendedBuys).toEqual([]);
    expect(advice.nextBack.goldNeededForSpike).toBe(0);
  });

  it('caché antigua sin schemaVersion devuelve discountAvailable=false y precios completos', () => {
    setDDragonCacheForTest({
      patch: '16.24.1',
      updatedAt: new Date().toISOString(),
      champions: {},
      championsByKey: {},
      championsById: {},
      items: {
        3157: { id: 3157, name: 'Reloj de Arena de Zhonya', cost: 3250, tags: [], stats: {} },
        2420: { id: 2420, name: 'Guardabrazo del Buscador', cost: 1600, tags: [], stats: {} },
      },
    });

    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 2000);
    live.activePlayer.items = [{ itemId: 2420, name: 'Guardabrazo del Buscador', cost: 1600 }];
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.nextBack.discountAvailable).toBe(false);
    for (const opt of advice.nextBack.options) {
      for (const buy of opt.buys) {
        expect(buy.discount).toBe(0);
        expect(buy.payNow).toBe(buy.cost);
      }
    }
  });

  it('buildBackOptions genera múltiples opciones deduplicadas y recommendedBuys refleja options[0]', () => {
    const options = buildBackOptions({
      currentGold: 1350,
      inventory: inv([[1056, 1], [3118, 1]]),
      nextSpikeId: 4645,
      bootsId: 3020,
      responseTargets: [
        { itemId: 2420, reason: 'Opción defensiva vs Zed', urgent: true },
        { itemId: 3916, reason: 'Cortacuras', urgent: true },
      ],
      discountAvailable: true,
    });
    expect(options.length).toBeGreaterThanOrEqual(2);
    expect(options.length).toBeLessThanOrEqual(3);

    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1350);
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.nextBack.options.length).toBeGreaterThanOrEqual(1);
    expect(advice.nextBack.recommendedBuys).toEqual(advice.nextBack.options[0].buys);
    expect(advice.nextBack.totalSpend).toBe(advice.nextBack.options[0].totalSpend);
    // Tono de opción (sección 2.4): sin "prioriza ... ya mismo"
    expect((advice.nextBack.urgentPivot || '').toLowerCase()).not.toContain('prioriza');
  });

  it('normalizeItems usa coste total de DataDragon en lugar de price de :2999', () => {
    const normalized = normalizeItems([
      { itemID: 3157, displayName: 'Zhonya', price: 450, count: 1, slot: 0 },
    ]);
    expect(normalized[0].cost).toBe(3250);
    expect(normalized[0].slot).toBe(0);
  });
});

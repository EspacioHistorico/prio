import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { ChampSelectState } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  normalizeLookupText,
  setDDragonCacheForTest,
  type DDragonCache,
  type DDragonChampionInfo,
  type DDragonItemInfo,
} from '../../ddragon.js';
import { createPrioServer, type PrioServerHandle } from '../../index.js';
import { buildLoadoutPreview } from '../../services/loadoutService.js';
import { getChampionCatalog, resolveChampion } from '../championMeta.js';
import { analyzeDraft, buildSingleChampionDraftView } from '../draftEngine.js';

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
    schemaVersion: 2,
    patch: fixture.patch,
    updatedAt: new Date().toISOString(),
    champions,
    championsByKey,
    championsById,
    items,
  };
  setDDragonCacheForTest(cache);
});

describe('Sprint 7 — Builds Universales (173/173) + Pro & OTP Desbloqueadas', () => {
  it('TODOS los 173 campeones tienen >= 4 builds (Meta + WR/Alternativa + Pro/OTP) con 100% ítems y runas válidas', () => {
    const trees = new Map(fixture.runes.map((t) => [t.id, t.slots]));
    const catalog = getChampionCatalog();
    expect(catalog.length).toBe(173);

    const invalidItems: string[] = [];
    for (const entry of catalog) {
      const view = buildSingleChampionDraftView({
        championRef: entry.championKey,
        role: entry.roles[0],
        config: { ...DEFAULT_CONFIG, flashKey: 'F' },
      });
      expect(view, `view para ${entry.championKey}`).not.toBeNull();
      const builds = view!.recommendation.buildCatalog || [];
      expect(builds.length, `${entry.championKey} debe tener >=4 builds`).toBeGreaterThanOrEqual(4);
      expect(builds.some((b) => b.category === 'meta'), `${entry.championKey} sin META`).toBe(true);
      expect(
        builds.some((b) => b.category === 'pro' || b.category === 'otp'),
        `${entry.championKey} sin PRO/OTP`
      ).toBe(true);

      for (const b of builds) {
        for (const it of [...b.coreItems, ...b.starters, ...b.situational, ...(b.bootsItem ? [b.bootsItem] : [])]) {
          const info = fixture.items[String(it.itemId)];
          if (!info || !info.purchasable || !info.map11) {
            invalidItems.push(`${entry.championKey}.${b.id}:${it.itemId}`);
          }
        }
        const pSlots = trees.get(b.runePage.primaryStyleId);
        const sSlots = trees.get(b.runePage.subStyleId);
        expect(pSlots, `${entry.championKey}.${b.id} primaryStyle`).toBeDefined();
        expect(sSlots, `${entry.championKey}.${b.id} subStyle`).toBeDefined();
        expect(b.runePage.selectedPerkIds.length).toBe(9);
        for (let i = 0; i < 4; i++) {
          expect(
            pSlots![i].includes(b.runePage.selectedPerkIds[i]),
            `${entry.championKey}.${b.id} perk[${i}]=${b.runePage.selectedPerkIds[i]}`
          ).toBe(true);
        }
        const subPool = new Set(sSlots!.slice(1).flat());
        expect(subPool.has(b.runePage.selectedPerkIds[4])).toBe(true);
        expect(subPool.has(b.runePage.selectedPerkIds[5])).toBe(true);
        for (let i = 6; i < 9; i++) {
          expect(STAT_SHARDS.has(b.runePage.selectedPerkIds[i])).toBe(true);
        }
      }
    }
    expect(invalidItems).toEqual([]);
  });

  it('Teemo vs Malphite incluye variantes Meta, Setas, On-Hit, Matchup y OTPs (iPav, Alan234) desbloqueados', () => {
    const view = buildSingleChampionDraftView({
      championRef: 'Teemo',
      role: 'TOP',
      enemyRef: 'Malphite',
      config: { ...DEFAULT_CONFIG, flashKey: 'F' },
    })!;
    const ids = (view.recommendation.buildCatalog || []).map((b) => b.id);
    expect(ids).toContain('ap_push');
    expect(ids).toContain('shrooms_dh');
    expect(ids).toContain('onhit_hybrid');
    expect(ids).toContain('matchup_counter');
    expect(ids).toContain('otp_ipav');
    expect(ids).toContain('otp_alan234');
  });

  it('elegir una build OTP/Pro actualiza runas, ítems y el Item Set de LoL al instante', () => {
    const teemo = resolveChampion('Teemo')!;
    const malphite = resolveChampion('Malphite')!;
    const cs: ChampSelectState = {
      phase: 'FINALIZATION',
      subPhase: 'FINALIZATION',
      playerRole: 'TOP',
      sessionKey: 'otp-loadout-1',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: teemo.key, locked: true },
      bans: [],
      allies: [{ championId: teemo.key, championName: teemo.name, role: 'TOP', isPlayer: true }],
      enemies: [{ championId: malphite.key, championName: malphite.name, role: 'TOP' }],
    };

    const draft = analyzeDraft(cs, { ...DEFAULT_CONFIG, flashKey: 'F' }, [], { [teemo.key]: 'otp_alan234' });
    expect(draft.lockedPick?.activeBuildId).toBe('otp_alan234');
    expect(draft.lockedPick?.runePage.selectedPerkIds[0]).toBe(8128); // Cosecha Oscura de Alan234
    expect(draft.lockedPick?.buildPreview?.core[0].itemId).toBe(3118); // Maldad

    const built = buildLoadoutPreview({
      champSelect: cs,
      config: { ...DEFAULT_CONFIG, flashKey: 'F' },
      prioUid: 'prio-test',
      mapId: 11,
      manualVariants: { [teemo.key]: 'otp_alan234' },
      personalStats: [],
    })!;
    expect(built.preview.runePage.selectedPerkIds[0]).toBe(8128);
    expect(built.itemSetRaw.blocks.some((b) => b.items.some((it) => it.id === '3118'))).toBe(true);
  });

  describe('API GET /api/champions/:ref/builds', () => {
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

    it('devuelve builds completas para cualquier campeón (Teemo, Singed, AurelionSol) y 404 para inexistente', async () => {
      for (const ref of ['Teemo', 'Singed', 'AurelionSol']) {
        const res = await fetch(`${baseUrl}/api/champions/${ref}/builds?role=TOP&enemy=Malphite`);
        expect(res.status).toBe(200);
        const body = (await res.json()) as {
          ok: boolean;
          recommendation: { buildCatalog?: unknown[] };
        };
        expect(body.ok).toBe(true);
        expect((body.recommendation.buildCatalog || []).length).toBeGreaterThanOrEqual(4);
      }

      const miss = await fetch(`${baseUrl}/api/champions/NoExiste999/builds`);
      expect(miss.status).toBe(404);
    });
  });
});

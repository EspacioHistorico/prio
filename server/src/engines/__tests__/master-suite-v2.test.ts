import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import type { ChampSelectState, MatchSummary } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  normalizeLookupText,
  setDDragonCacheForTest,
  type DDragonCache,
  type DDragonChampionInfo,
  type DDragonItemInfo,
} from '../../ddragon.js';
import { MobileCompanionBridge } from '../../services/mobileCompanionService.js';
import {
  clearLiveProBuildsForTest,
  extractLiveProBuildFromMatch,
  injectLiveProBuildsForTest,
} from '../../services/proSyncService.js';
import { generateQrSvg } from '../../services/qrSvg.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { getChampionCatalog, resolveChampion } from '../championMeta.js';
import { analyzeDraft, buildSingleChampionDraftView } from '../draftEngine.js';
import { computeDraftWinProbability } from '../draftWinProbEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';
import { computeGpiProfile } from '../gpiEngine.js';
import { buildTierList } from '../tierListEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ddragon-16-24-1.json');

interface FixtureData {
  patch: string;
  champions: DDragonChampionInfo[];
  items: Record<string, { name: string; cost: number; purchasable: boolean; map11: boolean }>;
  runes: { id: number; slots: number[][] }[];
}

beforeAll(() => {
  const fixture = JSON.parse(fs.readFileSync(FIXTURE_PATH, 'utf8')) as FixtureData;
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
  clearLiveProBuildsForTest();
});

describe('Master Suite v2 — Pro Sync Riot Match-V5, iTero, Porofessor, GPI, Tier List, Benchmarks & Android QR', () => {
  it('extrae partidas reales Riot Match-V5 y las muestra con badge EN VIVO en el catálogo Pro', () => {
    const extracted = extractLiveProBuildFromMatch(
      {
        metadata: { matchId: 'KR_999111' },
        info: {
          gameVersion: '16.24.512.1',
          gameCreation: Date.now(),
          participants: [
            {
              puuid: 'zeus-puuid',
              riotIdGameName: 'HLE Zeus',
              championId: 266,
              championName: 'Aatrox',
              teamId: 100,
              teamPosition: 'TOP',
              win: true,
              kills: 9,
              deaths: 1,
              assists: 6,
              item0: 6610,
              item1: 6692,
              item2: 3053,
              item3: 3047,
              summoner1Id: 12,
              summoner2Id: 4,
              perks: {
                statPerks: { offense: 5008, flex: 5008, defense: 5001 },
                styles: [
                  { style: 8000, selections: [{ perk: 8010 }, { perk: 9111 }, { perk: 9104 }, { perk: 8299 }] },
                  { style: 8400, selections: [{ perk: 8473 }, { perk: 8453 }] },
                ],
              },
            },
            {
              puuid: 'enemy-puuid',
              championId: 54,
              championName: 'Malphite',
              teamId: 200,
              teamPosition: 'TOP',
            },
          ],
        },
      },
      'zeus-puuid',
      'HLE Zeus',
      'KR CH',
      'Riot Match-V5'
    );
    expect(extracted).not.toBeNull();
    expect(extracted!.kda).toBe('9/1/6');
    expect(extracted!.enemyChampion).toBe('Malphite');

    injectLiveProBuildsForTest([extracted!]);
    const view = buildSingleChampionDraftView({
      championRef: 'Aatrox',
      role: 'TOP',
      config: DEFAULT_CONFIG,
    })!;
    const liveOpt = view.recommendation.buildCatalog?.find((b) => b.isLiveMatch);
    expect(liveOpt).toBeDefined();
    expect(liveOpt?.badge).toBe('EN VIVO');
    expect(liveOpt?.kda).toBe('9/1/6');
    clearLiveProBuildsForTest();
  });

  it('Aatrox y Teemo tienen >= 4 Pros/OTPs y TODOS los 173 campeones tienen >= 3 Pros/OTPs', () => {
    for (const key of ['Aatrox', 'Teemo', 'Darius']) {
      const v = buildSingleChampionDraftView({ championRef: key, role: 'TOP', config: DEFAULT_CONFIG })!;
      const proCount = (v.recommendation.buildCatalog || []).filter(
        (b) => b.category === 'pro' || b.category === 'otp'
      ).length;
      expect(proCount, `${key} proCount`).toBeGreaterThanOrEqual(4);
    }

    for (const c of getChampionCatalog()) {
      const v = buildSingleChampionDraftView({ championRef: c.championKey, role: c.roles[0], config: DEFAULT_CONFIG })!;
      const proCount = (v.recommendation.buildCatalog || []).filter(
        (b) => b.category === 'pro' || b.category === 'otp'
      ).length;
      expect(proCount, `${c.championKey} debe tener >=3 Pro/OTP`).toBeGreaterThanOrEqual(3);
    }
  });

  it('computeDraftWinProbability y analyzeDraft generan probabilidad en 35..65 con suma exacta 100%', () => {
    const aatrox = resolveChampion('Aatrox')!;
    const ahri = resolveChampion('Ahri')!;
    const zed = resolveChampion('Zed')!;
    const cs: ChampSelectState = {
      phase: 'BAN_PICK',
      playerRole: 'TOP',
      sessionKey: 'wp-1',
      playerSpells: { d: 12, f: 4 },
      playerLock: { championId: aatrox.key, locked: true },
      bans: [],
      allies: [
        { championId: aatrox.key, championName: aatrox.name, role: 'TOP', isPlayer: true },
        { championId: ahri.key, championName: ahri.name, role: 'MIDDLE' },
      ],
      enemies: [{ championId: zed.key, championName: zed.name, role: 'MIDDLE' }],
    };
    const draft = analyzeDraft(cs, DEFAULT_CONFIG);
    const wp = draft.winProbability!;
    expect(wp.allyWinPct).toBeGreaterThanOrEqual(35);
    expect(wp.allyWinPct).toBeLessThanOrEqual(65);
    expect(Number((wp.allyWinPct + wp.enemyWinPct).toFixed(1))).toBe(100);
    expect(wp.lobbyChatText).toContain('Prio Draft');

    const direct = computeDraftWinProbability({
      allyMetas: [aatrox, ahri],
      enemyMetas: [zed],
      allyComp: draft.compAnalysis,
      enemyComp: draft.enemyCompAnalysis!,
    });
    expect(direct.allyWinPct + direct.enemyWinPct).toBeCloseTo(100, 1);
  });

  it('Porofessor tacticalTags respeta Modo Zen en aliados con mala racha', () => {
    const cs: ChampSelectState = {
      phase: 'FINALIZATION',
      playerRole: 'MIDDLE',
      sessionKey: 'zen-tags',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: 103, locked: true },
      bans: [],
      allies: [
        { championId: 103, championName: 'Ahri', role: 'MIDDLE', isPlayer: true },
        { championId: 122, championName: 'Darius', role: 'TOP', recentWinrate: 38, recentGames: 8, streak: -4 },
      ],
      enemies: [
        { championId: 238, championName: 'Zed', role: 'MIDDLE', recentWinrate: 40, recentGames: 10 },
      ],
    };
    const gp = generateGameplan30s(cs, { ...DEFAULT_CONFIG, zenMode: true });
    const dariusCard = gp.scoutingBoard!.allies.find((a) => a.championName === 'Darius')!;
    expect(dariusCard.hiddenByZen).toBe(true);
    expect(dariusCard.tacticalTags).toBeUndefined();
    const zedCard = gp.scoutingBoard!.enemies[0];
    expect(zedCard.tacticalTags?.some((t) => t.label === 'Explotable')).toBe(true);
  });

  it('computeGpiProfile devuelve 6 ejes en 10..100 y buildTierList cubre los 173 campeones', () => {
    const matches: MatchSummary[] = [
      {
        gameId: '1',
        playedAt: new Date().toISOString(),
        queueId: 420,
        queueGroup: 'ranked_solo',
        mapId: 11,
        championId: 103,
        championKey: 'Ahri',
        championName: 'Ahri',
        championIconUrl: '',
        role: 'MIDDLE',
        roleConfidence: 'high',
        result: 'WIN',
        durationSec: 1800,
        kills: 8,
        deaths: 2,
        assists: 9,
        cs: 210,
        csPerMin: 7.0,
        visionScore: 28,
        physicalDamageToChampions: 2000,
        magicDamageToChampions: 26000,
        items: [3118, 4628],
      },
    ];
    const gpi = computeGpiProfile(matches, 'MIDDLE');
    expect(gpi.axes.length).toBe(6);
    expect(gpi.axes.every((a) => a.score >= 10 && a.score <= 100)).toBe(true);

    const allTier = buildTierList('ALL');
    expect(allTier.length).toBe(173);
    const topTier = buildTierList('TOP');
    expect(topTier.length).toBeGreaterThan(20);
    expect(topTier.every((e) => e.role === 'TOP')).toBe(true);
  });

  it('liveBenchmarks calcula diferencia de oro en ítems y no usa palabras prohibidas', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1350);
    const advice = computeAdaptiveBuild(live, null);
    expect(advice.liveBenchmarks).toBeDefined();
    expect(typeof advice.liveBenchmarks!.playerItemsGold).toBe('number');
    expect(advice.liveBenchmarks!.wardReminder).not.toMatch(
      /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i
    );
  });

  it('generateQrSvg genera un SVG válido y MobileCompanionBridge protege endpoints con PIN', async () => {
    const svg = generateQrSvg('http://192.168.1.10:4748/?view=mobile&token=123456', 180);
    expect(svg.startsWith('<svg')).toBe(true);
    expect(svg).toContain('<rect');

    const bridge = new MobileCompanionBridge(() => 4747, () => null);
    const st = await bridge.enable(0);
    try {
      expect(st.enabled).toBe(true);
      expect(st.pin).toMatch(/^\d{6}$/);
      expect(st.qrSvg).toContain('<svg');

      const unauth = await fetch(`http://127.0.0.1:${st.port}/api/state`);
      expect(unauth.status).toBe(401);
    } finally {
      await bridge.disable();
    }
    expect(bridge.getStatus().enabled).toBe(false);
  });
});

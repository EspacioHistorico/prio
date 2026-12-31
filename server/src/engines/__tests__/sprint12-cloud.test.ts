import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  DDRAGON_SCHEMA_VERSION,
  setDDragonCacheForTest,
  type DDragonCache,
} from '../../ddragon.js';
import { createPrioServer } from '../../index.js';
import {
  clearCloudTierStatsForTest,
  getCloudConnectionStatus,
  scoutPlayersViaCloud,
  syncCloudTierStats,
} from '../../services/cloudMetaClient.js';
import {
  clearLiveProBuildsForTest,
  getLiveProBuildsForChampion,
  syncProBuildsFromCloudFeed,
} from '../../services/proSyncService.js';
import { buildTierList } from '../tierListEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FULL_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ddragon-16-24-1.json');

beforeAll(() => {
  const full = JSON.parse(fs.readFileSync(FULL_FIXTURE_PATH, 'utf8')) as DDragonCache;
  setDDragonCacheForTest({ ...full, schemaVersion: DDRAGON_SCHEMA_VERSION });
});

beforeEach(() => {
  const full = JSON.parse(fs.readFileSync(FULL_FIXTURE_PATH, 'utf8')) as DDragonCache;
  setDDragonCacheForTest({ ...full, schemaVersion: DDRAGON_SCHEMA_VERSION });
  clearCloudTierStatsForTest();
  clearLiveProBuildsForTest();
});

describe('Sprint 12 — Prio Cloud Client & Live Railway Integration', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('normaliza registros compactos del Cloud Meta Worker v2 a builds Pro válidas', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s12-sync-'));
    tempDirs.push(tmp);
    const prev = process.env.PRIO_DATA_DIR;
    process.env.PRIO_DATA_DIR = tmp;
    try {
      const mockFetch = vi.fn(async () => ({
        ok: true,
        json: async () => ({
          patch: '16.24.1',
          records: [
            {
              id: 'cloud_TEST_266',
              championId: 266,
              championName: 'Aatrox',
              role: 'TOP',
              playerName: 'Zeus',
              region: 'KR CH',
              win: true,
              kda: '9/2/7',
              enemyChampionName: 'Darius',
              primaryStyleId: 8000,
              subStyleId: 8400,
              selectedPerkIds: [8010, 9111, 9104, 8299, 8473, 8453, 5008, 5008, 5001],
              bootsItem: 3047,
              coreItems: [6610, 6692, 3053],
              patch: '16.24.1',
              playedAt: '2026-12-31T12:00:00.000Z',
            },
          ],
        }),
      }));

      const status = await syncProBuildsFromCloudFeed('https://example.invalid/pro-builds.json', {
        fetchFn: mockFetch as never,
      });
      expect(status.totalRecords).toBe(1);
      expect(status.source).toBe('cloud_feed');
      expect(status.lastMessage).toContain('Prio Cloud');

      const aatrox = getLiveProBuildsForChampion('Aatrox', 'TOP');
      expect(aatrox.length).toBe(1);
      expect(aatrox[0].runePage.name.startsWith('Prio - ')).toBe(true);
      expect(aatrox[0].runePage.selectedPerkIds.length).toBe(9);
      expect(aatrox[0].source).toBe('Cloud Feed');
    } finally {
      if (prev === undefined) delete process.env.PRIO_DATA_DIR;
      else process.env.PRIO_DATA_DIR = prev;
    }
  });

  it('fusiona stats reales WR%/PR% de Cloud Tier List en los 173 campeones', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        updatedAt: '2026-12-31T15:00:00.000Z',
        sampleMatches: 120,
        entries: [
          { championId: 266, role: 'TOP', games: 12, wins: 7, winRate: 58.3, pickRate: 10.0, tier: 'S+' },
        ],
      }),
    }));

    const syncRes = await syncCloudTierStats({
      baseUrl: 'https://example.invalid',
      fetchFn: mockFetch as never,
    });
    expect(syncRes.ok).toBe(true);
    expect(syncRes.count).toBe(1);

    const status = getCloudConnectionStatus();
    expect(status.connected).toBe(true);
    expect(status.tierEntries).toBe(1);

    const tierList = buildTierList('TOP');
    const aatrox = tierList.find((e) => e.championKey === 'Aatrox');
    expect(aatrox).toBeDefined();
    expect(aatrox!.winRate).toBe(58.3);
    expect(aatrox!.sampleGames).toBe(12);
    expect(aatrox!.tier).toBe('S+');
  });

  it('scoutPlayersViaCloud cachea resultados y degrada con elegancia offline', async () => {
    const mockFetch = vi.fn(async () => ({
      ok: true,
      json: async () => ({
        ok: true,
        players: [
          {
            riotId: 'Grim#DUSK',
            tier: 'EMERALD',
            rank: 'IV',
            lp: 42,
            wins: 55,
            losses: 48,
            winRate: 53,
            hotStreak: true,
          },
        ],
      }),
    }));

    const first = await scoutPlayersViaCloud('LA2', ['Grim#DUSK'], {
      baseUrl: 'https://example.invalid',
      fetchFn: mockFetch as never,
    });
    const second = await scoutPlayersViaCloud('LA2', ['Grim#DUSK'], {
      baseUrl: 'https://example.invalid',
      fetchFn: mockFetch as never,
    });
    expect(first.length).toBe(1);
    expect(second[0].winRate).toBe(53);
    expect(mockFetch).toHaveBeenCalledTimes(1);

    const offline = await scoutPlayersViaCloud('LA2', ['Otro#LAS'], {
      baseUrl: 'https://example.invalid',
      fetchFn: (async () => {
        throw new Error('offline');
      }) as never,
    });
    expect(offline).toEqual([]);
  });

  it('expone GET /api/cloud/status en el servidor local', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s12-api-'));
    tempDirs.push(tmp);
    const prev = process.env.PRIO_DATA_DIR;
    process.env.PRIO_DATA_DIR = tmp;
    const srv = createPrioServer({ port: 0, host: '127.0.0.1', enableBackgroundPolling: false });
    try {
      const { port } = await srv.start();
      const res = await fetch(`http://127.0.0.1:${port}/api/cloud/status`);
      expect(res.status).toBe(200);
      const json = (await res.json()) as { ok: boolean; cloud: { connected: boolean } };
      expect(json.ok).toBe(true);
      expect(typeof json.cloud.connected).toBe('boolean');
    } finally {
      await srv.stop();
      if (prev === undefined) delete process.env.PRIO_DATA_DIR;
      else process.env.PRIO_DATA_DIR = prev;
    }
  });
});

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IncomingMessage } from 'node:http';
import type { NextFunction, Request, Response } from 'express';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_CONFIG,
  migrateLegacyDataIfNeeded,
  resolveDataDir,
} from '../../config.js';
import {
  importRunePageToLcu,
  normalizeLcuGame,
  type RawLcuPerkPage,
} from '../../connectors/lcu.js';
import {
  isAllowedWsUpgrade,
  sanitizeConfigUpdate,
  securityMiddleware,
  toPublicConfig,
} from '../../security.js';
import { getAllCuratedChampions, getChampionMeta } from '../championMeta.js';

const FAKE_CREDS = { port: 12345, password: 'test', protocol: 'https' };
const SAMPLE_RUNE_PAGE = {
  name: 'Prio - Test',
  primaryStyleId: 8100,
  subStyleId: 8200,
  selectedPerkIds: [8112, 8126, 8140, 8106, 8226, 8210, 5008, 5008, 5001],
  keystoneName: 'Electrocutar',
  secondaryName: 'Brujería',
  reason: 'test',
};

describe('F0 — Runas seguras', () => {
  it('con 2 páginas del usuario y ninguna de Prio, NO emite DELETE y actualiza la página activa con PUT', async () => {
    const calls: { method: string; endpoint: string }[] = [];
    const userPages: RawLcuPerkPage[] = [
      { id: 1, name: 'Mi Página 1', isEditable: true, current: true },
      { id: 2, name: 'Mi Página 2', isEditable: true, current: false },
    ];

    const res = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_creds, method, endpoint) => {
        calls.push({ method, endpoint });
        if (method === 'GET' && endpoint === '/lol-perks/v1/pages') {
          return userPages as never;
        }
        if (method === 'POST' && endpoint === '/lol-perks/v1/pages') {
          throw new Error('LCU 400: Max pages reached');
        }
        if (method === 'PUT' && endpoint === '/lol-perks/v1/pages/1') {
          return { id: 1, name: 'Prio - Test' } as never;
        }
        throw new Error(`Unexpected ${method} ${endpoint}`);
      },
    });

    expect(calls.some((c) => c.method === 'DELETE')).toBe(false);
    expect(calls.some((c) => c.method === 'PUT' && c.endpoint === '/lol-perks/v1/pages/1')).toBe(true);
    expect(res.ok).toBe(true);
    expect(res.message).toContain('aplicada en tu página activa');
  });

  it('si falla PUT y POST tras borrar página de Prio, restaura la página anterior', async () => {
    const postBodies: unknown[] = [];
    const deleted: string[] = [];
    const prioPage: RawLcuPerkPage = {
      id: 99,
      name: 'Prio - Shaco',
      isEditable: true,
      current: true,
      primaryStyleId: 8100,
      subStyleId: 8200,
      selectedPerkIds: [8112, 8126, 8140, 8106, 8226, 8210, 5008, 5008, 5001],
    };

    let postCount = 0;
    const res = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_creds, method, endpoint, body) => {
        if (method === 'GET') return [prioPage] as never;
        if (method === 'PUT') throw new Error('Simulated PUT failure');
        if (method === 'DELETE') {
          deleted.push(endpoint);
          return undefined as never;
        }
        if (method === 'POST') {
          postCount += 1;
          postBodies.push(body);
          if (postCount === 1) throw new Error('Simulated POST failure');
          return undefined as never;
        }
        throw new Error(`Unexpected ${method} ${endpoint}`);
      },
    });

    expect(deleted).toEqual(['/lol-perks/v1/pages/99']);
    expect(postBodies.length).toBe(2);
    expect((postBodies[1] as { name: string }).name).toBe('Prio - Shaco');
    expect(res.ok).toBe(false);
    expect(res.code).toBe('INTERNAL');
  });
});

describe('F0 — Seguridad API Key, Host y Origin', () => {
  it('toPublicConfig nunca incluye riotApiKey y expone riotApiKeySet', () => {
    const secret = 'RGAPI-super-secret-12345';
    const pub = toPublicConfig({ ...DEFAULT_CONFIG, riotApiKey: secret });
    const serialized = JSON.stringify(pub);

    expect(serialized).not.toContain(secret);
    expect(serialized).not.toContain('riotApiKey"');
    expect(pub.riotApiKeySet).toBe(true);

    const empty = toPublicConfig({ ...DEFAULT_CONFIG, riotApiKey: '' });
    expect(empty.riotApiKeySet).toBe(false);
  });

  it('sanitizeConfigUpdate conserva clave si llega vacía y borra con clearRiotApiKey', () => {
    const current = { ...DEFAULT_CONFIG, riotApiKey: 'RGAPI-keep-me' };
    expect(sanitizeConfigUpdate({ riotApiKey: '' }, current).riotApiKey).toBe('RGAPI-keep-me');
    expect(sanitizeConfigUpdate({ zenMode: false }, current).riotApiKey).toBe('RGAPI-keep-me');
    expect(sanitizeConfigUpdate({ clearRiotApiKey: true }, current).riotApiKey).toBe('');
    expect(sanitizeConfigUpdate({ riotApiKey: 'RGAPI-new-key' }, current).riotApiKey).toBe('RGAPI-new-key');
  });

  it('rechaza Origin externo con 403 en REST y en upgrade WS', () => {
    const makeRes = () => {
      const state: { status?: number; body?: unknown } = {};
      const res = {
        status(code: number) {
          state.status = code;
          return this;
        },
        json(payload: unknown) {
          state.body = payload;
          return this;
        },
      };
      return { res: res as unknown as Response, state };
    };

    let nextCalled = false;
    const next: NextFunction = () => {
      nextCalled = true;
    };

    const evilReq = {
      headers: { host: '127.0.0.1:4747', origin: 'https://ejemplo.com' },
    } as Request;
    const evilRes = makeRes();
    securityMiddleware(evilReq, evilRes.res, next);
    expect(evilRes.state.status).toBe(403);
    expect(nextCalled).toBe(false);

    const evilHostReq = {
      headers: { host: 'evil.com:4747' },
    } as Request;
    const evilHostRes = makeRes();
    securityMiddleware(evilHostReq, evilHostRes.res, next);
    expect(evilHostRes.state.status).toBe(403);

    const okReq = {
      headers: { host: '127.0.0.1:4747', origin: 'http://127.0.0.1:4747' },
    } as Request;
    const okRes = makeRes();
    securityMiddleware(okReq, okRes.res, next);
    expect(nextCalled).toBe(true);

    expect(
      isAllowedWsUpgrade({
        headers: { host: '127.0.0.1:4747', origin: 'https://ejemplo.com' },
      } as IncomingMessage)
    ).toBe(false);
    expect(
      isAllowedWsUpgrade({
        headers: { host: '127.0.0.1:4747', origin: 'http://localhost:5173' },
      } as IncomingMessage)
    ).toBe(true);
  });
});

describe('F0 — DATA_DIR único y migración segura', () => {
  it('resolveDataDir apunta a <raíz>/data desde src y dist, y migrateLegacyDataIfNeeded conserva original', () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-f0-'));
    const prevOverride = process.env.PRIO_DATA_DIR;
    delete process.env.PRIO_DATA_DIR;

    try {
      fs.writeFileSync(path.join(tmpRoot, 'package.json'), JSON.stringify({ name: 'prio' }), 'utf8');
      const devDir = path.join(tmpRoot, 'server', 'src');
      const distDir = path.join(tmpRoot, 'server', 'dist', 'server', 'src');
      fs.mkdirSync(devDir, { recursive: true });
      fs.mkdirSync(distDir, { recursive: true });

      expect(resolveDataDir(devDir)).toBe(path.join(tmpRoot, 'data'));
      expect(resolveDataDir(distDir)).toBe(path.join(tmpRoot, 'data'));

      const legacyData = path.join(tmpRoot, 'server', 'dist', 'data');
      fs.mkdirSync(legacyData, { recursive: true });
      const legacyConfig = path.join(legacyData, 'config.json');
      fs.writeFileSync(legacyConfig, JSON.stringify({ region: 'LA1' }), 'utf8');

      migrateLegacyDataIfNeeded(path.join(tmpRoot, 'data'), tmpRoot);

      expect(fs.existsSync(path.join(tmpRoot, 'data', 'config.json'))).toBe(true);
      expect(fs.existsSync(legacyConfig)).toBe(true);
    } finally {
      if (prevOverride !== undefined) process.env.PRIO_DATA_DIR = prevOverride;
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});

describe('F0 — Normalización LCU, runa 8140 e ítems vigentes', () => {
  it('normalizeLcuGame devuelve null con múltiples participantes ajenos y atribuye solo con 1', () => {
    const twoPlayers = normalizeLcuGame(
      {
        gameId: 100,
        participants: [
          { participantId: 1, teamId: 100, championId: 238, stats: { win: true } },
          { participantId: 2, teamId: 200, championId: 103, stats: { win: false } },
        ],
        participantIdentities: [
          { participantId: 1, player: { puuid: 'other-1' } },
          { participantId: 2, player: { puuid: 'other-2' } },
        ],
      },
      'my-puuid'
    );
    expect(twoPlayers).toBeNull();

    const singlePlayer = normalizeLcuGame(
      {
        gameId: 101,
        participants: [
          { participantId: 1, teamId: 100, championId: 0, stats: { win: true } },
        ],
      },
      'my-puuid'
    );
    expect(singlePlayer).not.toBeNull();
    expect(singlePlayer?.info.participants[0].puuid).toBe('my-puuid');
    expect(singlePlayer?.info.participants[0].championName).not.toBe('Ahri');
  });

  it('ningún campeón curado ni el fallback usa runa 8138 ni ítems 6701/3191', () => {
    const all = getAllCuratedChampions();
    for (const c of all) {
      expect(c.defaultRunes.selectedPerkIds).not.toContain(8138);
      expect(c.coreItems).not.toContain(6701);
      expect(c.armorDefComponent).not.toBe(3191);
    }
    expect(getChampionMeta('Ahri').defaultRunes.selectedPerkIds).toContain(8140);
    expect(getChampionMeta('Zed').coreItems).toEqual([3142, 6697, 6694, 3026]);
    expect(getChampionMeta('Pyke').coreItems).toEqual([3142, 3179, 3026, 3156]);
    expect(getChampionMeta('DesconocidoXYZ').armorDefComponent).toBe(2420);
  });
});

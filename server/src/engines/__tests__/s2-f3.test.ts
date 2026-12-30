import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { normalizeChampSelect, type LcuCredentials } from '../../connectors/lcu.js';
import { lcuWrite, LcuWriteError } from '../../connectors/lcuWrite.js';
import {
  DDRAGON_SCHEMA_VERSION,
  setDDragonCacheForTest,
  type DDragonItemInfo,
} from '../../ddragon.js';
import { ItemSetService, writeItemSetsBackup } from '../../services/itemSetService.js';
import { executeLoadoutImport, LoadoutSessionTracker, resolveEffectiveLoadoutRole } from '../../services/loadoutService.js';
import { resolveChampion } from '../championMeta.js';
import { buildPrioItemSet, type LcuItemSetsPayload } from '../itemSetBuilder.js';
import { chooseSpellPair, importSpellsToLcu, resolveSpells } from '../spellsEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ITEMS_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'items-16-24-1.json');
const SERVER_SRC_DIR = path.resolve(__dirname, '../..');

const FAKE_CREDS: LcuCredentials = { port: 12345, password: 'test', protocol: 'https' };

let itemsMap: Record<string, DDragonItemInfo> = {};

beforeAll(() => {
  const raw = JSON.parse(fs.readFileSync(ITEMS_FIXTURE_PATH, 'utf8')) as {
    items: Record<string, DDragonItemInfo>;
  };
  itemsMap = raw.items;
});

beforeEach(() => {
  setDDragonCacheForTest({
    schemaVersion: DDRAGON_SCHEMA_VERSION,
    patch: '16.24.1',
    updatedAt: new Date().toISOString(),
    champions: {},
    championsByKey: {},
    championsById: {},
    items: itemsMap,
  });
});

function walkTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__') continue;
      out.push(...walkTsFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('S2-F3 — Puerta única de escritura lcuWrite (sección 2.2)', () => {
  it('rechaza acciones de Champ Select, ready-check, chat, selectedSkinId y páginas ajenas', async () => {
    const mockReq = vi.fn(async () => ({ ok: true }));

    await expect(
      lcuWrite(FAKE_CREDS, 'PATCH', '/lol-champ-select/v1/session/actions/1', { completed: true }, { requestFn: mockReq as never })
    ).rejects.toThrow(LcuWriteError);

    await expect(
      lcuWrite(FAKE_CREDS, 'POST', '/lol-matchmaking/v1/ready-check/accept', undefined, { requestFn: mockReq as never })
    ).rejects.toThrow(LcuWriteError);

    await expect(
      lcuWrite(FAKE_CREDS, 'POST', '/lol-chat/v1/conversations/1/messages', { body: 'hola' }, { requestFn: mockReq as never })
    ).rejects.toThrow(LcuWriteError);

    await expect(
      lcuWrite(
        FAKE_CREDS,
        'PATCH',
        '/lol-champ-select/v1/session/my-selection',
        { spell1Id: 4, spell2Id: 14, selectedSkinId: 103001 },
        { requestFn: mockReq as never }
      )
    ).rejects.toThrow(LcuWriteError);

    await expect(
      lcuWrite(FAKE_CREDS, 'POST', '/lol-perks/v1/pages', { name: 'Mi Pagina' }, { requestFn: mockReq as never })
    ).rejects.toThrow(LcuWriteError);

    await expect(
      lcuWrite(FAKE_CREDS, 'DELETE', '/lol-perks/v1/pages/5', undefined, {
        requestFn: mockReq as never,
        verifiedPrioPageId: 5,
        verifiedPrioPageName: 'Pagina ajena',
      })
    ).rejects.toThrow(LcuWriteError);

    expect(mockReq).not.toHaveBeenCalled();

    // Las 5 operaciones válidas sí pasan (incluido PUT in-place de runas "Prio - ")
    await lcuWrite(FAKE_CREDS, 'POST', '/lol-perks/v1/pages', { name: 'Prio - Ahri' }, { requestFn: mockReq as never });
    await lcuWrite(
      FAKE_CREDS,
      'PUT',
      '/lol-perks/v1/pages/9',
      { name: 'Prio - Ahri', primaryStyleId: 8100, subStyleId: 8200, selectedPerkIds: [] },
      { requestFn: mockReq as never }
    );
    await lcuWrite(FAKE_CREDS, 'DELETE', '/lol-perks/v1/pages/9', undefined, {
      requestFn: mockReq as never,
      verifiedPrioPageId: 9,
      verifiedPrioPageName: 'Prio - Ahri',
    });
    await lcuWrite(
      FAKE_CREDS,
      'PATCH',
      '/lol-champ-select/v1/session/my-selection',
      { spell1Id: 14, spell2Id: 4 },
      { requestFn: mockReq as never }
    );
    await lcuWrite(
      FAKE_CREDS,
      'PUT',
      '/lol-item-sets/v1/item-sets/12345/sets',
      { accountId: 1, timestamp: 1, itemSets: [] },
      { requestFn: mockReq as never }
    );
    expect(mockReq).toHaveBeenCalledTimes(5);
  });

  it('ningún archivo en server/src fuera de lcuWrite.ts hace escrituras directas con lcuRequest', () => {
    const violations: string[] = [];
    const writeCallRe = /\blcuRequest(?:\s*<[^>]*>)?\s*\([^,]+,\s*['"`](POST|PUT|PATCH|DELETE)['"`]/g;

    for (const file of walkTsFiles(SERVER_SRC_DIR)) {
      if (file.endsWith(`${path.sep}lcuWrite.ts`)) continue;
      const content = fs.readFileSync(file, 'utf8');
      if (writeCallRe.test(content)) {
        violations.push(path.relative(SERVER_SRC_DIR, file));
      }
      writeCallRe.lastIndex = 0;
    }

    expect(violations).toEqual([]);
  });
});

describe('S2-F3 — Hechizos de invocador y tecla de Destello (D / F)', () => {
  const roles: Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

  it('coloca Destello en D y en F para los 5 roles', () => {
    for (const role of roles) {
      const pair = DEFAULT_CONFIG.spellsByRole[role];
      const onD = resolveSpells({ desiredPair: pair, flashKey: 'D', currentSpells: null, role });
      expect(onD.ok).toBe(true);
      if (onD.ok) expect(onD.spell1Id).toBe(4);

      const onF = resolveSpells({ desiredPair: pair, flashKey: 'F', currentSpells: null, role });
      expect(onF.ok).toBe(true);
      if (onF.ok) expect(onF.spell2Id).toBe(4);
    }
  });

  it('sin Destello conserva la tecla del hechizo ya equipado, rechaza flashKey null y avisa jungla sin Castigo', () => {
    const noFlash = resolveSpells({
      desiredPair: [6, 11],
      flashKey: 'F',
      currentSpells: { d: 4, f: 11 },
      role: 'JUNGLE',
    });
    expect(noFlash.ok).toBe(true);
    if (noFlash.ok) {
      expect(noFlash.spell2Id).toBe(11);
      expect(noFlash.spell1Id).toBe(6);
    }

    const needKey = resolveSpells({
      desiredPair: [4, 14],
      flashKey: null,
      currentSpells: null,
      role: 'MIDDLE',
    });
    expect(needKey.ok).toBe(false);
    if (!needKey.ok) expect(needKey.code).toBe('FLASH_KEY_REQUIRED');

    const jgWarn = resolveSpells({
      desiredPair: [4, 14],
      flashKey: 'F',
      currentSpells: null,
      role: 'JUNGLE',
    });
    expect(jgWarn.ok).toBe(true);
    if (jgWarn.ok) expect(jgWarn.warning).toContain('Castigo');
  });

  it('importSpellsToLcu envía solo { spell1Id, spell2Id } y respeta mapa 11', async () => {
    const calls: { method: string; endpoint: string; body: unknown }[] = [];
    const req = async (_c: LcuCredentials, method: string, endpoint: string, body?: unknown) => {
      calls.push({ method, endpoint, body });
      if (method === 'GET') {
        return {
          localPlayerCellId: 1,
          myTeam: [{ cellId: 1, championId: 103, championPickIntent: 0, spell1Id: 14, spell2Id: 4 }],
          theirTeam: [],
        } as never;
      }
      return undefined as never;
    };

    const res = await importSpellsToLcu(
      '',
      {
        desiredPair: [4, 14],
        flashKey: 'F',
        currentSpells: { d: 4, f: 12 },
        role: 'MIDDLE',
        mapId: 11,
      },
      { creds: FAKE_CREDS, requestFn: req as never }
    );
    expect(res.status).toBe('applied');
    expect(calls[0].method).toBe('PATCH');
    expect(Object.keys(calls[0].body as object).sort()).toEqual(['spell1Id', 'spell2Id']);
    expect(calls[0].body).toEqual({ spell1Id: 14, spell2Id: 4 });

    const aram = await importSpellsToLcu(
      '',
      {
        desiredPair: [4, 14],
        flashKey: 'F',
        currentSpells: null,
        role: 'MIDDLE',
        mapId: 12,
      },
      { creds: FAKE_CREDS, requestFn: req as never }
    );
    expect(aram.status).toBe('skipped');
    expect(aram.code).toBe('UNSUPPORTED_MAP');
  });
});

describe('S2-F3 — Sets de ítems seguros con respaldo y fusión', () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PRIO_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s2f3-sets-'));
    process.env.PRIO_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir !== undefined) process.env.PRIO_DATA_DIR = prevDataDir;
    else delete process.env.PRIO_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  function makeForeignSets(): Record<string, unknown>[] {
    const sets: Record<string, unknown>[] = Array.from({ length: 8 }, (_, i) => ({
      uid: `user-set-${i + 1}`,
      title: `Mi set ${i + 1}`,
      customFieldUnknown: { nested: i },
      blocks: [],
    }));
    // Set ajeno titulado "Prio - mio" con otro uid: NO debe borrarse
    sets.push({
      uid: 'foreign-prio-lookalike',
      title: 'Prio - mio',
      blocks: [],
    });
    return sets;
  }

  it('conserva 9 sets ajenos idénticos (incluido "Prio - mio"), campos desconocidos y doble importación deja 1 set de Prio', async () => {
    const foreign = makeForeignSets();
    let remotePayload: LcuItemSetsPayload = {
      accountId: 99,
      timestamp: 123456,
      itemSets: JSON.parse(JSON.stringify(foreign)),
    };

    const svc = new ItemSetService({
      readLockfileFn: () => FAKE_CREDS,
      requestFn: async (_c, method, _ep, body) => {
        if (method === 'GET') return JSON.parse(JSON.stringify(remotePayload)) as never;
        if (method === 'PUT') {
          remotePayload = JSON.parse(JSON.stringify(body)) as LcuItemSetsPayload;
          return undefined as never;
        }
        throw new Error(`Unexpected ${method}`);
      },
    });

    const ahri = resolveChampion('Ahri')!;
    const set1 = buildPrioItemSet({
      uid: 'prio-uid-1',
      playerMeta: ahri,
      role: 'MIDDLE',
      enemies: ['Zed', 'Soraka'],
      confirmedEnemyLaner: 'Zed',
    });

    const r1 = await svc.applyPrioItemSet({
      lolInstallPath: '',
      summonerId: 777,
      prioUid: 'prio-uid-1',
      prioSet: set1,
      mapId: 11,
    });
    expect(r1.status).toBe('applied');
    expect(remotePayload.itemSets.length).toBe(10);
    expect(remotePayload.itemSets.slice(0, 9)).toEqual(foreign);

    // Segunda importación: sigue habiendo solo 1 set de Prio
    const r2 = await svc.applyPrioItemSet({
      lolInstallPath: '',
      summonerId: 777,
      prioUid: 'prio-uid-1',
      prioSet: { ...set1, title: 'Prio - Ahri vs AP' },
      mapId: 11,
    });
    expect(r2.status).toBe('applied');
    expect(remotePayload.itemSets.length).toBe(10);
    expect(remotePayload.itemSets.filter((s) => s.uid === 'prio-uid-1').length).toBe(1);
    expect(remotePayload.itemSets.some((s) => s.uid === 'foreign-prio-lookalike')).toBe(true);
  });

  it('GET inválido produce cero PUT y pérdida detectada tras PUT restaura copia una vez', async () => {
    let putCount = 0;
    const badSvc = new ItemSetService({
      readLockfileFn: () => FAKE_CREDS,
      requestFn: async (_c, method) => {
        if (method === 'GET') return { itemSets: 'not-an-array' } as never;
        putCount += 1;
        return undefined as never;
      },
    });

    const ahri = resolveChampion('Ahri')!;
    const prioSet = buildPrioItemSet({
      uid: 'prio-uid-x',
      playerMeta: ahri,
      role: 'MIDDLE',
      enemies: [],
      confirmedEnemyLaner: null,
    });

    const badRes = await badSvc.applyPrioItemSet({
      lolInstallPath: '',
      summonerId: 777,
      prioUid: 'prio-uid-x',
      prioSet,
      mapId: 11,
    });
    expect(badRes.code).toBe('ITEM_SETS_UNSAFE');
    expect(putCount).toBe(0);

    // Simular pérdida de un set ajeno al releer tras PUT
    const foreign = makeForeignSets();
    const initial: LcuItemSetsPayload = { accountId: 99, timestamp: 1, itemSets: foreign };
    let getCount = 0;
    const puts: LcuItemSetsPayload[] = [];
    const lossSvc = new ItemSetService({
      readLockfileFn: () => FAKE_CREDS,
      requestFn: async (_c, method, _ep, body) => {
        if (method === 'GET') {
          getCount += 1;
          if (getCount === 1) return initial as never;
          return { accountId: 99, timestamp: 2, itemSets: [prioSet] } as never; // se perdieron ajenos
        }
        puts.push(body as LcuItemSetsPayload);
        return undefined as never;
      },
    });

    const lossRes = await lossSvc.applyPrioItemSet({
      lolInstallPath: '',
      summonerId: 777,
      prioUid: 'prio-uid-x',
      prioSet,
      mapId: 11,
    });
    expect(lossRes.status).toBe('error');
    expect(lossRes.code).toBe('ITEM_SETS_UNSAFE');
    expect(puts.length).toBe(2); // PUT inicial + 1 restauración
    expect(puts[1].itemSets).toEqual(foreign);
  });

  it('retiene siempre la primera copia de seguridad y las 5 más recientes', () => {
    const payload: LcuItemSetsPayload = { accountId: 1, timestamp: 1, itemSets: [] };
    for (let i = 0; i < 9; i++) {
      writeItemSetsBackup(555, { ...payload, timestamp: i });
    }
    const files = fs.readdirSync(path.join(tmpDir, 'backups')).filter((f) => f.endsWith('.json')).sort();
    expect(files.length).toBe(6);
  });

  it('todos los ítems generados en los sets son comprables en la Grieta (mapa 11)', () => {
    for (const champName of ['Ahri', 'Shaco', 'Shen', 'Yasuo', 'Jinx', 'Soraka']) {
      const meta = resolveChampion(champName)!;
      const set = buildPrioItemSet({
        uid: 'u',
        playerMeta: meta,
        role: meta.roles[0],
        enemies: ['Soraka', 'Zed', 'Zac'],
        confirmedEnemyLaner: 'Zed',
      });
      for (const b of set.blocks) {
        for (const it of b.items) {
          const info = itemsMap[it.id];
          expect(info?.purchasable, `${champName} item ${it.id}`).toBe(true);
          expect(info?.map11, `${champName} item ${it.id} map11`).toBe(true);
        }
      }
    }
  });
});

describe('S2-F3 — LoadoutSessionTracker y bloqueo de escritura en Demo', () => {
  it('no dispara al mostrar, dispara 1 vez al fijar, respeta cambios manuales y re-prepara al intercambiar', () => {
    const tracker = new LoadoutSessionTracker();
    const cfg = { autoImportOnLock: true };

    const hover = normalizeChampSelect(
      {
        gameId: 100,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, championPickIntent: 103, spell1Id: 4, spell2Id: 12 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 103, type: 'pick', completed: false }]],
      },
      'MIDDLE'
    );
    expect(tracker.onChampSelectUpdate(hover, cfg).shouldAutoImport).toBe(false);

    const lockedAhri = normalizeChampSelect(
      {
        gameId: 100,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 103, championPickIntent: 0, spell1Id: 14, spell2Id: 4 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 103, type: 'pick', completed: true }]],
      },
      'MIDDLE'
    );
    expect(tracker.onChampSelectUpdate(lockedAhri, cfg).shouldAutoImport).toBe(true);
    // Eventos repetidos no repiten
    expect(tracker.onChampSelectUpdate(lockedAhri, cfg).shouldAutoImport).toBe(false);

    // Cambio manual de hechizos tras importar se respeta
    tracker.recordSpellsApplied({ d: 14, f: 4 });
    tracker.onChampSelectUpdate({ ...lockedAhri, playerSpells: { d: 12, f: 4 } }, cfg);
    expect(tracker.isManualSpellOverride()).toBe(true);

    // Intercambio a Orianna (61) vuelve a preparar
    const traded = normalizeChampSelect(
      {
        gameId: 100,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 61, championPickIntent: 0, spell1Id: 12, spell2Id: 4 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 61, type: 'pick', completed: true }]],
      },
      'MIDDLE'
    );
    expect(tracker.onChampSelectUpdate(traded, cfg).shouldAutoImport).toBe(true);
    expect(tracker.isManualSpellOverride()).toBe(false);

    // Si Prio se abre con el campeón ya fijado, NO dispara
    const trackerLate = new LoadoutSessionTracker();
    expect(trackerLate.onChampSelectUpdate(lockedAhri, cfg).shouldAutoImport).toBe(false);
  });

  it('en modo Demo no escribe nada en LoL aunque lcuConnected sea true', async () => {
    const importRunesFn = vi.fn();
    const importSpellsFn = vi.fn();
    const cs = normalizeChampSelect(
      {
        gameId: 1,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 103, championPickIntent: 0, spell1Id: 14, spell2Id: 4 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 103, type: 'pick', completed: true }]],
      },
      'MIDDLE'
    );
    const res = await executeLoadoutImport({
      mode: 'simulator',
      lcuConnected: true,
      champSelect: cs,
      config: { ...DEFAULT_CONFIG, flashKey: 'F' },
      auto: false,
      summonerId: 1,
      prioUid: 'u',
      manualVariants: {},
      personalStats: [],
      itemSetService: new ItemSetService(),
      tracker: new LoadoutSessionTracker(),
      deps: { importRunesFn, importSpellsFn },
    });
    expect(res.ok).toBe(true);
    expect(importRunesFn).not.toHaveBeenCalled();
    expect(importSpellsFn).not.toHaveBeenCalled();
  });

  it('garantiza Castigo obligatorio en Jungla y lo elimina automáticamente fuera de Jungla', () => {
    const badJungleConfig = {
      ...DEFAULT_CONFIG,
      spellsByRole: {
        ...DEFAULT_CONFIG.spellsByRole,
        JUNGLE: [4, 14] as [number, number],
        UTILITY: [4, 11] as [number, number],
        MIDDLE: [11, 4] as [number, number],
      },
    };
    const jgPair = chooseSpellPair(141, 'JUNGLE', badJungleConfig);
    expect(jgPair).toContain(11);
    expect(jgPair).toContain(4);

    const suppPair = chooseSpellPair(12, 'UTILITY', badJungleConfig);
    expect(suppPair).not.toContain(11);
    expect(suppPair).toContain(4);

    const midPair = chooseSpellPair(103, 'MIDDLE', badJungleConfig);
    expect(midPair).not.toContain(11);
    expect(midPair).toContain(4);
  });

  it('resolveEffectiveLoadoutRole infiere rol del campeón sin assignedPosition y respeta rol asignado por LoL', () => {
    const csAlistarNoPos = normalizeChampSelect(
      {
        gameId: 10,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 12, championPickIntent: 0, assignedPosition: '' }],
        theirTeam: [],
      },
      'JUNGLE'
    );
    expect(csAlistarNoPos.roleAssignedByClient).toBe(false);
    // Alistar en Práctica con primaryRole=JUNGLE → UTILITY (sin Castigo)
    expect(resolveEffectiveLoadoutRole(csAlistarNoPos, 'Alistar', 'JUNGLE')).toBe('UTILITY');

    const csKaynNoPos = normalizeChampSelect(
      {
        gameId: 11,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 141, championPickIntent: 0, assignedPosition: '' }],
        theirTeam: [],
      },
      'UTILITY'
    );
    // Kayn en Práctica con primaryRole=UTILITY → JUNGLE (Castigo obligatorio)
    expect(resolveEffectiveLoadoutRole(csKaynNoPos, 'Kayn', 'UTILITY')).toBe('JUNGLE');

    // Con assignedPosition oficial de LoL, siempre manda LoL
    const csAssignedJg = normalizeChampSelect(
      {
        gameId: 12,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 63, championPickIntent: 0, assignedPosition: 'jungle' }],
        theirTeam: [],
      },
      'UTILITY'
    );
    expect(csAssignedJg.roleAssignedByClient).toBe(true);
    expect(resolveEffectiveLoadoutRole(csAssignedJg, 'Brand', 'UTILITY')).toBe('JUNGLE');

    // Si el usuario selecciona rol manual en Draft, manda el manual
    expect(resolveEffectiveLoadoutRole(csAssignedJg, 'Brand', 'UTILITY', 'UTILITY')).toBe('UTILITY');
  });
});

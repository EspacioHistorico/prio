import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ChampSelectState, LiveGameState, MatchSummary, UserConfig } from '../../../shared/types.js';
import { DEFAULT_CONFIG, loadConfig, saveConfig } from '../../config.js';
import {
  importRunePageToLcu,
  mapPosition,
  normalizeChampSelectSession,
  type RawLcuPerkPage,
} from '../../connectors/lcu.js';
import { HistoryService } from '../../services/historyService.js';
import {
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
} from '../../simulator/scenarios.js';
import { updateLiveSessionCache } from '../../state/sessionState.js';
import { loadProfileStore, saveProfileStoreAtomic } from '../../store/matchStore.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { generateGameplan30s } from '../gameplanEngine.js';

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

function makeMatch(overrides: Partial<MatchSummary> = {}): MatchSummary {
  return {
    gameId: '5001',
    playedAt: '2026-12-30T10:00:00.000Z',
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
    kills: 6,
    deaths: 2,
    assists: 8,
    cs: 190,
    csPerMin: 6.3,
    visionScore: 22,
    physicalDamageToChampions: 2000,
    magicDamageToChampions: 22000,
    itemIds: [3118, 3020],
    source: 'lcu_local',
    ...overrides,
  };
}

describe('S2-F0 — A1 & A2: mapPosition, rol propio y rival de línea honesto', () => {
  it('mapPosition devuelve null para vacío/desconocido y usa primaryRole para el jugador', () => {
    expect(mapPosition('')).toBeNull();
    expect(mapPosition(undefined)).toBeNull();
    expect(mapPosition('NONE')).toBeNull();
    expect(mapPosition('FILL')).toBeNull();
    expect(mapPosition('mid')).toBe('MIDDLE');
    expect(mapPosition('support')).toBe('UTILITY');

    const cs = normalizeChampSelectSession(
      {
        localPlayerCellId: 2,
        myTeam: [
          { cellId: 1, championId: 266, championPickIntent: 0, assignedPosition: '' },
          { cellId: 2, championId: 103, championPickIntent: 0, assignedPosition: '' },
        ],
        theirTeam: [
          { cellId: 6, championId: 266, assignedPosition: '' }, // Aatrox
          { cellId: 7, championId: 154, assignedPosition: '' }, // Zac
          { cellId: 8, championId: 238, assignedPosition: '' }, // Zed
        ],
      },
      'UTILITY'
    );

    expect(cs.playerRole).toBe('UTILITY');
    expect(cs.allies[0].role).toBeNull();
    expect(cs.allies[1].role).toBe('UTILITY');
    expect(cs.enemies.map((e) => e.role)).toEqual([null, null, null]);
  });

  it('A1: con enemigos sin posición detecta rival probable solo con 1 candidato exacto', () => {
    const baseCs = (enemies: ChampSelectState['enemies']): ChampSelectState => ({
      phase: 'FINALIZATION',
      playerRole: 'MIDDLE',
      bans: [],
      sessionKey: 'test-s2f0-a1',
      playerSpells: null,
      playerLock: { championId: 103, locked: true },
      allies: [{ championId: 103, championName: 'Ahri', role: 'MIDDLE', isPlayer: true }],
      enemies,
    });

    // 1 candidato mid (Zed) entre [Aatrox, Zac, Zed] -> rival probable Zed (NO Aatrox)
    const oneMid = generateGameplan30s(
      baseCs([
        { championId: 266, championName: 'Aatrox', role: null },
        { championId: 154, championName: 'Zac', role: null },
        { championId: 134, championName: 'Syndra', role: null },
      ]),
      DEFAULT_CONFIG
    );
    expect(oneMid?.enemyLaner).toBe('Syndra');
    expect(oneMid?.enemyLanerConfidence).toBe('likely');
    expect(oneMid?.criticalAlerts.some((a) => a.title.includes('Gank temprano') && a.title.includes('Zac'))).toBe(true);

    // 0 candidatos mid -> null
    const zeroMid = generateGameplan30s(
      baseCs([
        { championId: 266, championName: 'Aatrox', role: null },
        { championId: 154, championName: 'Zac', role: null },
      ]),
      DEFAULT_CONFIG
    );
    expect(zeroMid?.enemyLaner).toBeNull();
    expect(zeroMid?.enemyLanerConfidence).toBeNull();

    // 2 candidatos mid (Zed y Syndra) -> null
    const twoMid = generateGameplan30s(
      baseCs([
        { championId: 238, championName: 'Zed', role: null },
        { championId: 134, championName: 'Syndra', role: null },
      ]),
      DEFAULT_CONFIG
    );
    expect(twoMid?.enemyLaner).toBeNull();
    expect(twoMid?.enemyLanerConfidence).toBeNull();

    // Con :2999 activo, position manda y confirma rival
    const liveGame = buildSimulatedLiveGame(DEFAULT_CONFIG, 1000);
    const confirmed = generateGameplan30s(
      baseCs([
        { championId: 238, championName: 'Zed', role: null },
        { championId: 134, championName: 'Syndra', role: null },
      ]),
      DEFAULT_CONFIG,
      { liveGame }
    );
    expect(confirmed?.enemyLaner).toBe('Zed');
    expect(confirmed?.enemyLanerConfidence).toBe('confirmed');
  });

  it('A1: alerta de gank temprano respeta 0 y 2 candidatos jungla sin posición', () => {
    const baseCs = (enemies: ChampSelectState['enemies']): ChampSelectState => ({
      phase: 'FINALIZATION',
      playerRole: 'MIDDLE',
      bans: [],
      sessionKey: 'test-s2f0-a1',
      playerSpells: null,
      playerLock: { championId: 103, locked: true },
      allies: [{ championId: 103, championName: 'Ahri', role: 'MIDDLE', isPlayer: true }],
      enemies,
    });

    const zeroJg = generateGameplan30s(
      baseCs([{ championId: 134, championName: 'Syndra', role: null }]),
      DEFAULT_CONFIG
    );
    expect(zeroJg?.criticalAlerts.some((a) => a.title.includes('Gank temprano'))).toBe(false);

    const twoJg = generateGameplan30s(
      baseCs([
        { championId: 154, championName: 'Zac', role: null },
        { championId: 64, championName: 'Lee Sin', role: null },
      ]),
      DEFAULT_CONFIG
    );
    expect(twoJg?.criticalAlerts.some((a) => a.title.includes('Gank temprano'))).toBe(false);
  });
});

describe('S2-F0 — A3: El Plan no se borra en pantalla de carga ni en partida', () => {
  it('conserva champSelect y manualDraftVariants en GameStart e InProgress y limpia al salir', () => {
    const sampleCs: ChampSelectState = {
      phase: 'FINALIZATION',
      playerRole: 'JUNGLE',
      bans: [],
      sessionKey: 'test-s2f0-a3',
      playerSpells: { d: 11, f: 4 },
      playerLock: { championId: 35, locked: true },
      allies: [{ championId: 35, championName: 'Shaco', role: 'JUNGLE', isPlayer: true }],
      enemies: [{ championId: 64, championName: 'Lee Sin', role: 'JUNGLE' }],
    };

    const inCs = updateLiveSessionCache(
      { champSelect: null, manualDraftVariants: {}, lastPhase: 'Lobby' },
      { phase: 'ChampSelect', champSelect: sampleCs, liveClientConnected: false, isLiveMode: true }
    );
    const withVariant = { ...inCs, manualDraftVariants: { 35: 'ap' } };

    const gameStart = updateLiveSessionCache(withVariant, {
      phase: 'GameStart',
      champSelect: null,
      liveClientConnected: false,
      isLiveMode: true,
    });
    expect(gameStart.champSelect).toEqual(sampleCs);
    expect(gameStart.manualDraftVariants).toEqual({ 35: 'ap' });

    const inProgress = updateLiveSessionCache(gameStart, {
      phase: 'InProgress',
      champSelect: null,
      liveClientConnected: true,
      isLiveMode: true,
    });
    expect(inProgress.champSelect).toEqual(sampleCs);
    expect(inProgress.manualDraftVariants).toEqual({ 35: 'ap' });

    const ended = updateLiveSessionCache(inProgress, {
      phase: 'EndOfGame',
      champSelect: null,
      liveClientConnected: false,
      isLiveMode: true,
    });
    expect(ended.champSelect).toBeNull();
    expect(ended.manualDraftVariants).toEqual({});

    const lobby = updateLiveSessionCache(inProgress, {
      phase: 'Lobby',
      champSelect: null,
      liveClientConnected: false,
      isLiveMode: true,
    });
    expect(lobby.champSelect).toBeNull();

    const newCs = updateLiveSessionCache(inProgress, {
      phase: 'ChampSelect',
      champSelect: { ...sampleCs, playerRole: 'MIDDLE' },
      liveClientConnected: false,
      isLiveMode: true,
    });
    expect(newCs.champSelect?.playerRole).toBe('MIDDLE');
    expect(newCs.manualDraftVariants).toEqual({});
  });
});

describe('S2-F0 — A4: Identidad de cuenta y sincronización offline con Riot API', () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PRIO_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s2f0-a4-'));
    process.env.PRIO_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir !== undefined) process.env.PRIO_DATA_DIR = prevDataDir;
    else delete process.env.PRIO_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('restaura accountKey y riotApiPuuid, conserva historial al sincronizar y usa riotApiPuuid en Autopsia', async () => {
    saveProfileStoreAtomic('lcu-puuid-1', {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      accountKey: 'lcu-puuid-1',
      profile: {
        riotId: 'Grim#DUSK',
        level: 100,
        solo: null,
        flex: null,
        splashChampionKey: 'Ahri',
        storedMatches: 1,
        lastSyncAt: null,
        source: 'lcu_local',
      },
      matches: [makeMatch({ gameId: '5001' })],
    });

    const fetchRiotAccountPuuid = vi.fn(async () => 'api-puuid-key1');
    const fetchRiotMatchSummaries = vi.fn(async () => ({
      puuid: 'api-puuid-key1',
      matches: [makeMatch({ gameId: '5002', source: 'riot_api' })],
    }));
    const fetchRiotGameDetailAndTimeline = vi.fn(async (_cfg: UserConfig, gameId: string, puuid: string) => ({
      detail: {
        metadata: { matchId: gameId },
        info: {
          gameDuration: 1500,
          mapId: 11,
          queueId: 420,
          participants: [
            {
              puuid,
              championName: 'Ahri',
              teamPosition: 'MIDDLE',
              win: true,
              kills: 6,
              deaths: 2,
              assists: 8,
              totalMinionsKilled: 180,
              neutralMinionsKilled: 10,
              participantId: 1,
              teamId: 100,
            },
          ],
        },
      },
      timeline: { info: { frames: [] } },
    }));

    const svc = new HistoryService({
      fetchRiotAccountPuuid,
      fetchRiotMatchSummaries,
      fetchRiotGameDetailAndTimeline,
    });

    const cfg: UserConfig = {
      ...DEFAULT_CONFIG,
      riotApiKey: 'RGAPI-key-1',
      summonerName: 'Grim#DUSK',
    };

    const syncRes = await svc.syncNow({ config: cfg, lcuConnected: false });
    expect(syncRes.totalStored).toBe(2);
    expect(syncRes.added).toBe(1);

    const persisted = loadProfileStore('lcu-puuid-1');
    expect(persisted.accountKey).toBe('lcu-puuid-1');
    expect(persisted.riotApiPuuid).toBe('api-puuid-key1');

    const autopsyRes = await svc.getMatchAutopsy({
      mode: 'live',
      config: cfg,
      lcuConnected: false,
      gameId: '5001',
    });
    expect(fetchRiotGameDetailAndTimeline).toHaveBeenCalledWith(cfg, '5001', 'api-puuid-key1');
    expect(autopsyRes.autopsy.championName).toBe('Ahri');

    // Cambiar API Key borra riotApiPuuid y vuelve a consultarlo
    const cfgKey2: UserConfig = { ...cfg, riotApiKey: 'RGAPI-key-2' };
    fetchRiotAccountPuuid.mockResolvedValueOnce('api-puuid-key2');
    await svc.getMatchAutopsy({
      mode: 'live',
      config: cfgKey2,
      lcuConnected: false,
      gameId: '5002',
    });
    expect(fetchRiotAccountPuuid).toHaveBeenCalledTimes(1);
    expect(fetchRiotGameDetailAndTimeline).toHaveBeenLastCalledWith(cfgKey2, '5002', 'api-puuid-key2');
  });

  it('no mezcla partidas si el Riot ID configurado es distinto con LCU conectado', async () => {
    saveProfileStoreAtomic('lcu-puuid-2', {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      accountKey: 'lcu-puuid-2',
      profile: {
        riotId: 'Grim#DUSK',
        level: 100,
        solo: null,
        flex: null,
        splashChampionKey: 'Ahri',
        storedMatches: 1,
        lastSyncAt: null,
        source: 'lcu_local',
      },
      matches: [makeMatch({ gameId: '7001' })],
    });

    const fetchRiotMatchSummaries = vi.fn(async () => ({
      puuid: 'other-api-puuid',
      matches: [makeMatch({ gameId: '9999', source: 'riot_api' })],
    }));

    const svc = new HistoryService({
      fetchLcuMatchList: async () => ({ puuid: 'lcu-puuid-2', matches: [] }),
      fetchRiotMatchSummaries,
    });

    const res = await svc.syncNow({
      config: {
        ...DEFAULT_CONFIG,
        riotApiKey: 'RGAPI-key',
        summonerName: 'Otro#LAS',
      },
      lcuConnected: true,
    });
    expect(fetchRiotMatchSummaries).not.toHaveBeenCalled();
    expect(res.totalStored).toBe(1);
  });

  it('tolera archivos antiguos en disco sin accountKey', async () => {
    const dir = path.join(tmpDir, 'profiles');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(
      path.join(dir, 'legacy1234567890.json'),
      JSON.stringify({
        schemaVersion: 1,
        updatedAt: new Date().toISOString(),
        profile: {
          riotId: 'Legacy#LAS',
          level: 50,
          solo: null,
          flex: null,
          splashChampionKey: 'Ahri',
          storedMatches: 1,
          lastSyncAt: null,
          source: 'lcu_local',
        },
        matches: [makeMatch({ gameId: '1234' })],
      }),
      'utf8'
    );

    const svc = new HistoryService({
      fetchRiotMatchSummaries: async () => ({
        puuid: 'api-legacy-puuid',
        matches: [makeMatch({ gameId: '1235', source: 'riot_api' })],
      }),
    });

    const res = await svc.syncNow({
      config: { ...DEFAULT_CONFIG, riotApiKey: 'RGAPI-legacy', summonerName: 'Legacy#LAS' },
      lcuConnected: false,
    });
    expect(res.totalStored).toBe(2);
  });
});

describe('S2-F0 — A5, A6, A7, A8: Build completa, botas mejoradas, variante y componente cubierto', () => {
  it('A5: Ahri con 6 ítems completos (+ trinket 3340) devuelve Build completa sin compras', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 4500);
    live.activePlayer.items = [
      { itemId: 3118, name: 'Maldad', cost: 2700, slot: 0 },
      { itemId: 3020, name: 'Botas del Hechicero', cost: 1100, slot: 1 },
      { itemId: 4645, name: 'Llama Sombría', cost: 3200, slot: 2 },
      { itemId: 3089, name: 'Sombrero Mortífero de Rabadon', cost: 3500, slot: 3 },
      { itemId: 3157, name: 'Reloj de Arena de Zhonya', cost: 3250, slot: 4 },
      { itemId: 3135, name: 'Báculo del Vacío', cost: 3000, slot: 5 },
      { itemId: 3340, name: 'Centinela Invisible', cost: 0, slot: 6 },
    ];

    const advice = computeAdaptiveBuild(live, null);
    expect(advice.nextBack.buildComplete).toBe(true);
    expect(advice.nextBack.recommendedBuys).toEqual([]);
    expect(advice.nextBack.totalSpend).toBe(0);
    expect(advice.nextBack.goldNeededForSpike).toBe(0);
  });

  it('A6: con Zapatos de Lanzahechizos (3175) reconoce las botas como compradas y no sugiere 1001/3020', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1400);
    live.activePlayer.items = [
      { itemId: 1056, name: 'Anillo de Doran', cost: 400 },
      { itemId: 3118, name: 'Maldad', cost: 2700 },
      { itemId: 3175, name: 'Zapatos de Lanzahechizos', cost: 1100 },
    ];

    const advice = computeAdaptiveBuild(live, null);
    const bootsSlot = advice.adaptiveItemOrder.find((s) => s.itemId === 3020 || s.itemId === 3111 || s.itemId === 3047);
    expect(bootsSlot?.status).toBe('owned');
    expect(advice.nextBack.recommendedBuys.some((b) => b.itemId === 1001 || b.itemId === 3020)).toBe(false);
  });

  it('A7: Shaco con variante AP usa build AP en En Vivo y Orbe del Olvido en Plan', () => {
    const live: LiveGameState = buildSimulatedLiveGame(
      { ...DEFAULT_CONFIG, championPool: ['Shaco'], primaryRole: 'UTILITY' },
      1300
    );
    live.activePlayer.items = [{ itemId: 3865, name: 'Atlas Mundial', cost: 400 }];
    live.allies = live.allies.map((a) =>
      a.isActivePlayer ? { ...a, championName: 'Shaco', position: 'UTILITY' } : a
    );

    const advice = computeAdaptiveBuild(live, null, { variantId: 'ap', playerRole: 'UTILITY' });
    expect(advice.adaptiveItemOrder.some((s) => s.itemId === 6653)).toBe(true);
    expect(advice.adaptiveItemOrder.some((s) => s.itemId === 3142)).toBe(false);

    const lobby = buildSimulatedGameplanLobby({
      ...DEFAULT_CONFIG,
      championPool: ['Shaco'],
      primaryRole: 'JUNGLE',
    });
    const gp = generateGameplan30s(
      lobby,
      { ...DEFAULT_CONFIG, championPool: ['Shaco'], primaryRole: 'JUNGLE' },
      { manualVariants: { 35: 'ap' } }
    );
    expect(gp).not.toBeNull();
    const healAlert = gp?.criticalAlerts.find((a) => a.title.toLowerCase().includes('cortacuras'));
    expect(healAlert?.detail).toContain('Orbe del Olvido');
  });

  it('A8: con Guardabrazo (2420) contra Zed fedeado NO sugiere Armadura de Tela (1029)', () => {
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 600);
    live.activePlayer.items = [
      { itemId: 1056, name: 'Anillo de Doran', cost: 400 },
      { itemId: 3118, name: 'Maldad', cost: 2700 },
      { itemId: 3020, name: 'Botas del Hechicero', cost: 1100 },
      { itemId: 2420, name: 'Guardabrazo del Buscador', cost: 1600 },
    ];

    const advice = computeAdaptiveBuild(live, null);
    expect(advice.nextBack.recommendedBuys.some((b) => b.itemId === 1029)).toBe(false);
  });
});

describe('S2-F0 — A9, A10, A11, A12: Demo, espera, errores de runas y config corrupto', () => {
  let tmpDir: string;
  let prevDataDir: string | undefined;

  beforeEach(() => {
    prevDataDir = process.env.PRIO_DATA_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s2f0-cfg-'));
    process.env.PRIO_DATA_DIR = tmpDir;
  });

  afterEach(() => {
    if (prevDataDir !== undefined) process.env.PRIO_DATA_DIR = prevDataDir;
    else delete process.env.PRIO_DATA_DIR;
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('A9: buildSimulatedGameplanLobby resuelve championId y championName desde el pool', () => {
    const cfg = { ...DEFAULT_CONFIG, championPool: ['Shaco', 'Ahri'] };
    const lobby = buildSimulatedGameplanLobby(cfg);
    const me = lobby.allies.find((a) => a.isPlayer);
    expect(me?.championId).toBe(35);
    expect(me?.championName).toBe('Shaco');

    const gp = generateGameplan30s(lobby, cfg);
    expect(gp?.playerChampion).toBe('Shaco');
    expect(gp?.playerChampionKey).toBe('Shaco');
  });

  it('A10: sin campeón elegido en el slot del jugador, generateGameplan30s devuelve null', () => {
    const cs: ChampSelectState = {
      phase: 'PLANNING',
      playerRole: 'MIDDLE',
      bans: [],
      sessionKey: 'test-s2f0-a10',
      playerSpells: null,
      playerLock: { championId: 0, locked: false },
      allies: [{ championId: 0, championName: '', role: 'MIDDLE', isPlayer: true }],
      enemies: [{ championId: 238, championName: 'Zed', role: 'MIDDLE' }],
    };
    expect(generateGameplan30s(cs, DEFAULT_CONFIG)).toBeNull();
  });

  it('A11: importRunePageToLcu devuelve INTERNAL en errores generales y NO_SLOT solo por límite', async () => {
    const userPages: RawLcuPerkPage[] = [{ id: 1, name: 'Mi Página', isEditable: true, current: true }];

    const err500 = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_c, method) => {
        if (method === 'GET') return userPages as never;
        throw new Error('LCU 500: Internal server error');
      },
    });
    expect(err500.ok).toBe(false);
    expect(err500.code).toBe('INTERNAL');

    const errTimeout = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_c, method) => {
        if (method === 'GET') return userPages as never;
        throw new Error('LCU timeout');
      },
    });
    expect(errTimeout.ok).toBe(false);
    expect(errTimeout.code).toBe('INTERNAL');

    const errLimit = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_c, method) => {
        if (method === 'GET') return userPages as never;
        throw new Error('LCU 400: Max pages reached');
      },
    });
    expect(errLimit.ok).toBe(false);
    expect(errLimit.code).toBe('NO_SLOT');

    // Con 2 páginas ocupadas y PUT operativo, actualiza la activa sin error
    const putFallback = await importRunePageToLcu('', SAMPLE_RUNE_PAGE, {
      creds: FAKE_CREDS,
      requestFn: async (_c, method) => {
        if (method === 'GET') return userPages as never;
        if (method === 'POST') throw new Error('LCU 400: Max pages reached');
        if (method === 'PUT') return { id: 1, name: SAMPLE_RUNE_PAGE.name } as never;
        throw new Error(`Unexpected ${method}`);
      },
    });
    expect(putFallback.ok).toBe(true);
  });

  it('A12: config.json corrupto se renombra a .corrupt y saveConfig escribe atómicamente', () => {
    const cfgPath = path.join(tmpDir, 'config.json');
    const rawCorrupt = '{"riotApiKey":"RGAPI-save-me"';
    fs.writeFileSync(cfgPath, rawCorrupt, 'utf8');

    const loaded = loadConfig();
    expect(loaded.region).toBe(DEFAULT_CONFIG.region);
    expect(fs.existsSync(`${cfgPath}.corrupt`)).toBe(true);
    expect(fs.readFileSync(`${cfgPath}.corrupt`, 'utf8')).toBe(rawCorrupt);

    saveConfig({ ...loaded, zenMode: false });
    const files = fs.readdirSync(tmpDir);
    expect(files.some((f) => f.endsWith('.tmp'))).toBe(false);
  });
});

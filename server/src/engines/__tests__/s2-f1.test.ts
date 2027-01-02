import http from 'node:http';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocket, WebSocketServer } from 'ws';
import type { ClientPhase } from '../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import {
  normalizeChampSelect,
  normalizeClientPhase,
  sanitizeLcuText,
  type LcuCredentials,
} from '../../connectors/lcu.js';
import { LCU_TOPICS, LcuSocket, type LcuSocketState } from '../../connectors/lcuSocket.js';
import {
  applyChampSelectDelete,
  createBroadcastCoalescer,
  getLiveClientPollIntervalMs,
} from '../../state/sessionState.js';
import { analyzeDraft } from '../draftEngine.js';

interface FakeWsServer {
  port: number;
  authHeaders: string[];
  receivedMessages: string[];
  clients: Set<WebSocket>;
  broadcastWamp: (topic: string, eventType: string, data: unknown) => void;
  sendRawAll: (raw: string) => void;
  close: () => Promise<void>;
}

async function createFakeWsServer(): Promise<FakeWsServer> {
  const server = http.createServer();
  const wss = new WebSocketServer({ server });
  const authHeaders: string[] = [];
  const receivedMessages: string[] = [];
  const clients = new Set<WebSocket>();

  wss.on('connection', (ws, req) => {
    authHeaders.push(String(req.headers.authorization || ''));
    clients.add(ws);
    ws.on('message', (data) => {
      receivedMessages.push(data.toString('utf8'));
    });
    ws.on('close', () => {
      clients.delete(ws);
    });
  });

  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 0;

  return {
    port,
    authHeaders,
    receivedMessages,
    clients,
    broadcastWamp: (topic, eventType, data) => {
      const msg = JSON.stringify([8, topic, { uri: '', eventType, data }]);
      for (const c of clients) {
        if (c.readyState === WebSocket.OPEN) c.send(msg);
      }
    },
    sendRawAll: (raw) => {
      for (const c of clients) {
        if (c.readyState === WebSocket.OPEN) c.send(raw);
      }
    },
    close: async () => {
      for (const c of clients) c.terminate();
      await new Promise<void>((resolve) => wss.close(() => resolve()));
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

function waitFor(condition: () => boolean, timeoutMs = 2000): Promise<void> {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const tick = () => {
      if (condition()) {
        resolve();
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        reject(new Error('waitFor timeout'));
        return;
      }
      setTimeout(tick, 10);
    };
    tick();
  });
}

describe('S2-F1 — LcuSocket (WebSocket local WAMP)', () => {
  const cleanups: (() => Promise<void> | void)[] = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  it('se suscribe a los 3 temas específicos ANTES de hacer los GET iniciales (nunca OnJsonApiEvent completo)', async () => {
    const fake = await createFakeWsServer();
    cleanups.push(() => fake.close());

    const order: string[] = [];
    const origSend = WebSocket.prototype.send;
    WebSocket.prototype.send = function patchedSend(this: WebSocket, data: unknown, ...rest: unknown[]) {
      if (typeof data === 'string' && data.startsWith('[5,')) {
        order.push(`SUB:${data}`);
      }
      return (origSend as (...args: unknown[]) => void).call(this, data, ...rest);
    } as typeof WebSocket.prototype.send;
    cleanups.push(() => {
      WebSocket.prototype.send = origSend;
    });

    const creds: LcuCredentials = { port: fake.port, password: 'pw1', protocol: 'http' };

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => creds,
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      lockfileCheckMs: 50,
      requestFn: async (_c, _method, endpoint) => {
        order.push(`GET:${endpoint}`);
        if (endpoint === '/lol-gameflow/v1/gameflow-phase') return 'Lobby' as never;
        if (endpoint === '/lol-summoner/v1/current-summoner') return { puuid: 'p1', gameName: 'Test', tagLine: 'LAS' } as never;
        return null as never;
      },
    });
    cleanups.push(() => socket.stop());

    socket.start();
    await waitFor(() => socket.isLive());
    await waitFor(() => fake.receivedMessages.length >= 3);

    const parsedSubs = fake.receivedMessages.map((m) => JSON.parse(m) as [number, string]);
    expect(parsedSubs).toEqual([
      [5, LCU_TOPICS.GAMEFLOW_PHASE],
      [5, LCU_TOPICS.CHAMP_SELECT],
      [5, LCU_TOPICS.CURRENT_SUMMONER],
    ]);
    expect(fake.receivedMessages.some((m) => m.includes('"OnJsonApiEvent"'))).toBe(false);
    // Las 3 suscripciones salen ANTES del primer GET
    expect(order.slice(0, 3).every((entry) => entry.startsWith('SUB:'))).toBe(true);
    expect(order.findIndex((entry) => entry.startsWith('GET:'))).toBe(3);
  });

  it('si llega un evento durante el GET inicial, gana el evento sobre la respuesta GET', async () => {
    const fake = await createFakeWsServer();
    cleanups.push(() => fake.close());

    let releasePhaseGet!: () => void;
    const phaseGetGate = new Promise<void>((resolve) => {
      releasePhaseGet = resolve;
    });

    const phases: ClientPhase[] = [];
    const creds: LcuCredentials = { port: fake.port, password: 'pw2', protocol: 'http' };

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => creds,
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      lockfileCheckMs: 50,
      requestFn: async (_c, _method, endpoint) => {
        if (endpoint === '/lol-gameflow/v1/gameflow-phase') {
          await phaseGetGate;
          return 'Lobby' as never;
        }
        return { puuid: 'p1' } as never;
      },
    });
    cleanups.push(() => socket.stop());

    socket.on('phase', (p: ClientPhase) => phases.push(p));
    socket.start();

    await waitFor(() => fake.receivedMessages.length === 3);
    fake.broadcastWamp(LCU_TOPICS.GAMEFLOW_PHASE, 'Update', 'ChampSelect');
    await waitFor(() => phases.includes('ChampSelect'));

    releasePhaseGet();
    await waitFor(() => socket.isLive());

    expect(phases).toEqual(['ChampSelect']);
  });

  it('reconecta automáticamente cuando cambian puerto o contraseña del lockfile', async () => {
    const fake1 = await createFakeWsServer();
    const fake2 = await createFakeWsServer();
    cleanups.push(() => fake1.close());
    cleanups.push(() => fake2.close());

    let currentCreds: LcuCredentials = { port: fake1.port, password: 'old-password', protocol: 'http' };

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => currentCreds,
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      lockfileCheckMs: 40,
      requestFn: async () => 'Lobby' as never,
    });
    cleanups.push(() => socket.stop());

    socket.start();
    await waitFor(() => socket.isLive());
    expect(fake1.authHeaders[0]).toBe(`Basic ${Buffer.from('riot:old-password').toString('base64')}`);

    currentCreds = { port: fake2.port, password: 'new-password', protocol: 'http' };
    await waitFor(() => fake2.authHeaders.length > 0 && socket.isLive());
    expect(fake2.authHeaders[0]).toBe(`Basic ${Buffer.from('riot:new-password').toString('base64')}`);
  });

  it('ignora mensajes vacíos, JSON roto o frames malformados sin perder conexión', async () => {
    const fake = await createFakeWsServer();
    cleanups.push(() => fake.close());

    const phases: ClientPhase[] = [];
    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => ({ port: fake.port, password: 'pw3', protocol: 'http' }),
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      requestFn: async () => 'Lobby' as never,
    });
    cleanups.push(() => socket.stop());

    socket.on('phase', (p: ClientPhase) => phases.push(p));
    socket.start();
    await waitFor(() => socket.isLive());

    fake.sendRawAll('');
    fake.sendRawAll('{not valid json');
    fake.sendRawAll('{"not":"an array"}');
    fake.sendRawAll('[8]');
    fake.sendRawAll('[9,"other",{}]');
    fake.broadcastWamp(LCU_TOPICS.GAMEFLOW_PHASE, 'Update', 'ReadyCheck');

    await waitFor(() => phases.includes('ReadyCheck'));
    expect(socket.isLive()).toBe(true);
  });

  it('cae a respaldo (isLive=false) si se cierra el servidor WS y vuelve a EN_VIVO al reconectar', async () => {
    let fake = await createFakeWsServer();
    let creds: LcuCredentials = { port: fake.port, password: 'pw4', protocol: 'http' };
    const states: LcuSocketState[] = [];

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => creds,
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      lockfileCheckMs: 40,
      backoffScheduleMs: [50, 100],
      requestFn: async () => 'Lobby' as never,
    });
    cleanups.push(() => socket.stop());

    socket.on('state', (s: LcuSocketState) => states.push(s));
    socket.start();
    await waitFor(() => socket.isLive());

    await fake.close();
    await waitFor(() => !socket.isLive());

    fake = await createFakeWsServer();
    cleanups.push(() => fake.close());
    creds = { port: fake.port, password: 'pw4', protocol: 'http' };
    await waitFor(() => socket.isLive());
    expect(states).toContain('CONECTANDO');
    expect(socket.isLive()).toBe(true);
  });

  it('entrega evento de ChampSelect con coalescing de 50ms en menos de 250ms', async () => {
    const fake = await createFakeWsServer();
    cleanups.push(() => fake.close());

    let deliveredAt = 0;
    const coalescer = createBroadcastCoalescer(() => {
      deliveredAt = performance.now();
    }, 50);
    cleanups.push(() => coalescer.cancel());

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => ({ port: fake.port, password: 'pw5', protocol: 'http' }),
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      requestFn: async () => 'ChampSelect' as never,
    });
    cleanups.push(() => socket.stop());

    socket.on('champSelect', () => coalescer.schedule());
    socket.start();
    await waitFor(() => socket.isLive());

    const sentAt = performance.now();
    fake.broadcastWamp(LCU_TOPICS.CHAMP_SELECT, 'Update', {
      localPlayerCellId: 1,
      myTeam: [{ cellId: 1, championId: 103, championPickIntent: 0 }],
      theirTeam: [],
    });

    await waitFor(() => deliveredAt > 0);
    expect(deliveredAt - sentAt).toBeLessThan(250);
  });

  it('nunca filtra la contraseña del lockfile en logs ni errores sanitizados', async () => {
    const secret = 'ULTRA_SECRET_PASS_42';
    const logs: string[] = [];

    const socket = new LcuSocket({
      getInstallPath: () => 'unused',
      readLockfileFn: () => ({ port: 1, password: secret, protocol: 'http' }),
      wsUrlBuilder: (c) => `ws://127.0.0.1:${c.port}/`,
      backoffScheduleMs: [5000],
      logger: { warn: (msg) => logs.push(msg) },
      requestFn: async () => {
        throw new Error(`Boom auth=${secret} Basic ${Buffer.from(`riot:${secret}`).toString('base64')}`);
      },
    });
    cleanups.push(() => socket.stop());

    socket.start();
    await waitFor(() => logs.length > 0 || socket.getState() === 'CONECTANDO');

    expect(logs.join(' ')).not.toContain(secret);
    expect(JSON.stringify(socket.getCurrentCreds())).not.toContain(secret);
    expect(
      sanitizeLcuText(`fail ${secret} Basic dXNlcjpwYXNz`, secret)
    ).not.toContain(secret);
  });
});

describe('S2-F1 — Normalización ChampSelect, fases, Delete, :2999 y campeón fijado', () => {
  it('playerLock es false en championPickIntent o acción incompleta y true solo al confirmar pick', () => {
    const hovered = normalizeChampSelect(
      {
        gameId: 0,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, championPickIntent: 103, spell1Id: 14, spell2Id: 4 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 103, type: 'pick', completed: false }]],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 25000 },
      },
      'MIDDLE',
      { fallbackSessionKey: 'uuid-1', nowMs: 1_000_000 }
    );
    expect(hovered.playerLock).toEqual({ championId: 103, locked: false });
    expect(hovered.sessionKey).toBe('uuid-1');
    expect(hovered.playerSpells).toEqual({ d: 14, f: 4 });
    expect(hovered.timerEndsAt).toBe(1_025_000);

    const locked = normalizeChampSelect(
      {
        gameId: 987654,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 17, championPickIntent: 0, spell1Id: 12, spell2Id: 4 }],
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 17, type: 'pick', completed: true }]],
      },
      'TOP'
    );
    expect(locked.playerLock).toEqual({ championId: 17, locked: true });
    expect(locked.sessionKey).toBe('987654');
  });

  it('Delete limpia champSelect de Draft pero conserva planChampSelect (A3)', () => {
    const sample = normalizeChampSelect(
      {
        gameId: 55,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 103, championPickIntent: 0 }],
        theirTeam: [],
      },
      'MIDDLE'
    );
    const afterDelete = applyChampSelectDelete({
      champSelect: sample,
      planChampSelect: sample,
      manualDraftVariants: { 103: 'default' },
      lastPhase: 'ChampSelect',
      fallbackSessionKey: '55',
    });
    expect(afterDelete.champSelect).toBeNull();
    expect(afterDelete.planChampSelect).toEqual(sample);
    expect(afterDelete.manualDraftVariants).toEqual({ 103: 'default' });
  });

  it('normalizeClientPhase y cadencia :2999 manejan fases nuevas y desconocidas', () => {
    expect(normalizeClientPhase('Reconnect')).toBe('Reconnect');
    expect(normalizeClientPhase('PreEndOfGame')).toBe('PreEndOfGame');
    expect(normalizeClientPhase('TerminatedInError')).toBe('TerminatedInError');
    expect(normalizeClientPhase('WeirdFuturePhase')).toBe('None');

    expect(getLiveClientPollIntervalMs(true, 'GameStart')).toBe(1000);
    expect(getLiveClientPollIntervalMs(true, 'InProgress')).toBe(1000);
    expect(getLiveClientPollIntervalMs(true, 'Reconnect')).toBe(1000);
    expect(getLiveClientPollIntervalMs(false, 'Disconnected')).toBe(5000);
    expect(getLiveClientPollIntervalMs(true, 'Lobby')).toBeNull();
    expect(getLiveClientPollIntervalMs(true, 'ChampSelect')).toBeNull();
    expect(getLiveClientPollIntervalMs(true, 'EndOfGame')).toBeNull();
  });

  it('analyzeDraft devuelve lockedPick aunque el campeón fijado no esté en el Top 3', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 42,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 17, championPickIntent: 0 }], // Teemo
        theirTeam: [],
        actions: [[{ actorCellId: 1, championId: 17, type: 'pick', completed: true }]],
      },
      'TOP'
    );
    const result = analyzeDraft(cs, {
      ...DEFAULT_CONFIG,
      primaryRole: 'MIDDLE',
      championPool: ['Ahri', 'Orianna', 'Syndra'],
    });
    expect(result.recommendations.some((r) => r.champId === 17)).toBe(false);
    expect(result.lockedPick).not.toBeNull();
    expect(result.lockedPick?.champName).toBe('Teemo');
    expect(result.lockedPick?.runePage.name).toBe('Prio - Teemo');
  });
});

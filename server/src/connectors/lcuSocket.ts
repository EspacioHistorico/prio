import { EventEmitter } from 'node:events';
import WebSocket from 'ws';
import type { ClientPhase } from '../../../shared/types.js';
import {
  lcuRequest,
  localHttpsAgent,
  normalizeClientPhase,
  readLockfile,
  sanitizeLcuText,
  type LcuCredentials,
  type RawChampSelectSession,
  type RawSummoner,
} from './lcu.js';

export const LCU_TOPICS = {
  GAMEFLOW_PHASE: 'OnJsonApiEvent_lol-gameflow_v1_gameflow-phase',
  CHAMP_SELECT: 'OnJsonApiEvent_lol-champ-select_v1_session',
  CURRENT_SUMMONER: 'OnJsonApiEvent_lol-summoner_v1_current-summoner',
} as const;

export type LcuSocketState = 'SIN_LOCKFILE' | 'CONECTANDO' | 'SINCRONIZANDO' | 'EN_VIVO';

export interface ChampSelectEventPayload {
  eventType: string;
  data: RawChampSelectSession | null;
}

export interface LcuSocketOptions {
  getInstallPath: () => string;
  readLockfileFn?: (installPath: string) => LcuCredentials | null;
  requestFn?: <T = unknown>(creds: LcuCredentials, method: string, endpoint: string) => Promise<T>;
  wsUrlBuilder?: (creds: LcuCredentials) => string;
  lockfileCheckMs?: number;
  backoffScheduleMs?: number[];
  logger?: { warn: (msg: string) => void };
}

type SyncResource = 'phase' | 'champSelect' | 'summoner';

export class LcuSocket extends EventEmitter {
  private readonly getInstallPath: () => string;
  private readonly readLockfileFn: (installPath: string) => LcuCredentials | null;
  private readonly requestFn: <T = unknown>(
    creds: LcuCredentials,
    method: string,
    endpoint: string
  ) => Promise<T>;
  private readonly wsUrlBuilder: (creds: LcuCredentials) => string;
  private readonly lockfileCheckMs: number;
  private readonly backoffScheduleMs: number[];
  private readonly logger: { warn: (msg: string) => void };

  private state: LcuSocketState = 'SIN_LOCKFILE';
  private ws: WebSocket | null = null;
  private activeCreds: LcuCredentials | null = null;
  private checkTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffIndex = 0;
  private connectionGen = 0;
  private eventSeenDuringSync = new Set<SyncResource>();
  private stopped = true;

  constructor(options: LcuSocketOptions) {
    super();
    this.getInstallPath = options.getInstallPath;
    this.readLockfileFn = options.readLockfileFn ?? readLockfile;
    this.requestFn = options.requestFn ?? lcuRequest;
    this.wsUrlBuilder = options.wsUrlBuilder ?? ((c) => `wss://127.0.0.1:${c.port}/`);
    this.lockfileCheckMs = options.lockfileCheckMs ?? 2000;
    this.backoffScheduleMs = options.backoffScheduleMs ?? [1000, 2000, 5000, 10000];
    this.logger = options.logger ?? { warn: (msg) => console.warn(msg) };
  }

  public start(): void {
    if (!this.stopped) return;
    this.stopped = false;
    this.checkLockfile();
    this.checkTimer = setInterval(() => this.checkLockfile(), this.lockfileCheckMs);
  }

  public stop(): void {
    this.stopped = true;
    this.connectionGen += 1;
    if (this.checkTimer) {
      clearInterval(this.checkTimer);
      this.checkTimer = null;
    }
    this.clearReconnectTimer();
    this.closeSocketOnly();
    this.activeCreds = null;
    this.setState('SIN_LOCKFILE');
  }

  public isLive(): boolean {
    return this.state === 'EN_VIVO';
  }

  public getState(): LcuSocketState {
    return this.state;
  }

  public getCurrentCreds(): { port: number; protocol: string } | null {
    if (!this.activeCreds) return null;
    return { port: this.activeCreds.port, protocol: this.activeCreds.protocol };
  }

  public forceCheck(): void {
    if (!this.stopped) this.checkLockfile();
  }

  private setState(next: LcuSocketState): void {
    if (this.state === next) return;
    this.state = next;
    this.emit('state', next);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private closeSocketOnly(): void {
    if (!this.ws) return;
    const old = this.ws;
    this.ws = null;
    old.removeAllListeners();
    old.on('error', () => {
      // Silenciar errores de cierre en sockets descartados
    });
    try {
      if (old.readyState === WebSocket.CONNECTING) {
        old.terminate();
      } else {
        old.close();
      }
    } catch {
      try {
        old.terminate();
      } catch {
        // Ignorar al cerrar socket antiguo
      }
    }
  }

  private sameCreds(a: LcuCredentials | null, b: LcuCredentials | null): boolean {
    if (!a || !b) return false;
    return a.port === b.port && a.password === b.password && a.protocol === b.protocol;
  }

  private checkLockfile(): void {
    if (this.stopped) return;
    const creds = this.readLockfileFn(this.getInstallPath());

    if (!creds) {
      if (this.activeCreds || this.ws || this.state !== 'SIN_LOCKFILE') {
        this.connectionGen += 1;
        this.clearReconnectTimer();
        this.closeSocketOnly();
        this.activeCreds = null;
        this.backoffIndex = 0;
        this.setState('SIN_LOCKFILE');
        this.emit('disconnected');
      }
      return;
    }

    const credsChanged = this.activeCreds !== null && !this.sameCreds(this.activeCreds, creds);
    if (credsChanged) {
      this.connectionGen += 1;
      this.clearReconnectTimer();
      this.closeSocketOnly();
      this.backoffIndex = 0;
      this.connect(creds);
      return;
    }

    if (!this.ws && !this.reconnectTimer) {
      this.connect(creds);
    }
  }

  private connect(creds: LcuCredentials): void {
    if (this.stopped) return;
    this.activeCreds = creds;
    this.clearReconnectTimer();
    this.closeSocketOnly();
    const myGen = ++this.connectionGen;
    this.eventSeenDuringSync.clear();
    this.setState('CONECTANDO');

    const url = this.wsUrlBuilder(creds);
    const auth = Buffer.from(`riot:${creds.password}`).toString('base64');
    const isTls = url.toLowerCase().startsWith('wss://');

    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'wamp', {
        headers: { Authorization: `Basic ${auth}` },
        ...(isTls ? { agent: localHttpsAgent } : {}),
        handshakeTimeout: 3000,
      });
    } catch (err) {
      const msg = sanitizeLcuText(
        err instanceof Error ? err.message : 'Error creando WebSocket LCU',
        creds.password
      );
      this.logger.warn(`[lcuSocket] ${msg}`);
      this.scheduleReconnect(creds, myGen);
      return;
    }

    this.ws = ws;

    ws.on('open', () => {
      if (this.stopped || myGen !== this.connectionGen || this.ws !== ws) return;
      this.backoffIndex = 0;
      this.eventSeenDuringSync.clear();
      this.setState('SINCRONIZANDO');

      // 1) Suscribirse PRIMERO a los 3 temas específicos (nunca OnJsonApiEvent completo)
      //    y confirmar que los frames salieron antes de disparar los GET iniciales.
      const subPromises = Object.values(LCU_TOPICS).map(
        (topic) =>
          new Promise<void>((resolve, reject) => {
            try {
              ws.send(JSON.stringify([5, topic]), (err) => {
                if (err) reject(err);
                else resolve();
              });
            } catch (err) {
              reject(err);
            }
          })
      );

      // 2) DESPUÉS hacer los GET iniciales (si llega un evento en vuelo, gana el evento)
      void Promise.all(subPromises)
        .then(() => {
          if (this.stopped || myGen !== this.connectionGen || this.ws !== ws) return;
          return this.syncInitialState(creds, myGen, ws);
        })
        .catch(() => {
          // Si falla el envío, el evento close activará el respaldo REST y reconexión
        });
    });

    ws.on('message', (raw) => {
      if (this.stopped || myGen !== this.connectionGen) return;
      this.handleMessage(raw);
    });

    ws.on('error', (err) => {
      if (this.stopped || myGen !== this.connectionGen) return;
      const safeMsg = sanitizeLcuText(
        err instanceof Error ? err.message : 'Error en WebSocket LCU',
        creds.password
      );
      this.logger.warn(`[lcuSocket] ${safeMsg}`);
    });

    ws.on('close', () => {
      if (this.stopped || myGen !== this.connectionGen) return;
      this.ws = null;
      this.scheduleReconnect(creds, myGen);
    });
  }

  private async syncInitialState(
    creds: LcuCredentials,
    myGen: number,
    ws: WebSocket
  ): Promise<void> {
    let resolvedPhase: ClientPhase = 'None';

    try {
      const rawPhase = await this.requestFn<string>(
        creds,
        'GET',
        '/lol-gameflow/v1/gameflow-phase'
      );
      resolvedPhase = normalizeClientPhase(rawPhase);
      if (
        !this.stopped &&
        myGen === this.connectionGen &&
        !this.eventSeenDuringSync.has('phase')
      ) {
        this.emit('phase', resolvedPhase);
      }
    } catch (err) {
      this.logger.warn(
        `[lcuSocket] GET inicial gameflow-phase omitido: ${sanitizeLcuText(
          err instanceof Error ? err.message : String(err),
          creds.password
        )}`
      );
    }

    if (this.stopped || myGen !== this.connectionGen) return;

    try {
      const summoner = await this.requestFn<RawSummoner>(
        creds,
        'GET',
        '/lol-summoner/v1/current-summoner'
      );
      if (
        !this.stopped &&
        myGen === this.connectionGen &&
        !this.eventSeenDuringSync.has('summoner') &&
        summoner
      ) {
        this.emit('summoner', summoner);
      }
    } catch (err) {
      this.logger.warn(
        `[lcuSocket] GET inicial current-summoner omitido: ${sanitizeLcuText(
          err instanceof Error ? err.message : String(err),
          creds.password
        )}`
      );
    }

    if (this.stopped || myGen !== this.connectionGen) return;

    if (resolvedPhase === 'ChampSelect' && !this.eventSeenDuringSync.has('champSelect')) {
      try {
        const session = await this.requestFn<RawChampSelectSession>(
          creds,
          'GET',
          '/lol-champ-select/v1/session'
        );
        if (
          !this.stopped &&
          myGen === this.connectionGen &&
          !this.eventSeenDuringSync.has('champSelect') &&
          session
        ) {
          this.emit('champSelect', {
            eventType: 'Update',
            data: session,
          } satisfies ChampSelectEventPayload);
        }
      } catch {
        // Sesión transitoria
      }
    }

    if (
      !this.stopped &&
      myGen === this.connectionGen &&
      this.ws === ws &&
      ws.readyState === WebSocket.OPEN
    ) {
      this.setState('EN_VIVO');
    }
  }

  private handleMessage(raw: WebSocket.RawData): void {
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');
    if (!text || !text.trim()) return;

    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return; // Ignorar JSON roto sin desconectar
    }

    if (!Array.isArray(parsed) || parsed.length < 3) return;
    const [opcode, topic, payload] = parsed;
    if (opcode !== 8 || typeof topic !== 'string') return;
    if (!payload || typeof payload !== 'object') return;

    const event = payload as { uri?: string; eventType?: string; data?: unknown };

    if (topic === LCU_TOPICS.GAMEFLOW_PHASE) {
      this.eventSeenDuringSync.add('phase');
      this.emit('phase', normalizeClientPhase(event.data));
      return;
    }

    if (topic === LCU_TOPICS.CHAMP_SELECT) {
      this.eventSeenDuringSync.add('champSelect');
      const eventType = String(event.eventType || 'Update');
      this.emit('champSelect', {
        eventType,
        data: eventType === 'Delete' ? null : ((event.data as RawChampSelectSession) ?? null),
      } satisfies ChampSelectEventPayload);
      return;
    }

    if (topic === LCU_TOPICS.CURRENT_SUMMONER) {
      this.eventSeenDuringSync.add('summoner');
      if (event.data && typeof event.data === 'object') {
        this.emit('summoner', event.data as RawSummoner);
      }
    }
  }

  private scheduleReconnect(creds: LcuCredentials, myGen: number): void {
    if (this.stopped || myGen !== this.connectionGen) return;
    const currentLock = this.readLockfileFn(this.getInstallPath());
    if (!currentLock) {
      this.activeCreds = null;
      this.backoffIndex = 0;
      this.setState('SIN_LOCKFILE');
      this.emit('disconnected');
      return;
    }

    this.setState('CONECTANDO');
    const delay =
      this.backoffScheduleMs[Math.min(this.backoffIndex, this.backoffScheduleMs.length - 1)] ??
      10000;
    this.backoffIndex += 1;

    this.clearReconnectTimer();
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      if (this.stopped) return;
      const latest = this.readLockfileFn(this.getInstallPath());
      if (!latest) {
        this.activeCreds = null;
        this.backoffIndex = 0;
        this.setState('SIN_LOCKFILE');
        this.emit('disconnected');
        return;
      }
      this.connect(latest);
    }, delay);
  }
}

import { utilityProcess, type UtilityProcess } from 'electron';

export const PRIO_PORT = 4747;
export const PRIO_VERSION = '0.2.5';
export const PRIO_URL = `http://127.0.0.1:${PRIO_PORT}`;

export type ServerStartResult =
  | { mode: 'spawned' }
  | { mode: 'reused' }
  | { mode: 'port_conflict' };

interface HealthResponse {
  ok?: boolean;
  service?: string;
  version?: string;
}

async function probeHealth(timeoutMs = 1500): Promise<'prio_match' | 'other_service' | 'free'> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${PRIO_URL}/api/health`, { signal: controller.signal });
    const text = await res.text();
    try {
      const json = JSON.parse(text) as HealthResponse;
      if (json && json.ok === true && json.service === 'prio' && json.version === PRIO_VERSION) {
        return 'prio_match';
      }
      return 'other_service';
    } catch {
      return 'other_service';
    }
  } catch (err) {
    // Si aborta por timeout o falla conexión, el puerto está libre (o no responde HTTP)
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    if (msg.includes('abort')) return 'other_service';
    return 'free';
  } finally {
    clearTimeout(timer);
  }
}

export class ServerHost {
  private child: UtilityProcess | null = null;
  private mode: 'spawned' | 'reused' | 'stopped' = 'stopped';
  private stopping = false;
  private crashTimestamps: number[] = [];

  constructor(
    private readonly opts: {
      bundlePath: string;
      dataDir: string;
      clientDir: string;
      onFatalError: (message: string) => void;
    }
  ) {}

  public async start(): Promise<ServerStartResult> {
    this.stopping = false;
    const health = await probeHealth();
    if (health === 'prio_match') {
      this.mode = 'reused';
      return { mode: 'reused' };
    }
    if (health === 'other_service') {
      return { mode: 'port_conflict' };
    }

    await this.spawnAndWait();
    this.mode = 'spawned';
    return { mode: 'spawned' };
  }

  private async spawnAndWait(): Promise<void> {
    const child = utilityProcess.fork(this.opts.bundlePath, [], {
      env: {
        ...process.env,
        PORT: String(PRIO_PORT),
        PRIO_DATA_DIR: this.opts.dataDir,
        PRIO_CLIENT_DIR: this.opts.clientDir,
      },
      serviceName: 'Prio Server',
    });
    this.child = child;

    await new Promise<void>((resolve, reject) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        reject(new Error('El servidor interno de Prio tardó demasiado en iniciar.'));
      }, 10_000);

      child.on('message', (msg: unknown) => {
        const data = msg as { type?: string; message?: string } | undefined;
        if (!settled && data?.type === 'ready') {
          settled = true;
          clearTimeout(timer);
          resolve();
        } else if (!settled && data?.type === 'error') {
          settled = true;
          clearTimeout(timer);
          reject(new Error(data.message || 'Error iniciando el servidor interno.'));
        }
      });

      child.on('exit', (code) => {
        if (this.child === child) this.child = null;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`El servidor interno salió con código ${code}.`));
          return;
        }
        if (this.stopping) return;

        // Máximo 3 reinicios en 1 minuto
        const now = Date.now();
        this.crashTimestamps = this.crashTimestamps.filter((ts) => now - ts < 60_000);
        this.crashTimestamps.push(now);
        if (this.crashTimestamps.length > 3) {
          this.opts.onFatalError(
            'El servidor interno de Prio se cerró inesperadamente varias veces. Reinicia la aplicación.'
          );
          return;
        }
        void this.spawnAndWait().catch((err) => {
          this.opts.onFatalError(
            err instanceof Error ? err.message : 'No se pudo reiniciar el servidor interno.'
          );
        });
      });
    });
  }

  public async stop(): Promise<void> {
    this.stopping = true;
    if (this.mode !== 'spawned' || !this.child) {
      this.mode = 'stopped';
      return;
    }

    const child = this.child;
    this.child = null;
    this.mode = 'stopped';

    await new Promise<void>((resolve) => {
      const killTimer = setTimeout(() => {
        try {
          child.kill();
        } catch {
          // Ya cerrado
        }
        resolve();
      }, 2000);

      child.once('exit', () => {
        clearTimeout(killTimer);
        resolve();
      });

      try {
        child.postMessage({ type: 'shutdown' });
      } catch {
        clearTimeout(killTimer);
        try {
          child.kill();
        } catch {
          // Ignorar
        }
        resolve();
      }
    });
  }
}

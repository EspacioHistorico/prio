import { createPrioServer } from '../../server/src/index.js';

const port = Number(process.env.PORT || 4747);
const clientDir = process.env.PRIO_CLIENT_DIR || undefined;

const prio = createPrioServer({
  port,
  host: '127.0.0.1',
  clientDir,
  startBackground: true,
});

let shuttingDown = false;
async function shutdown(code = 0): Promise<void> {
  if (shuttingDown) return;
  shuttingDown = true;
  try {
    await prio.stop();
  } finally {
    process.exit(code);
  }
}

const parentPort = (process as unknown as {
  parentPort?: {
    on: (ev: string, cb: (msg: { data?: unknown }) => void) => void;
    postMessage: (msg: unknown) => void;
  };
}).parentPort;

parentPort?.on('message', (event) => {
  const data = event?.data as { type?: string } | undefined;
  if (data?.type === 'shutdown') {
    void shutdown(0);
  }
});

process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));

void prio
  .start()
  .then(({ port: actualPort }) => {
    parentPort?.postMessage({ type: 'ready', port: actualPort });
  })
  .catch((err) => {
    parentPort?.postMessage({
      type: 'error',
      message: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  });

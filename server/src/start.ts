import { createPrioServer } from './index.js';

const prio = createPrioServer();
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

process.on('SIGINT', () => void shutdown(0));
process.on('SIGTERM', () => void shutdown(0));

void prio.start().catch((err) => {
  console.error('[Prio] Error iniciando servidor:', err);
  process.exit(1);
});

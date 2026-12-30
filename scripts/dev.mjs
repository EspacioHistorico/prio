import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

function run(prefix: string, script: string, label: string) {
  const child = spawn(npmCmd, ['--prefix', path.join(rootDir, prefix), 'run', script], {
    stdio: 'inherit',
    shell: process.platform === 'win32',
  });
  child.on('exit', (code) => {
    if (code && code !== 0) {
      console.error(`[${label}] terminó con código ${code}`);
    }
  });
  return child;
}

const server = run('server', 'dev', 'SERVER');
const client = run('client', 'dev', 'CLIENT');

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

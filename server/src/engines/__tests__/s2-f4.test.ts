import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { createPrioServer, PRIO_VERSION } from '../../index.js';
import { ensureOnScreen } from '../../../../desktop/src/windowState.js';
// @ts-expect-error ESM helper script without .d.ts
import { scanDirectoryForLeaks } from '../../../../desktop/scripts/verify-pack.mjs';

describe('S2-F4 — Servidor importable, seguridad de paquete y ventana', () => {
  it('createPrioServer expone /api/health con service=prio y version y cierra limpiamente', async () => {
    const prio = createPrioServer({ port: 0, host: '127.0.0.1', startBackground: false });
    const { port } = await prio.start();
    try {
      expect(port).toBeGreaterThan(0);
      const res = await fetch(`http://127.0.0.1:${port}/api/health`);
      expect(res.ok).toBe(true);
      const body = (await res.json()) as { ok: boolean; service: string; version: string };
      expect(body.ok).toBe(true);
      expect(body.service).toBe('prio');
      expect(body.version).toBe(PRIO_VERSION);
    } finally {
      await prio.stop();
    }
  });

  it('verify-pack detecta config.json y cadenas RGAPI- pero aprueba un paquete limpio', () => {
    const tmpClean = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-pack-clean-'));
    const tmpDirty = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-pack-dirty-'));
    try {
      fs.writeFileSync(path.join(tmpClean, 'main.cjs'), 'console.log("ok");', 'utf8');
      expect(scanDirectoryForLeaks(tmpClean).ok).toBe(true);

      fs.writeFileSync(path.join(tmpDirty, 'config.json'), '{}', 'utf8');
      fs.writeFileSync(path.join(tmpDirty, 'leak.js'), 'const k="RGAPI-1234";', 'utf8');
      const dirty = scanDirectoryForLeaks(tmpDirty);
      expect(dirty.ok).toBe(false);
      expect(dirty.leaks.length).toBeGreaterThanOrEqual(2);
    } finally {
      fs.rmSync(tmpClean, { recursive: true, force: true });
      fs.rmSync(tmpDirty, { recursive: true, force: true });
    }
  });

  it('ensureOnScreen recoloca ventanas fuera de pantalla', () => {
    const displays = [{ x: 0, y: 0, width: 1920, height: 1080 }];
    expect(ensureOnScreen({ x: 100, y: 100, width: 1100, height: 760 }, displays)).toEqual({
      x: 100,
      y: 100,
      width: 1100,
      height: 760,
    });
    expect(ensureOnScreen({ x: 5000, y: 5000, width: 1100, height: 760 }, displays)).toEqual({
      width: 1100,
      height: 760,
    });
  });
});

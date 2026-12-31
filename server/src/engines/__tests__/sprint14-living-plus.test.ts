import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { createPrioServer } from '../../index.js';
import { sanitizeConfigUpdate } from '../../security.js';

describe('Sprint 14 — Living Themes, Auto-Pause & Prio+ Licensing', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      fs.rmSync(tempDirs.pop()!, { recursive: true, force: true });
    }
  });

  it('sanitizeConfigUpdate valida los 5 temas, toggles de animación y bloquea manipulación de license', () => {
    for (const theme of ['hextech', 'noxus', 'piltover', 'void', 'ionia'] as const) {
      const next = sanitizeConfigUpdate(
        { theme, animatedBackground: false, seasonalEffects: false },
        DEFAULT_CONFIG
      );
      expect(next.theme).toBe(theme);
      expect(next.animatedBackground).toBe(false);
      expect(next.seasonalEffects).toBe(false);
    }

    const tampered = sanitizeConfigUpdate(
      {
        theme: 'invalido',
        license: { tier: 'founder', active: true, source: 'founder_local' },
      },
      DEFAULT_CONFIG
    );
    expect(tampered.theme).toBe('hextech');
    expect(tampered.license?.active).toBe(false);
    expect(tampered.license?.tier).toBe('free');
  });

  it('POST /api/license/activate y /deactivate funcionan con validación segura', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s14-lic-'));
    tempDirs.push(tmp);
    const prev = process.env.PRIO_DATA_DIR;
    process.env.PRIO_DATA_DIR = tmp;
    const srv = createPrioServer({ port: 0, host: '127.0.0.1', enableBackgroundPolling: false });
    try {
      const { port } = await srv.start();

      // Rechaza clave vacía o corta
      const bad = await fetch(`http://127.0.0.1:${port}/api/license/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: '123' }),
      });
      expect(bad.status).toBe(400);

      // Activa clave Fundador demo offline (VITEST no llama a red)
      const ok = await fetch(`http://127.0.0.1:${port}/api/license/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: 'PRIO-FOUNDER-DEMO' }),
      });
      expect(ok.status).toBe(200);
      const okJson = (await ok.json()) as { ok: boolean; license: { tier: string; active: boolean } };
      expect(okJson.ok).toBe(true);
      expect(okJson.license.active).toBe(true);
      expect(okJson.license.tier).toBe('founder');

      // Desactiva correctamente
      const off = await fetch(`http://127.0.0.1:${port}/api/license/deactivate`, {
        method: 'POST',
      });
      expect(off.status).toBe(200);
      const offJson = (await off.json()) as { license: { tier: string; active: boolean } };
      expect(offJson.license.active).toBe(false);
      expect(offJson.license.tier).toBe('free');
    } finally {
      await srv.stop();
      if (prev === undefined) delete process.env.PRIO_DATA_DIR;
      else process.env.PRIO_DATA_DIR = prev;
    }
  });
});

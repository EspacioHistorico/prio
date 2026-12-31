import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { enableLolBorderlessMode } from '../../connectors/gameCfg.js';
import {
  DDRAGON_SCHEMA_VERSION,
  setDDragonCacheForTest,
  type DDragonCache,
} from '../../ddragon.js';
import { createPrioServer } from '../../index.js';
import { buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { getChampionCatalog } from '../championMeta.js';
import {
  buildSpellChatSummary,
  computeEnemySpellTimers,
  computeEpicObjectiveTimers,
  computeSpellExpirySec,
} from '../epicTimersEngine.js';
import { buildAramGuide, buildArenaGuide } from '../gameModesEngine.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const FULL_FIXTURE_PATH = path.join(__dirname, 'fixtures', 'ddragon-16-24-1.json');

const FORBIDDEN_RE = /\b(debes|tienes que|obligatorio|ve a|haz|ataca|flash|destello|cooldown|definitiva|niebla)\b/i;

beforeAll(() => {
  const full = JSON.parse(fs.readFileSync(FULL_FIXTURE_PATH, 'utf8')) as DDragonCache;
  setDDragonCacheForTest({ ...full, schemaVersion: DDRAGON_SCHEMA_VERSION });
});

beforeEach(() => {
  const full = JSON.parse(fs.readFileSync(FULL_FIXTURE_PATH, 'utf8')) as DDragonCache;
  setDDragonCacheForTest({ ...full, schemaVersion: DDRAGON_SCHEMA_VERSION });
});

describe('Sprint 11 — Super-Pack Local (Borderless 1-clic, Epic Timers, Spell Tracker, ARAM, Arena)', () => {
  const tempDirs: string[] = [];

  afterEach(() => {
    while (tempDirs.length > 0) {
      const dir = tempDirs.pop()!;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('enableLolBorderlessMode crea respaldo único, cambia WindowMode a 2 y es idempotente', () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-borderless-'));
    tempDirs.push(tmp);
    const cfgDir = path.join(tmp, 'Config');
    fs.mkdirSync(cfgDir, { recursive: true });
    const cfgPath = path.join(cfgDir, 'game.cfg');
    fs.writeFileSync(cfgPath, '[General]\nWindowMode=0\nWidth=1920\n', 'utf8');

    const res1 = enableLolBorderlessMode(tmp);
    expect(res1.ok).toBe(true);
    expect(res1.hint.windowMode).toBe(2);
    expect(res1.hint.needsBorderless).toBe(false);
    expect(fs.readFileSync(cfgPath, 'utf8')).toContain('WindowMode=2');
    const backupPath = path.join(cfgDir, 'game.cfg.prio-backup');
    expect(fs.existsSync(backupPath)).toBe(true);
    expect(fs.readFileSync(backupPath, 'utf8')).toContain('WindowMode=0');

    // Segunda llamada no debe sobrescribir el respaldo original
    const res2 = enableLolBorderlessMode(tmp);
    expect(res2.ok).toBe(true);
    expect(fs.readFileSync(backupPath, 'utf8')).toContain('WindowMode=0');

    // Ruta inexistente devuelve ok: false
    const missing = enableLolBorderlessMode(path.join(tmp, 'no-existe'));
    expect(missing.ok).toBe(false);
  });

  it('computeEpicObjectiveTimers calcula estados early, mid, late y Anciano con 4 dragones', () => {
    const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1200);

    const early = computeEpicObjectiveTimers({
      ...base,
      gameTime: 180,
      objectives: { allyDragons: 0, enemyDragons: 0, allyTowers: 0, enemyTowers: 0, allyBarons: 0, enemyBarons: 0 },
    });
    expect(early.find((o) => o.id === 'dragon')?.status).toBe('upcoming');
    expect(early.find((o) => o.id === 'dragon')?.remainingSec).toBe(120);
    expect(early.find((o) => o.id === 'grubs')?.status).toBe('upcoming');
    expect(early.find((o) => o.id === 'baron')?.status).toBe('upcoming');

    const elder = computeEpicObjectiveTimers({
      ...base,
      gameTime: 1800,
      objectives: { allyDragons: 4, enemyDragons: 1, allyTowers: 7, enemyTowers: 3, allyBarons: 1, enemyBarons: 0 },
    });
    expect(elder.find((o) => o.id === 'elder')?.label).toBe('Anciano');
    expect(elder.find((o) => o.id === 'herald')?.status).toBe('gone');
    expect(elder.find((o) => o.id === 'baron')?.status).toBe('alive');

    // Guardrail de lenguaje en labels
    for (const o of [...early, ...elder]) {
      expect(FORBIDDEN_RE.test(o.label)).toBe(false);
    }
  });

  it('computeEnemySpellTimers y buildSpellChatSummary ordenan por urgencia y expiran bien', () => {
    const fExp = computeSpellExpirySec(600, 'flash');
    const igExp = computeSpellExpirySec(600, 'ignite');
    const timers = computeEnemySpellTimers(
      [
        { championName: 'Zed', spell: 'flash', expiresAtGameSec: fExp },
        { championName: 'Aatrox', spell: 'ignite', expiresAtGameSec: igExp },
        { championName: 'Zac', spell: 'tp', expiresAtGameSec: 500 }, // ya expiró
      ],
      660
    );
    expect(timers.length).toBe(2);
    expect(timers[0].championName).toBe('Aatrox');
    expect(timers[0].label).toBe('IG');
    expect(timers[1].championName).toBe('Zed');
    expect(timers[1].label).toBe('F');
    const summary = buildSpellChatSummary(timers);
    expect(summary).toContain('Aatrox IG');
    expect(summary).toContain('Zed F');
    expect(FORBIDDEN_RE.test(summary)).toBe(false);
  });

  it('ARAM y Arena generan guías válidas para los 173/173 campeones', () => {
    const catalog = getChampionCatalog();
    expect(catalog.length).toBe(173);

    for (const c of catalog) {
      const aram = buildAramGuide(c.championKey, 'F');
      expect(aram).not.toBeNull();
      expect(aram!.runePage.name.startsWith('Prio - ')).toBe(true);
      expect(aram!.runePage.selectedPerkIds.length).toBe(9);
      expect(aram!.spells.f.name).toBe('Destello');
      expect(aram!.core.length).toBeGreaterThanOrEqual(3);
      expect(aram!.aramTips.length).toBe(3);

      const arena = buildArenaGuide(c.championKey);
      expect(arena).not.toBeNull();
      expect(arena!.augments.length).toBe(6);
      expect(arena!.prismaticItems.length).toBe(3);
      expect(arena!.bestDuos.length).toBe(3);
      expect(arena!.bestDuos.some((d) => d.championKey === c.championKey)).toBe(false);
    }
  });

  it('APIs /api/modes/aram, /api/modes/arena y /api/live/spell-timer funcionan en vivo', async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'prio-s11-api-'));
    tempDirs.push(tmp);
    const prev = process.env.PRIO_DATA_DIR;
    process.env.PRIO_DATA_DIR = tmp;
    const srv = createPrioServer({ port: 0, host: '127.0.0.1', enableBackgroundPolling: false });
    try {
      const { port } = await srv.start();
      const aramRes = await fetch(`http://127.0.0.1:${port}/api/modes/aram/Teemo`);
      expect(aramRes.status).toBe(200);
      const aramJson = (await aramRes.json()) as { ok: boolean; guide: { championName: string } };
      expect(aramJson.ok).toBe(true);
      expect(aramJson.guide.championName).toBe('Teemo');

      const arenaRes = await fetch(`http://127.0.0.1:${port}/api/modes/arena/Aatrox`);
      expect(arenaRes.status).toBe(200);
      const arenaJson = (await arenaRes.json()) as { ok: boolean; guide: { augments: unknown[] } };
      expect(arenaJson.ok).toBe(true);
      expect(arenaJson.guide.augments.length).toBe(6);

      const setTimer = await fetch(`http://127.0.0.1:${port}/api/live/spell-timer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championName: 'Zed', spell: 'flash' }),
      });
      expect(setTimer.status).toBe(200);
      const setJson = (await setTimer.json()) as { ok: boolean; timers: { championName: string }[] };
      expect(setJson.ok).toBe(true);
      expect(setJson.timers[0]?.championName).toBe('Zed');

      const delTimer = await fetch(`http://127.0.0.1:${port}/api/live/spell-timer`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championName: 'Zed', spell: 'flash' }),
      });
      expect(delTimer.status).toBe(200);
      const delJson = (await delTimer.json()) as { ok: boolean; timers: unknown[] };
      expect(delJson.timers.length).toBe(0);
    } finally {
      await srv.stop();
      if (prev === undefined) delete process.env.PRIO_DATA_DIR;
      else process.env.PRIO_DATA_DIR = prev;
    }
  });
});

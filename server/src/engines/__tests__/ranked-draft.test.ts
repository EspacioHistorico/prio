import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AppSnapshot, ChampSelectState } from '../../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { normalizeChampSelect } from '../../connectors/lcu.js';
import { createPrioServer, type PrioServerHandle } from '../../index.js';
import { resolveChampion } from '../championMeta.js';
import { analyzeDraft, detectEnemyLanerMeta } from '../draftEngine.js';
import { getRecommendedBans } from '../matchupCounters.js';
import { chooseMatchupSpellPair } from '../spellsEngine.js';

describe('Sprint 5 — Draft Pro Ranked (Mejores Baneos, Rival Real, Runas y Hechizos)', () => {
  it('getRecommendedBans devuelve 5 baneos, incluye counters de Tryndamere y excluye baneados/aliados', () => {
    const bans = getRecommendedBans({
      role: 'TOP',
      focusChampions: ['Tryndamere'],
      unavailableNames: ['Kled'],
      allyNames: ['Malphite'],
    });
    expect(bans.length).toBe(5);
    expect(bans.some((b) => b.champName === 'Kled')).toBe(false);
    expect(bans.some((b) => b.champName === 'Malphite')).toBe(false);
    expect(bans.some((b) => b.tag === 'COUNTER A TU PICK')).toBe(true);
    expect(bans.every((b) => b.champId > 0 && b.iconUrl.length > 0)).toBe(true);
  });

  it('detectEnemyLanerMeta detecta Zed Mid en Ranked aunque assignedPosition esté vacío y Malphite pueda ir Mid', () => {
    const zed = resolveChampion('Zed', { warn: false })!;
    const malphite = resolveChampion('Malphite', { warn: false })!;
    const aatrox = resolveChampion('Aatrox', { warn: false })!;
    const cs: ChampSelectState = {
      phase: 'BAN_PICK',
      playerRole: 'MIDDLE',
      sessionKey: 'ranked-1',
      playerSpells: { d: 14, f: 4 },
      playerLock: { championId: 0, locked: false },
      bans: [],
      allies: [{ championId: 0, championName: '', role: 'MIDDLE', isPlayer: true }],
      enemies: [
        { championId: malphite.key, championName: malphite.name, role: null },
        { championId: zed.key, championName: zed.name, role: null },
      ],
    };

    const auto = detectEnemyLanerMeta(cs, 'MIDDLE');
    expect(auto.meta?.name).toBe('Zed');
    expect(auto.manual).toBe(false);

    const manual = detectEnemyLanerMeta(cs, 'MIDDLE', aatrox.key);
    expect(manual.meta?.name).toBe('Aatrox');
    expect(manual.manual).toBe(true);
  });

  it('counterpicks suben al top de recommendations cuando hay rival de línea detectado', () => {
    const trynd = resolveChampion('Tryndamere', { warn: false })!;
    const cs: ChampSelectState = {
      phase: 'BAN_PICK',
      playerRole: 'TOP',
      sessionKey: 'ranked-2',
      playerSpells: { d: 12, f: 4 },
      playerLock: { championId: 0, locked: false },
      bans: [],
      allies: [{ championId: 0, championName: '', role: 'TOP', isPlayer: true }],
      enemies: [{ championId: trynd.key, championName: trynd.name, role: 'TOP' }],
    };

    const analysis = analyzeDraft(cs, {
      ...DEFAULT_CONFIG,
      primaryRole: 'TOP',
      championPool: ['Garen', 'Darius', 'Sett'],
    });
    expect(analysis.detectedEnemyLaner?.champName).toBe('Tryndamere');
    expect(Boolean(analysis.availableForRole?.[0]?.counterVs)).toBe(true);
    expect(analysis.availableForRole?.[0]?.runePage.name).toContain('vs Tryndamere');
    expect(analysis.availableForRole?.[0]?.recommendedSpells).not.toBeNull();
  });

  it('chooseMatchupSpellPair adapta Ignición vs Aatrox, Barrera vs Zed y siempre Castigo en Jungla', () => {
    const aatrox = resolveChampion('Aatrox', { warn: false })!;
    const zed = resolveChampion('Zed', { warn: false })!;
    const topVsAatrox = chooseMatchupSpellPair({
      championId: 240,
      role: 'TOP',
      config: DEFAULT_CONFIG,
      enemyMeta: aatrox,
    });
    expect(topVsAatrox.pair).toContain(14); // Ignite

    const midVsZed = chooseMatchupSpellPair({
      championId: 103,
      role: 'MIDDLE',
      config: DEFAULT_CONFIG,
      enemyMeta: zed,
    });
    expect(midVsZed.pair).toContain(21); // Barrier

    const jgVsZed = chooseMatchupSpellPair({
      championId: 64,
      role: 'JUNGLE',
      config: DEFAULT_CONFIG,
      enemyMeta: zed,
    });
    expect(jgVsZed.pair).toContain(11); // Smite
  });

  it('normalizeChampSelect extrae subPhase, isMyTurn, myTurnType y hoveredChampionId', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 123456,
        localPlayerCellId: 2,
        myTeam: [
          {
            cellId: 2,
            championId: 0,
            championPickIntent: 103,
            assignedPosition: 'middle',
            spell1Id: 14,
            spell2Id: 4,
          },
        ],
        theirTeam: [{ cellId: 7, championId: 238, assignedPosition: '' }],
        actions: [
          [
            {
              actorCellId: 2,
              championId: 0,
              type: 'ban',
              completed: false,
              isInProgress: true,
            },
          ],
        ],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 20000 },
      },
      'MIDDLE'
    );
    expect(cs.subPhase).toBe('BAN');
    expect(cs.isMyTurn).toBe(true);
    expect(cs.myTurnType).toBe('ban');
    expect(cs.hoveredChampionId).toBe(103);
  });

  describe('API POST /api/draft/enemy', () => {
    let handle: PrioServerHandle;
    let baseUrl: string;

    beforeAll(async () => {
      handle = createPrioServer({ port: 0, startBackground: false });
      const { port } = await handle.start();
      baseUrl = `http://127.0.0.1:${port}`;
    });

    afterAll(async () => {
      await handle.stop();
    });

    it('actualiza detectedEnemyLaner al elegir manualmente un rival y vuelve a auto con null', async () => {
      const aatrox = resolveChampion('Aatrox', { warn: false })!;
      const res = await fetch(`${baseUrl}/api/draft/enemy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championId: aatrox.key }),
      });
      expect(res.status).toBe(200);
      const snap = (await res.json()) as AppSnapshot;
      expect(snap.draftAnalysis?.detectedEnemyLaner?.champName).toBe('Aatrox');
      expect(snap.draftAnalysis?.enemyLanerManual).toBe(true);

      const resetRes = await fetch(`${baseUrl}/api/draft/enemy`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championId: null }),
      });
      expect(resetRes.status).toBe(200);
      const resetSnap = (await resetRes.json()) as AppSnapshot;
      expect(resetSnap.draftAnalysis?.enemyLanerManual).toBe(false);
    });
  });
});

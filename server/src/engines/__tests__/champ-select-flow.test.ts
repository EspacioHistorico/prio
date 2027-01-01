import { describe, expect, it, vi } from 'vitest';
import { hoverChampionInLcu, normalizeChampSelect, sanitizeRunePerkIds, type LcuCredentials } from '../../connectors/lcu.js';
import { lcuWrite, LcuWriteError } from '../../connectors/lcuWrite.js';
import { resolveChampion } from '../championMeta.js';
import { adaptRunePageForMatchup } from '../draftEngine.js';

describe('Sprint 23 — Champ Select auto-flow phase detection', () => {
  it('devuelve subPhase BAN cuando es turno de baneo del jugador', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 1001,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, assignedPosition: 'top' }],
        theirTeam: [{ cellId: 6, championId: 0, assignedPosition: 'top' }],
        actions: [
          [
            {
              actorCellId: 1,
              championId: 0,
              type: 'ban',
              completed: false,
              isInProgress: true,
            },
          ],
        ],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 25000 },
      },
      'TOP'
    );
    expect(cs.subPhase).toBe('BAN');
    expect(cs.isMyTurn).toBe(true);
    expect(cs.myTurnType).toBe('ban');
  });

  it('pasa a subPhase PICK en cuanto el jugador completa su baneo aunque otro siga baneando', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 1002,
        localPlayerCellId: 1,
        myTeam: [
          { cellId: 1, championId: 0, assignedPosition: 'middle' },
          { cellId: 2, championId: 0, assignedPosition: 'top' },
        ],
        theirTeam: [{ cellId: 6, championId: 0, assignedPosition: 'middle' }],
        actions: [
          [
            {
              actorCellId: 1,
              championId: 238,
              type: 'ban',
              completed: true,
              isInProgress: false,
            },
            {
              actorCellId: 2,
              championId: 0,
              type: 'ban',
              completed: false,
              isInProgress: true,
            },
          ],
        ],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 12000 },
      },
      'MIDDLE'
    );
    expect(cs.subPhase).toBe('PICK');
    expect(cs.isMyTurn).toBe(false);
  });

  it('devuelve subPhase PICK en turno de pick o con picks/bans completados sin caer en PLANNING', () => {
    const myPick = normalizeChampSelect(
      {
        gameId: 1003,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, assignedPosition: 'bottom' }],
        theirTeam: [{ cellId: 6, championId: 222, assignedPosition: 'bottom' }],
        actions: [
          [
            {
              actorCellId: 1,
              championId: 0,
              type: 'pick',
              completed: false,
              isInProgress: true,
            },
          ],
        ],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 20000 },
      },
      'BOTTOM'
    );
    expect(myPick.subPhase).toBe('PICK');
    expect(myPick.myTurnType).toBe('pick');

    const betweenTurns = normalizeChampSelect(
      {
        gameId: 1004,
        localPlayerCellId: 1,
        myTeam: [{ cellId: 1, championId: 0, assignedPosition: 'utility' }],
        theirTeam: [{ cellId: 6, championId: 89, assignedPosition: 'utility' }],
        actions: [
          [
            {
              actorCellId: 6,
              championId: 89,
              type: 'pick',
              completed: true,
              isInProgress: false,
            },
          ],
        ],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 15000 },
      },
      'UTILITY'
    );
    expect(betweenTurns.subPhase).toBe('PICK');
  });

  it('marca playerLock.locked=true en FINALIZATION aunque actions esté vacío (Práctica/ARAM/Blind)', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 1005,
        localPlayerCellId: 0,
        myTeam: [{ cellId: 0, championId: 17, assignedPosition: 'top' }],
        theirTeam: [],
        actions: [],
        timer: { phase: 'FINALIZATION', adjustedTimeLeftInPhase: 30000 },
      },
      'TOP'
    );
    expect(cs.subPhase).toBe('FINALIZATION');
    expect(cs.playerLock?.locked).toBe(true);
    expect(cs.playerLock?.championId).toBe(17);
  });
});

describe('Hotfix Sprint 24 — Validación estricta de fragmentos de runas (sin triángulo rojo)', () => {
  const VALID_OFFENSE = new Set([5008, 5005, 5007]);
  const VALID_FLEX = new Set([5008, 5010, 5001]);
  const VALID_DEFENSE = new Set([5011, 5013, 5001]);

  it('adaptRunePageForMatchup contra rival heavyCC coloca 5013 en Fila 3 (índice 8) y no en Fila 2 (índice 7)', () => {
    const garen = resolveChampion('Garen', { warn: false })!;
    const yone = resolveChampion('Yone', { warn: false })!;
    const adapted = adaptRunePageForMatchup(garen.defaultRunes, garen.name, yone);
    expect(VALID_OFFENSE.has(adapted.selectedPerkIds[6])).toBe(true);
    expect(VALID_FLEX.has(adapted.selectedPerkIds[7])).toBe(true);
    expect(VALID_DEFENSE.has(adapted.selectedPerkIds[8])).toBe(true);
    if (yone.tags.includes('heavyCC')) {
      expect(adapted.selectedPerkIds[8]).toBe(5013);
      expect(adapted.selectedPerkIds[7]).not.toBe(5013);
    }
  });

  it('sanitizeRunePerkIds corrige fragmentos viejos o mal ubicados (5002, 5003, 5013 en índice 7)', () => {
    const bad = [8010, 9111, 9104, 8299, 8473, 8242, 5002, 5013, 5003];
    const safe = sanitizeRunePerkIds(bad);
    expect(safe[6]).toBe(5008);
    expect(safe[7]).toBe(5008);
    expect(safe[8]).toBe(5001);
    expect(VALID_OFFENSE.has(safe[6])).toBe(true);
    expect(VALID_FLEX.has(safe[7])).toBe(true);
    expect(VALID_DEFENSE.has(safe[8])).toBe(true);
  });
});

describe('Sprint 26 — Marcar campeón (hover) desde Prio sin confirmar', () => {
  const CREDS: LcuCredentials = { port: 1, password: 'x', protocol: 'https' };

  it('normalizeChampSelect expone myActionId de la acción propia en curso', () => {
    const cs = normalizeChampSelect(
      {
        gameId: 2001,
        localPlayerCellId: 2,
        myTeam: [{ cellId: 2, championId: 0, assignedPosition: 'top' }],
        theirTeam: [],
        actions: [[{ id: 7, actorCellId: 2, championId: 0, type: 'ban', completed: false, isInProgress: true }]],
        timer: { phase: 'BAN_PICK', adjustedTimeLeftInPhase: 20000 },
      },
      'TOP'
    );
    expect(cs.myActionId).toBe(7);
  });

  it('lcuWrite permite PATCH actions/{id} solo con { championId } y bloquea completed u otras claves', async () => {
    const req = vi.fn(async () => ({ ok: true }));
    await lcuWrite(CREDS, 'PATCH', '/lol-champ-select/v1/session/actions/7', { championId: 86 }, { requestFn: req as never });
    expect(req).toHaveBeenCalledTimes(1);

    for (const body of [{ championId: 86, completed: true }, { completed: true }, { championId: 0 }, { championId: '86' }]) {
      await expect(
        lcuWrite(CREDS, 'PATCH', '/lol-champ-select/v1/session/actions/7', body, { requestFn: req as never })
      ).rejects.toThrow(LcuWriteError);
    }
    expect(req).toHaveBeenCalledTimes(1);
  });

  it('hoverChampionInLcu envía PATCH con solo championId y nunca completed', async () => {
    const req = vi.fn(async () => ({ ok: true }));
    const res = await hoverChampionInLcu('', 7, 86, { creds: CREDS, requestFn: req as never });
    expect(res.ok).toBe(true);
    expect(req).toHaveBeenCalledWith(CREDS, 'PATCH', '/lol-champ-select/v1/session/actions/7', { championId: 86 });
  });
});

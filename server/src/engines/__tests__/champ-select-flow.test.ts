import { describe, expect, it } from 'vitest';
import { normalizeChampSelect } from '../../connectors/lcu.js';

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

import type { LiveGameState, LivePlayer, TabHudMode } from '../../../shared/types.js';
import { resolveChampion } from './championMeta.js';

export type WinConditionPivotKind = 'ally_carry' | 'pure1v9' | 'protect_carry' | 'stabilize';

export interface PowerDiffOptions {
  includeEpics?: boolean;
  inhibDelta?: number; // enemyInhibsDown - allyInhibsDown
}

export function computePowerDiff(
  live: LiveGameState,
  opts?: PowerDiffOptions
): number {
  const includeEpics = opts?.includeEpics ?? true;
  const inhibDelta = opts?.inhibDelta ?? 0;

  const allyKills = live.allies.reduce((s, p) => s + p.kills, 0);
  const enemyKills = live.enemies.reduce((s, p) => s + p.kills, 0);
  const allyAvgCs =
    live.allies.length > 0
      ? live.allies.reduce((s, p) => s + p.creepScore, 0) / live.allies.length
      : 0;
  const enemyAvgCs =
    live.enemies.length > 0
      ? live.enemies.reduce((s, p) => s + p.creepScore, 0) / live.enemies.length
      : 0;
  const allyAvgLvl =
    live.allies.length > 0
      ? live.allies.reduce((s, p) => s + p.level, 0) / live.allies.length
      : 1;
  const enemyAvgLvl =
    live.enemies.length > 0
      ? live.enemies.reduce((s, p) => s + p.level, 0) / live.enemies.length
      : 1;

  const obj = live.objectives ?? {
    allyDragons: 0,
    enemyDragons: 0,
    allyTowers: 0,
    enemyTowers: 0,
    allyBarons: 0,
    enemyBarons: 0,
  };

  return (
    (allyKills - enemyKills) * 3 +
    (obj.allyTowers - obj.enemyTowers) * 5 +
    (includeEpics
      ? (obj.allyDragons - obj.enemyDragons) * 4 + (obj.allyBarons - obj.enemyBarons) * 8
      : 0) +
    (allyAvgCs - enemyAvgCs) * 0.12 +
    (allyAvgLvl - enemyAvgLvl) * 3 +
    inhibDelta * 6
  );
}

export interface WinConditionResult {
  pivotKind: WinConditionPivotKind;
  pivotChampion: LivePlayer | null;
  // Detalles para retrocompatibilidad exacta con tabStrategyEngine
  mePlayer: LivePlayer | null;
  bestOtherAlly: LivePlayer | null;
  hasReliableAlly: boolean;
  topTeamAlly: LivePlayer | null;
}

export function selectWinCondition(
  live: LiveGameState,
  mode: TabHudMode
): WinConditionResult {
  const mePlayer = live.allies.find((a) => a.isActivePlayer) || live.allies[0] || null;

  if (mode === 'soloq') {
    const otherAllies = live.allies
      .filter((a) => !a.isActivePlayer)
      .map((p) => ({
        player: p,
        score: p.kills * 2.2 + p.assists * 0.8 - p.deaths * 1.6,
      }))
      .sort((a, b) => b.score - a.score);

    const bestOther = otherAllies[0] || null;
    const hasReliableAlly = Boolean(
      bestOther &&
        bestOther.score >= 2.5 &&
        bestOther.player.kills + bestOther.player.assists > bestOther.player.deaths * 1.2
    );

    if (hasReliableAlly && bestOther) {
      return {
        pivotKind: 'ally_carry',
        pivotChampion: bestOther.player,
        mePlayer,
        bestOtherAlly: bestOther.player,
        hasReliableAlly: true,
        topTeamAlly: bestOther.player,
      };
    }

    const meDoingOk = mePlayer
      ? mePlayer.kills + mePlayer.assists >= mePlayer.deaths
      : false;
    return {
      pivotKind: meDoingOk ? 'pure1v9' : 'stabilize',
      pivotChampion: mePlayer,
      mePlayer,
      bestOtherAlly: bestOther?.player ?? null,
      hasReliableAlly: false,
      topTeamAlly: mePlayer,
    };
  }

  // Modo Equipo / Flex
  const scoredAllies = live.allies
    .map((p) => ({
      player: p,
      score:
        p.kills * 2.2 + p.assists * 0.9 - p.deaths * 1.4 + p.creepScore * 0.02 + p.level * 0.8,
    }))
    .sort((a, b) => b.score - a.score);

  const topTeamAlly = scoredAllies[0]?.player ?? null;
  let pivotKind: WinConditionPivotKind = 'ally_carry';
  if (topTeamAlly) {
    const meta = resolveChampion(topTeamAlly.championName, { warn: false });
    if (
      meta &&
      (meta.archetype === 'marksman' ||
        meta.archetype === 'mage' ||
        meta.tags.includes('scaling'))
    ) {
      pivotKind = 'protect_carry';
    }
  }

  return {
    pivotKind,
    pivotChampion: topTeamAlly,
    mePlayer,
    bestOtherAlly: null,
    hasReliableAlly: false,
    topTeamAlly,
  };
}

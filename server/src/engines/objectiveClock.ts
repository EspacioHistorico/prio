import type { LiveTelemetry, TeamSide } from '../../../shared/types.js';

export const CLOCK = {
  dragonFirst: 300,
  dragonRespawn: 300,
  elderRespawn: 360,
  baronFirst: 1200,
  baronRespawn: 360,
  baronBuff: 180,
  elderBuff: 150,
  inhibitorRespawn: 300,
  soulStacks: 4,
} as const;

export interface ObjectiveClockState {
  dragonIn: number | null;
  baronIn: number | null;
  allyBaronBuffSec: number;
  enemyBaronBuffSec: number;
  allyElderBuffSec: number;
  enemyElderBuffSec: number;
  allyInhibsDown: number;
  enemyInhibsDown: number;
  allyDragonsCount: number;
  enemyDragonsCount: number;
  allyHasSoul: boolean;
  enemyHasSoul: boolean;
  allySoulPoint: boolean;
  enemySoulPoint: boolean;
}

function remainingBuffSeconds(
  telemetry: LiveTelemetry,
  team: TeamSide,
  killTime: number,
  duration: number,
  gameTime: number
): number {
  const rawRemaining = duration - (gameTime - killTime);
  if (rawRemaining <= 0) return 0;

  // Cancelar bufo si ≥ 5 víctimas únicas de ese equipo murieron después del kill
  const victimTeam: TeamSide = team;
  const deadVictims = new Set<string>();
  for (const k of telemetry.kills) {
    if (k.time < killTime || k.time > gameTime) continue;
    const killerSide = k.by;
    const inferredVictimSide: TeamSide | null =
      killerSide === 'ally' ? 'enemy' : killerSide === 'enemy' ? 'ally' : null;
    if (inferredVictimSide === victimTeam && k.victimName) {
      deadVictims.add(k.victimName);
    }
  }
  if (deadVictims.size >= 5) return 0;
  return rawRemaining;
}

export function computeObjectiveClock(
  telemetry: LiveTelemetry | undefined,
  gameTime: number
): ObjectiveClockState {
  const t = Math.max(0, Number.isFinite(gameTime) ? gameTime : 0);

  if (!telemetry) {
    return {
      dragonIn: t < CLOCK.dragonFirst ? CLOCK.dragonFirst - t : null,
      baronIn: t < CLOCK.baronFirst ? CLOCK.baronFirst - t : null,
      allyBaronBuffSec: 0,
      enemyBaronBuffSec: 0,
      allyElderBuffSec: 0,
      enemyElderBuffSec: 0,
      allyInhibsDown: 0,
      enemyInhibsDown: 0,
      allyDragonsCount: 0,
      enemyDragonsCount: 0,
      allyHasSoul: false,
      enemyHasSoul: false,
      allySoulPoint: false,
      enemySoulPoint: false,
    };
  }

  let allyDragonsCount = 0;
  let enemyDragonsCount = 0;
  for (const d of telemetry.dragons) {
    if (d.kind === 'elder') continue;
    if (d.by === 'ally') allyDragonsCount += 1;
    else if (d.by === 'enemy') enemyDragonsCount += 1;
  }

  const allyHasSoul = allyDragonsCount >= CLOCK.soulStacks;
  const enemyHasSoul = enemyDragonsCount >= CLOCK.soulStacks;
  const someoneHasSoul = allyHasSoul || enemyHasSoul;
  const allySoulPoint = !someoneHasSoul && allyDragonsCount === CLOCK.soulStacks - 1;
  const enemySoulPoint = !someoneHasSoul && enemyDragonsCount === CLOCK.soulStacks - 1;

  let dragonIn: number | null;
  if (t < CLOCK.dragonFirst) {
    dragonIn = CLOCK.dragonFirst - t;
  } else if (telemetry.epicFeed === 'unseen') {
    dragonIn = null;
  } else if (telemetry.dragons.length > 0) {
    const lastDragon = telemetry.dragons[telemetry.dragons.length - 1];
    const respawn = someoneHasSoul ? CLOCK.elderRespawn : CLOCK.dragonRespawn;
    dragonIn = Math.max(0, lastDragon.time + respawn - t);
  } else {
    dragonIn = 0;
  }

  let baronIn: number | null;
  if (t < CLOCK.baronFirst) {
    baronIn = CLOCK.baronFirst - t;
  } else if (telemetry.epicFeed === 'unseen') {
    baronIn = null;
  } else if (telemetry.barons.length > 0) {
    const lastBaron = telemetry.barons[telemetry.barons.length - 1];
    baronIn = Math.max(0, lastBaron.time + CLOCK.baronRespawn - t);
  } else {
    baronIn = 0;
  }

  let allyBaronBuffSec = 0;
  let enemyBaronBuffSec = 0;
  const lastBaron = telemetry.barons[telemetry.barons.length - 1];
  if (lastBaron && lastBaron.by) {
    const rem = remainingBuffSeconds(telemetry, lastBaron.by, lastBaron.time, CLOCK.baronBuff, t);
    if (lastBaron.by === 'ally') allyBaronBuffSec = rem;
    else enemyBaronBuffSec = rem;
  }

  let allyElderBuffSec = 0;
  let enemyElderBuffSec = 0;
  const elderKills = telemetry.dragons.filter((d) => d.kind === 'elder');
  const lastElder = elderKills[elderKills.length - 1];
  if (lastElder && lastElder.by) {
    const rem = remainingBuffSeconds(telemetry, lastElder.by, lastElder.time, CLOCK.elderBuff, t);
    if (lastElder.by === 'ally') allyElderBuffSec = rem;
    else enemyElderBuffSec = rem;
  }

  const allyInhibsDown = telemetry.inhibitorsLost.filter(
    (inh) => inh.owner === 'ally' && t - inh.time >= 0 && t - inh.time < CLOCK.inhibitorRespawn
  ).length;
  const enemyInhibsDown = telemetry.inhibitorsLost.filter(
    (inh) => inh.owner === 'enemy' && t - inh.time >= 0 && t - inh.time < CLOCK.inhibitorRespawn
  ).length;

  return {
    dragonIn,
    baronIn,
    allyBaronBuffSec,
    enemyBaronBuffSec,
    allyElderBuffSec,
    enemyElderBuffSec,
    allyInhibsDown,
    enemyInhibsDown,
    allyDragonsCount,
    enemyDragonsCount,
    allyHasSoul,
    enemyHasSoul,
    allySoulPoint,
    enemySoulPoint,
  };
}

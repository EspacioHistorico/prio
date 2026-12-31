import type {
  EnemySpellTimer,
  EpicObjectiveTimer,
  LiveGameState,
} from '../../../shared/types.js';

export type TrackedSpell = 'flash' | 'tp' | 'ignite';

export const SPELL_BASE_CD: Record<TrackedSpell, number> = {
  flash: 300,
  tp: 360,
  ignite: 180,
};

const SPELL_LABEL: Record<TrackedSpell, EnemySpellTimer['label']> = {
  flash: 'F',
  tp: 'TP',
  ignite: 'IG',
};

export interface RawEnemySpellTimer {
  championName: string;
  spell: TrackedSpell;
  expiresAtGameSec: number;
}

export function formatGameClock(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

/**
 * Timers legales de objetivos épicos alimentados exclusivamente por Riot :2999.
 * Nunca estima campamentos ocultos de la jungla rival.
 */
export function computeEpicObjectiveTimers(live: LiveGameState | null): EpicObjectiveTimer[] {
  if (!live) return [];
  const t = Math.max(0, Math.floor(live.gameTime || 0));
  const telemetry = live.telemetry;
  const allyDragons = live.objectives?.allyDragons ?? 0;
  const enemyDragons = live.objectives?.enemyDragons ?? 0;

  // 1. Dragón / Anciano
  const isElder = allyDragons >= 4 || enemyDragons >= 4;
  const dragonLabel = isElder ? 'Anciano' : 'Dragón';
  const dragonId: EpicObjectiveTimer['id'] = isElder ? 'elder' : 'dragon';
  const dragonRespawn = isElder ? 360 : 300;
  const lastDragonTime =
    telemetry && telemetry.dragons.length > 0
      ? Math.max(...telemetry.dragons.map((d) => d.time))
      : null;

  let dragonTimer: EpicObjectiveTimer;
  if (t < 300 && lastDragonTime === null) {
    dragonTimer = {
      id: dragonId,
      label: dragonLabel,
      status: 'upcoming',
      remainingSec: 300 - t,
      nextSpawnSec: 300,
    };
  } else if (lastDragonTime !== null && lastDragonTime + dragonRespawn > t) {
    const nextSpawnSec = Math.floor(lastDragonTime + dragonRespawn);
    dragonTimer = {
      id: dragonId,
      label: dragonLabel,
      status: 'respawning',
      remainingSec: nextSpawnSec - t,
      nextSpawnSec,
    };
  } else {
    dragonTimer = {
      id: dragonId,
      label: dragonLabel,
      status: 'alive',
      remainingSec: 0,
      nextSpawnSec: t,
    };
  }

  // 2. Larvas del Vacío (spawn 6:00, se van a los 14:00 o tras 2 apariciones)
  const hordesCount = telemetry?.hordes.length ?? 0;
  let grubsTimer: EpicObjectiveTimer;
  if (t >= 840 || hordesCount >= 2) {
    grubsTimer = {
      id: 'grubs',
      label: 'Larvas',
      status: 'gone',
      remainingSec: 0,
      nextSpawnSec: 840,
    };
  } else if (t < 360) {
    grubsTimer = {
      id: 'grubs',
      label: 'Larvas',
      status: 'upcoming',
      remainingSec: 360 - t,
      nextSpawnSec: 360,
    };
  } else {
    grubsTimer = {
      id: 'grubs',
      label: 'Larvas',
      status: 'alive',
      remainingSec: 0,
      nextSpawnSec: 360,
    };
  }

  // 3. Heraldo de la Grieta (spawn 14:00, se va antes de Barón)
  const heraldsCount = telemetry?.heralds.length ?? 0;
  let heraldTimer: EpicObjectiveTimer;
  if (t >= 1495 || heraldsCount >= 1) {
    heraldTimer = {
      id: 'herald',
      label: 'Heraldo',
      status: 'gone',
      remainingSec: 0,
      nextSpawnSec: 840,
    };
  } else if (t < 840) {
    heraldTimer = {
      id: 'herald',
      label: 'Heraldo',
      status: 'upcoming',
      remainingSec: 840 - t,
      nextSpawnSec: 840,
    };
  } else {
    heraldTimer = {
      id: 'herald',
      label: 'Heraldo',
      status: 'alive',
      remainingSec: 0,
      nextSpawnSec: 840,
    };
  }

  // 4. Barón Nashor (spawn 25:00, respawn 6:00)
  const lastBaronTime =
    telemetry && telemetry.barons.length > 0
      ? Math.max(...telemetry.barons.map((b) => b.time))
      : null;

  let baronTimer: EpicObjectiveTimer;
  if (t < 1500 && lastBaronTime === null) {
    baronTimer = {
      id: 'baron',
      label: 'Barón',
      status: 'upcoming',
      remainingSec: 1500 - t,
      nextSpawnSec: 1500,
    };
  } else if (lastBaronTime !== null && lastBaronTime + 360 > t) {
    const nextSpawnSec = Math.floor(lastBaronTime + 360);
    baronTimer = {
      id: 'baron',
      label: 'Barón',
      status: 'respawning',
      remainingSec: nextSpawnSec - t,
      nextSpawnSec,
    };
  } else {
    baronTimer = {
      id: 'baron',
      label: 'Barón',
      status: 'alive',
      remainingSec: 0,
      nextSpawnSec: t,
    };
  }

  return [dragonTimer, grubsTimer, heraldTimer, baronTimer];
}

export function computeEnemySpellTimers(
  entries: Iterable<RawEnemySpellTimer>,
  currentGameSec: number
): EnemySpellTimer[] {
  const now = Math.max(0, Math.floor(currentGameSec));
  const out: EnemySpellTimer[] = [];
  for (const e of entries) {
    if (e.expiresAtGameSec <= now) continue;
    const expires = Math.floor(e.expiresAtGameSec);
    out.push({
      championName: e.championName,
      spell: e.spell,
      label: SPELL_LABEL[e.spell],
      expiresAtGameSec: expires,
      remainingSec: Math.ceil(expires - now),
      readyClock: formatGameClock(expires),
    });
  }
  return out.sort((a, b) => a.remainingSec - b.remainingSec);
}

export function computeSpellExpirySec(
  currentGameSec: number,
  spell: TrackedSpell,
  reduced = false
): number {
  const base = SPELL_BASE_CD[spell];
  // Reducción aproximada con Perspicacia Cósmica / Botas Jonias (~15% aceleración)
  const duration = reduced ? Math.round(base / 1.18) : base;
  return Math.max(0, Math.floor(currentGameSec)) + duration;
}

export function buildSpellChatSummary(timers: EnemySpellTimer[]): string {
  if (!timers.length) return '';
  return timers.map((t) => `${t.championName} ${t.label} ${t.readyClock}`).join(' | ');
}

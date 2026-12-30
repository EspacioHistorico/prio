import type {
  BrainAlert,
  BrainLevel,
  CompMatchup,
  GamePhaseLabel,
  LiveGameState,
  LivePlayer,
  MacroPlay,
  PlayFamily,
  PlayId,
  Role,
  TabHudMode,
  TacticalBrainSnapshot,
  WinConditionPivot,
} from '../../../shared/types.js';
import { normalizeName } from '../connectors/liveEvents.js';
import { getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import { computeObjectiveClock } from './objectiveClock.js';
import { computePowerDiff, selectWinCondition } from './winCondition.js';

export interface BrainInput {
  live: LiveGameState;
  mode: TabHudMode;
  role: Role;
  matchup: CompMatchup | null;
  level: BrainLevel;
}

export interface BrainMemory {
  active: PlayId | null;
  since: number;
  challenger: PlayId | null;
  challengerSince: number;
  invalidSince: number | null;
  lastTime: number;
  frozenText: MacroPlay | null;
  alternatives: MacroPlay[];
  alternativesSince: number;
  gameState: 'ahead' | 'even' | 'behind';
  pivot: WinConditionPivot | null;
  pivotCandidate: WinConditionPivot | null;
  pivotSince: number;
}

export function createBrainMemory(): BrainMemory {
  return {
    active: null,
    since: 0,
    challenger: null,
    challengerSince: 0,
    invalidSince: null,
    lastTime: -1,
    frozenText: null,
    alternatives: [],
    alternativesSince: 0,
    gameState: 'even',
    pivot: null,
    pivotCandidate: null,
    pivotSince: 0,
  };
}

export function computeNumbers(al: number[], en: number[]): {
  a: number;
  e: number;
  adv: number;
  win: number;
  stable: number;
} {
  const a = al.filter((x) => x <= 0).length;
  const e = en.filter((x) => x <= 0).length;
  const adv = a - e;
  let win = 0;
  if (adv !== 0) {
    const sortedPending = [...al, ...en].filter((x) => x > 0).sort((x, y) => x - y);
    for (const t of sortedPending) {
      win = t;
      const d = al.filter((x) => x <= t).length - en.filter((x) => x <= t).length;
      if (Math.sign(d) !== Math.sign(adv)) break;
    }
  }
  const pend = [...al, ...en].filter((x) => x > 0);
  return {
    a,
    e,
    adv,
    win: Math.round(win),
    stable: adv === 0 || pend.length === 0 ? 0 : Math.round(Math.min(...pend)),
  };
}

interface CandidatePlay {
  id: PlayId;
  family: PlayFamily;
  utility: number;
  critical: boolean;
}

interface PlayTextCtx {
  mode: TabHudMode;
  objName: 'Dragón' | 'Barón';
  crossLane: 'Top' | 'Bot' | null;
  pivotName: string | null;
  pivotIsPlayer: boolean;
}

function trunc(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1).trimEnd() + '…';
}

export function playText(id: PlayId, ctx: PlayTextCtx): { title: string; reason: string } {
  const isSolo = ctx.mode === 'soloq';
  switch (id) {
    case 'defend_base':
      return {
        title: 'Defensa de base y oleadas',
        reason: 'Su bufo caduca: limpiar oleadas vale más que pelear fuera.',
      };
    case 'give_ground':
      return {
        title: 'Inferioridad: ceder y agrupar',
        reason: 'Pelear ahora sale caro; tus aliados vuelven pronto.',
      };
    case 'close_game':
      return {
        title: 'Ventana para cerrar la partida',
        reason: isSolo
          ? 'Las kills no sobran: base abierta y rivales caídos.'
          : 'Base abierta y varios rivales caídos.',
      };
    case 'convert_baron':
      return {
        title: 'Barón es una opción real',
        reason: isSolo
          ? 'Su jungla está caído: poco riesgo de robo.'
          : 'Ventaja numérica suficiente para la fosa.',
      };
    case 'convert_dragon':
      return {
        title: 'Dragón con ventaja numérica',
        reason: 'Está vivo y el rival llega con menos gente.',
      };
    case 'convert_tower':
      return {
        title: 'Ventaja numérica: torre',
        reason: 'La ventana alcanza para una estructura cercana.',
      };
    case 'elder_push':
      return {
        title: 'Ancestral activo: forzar base',
        reason: 'El bufo dura poco y decide las peleas de frente.',
      };
    case 'baron_lanes':
      return {
        title: 'Barón activo: repartir líneas',
        reason: 'Dos o tres oleadas rinden más que cinco en medio.',
      };
    case 'deny_soul':
      return {
        title: 'Rival a un dragón del alma',
        reason: 'Este sí se disputa: visión temprana o emboscada.',
      };
    case 'secure_soul':
      return {
        title: 'A un dragón del alma',
        reason: 'Llegar primero a la zona vale más que otra oleada.',
      };
    case 'setup_objective':
      return {
        title: trunc(`${ctx.objName} próximo: visión y reset`, 34),
        reason: 'Llegar con oro gastado y oleada empujada.',
      };
    case 'cross_map':
      return {
        title: trunc(
          ctx.crossLane ? `Cambio de mapa (${ctx.crossLane})` : 'Cambio de mapa opuesto',
          34
        ),
        reason: `Si el ${ctx.objName} está perdido, una torre lejana compensa.`,
      };
    case 'side_farm':
      return {
        title: 'Oleada lateral antes de agrupar',
        reason: isSolo
          ? 'Evita el ARAM en medio: oro y XP para ti.'
          : 'Oro sin compartir antes de la siguiente pelea.',
      };
    case 'hunt_streak':
      return {
        title: 'Rival en racha: buscarlo aislado',
        reason: 'Cazarlo 3v1 devuelve más que un 5v5 de frente.',
      };
    case 'guard_streak':
      return {
        title: 'Tu racha vale: evita ir solo',
        reason: 'Caer aislado devuelve la ventaja al rival.',
      };
    case 'scale_safe':
      return {
        title: 'El tiempo juega a tu favor',
        reason: 'Tu composición escala mejor: sin peleas al 50 %.',
      };
    case 'force_tempo':
      return {
        title: 'El reloj favorece al rival',
        reason: 'Tu ventaja está ahora: torres y objetivos tempranos.',
      };
    case 'late_second_wave':
      return {
        title: 'Entrar segundo en las peleas',
        reason: 'Eres el daño: que otro absorba el primer CC.',
      };
    case 'play_carry':
      if (ctx.pivotIsPlayer || !ctx.pivotName) {
        return {
          title: 'Tú eres el carry: posición',
          reason: 'Tu vida vale más que cualquier kill.',
        };
      }
      return {
        title: trunc(`Jugar con ${ctx.pivotName}`, 34),
        reason: 'Es tu aliado más fuerte ahora mismo.',
      };
    case 'close_lanes':
      return {
        title: 'Ventaja: abrir más torres',
        reason: 'Dos líneas con presión obligan al rival a elegir.',
      };
    case 'tempo_waves':
      return {
        title: 'Oleadas limpias y buen reset',
        reason: 'Sin ventana clara: oro y XP seguros.',
      };
    case 'vision_first':
      return {
        title: 'Visión antes de moverte',
        reason: 'Sin información, la rotación es una apuesta.',
      };
  }
}

export const ALL_PLAY_IDS: readonly PlayId[] = [
  'defend_base', 'give_ground', 'close_game', 'convert_baron', 'convert_dragon',
  'convert_tower', 'elder_push', 'baron_lanes', 'deny_soul', 'secure_soul',
  'setup_objective', 'cross_map', 'side_farm', 'hunt_streak', 'guard_streak',
  'scale_safe', 'force_tempo', 'late_second_wave', 'play_carry', 'close_lanes',
  'tempo_waves', 'vision_first',
] as const;

const PLAY_FAMILY: Record<PlayId, PlayFamily> = {
  defend_base: 'defensa',
  give_ground: 'numeros',
  close_game: 'cierre',
  convert_baron: 'objetivo',
  convert_dragon: 'objetivo',
  convert_tower: 'numeros',
  elder_push: 'cierre',
  baron_lanes: 'cierre',
  deny_soul: 'objetivo',
  secure_soul: 'objetivo',
  setup_objective: 'objetivo',
  cross_map: 'mapa',
  side_farm: 'economia',
  hunt_streak: 'caza',
  guard_streak: 'defensa',
  scale_safe: 'economia',
  force_tempo: 'mapa',
  late_second_wave: 'carry',
  play_carry: 'carry',
  close_lanes: 'mapa',
  tempo_waves: 'economia',
  vision_first: 'mapa',
};

function isPlayerOnStreak(
  player: LivePlayer,
  live: LiveGameState,
  useEvents: boolean
): boolean {
  if (useEvents && live.telemetry) {
    const pNorm = normalizeName(player.summonerName);
    if (pNorm) {
      let count = 0;
      for (const k of live.telemetry.kills) {
        if (k.victimName === pNorm) {
          count = 0;
        } else if (k.killerName === pNorm) {
          count += 1;
        }
      }
      return count >= 3;
    }
  }
  return player.kills - player.deaths >= 4;
}

function near(val: number | null, sec: number): boolean {
  return val !== null && val <= sec;
}

function buildMacroPlay(id: PlayId, ctx: PlayTextCtx): MacroPlay {
  const txt = playText(id, ctx);
  return {
    id,
    family: PLAY_FAMILY[id],
    title: trunc(txt.title, 34),
    reason: trunc(txt.reason, 70),
  };
}

function pickAlternatives(
  sorted: CandidatePlay[],
  activeId: PlayId,
  activeUtility: number,
  ctx: PlayTextCtx
): MacroPlay[] {
  const activeFamily = PLAY_FAMILY[activeId];
  const usedFamilies = new Set<PlayFamily>([activeFamily]);
  const alts: MacroPlay[] = [];

  for (const cand of sorted) {
    if (cand.id === activeId) continue;
    if (usedFamilies.has(cand.family)) continue;
    if (alts.length === 1 && activeUtility - cand.utility > 30) {
      break;
    }
    usedFamilies.add(cand.family);
    alts.push(buildMacroPlay(cand.id, ctx));
    if (alts.length >= 2) break;
  }
  return alts;
}

export function evaluateBrain(
  input: BrainInput,
  prevMemory: BrainMemory
): { snapshot: TacticalBrainSnapshot | null; memory: BrainMemory } {
  const { live, mode, role, matchup, level } = input;
  const gameMode = (live.gameMode || '').toUpperCase();
  if (
    level === 'off' ||
    live.allies.length < 3 ||
    live.enemies.length < 3 ||
    (gameMode !== 'CLASSIC' && gameMode !== 'PRACTICETOOL')
  ) {
    return { snapshot: null, memory: prevMemory };
  }

  const t = Math.max(0, Number.isFinite(live.gameTime) ? live.gameTime : 0);
  const memory: BrainMemory =
    t < prevMemory.lastTime - 5 ? createBrainMemory() : { ...prevMemory };

  const gamePhase: GamePhaseLabel = t < 840 ? 'early' : t < 1500 ? 'mid' : 'late';
  const clock = computeObjectiveClock(live.telemetry, t);
  const epicSeen = live.telemetry?.epicFeed === 'seen';

  const raw = computePowerDiff(live, {
    includeEpics: epicSeen,
    inhibDelta: clock.enemyInhibsDown - clock.allyInhibsDown,
  });
  const momentumScore = Math.round(100 * Math.tanh(raw / 40));

  // Histéresis de gameState: entra con |raw| >= 8, sale con |raw| < 5
  let gameState = memory.gameState;
  if (gameState === 'even') {
    if (raw >= 8) gameState = 'ahead';
    else if (raw <= -8) gameState = 'behind';
  } else if (Math.abs(raw) < 5) {
    gameState = 'even';
  }
  memory.gameState = gameState;

  // Ventaja numérica (4.3)
  const allPlayers = [...live.allies, ...live.enemies];
  const hasAllIsDead = allPlayers.every((p) => typeof p.isDead === 'boolean');
  const hasMissingRespawn = allPlayers.some(
    (p) => p.isDead === true && (typeof p.respawnTimer !== 'number' || !Number.isFinite(p.respawnTimer))
  );

  let numbers: TacticalBrainSnapshot['numbers'] = null;
  let allyAlive = live.allies.length;
  let adv = 0;
  let win = 0;
  let stable = 0;

  if (hasAllIsDead) {
    if (hasMissingRespawn) {
      const a = live.allies.filter((p) => !p.isDead).length;
      const e = live.enemies.filter((p) => !p.isDead).length;
      allyAlive = a;
      adv = a - e;
      win = 0;
      stable = 0;
      numbers = {
        allyAlive: a,
        enemyAlive: e,
        label: `${a}v${e}`,
        windowBucketSec: null,
      };
    } else {
      const al = live.allies.map((p) => (p.isDead ? Math.max(1, p.respawnTimer || 0) : 0));
      const en = live.enemies.map((p) => (p.isDead ? Math.max(1, p.respawnTimer || 0) : 0));
      const n = computeNumbers(al, en);
      allyAlive = n.a;
      adv = n.adv;
      win = n.win;
      stable = n.stable;
      numbers = {
        allyAlive: n.a,
        enemyAlive: n.e,
        label: `${n.a}v${n.e}`,
        windowBucketSec: n.win >= 5 ? Math.floor(n.win / 5) * 5 : null,
      };
    }
  }

  const enemyJg =
    live.enemies.find((p) => (p.position || '').toUpperCase() === 'JUNGLE') ||
    live.enemies.find((p) => p.hasSmite === true) ||
    null;
  const jgDead = Boolean(
    enemyJg && enemyJg.isDead === true && (enemyJg.respawnTimer ?? 0) >= 20
  );

  const mePlayer = live.allies.find((a) => a.isActivePlayer) || live.allies[0];
  const playerDead = Boolean(mePlayer?.isDead === true);

  // Pivote de condición de victoria con estabilidad de 20 s (4.4)
  const wc = selectWinCondition(live, mode);
  if (memory.pivot === null) {
    memory.pivot = wc.pivotKind;
    memory.pivotCandidate = null;
    memory.pivotSince = t;
  } else if (wc.pivotKind !== memory.pivot) {
    if (memory.pivotCandidate !== wc.pivotKind) {
      memory.pivotCandidate = wc.pivotKind;
      memory.pivotSince = t;
    } else if (t - memory.pivotSince >= 20) {
      memory.pivot = wc.pivotKind;
      memory.pivotCandidate = null;
      memory.pivotSince = t;
    }
  } else {
    memory.pivotCandidate = null;
  }

  const activePivotKind = memory.pivot;
  const pivotChamp = wc.pivotChampion;
  const pivotIsPlayer = Boolean(pivotChamp?.isActivePlayer);
  const pivotIconUrl = pivotChamp
    ? pivotChamp.iconUrl ||
      getChampionIconUrl(resolveChampion(pivotChamp.championName, { warn: false })?.id || pivotChamp.championName)
    : null;

  // Rachas (4.5)
  const totalBoardKills = allPlayers.reduce((s, p) => s + p.kills, 0);
  const useKillEvents = Boolean(
    live.telemetry &&
      totalBoardKills > 0 &&
      live.telemetry.kills.length >= 0.8 * totalBoardKills
  );
  const enemyStreakPlayer =
    live.enemies.find((p) => !p.isDead && isPlayerOnStreak(p, live, useKillEvents)) || null;
  const playerOnStreak = Boolean(mePlayer && isPlayerOnStreak(mePlayer, live, useKillEvents));

  const dr = clock.dragonIn;
  const ba = clock.baronIn;
  const scaleDelta = matchup?.scaleDelta ?? 0;
  const pickScore = matchup?.ally.scores.pick ?? 0;
  const isAhead = gameState === 'ahead';
  const isBehind = gameState === 'behind';
  const enemyBuffActive = clock.enemyBaronBuffSec > 0 || clock.enemyElderBuffSec > 0;
  const allySoulPoint = clock.allySoulPoint;
  const enemySoulPoint = clock.enemySoulPoint;

  // Catálogo de 22 jugadas (4.5)
  const candidates: CandidatePlay[] = [];
  const push = (id: PlayId, utility: number, critical = false) => {
    candidates.push({ id, family: PLAY_FAMILY[id], utility, critical });
  };

  if (enemyBuffActive || clock.allyInhibsDown > 0) {
    const u =
      72 +
      (clock.enemyElderBuffSec > 0 ? 14 : 0) +
      (clock.enemyBaronBuffSec > 0 ? 8 : 0) +
      (clock.enemyBaronBuffSec > 0 && clock.allyInhibsDown > 0 ? 6 : 0) -
      (adv >= 2 ? 22 : 0);
    push('defend_base', u, enemyBuffActive && adv < 2);
  }

  if (adv <= -1 && win >= 8) {
    push('give_ground', 62 + 12 * Math.min(2, -adv - 1), adv <= -2);
  }

  if (adv >= 3 && stable >= 25 && t >= 1500 && clock.enemyInhibsDown > 0) {
    push('close_game', 98);
  }

  if (
    adv >= 1 &&
    near(ba, 0) &&
    allyAlive >= 4 &&
    win >= 30 &&
    (mode === 'team' || jgDead)
  ) {
    push('convert_baron', 70 + 8 * (adv - 1) + (jgDead ? 8 : 0));
  }

  if (adv >= 1 && near(dr, 0) && win >= 15) {
    push(
      'convert_dragon',
      65 + 6 * (adv - 1) + (jgDead ? 5 : 0) + (allySoulPoint ? 14 : 0) + (enemySoulPoint ? 10 : 0)
    );
  }

  if (adv >= 1 && win >= 18) {
    push('convert_tower', 66 + 6 * (adv - 1) + (win >= 35 ? 4 : 0));
  }

  if (clock.allyElderBuffSec >= 25) {
    push('elder_push', 86);
  }

  if (clock.allyBaronBuffSec >= 30) {
    push('baron_lanes', 80 + (isAhead ? 4 : 0) - (adv <= -2 ? 25 : 0));
  }

  if (enemySoulPoint && near(dr, 90) && adv > -2) {
    push('deny_soul', 78);
  }

  if (allySoulPoint && near(dr, 90) && adv > -2) {
    push('secure_soul', 76);
  }

  if ((near(dr, 90) || near(ba, 90)) && adv === 0 && !allySoulPoint && !enemySoulPoint) {
    push('setup_objective', isBehind ? 52 : 60);
  }

  if (
    (near(dr, 60) || near(ba, 60)) &&
    !enemySoulPoint &&
    adv > -3 &&
    (isBehind || adv < 0)
  ) {
    push('cross_map', 63 + (scaleDelta >= 15 ? 6 : 0) + (adv < 0 ? 4 : 0));
  }

  if (
    gamePhase === 'mid' &&
    adv === 0 &&
    (role === 'TOP' || role === 'MIDDLE' || role === 'BOTTOM') &&
    !near(dr, 60) &&
    !near(ba, 60)
  ) {
    push('side_farm', mode === 'soloq' ? 61 : 50);
  }

  if (enemyStreakPlayer && isBehind && adv >= 0) {
    push('hunt_streak', 59 + (pickScore >= 60 ? 5 : 0) + (mode === 'soloq' ? 3 : 0));
  }

  if (playerOnStreak && adv <= 0) {
    push('guard_streak', 54 + (isBehind ? 6 : 0));
  }

  if (scaleDelta >= 15 && gamePhase !== 'late' && !isAhead) {
    push('scale_safe', 57);
  }

  if (scaleDelta <= -15 && gamePhase !== 'late' && !isBehind && adv >= 0) {
    push('force_tempo', 57);
  }

  if (gamePhase === 'late' && mode === 'soloq' && activePivotKind === 'pure1v9' && adv >= 0) {
    push('late_second_wave', 62);
  }

  if (activePivotKind === 'ally_carry' || activePivotKind === 'protect_carry') {
    push('play_carry', 52 + (gamePhase === 'late' ? 6 : 0));
  }

  if (isAhead && gamePhase !== 'early' && adv >= 0) {
    push('close_lanes', 58);
  }

  push('tempo_waves', 42);
  push('vision_first', 41);

  candidates.sort((a, b) => b.utility - a.utility || a.id.localeCompare(b.id));
  const top = candidates[0];

  // Contexto de texto
  const targetIsBaron = near(ba, 90) && (!near(dr, 90) || (ba ?? Infinity) <= (dr ?? Infinity));
  const objName: 'Dragón' | 'Barón' = targetIsBaron ? 'Barón' : 'Dragón';
  const oppLane: 'TOP' | 'BOT' = targetIsBaron ? 'BOT' : 'TOP';
  const enemyOuterLostKnown = (live.telemetry?.turretsLost || []).some(
    (s) => s.owner === 'enemy' && s.lane === oppLane && s.tier === 'outer'
  );
  const hasLaneInfo = (live.telemetry?.turretsLost || []).some((s) => s.lane !== null);
  const crossLane: 'Top' | 'Bot' | null =
    hasLaneInfo && !enemyOuterLostKnown ? (oppLane === 'TOP' ? 'Top' : 'Bot') : null;

  const textCtx: PlayTextCtx = {
    mode,
    objName,
    crossLane,
    pivotName: pivotChamp?.championName ?? null,
    pivotIsPlayer,
  };

  // Histéresis (4.6)
  const cur = memory.active ? candidates.find((c) => c.id === memory.active) || null : null;

  let activeChanged = false;
  if (!memory.active) {
    memory.active = top.id;
    memory.since = t;
    memory.challenger = null;
    memory.invalidSince = null;
    activeChanged = true;
  } else if (top.critical && (!cur || !cur.critical)) {
    memory.active = top.id;
    memory.since = t;
    memory.challenger = null;
    memory.invalidSince = null;
    activeChanged = true;
  } else if (!cur) {
    if (memory.invalidSince === null) {
      memory.invalidSince = t;
    } else if (t - memory.invalidSince >= 2) {
      memory.active = top.id;
      memory.since = t;
      memory.challenger = null;
      memory.invalidSince = null;
      activeChanged = true;
    }
  } else {
    memory.invalidSince = null;
    if (top.id === cur.id || top.utility - cur.utility < 8) {
      memory.challenger = null;
    } else {
      if (memory.challenger !== top.id) {
        memory.challenger = top.id;
        memory.challengerSince = t;
      } else if (t - memory.since >= 12 && t - memory.challengerSince >= 4) {
        memory.active = top.id;
        memory.since = t;
        memory.challenger = null;
        activeChanged = true;
      }
    }
  }

  const activeId = memory.active || top.id;
  const activeCand = candidates.find((c) => c.id === activeId) || top;

  if (activeChanged || !memory.frozenText) {
    memory.frozenText = buildMacroPlay(activeId, textCtx);
    memory.alternatives = pickAlternatives(candidates, activeId, activeCand.utility, textCtx);
    memory.alternativesSince = t;
  } else if (t - memory.alternativesSince >= 12) {
    memory.alternatives = pickAlternatives(candidates, activeId, activeCand.utility, textCtx);
    memory.alternativesSince = t;
  }

  memory.lastTime = t;

  // Alertas (4.7)
  let alert: BrainAlert | null = null;
  if (clock.enemyElderBuffSec > 0) {
    alert = { kind: 'enemy_elder', tone: 'danger', text: 'Ancestral rival activo' };
  } else if (clock.enemyBaronBuffSec > 0) {
    alert = { kind: 'enemy_baron', tone: 'danger', text: 'Barón rival activo' };
  } else if (numbers && adv < 0) {
    alert = {
      kind: 'numbers_down',
      tone: 'danger',
      text: trunc(`Inferioridad ${numbers.label}`, 40),
    };
  } else if (clock.allyInhibsDown > 0) {
    alert = { kind: 'base_open', tone: 'danger', text: 'Inhibidor aliado caído' };
  } else if (enemySoulPoint) {
    alert = { kind: 'enemy_soul_point', tone: 'danger', text: 'Rival a un dragón del alma' };
  } else if (enemyStreakPlayer) {
    alert = {
      kind: 'enemy_streak',
      tone: 'danger',
      text: trunc(`${enemyStreakPlayer.championName} en racha`, 40),
    };
  } else if (clock.allyElderBuffSec > 0) {
    alert = { kind: 'ally_elder', tone: 'good', text: 'Ancestral aliado activo' };
  } else if (clock.allyBaronBuffSec > 0) {
    alert = { kind: 'ally_baron', tone: 'good', text: 'Barón aliado activo' };
  }

  const dataQuality: TacticalBrainSnapshot['dataQuality'] =
    hasAllIsDead && epicSeen ? 'full' : 'partial';

  const snapshot: TacticalBrainSnapshot = {
    level,
    mode,
    gamePhase,
    gameState,
    momentumScore,
    numbers,
    pivot: {
      kind: activePivotKind,
      championName: pivotChamp?.championName ?? null,
      iconUrl: pivotIconUrl,
    },
    primaryPlay: level === 'context' ? null : memory.frozenText,
    alternatives: level === 'context' ? [] : memory.alternatives,
    alert,
    playerDead,
    dataQuality,
  };

  return { snapshot, memory };
}

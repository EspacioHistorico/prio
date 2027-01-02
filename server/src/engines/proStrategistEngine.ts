import type {
  CompMatchup,
  FormationLaneSlot,
  GamePhaseLabel,
  LiveGameState,
  PhasePlaybookCard,
  ProFormationId,
  ProStrategistSnapshot,
  Role,
  TabHudMode,
  TacticalBrainSnapshot,
} from '../../../shared/types.js';
import { computeObjectiveClock } from './objectiveClock.js';
import { buildLiveMomentCall, evaluateTeammates } from './proKnowledgeBase.js';
import { computePowerDiff } from './winCondition.js';

export interface ProStrategistInput {
  live: LiveGameState;
  role: Role;
  mode: TabHudMode;
  brain?: TacticalBrainSnapshot | null;
  matchup?: CompMatchup | null;
}

type LaneId = FormationLaneSlot['lane'];

function getRoleDuty(
  phase: GamePhaseLabel,
  state: 'ahead' | 'even' | 'behind',
  role: Role
): string {
  const duties: Record<GamePhaseLabel, Record<'ahead' | 'even' | 'behind', Record<Role, string>>> = {
    early: {
      ahead: {
        TOP: 'Empujar 3 oleadas, cobrar placas antes del min 14 y cuidar el lado del jungla rival.',
        JUNGLE: 'Invadir el cuadrante donde tus líneas tienen prioridad y asegurar Larvas o Dragón.',
        MIDDLE: 'Mover primero al río para acompañar escaramuzas y castigar la torre rival.',
        BOTTOM: 'Presionar bajo torre para placas seguras y rotar al primer Dragón con prioridad.',
        UTILITY: 'Controlar visión profunda en río y acompañar al jungla en el primer objetivo.',
      },
      even: {
        TOP: 'Intercambios medidos cerca de tus súbditos y reset con oro de componente clave.',
        JUNGLE: 'Completar ruta limpia y jugar por la línea con mejor control de masas.',
        MIDDLE: 'Empujar antes de moverse al río; cuidar visión en el flanco min 3:00–3:30.',
        BOTTOM: 'Buscar nivel 2 antes que el rival y sostener el farmeo sin forzar trades largos.',
        UTILITY: 'Garantizar visión en río antes de cada objetivo y proteger los resets del tirador.',
      },
      behind: {
        TOP: 'Congelar la oleada cerca de tu torre y priorizar XP segura sobre súbditos riesgosos.',
        JUNGLE: 'Evitar duelos 1v1 en río y responder en el lado opuesto del jungla rival.',
        MIDDLE: 'Limpiar oleadas desde rango, comprar defensa ligera y llegar entero al nivel 6.',
        BOTTOM: 'Ceder placas peligrosas en vez de morir; priorizar el pico del primer ítem.',
        UTILITY: 'Proteger al tirador en torre y ahorrar visión para evitar dives en el río.',
      },
    },
    mid: {
      ahead: {
        TOP: 'Presionar la línea opuesta al objetivo próximo y atraer a dos rivales para abrir 4v3.',
        JUNGLE: 'Cuidar la espalda del side-laner fuerte y asegurar visión 60 s antes de cada épico.',
        MIDDLE: 'Controlar la ola lateral sin arriesgar recompensa; rotar primero a peleas cortas.',
        BOTTOM: 'Rotar a Mid tras caer la primera torre para farmear seguro y golpear estructuras.',
        UTILITY: 'Acompañar al tirador en Mid y colocar visión profunda en la jungla enemiga.',
      },
      even: {
        TOP: 'Empujar lateral antes de agrupar y llegar al objetivo con la oleada ya avanzada.',
        JUNGLE: 'Negar visión en la entrada de la fosa 45–60 s antes del épico.',
        MIDDLE: 'Evitar el ARAM constante en Mid: atrapar la ola lateral suma oro y XP propios.',
        BOTTOM: 'Mantenerse en Mid para limpiar rápido y sumarse primero a peleas por Dragón.',
        UTILITY: 'Rotar con el jungla para asegurar control de visión en el lado del próximo épico.',
      },
      behind: {
        TOP: 'Empujar lateral solo hasta la mitad del mapa; cobrar torre lejana si el rival toma Dragón.',
        JUNGLE: 'Buscar cazas 3v1 sobre rivales aislados con recompensa en vez de pelear 5v5 de frente.',
        MIDDLE: 'Limpiar oleadas rápido para frenar asedios y esperar el error de posición rival.',
        BOTTOM: 'Priorizar oleadas seguras bajo torre y completar 2–3 ítems antes de pelear largo.',
        UTILITY: 'Visión defensiva en tu propia jungla para evitar emboscadas en rotaciones.',
      },
    },
    late: {
      ahead: {
        TOP: 'Mantener presión sincronizada en línea lateral mientras el equipo asedia con Barón.',
        JUNGLE: 'Permanecer vivo para asegurar Castigo en Barón o Ancestral sin persecuciones largas.',
        MIDDLE: 'Empujar dos oleadas a la vez y acompañar al grupo antes de cada cierre de base.',
        BOTTOM: 'Pegar a estructuras con oleada de cañón; evitar adelantarse sin la línea frontal.',
        UTILITY: 'Cubrir flancos con visión fresca y proteger al carry principal durante todo el asedio.',
      },
      even: {
        TOP: 'No mostrarse solo en el extremo opuesto cuando Barón o Ancestral siguen vivos.',
        JUNGLE: 'Priorizar vida alta y presencia en la fosa; una baja tardía entrega el objetivo.',
        MIDDLE: 'Jugar cerca del equipo y esperar el primer error enemigo antes de comprometer todo.',
        BOTTOM: 'Reset simultáneo con el equipo para llegar con ítems completos al épico decisivo.',
        UTILITY: 'Mantener control de arbustos en entradas de río antes de cada pelea final.',
      },
      behind: {
        TOP: 'Acompañar la defensa de inhibidores y buscar un flanco claro si el rival se separa.',
        JUNGLE: 'Resguardar la fosa o buscar un robo solo cuando el equipo puede seguir la pelea.',
        MIDDLE: 'Despejar oleadas potenciadas desde rango para alargar la partida hasta igualar ítems.',
        BOTTOM: 'Paciencia en base: una sola pelea limpia bajo torre da la vuelta completa.',
        UTILITY: 'Guardar todo el control de masas para proteger al carry más fuerte en la defensa.',
      },
    },
  };
  return duties[phase][state][role];
}

function buildPhasePlaybook(
  phase: GamePhaseLabel,
  state: 'ahead' | 'even' | 'behind',
  mode: TabHudMode,
  role: Role
): PhasePlaybookCard {
  const roleDuty = getRoleDuty(phase, state, role);

  if (phase === 'early') {
    if (state === 'ahead') {
      return {
        phase: 'early',
        timeRange: '0:00 – 14:00',
        title: 'Snowball controlado y placas',
        objectiveFocus: 'Placas de torre antes del min 14 y primer Dragón / Larvas.',
        wavesRule: 'Slow push de 3 oleadas para estrellar en torre, cobrar placa y resetear con ventaja.',
        mapRule: 'Aprovechar prioridad de línea para acompañar al jungla en río e invasiones seguras.',
        fightRule:
          mode === 'soloq'
            ? 'Proteger tu recompensa: evitar peleas 1v2 sin visión del jungla rival.'
            : 'Coordinar el lado fuerte del mapa para abrir la primera torre exterior.',
        roleDuty,
      };
    }
    if (state === 'behind') {
      return {
        phase: 'early',
        timeRange: '0:00 – 14:00',
        title: 'Frenar el sangrado y escalar',
        objectiveFocus: 'XP segura, nivel 6 y primer componente defensivo.',
        wavesRule: 'Freeze cerca de tu torre; ceder súbditos peligrosos vale más que perder dos oleadas muerto.',
        mapRule: 'Intercambiar el lado opuesto si el rival agrupa temprano en el primer objetivo.',
        fightRule: 'Evitar escaramuzas forzadas en desventaja numérica o de nivel; esperar powerspikes.',
        roleDuty,
      };
    }
    return {
      phase: 'early',
      timeRange: '0:00 – 14:00',
      title: 'Tempo limpio de oleadas y río',
      objectiveFocus: 'Primer reset con ventaja de ítem y control de río.',
      wavesRule: 'Empujar la ola antes de rotar al río para no perder oro ni experiencia en línea.',
      mapRule: 'Visión defensiva entre min 3:00 y 3:30 en el acceso habitual del jungla rival.',
      fightRule: 'Elegir intercambios cortos solo cuando el rival gasta su habilidad clave.',
      roleDuty,
    };
  }

  if (phase === 'mid') {
    if (state === 'ahead') {
      return {
        phase: 'mid',
        timeRange: '14:00 – 25:00',
        title: 'Apertura de mapa y presión lateral',
        objectiveFocus: 'Torres exteriores, control de jungla rival y ventaja hacia Alma/Barón.',
        wavesRule: 'Rotación ADC + Support a Mid tras la primera torre; presión constante en laterales.',
        mapRule: 'Visión profunda en entradas enemigas 60 s antes de cada Dragón o Barón.',
        fightRule:
          mode === 'soloq'
            ? 'Cada baja rival se convierte en torre o campamentos enemigos de oro seguro.'
            : 'Doble presión lateral para forzar respuestas divididas y ganar peleas en superioridad.',
        roleDuty,
      };
    }
    if (state === 'behind') {
      return {
        phase: 'mid',
        timeRange: '14:00 – 25:00',
        title: 'Cambio de mapa y caza de recompensas',
        objectiveFocus: 'Torres lejanas por objetivos imposibles y frenar el avance a inhibidores.',
        wavesRule: 'Empujar laterales solo hasta el río y regresar a limpiar oleadas bajo torre.',
        mapRule: 'Si el rival asegura Dragón o Heraldo, cobrar 2 oleadas y torre en el lado opuesto.',
        fightRule:
          mode === 'soloq'
            ? 'Evitar peleas 5v5 perdidas: priorizar recompensas aisladas (3v1) y oro seguro.'
            : 'Defensa compacta bajo torre y emboscadas con visión defensiva sobre el carry rival.',
        roleDuty,
      };
    }
    return {
      phase: 'mid',
      timeRange: '14:00 – 25:00',
      title: 'Romper el empate por visión y lados',
      objectiveFocus: 'Visión temprana 45–60 s antes del próximo Dragón o torre central.',
      wavesRule: 'Preparar olas laterales antes de agrupar para evitar el ARAM improductivo en Mid.',
      mapRule: 'Moverse primero hacia el lado del próximo épico con resets coordinados.',
      fightRule: 'Buscar ventaja numérica (5v4) antes de comprometer la fosa del objetivo.',
      roleDuty,
    };
  }

  // Late game (25:00+)
  if (state === 'ahead') {
    return {
      phase: 'late',
      timeRange: '25:00+',
      title: 'Cierre disciplinado con Barón o Alma',
      objectiveFocus: 'Barón Nashor, Alma de Dragón o Dragón Ancestral con oleadas sincronizadas.',
      wavesRule: 'Sincronizar dos líneas a la vez antes de empujar inhibidor; no forzar sin cañón.',
      mapRule: 'Cero paseos solitarios sin visión; resets simultáneos antes de la pelea decisiva.',
      fightRule: 'Jugar cerca del carry principal y transformar cada baja en estructura inmediata.',
      roleDuty,
    };
  }
  if (state === 'behind') {
    return {
      phase: 'late',
      timeRange: '25:00+',
      title: 'Paciencia en base: una pelea remonta todo',
      objectiveFocus: 'Negar asedios, limpiar oleadas potenciadas y esperar el error rival.',
      wavesRule: 'Limpiar súbditos con seguridad desde rango para evitar que caiga el nexo gratis.',
      mapRule: 'Mantenerse compacto cerca de torres internas y cubrir flancos con visión defensiva.',
      fightRule: 'Una sola pelea ganada bajo torre o sobre un carry aislado iguala la partida entera.',
      roleDuty,
    };
  }
  return {
    phase: 'late',
    timeRange: '25:00+',
    title: 'Control de fosa y disciplina final',
    objectiveFocus: 'Barón Nashor o Dragón Ancestral como condición directa de cierre.',
    wavesRule: 'Empujar lo justo para no ceder torre gratis sin alejarse demasiado del equipo.',
    mapRule: 'No mostrarse solo en línea lejana con épicos vivos en el mapa.',
    fightRule: 'Esperar el primer error de posición rival antes de comprometer toda la pelea.',
    roleDuty,
  };
}

function buildFormationLanes(
  id: ProFormationId,
  role: Role
): FormationLaneSlot[] {
  const playerLaneFor131: LaneId =
    role === 'TOP'
      ? 'TOP'
      : role === 'MIDDLE'
        ? 'BOT'
        : role === 'JUNGLE'
          ? 'JUNGLE'
          : 'MID';

  const playerLaneForLaning: LaneId =
    role === 'TOP'
      ? 'TOP'
      : role === 'JUNGLE'
        ? 'JUNGLE'
        : role === 'MIDDLE'
          ? 'MID'
          : 'BOT';

  switch (id) {
    case 'base_defense_05':
      return [
        { lane: 'TOP', alliesCount: 0, label: 'Limpiar al llegar', isPlayerHere: false },
        { lane: 'MID', alliesCount: 5, label: 'Base agrupada', isPlayerHere: true },
        { lane: 'BOT', alliesCount: 0, label: 'Limpiar al llegar', isPlayerHere: false },
        { lane: 'JUNGLE', alliesCount: 0, label: 'Sin visión segura', isPlayerHere: false },
      ];
    case 'baron_push_131':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Presión lateral', isPlayerHere: playerLaneFor131 === 'TOP' },
        { lane: 'MID', alliesCount: 3, label: 'Núcleo con Barón', isPlayerHere: playerLaneFor131 === 'MID' },
        { lane: 'BOT', alliesCount: 1, label: 'Presión lateral', isPlayerHere: playerLaneFor131 === 'BOT' },
        { lane: 'JUNGLE', alliesCount: 0, label: 'Respaldo cercano', isPlayerHere: playerLaneFor131 === 'JUNGLE' },
      ];
    case 'lane_stabilize_safe':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Freeze seguro', isPlayerHere: playerLaneForLaning === 'TOP' },
        { lane: 'MID', alliesCount: 1, label: 'Farm bajo torre', isPlayerHere: playerLaneForLaning === 'MID' },
        { lane: 'BOT', alliesCount: 2, label: 'XP segura 2v2', isPlayerHere: playerLaneForLaning === 'BOT' },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Cobertura lado débil', isPlayerHere: playerLaneForLaning === 'JUNGLE' },
      ];
    case 'lane_control_112':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Slow push / placas', isPlayerHere: playerLaneForLaning === 'TOP' },
        { lane: 'MID', alliesCount: 1, label: 'Prio al río', isPlayerHere: playerLaneForLaning === 'MID' },
        { lane: 'BOT', alliesCount: 2, label: 'Control nivel 2', isPlayerHere: playerLaneForLaning === 'BOT' },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Río / Larvas', isPlayerHere: playerLaneForLaning === 'JUNGLE' },
      ];
    case 'crossmap_comeback':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Cambio de mapa', isPlayerHere: role === 'TOP' },
        { lane: 'MID', alliesCount: 3, label: 'Defensa compacta', isPlayerHere: role === 'MIDDLE' || role === 'BOTTOM' || role === 'UTILITY' },
        { lane: 'BOT', alliesCount: 0, label: 'Ceder si es 3v5', isPlayerHere: false },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Visión defensiva', isPlayerHere: role === 'JUNGLE' },
      ];
    case 'split_140':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Lado opuesto', isPlayerHere: role === 'TOP' },
        { lane: 'MID', alliesCount: 3, label: 'Presión central', isPlayerHere: role === 'MIDDLE' || role === 'BOTTOM' || role === 'UTILITY' },
        { lane: 'BOT', alliesCount: 0, label: 'Preparar ola', isPlayerHere: false },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Sombra y visión', isPlayerHere: role === 'JUNGLE' },
      ];
    case 'split_131':
      return [
        { lane: 'TOP', alliesCount: 1, label: 'Empuje lateral', isPlayerHere: playerLaneFor131 === 'TOP' },
        { lane: 'MID', alliesCount: 2, label: 'Control central', isPlayerHere: playerLaneFor131 === 'MID' },
        { lane: 'BOT', alliesCount: 1, label: 'Empuje lateral', isPlayerHere: playerLaneFor131 === 'BOT' },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Conector / visión', isPlayerHere: playerLaneFor131 === 'JUNGLE' },
      ];
    case 'group_50_objective':
    default:
      return [
        { lane: 'TOP', alliesCount: 0, label: 'Ola empujada antes', isPlayerHere: false },
        { lane: 'MID', alliesCount: 4, label: 'Control de objetivo', isPlayerHere: role !== 'JUNGLE' },
        { lane: 'BOT', alliesCount: 0, label: 'Ola empujada antes', isPlayerHere: false },
        { lane: 'JUNGLE', alliesCount: 1, label: 'Fosa / visión', isPlayerHere: role === 'JUNGLE' },
      ];
  }
}

export function evaluateProStrategist(input: ProStrategistInput): ProStrategistSnapshot {
  const { live, role, mode, brain, matchup } = input;
  const gameMinutes = Math.max(0, Math.floor(live.gameTime / 60));
  const activePhase: GamePhaseLabel =
    live.gameTime < 840 ? 'early' : live.gameTime < 1500 ? 'mid' : 'late';

  const rawPower = computePowerDiff(live);
  const gameState: 'ahead' | 'even' | 'behind' =
    brain?.gameState ?? (rawPower >= 8 ? 'ahead' : rawPower <= -8 ? 'behind' : 'even');

  const clock = computeObjectiveClock(live.telemetry, live.gameTime);

  // Select pro formation dynamically from live match state
  let formationId: ProFormationId;
  let code: string;
  let name: string;
  let why: string;

  if (clock.enemyBaronBuffSec > 0 || clock.enemyElderBuffSec > 0 || clock.allyInhibsDown > 0) {
    formationId = 'base_defense_05';
    code = '0-5';
    name = 'Defensa 0-5 · Base y limpieza de oleadas';
    why =
      clock.enemyElderBuffSec > 0
        ? 'Ancestral rival activo: defender juntos reduce el riesgo de derrota directa.'
        : clock.enemyBaronBuffSec > 0
          ? 'Barón rival activo: aguantar bajo torre y limpiar súbditos niega su ventaja.'
          : 'Inhibidor aliado caído: sostener la base hasta recuperar oleadas.';
  } else if (clock.allyBaronBuffSec >= 25) {
    formationId = 'baron_push_131';
    code = '1-3-1';
    name = 'Empuje 1-3-1 · Barón sincronizado';
    why = 'Barón aliado activo: potenciar dos o tres oleadas a la vez abre más torres que cinco juntos.';
  } else if (activePhase === 'early' && gameState === 'behind') {
    formationId = 'lane_stabilize_safe';
    code = '1-1-2';
    name = 'Contención 1-1-2 · Freeze y XP segura';
    why = 'Inicio en desventaja: sostener las líneas y llegar entero al primer ítem frena el snowball.';
  } else if (activePhase === 'early') {
    formationId = 'lane_control_112';
    code = '1-1-2';
    name = 'Control 1-1-2 · Tempo de oleadas y río';
    why = 'Fase de líneas: la prioridad de oleada define Larvas, placas y primer Dragón.';
  } else if (
    (brain?.alert?.kind === 'enemy_soul_point' || clock.allySoulPoint || clock.enemySoulPoint) &&
    gameState !== 'behind'
  ) {
    formationId = 'group_50_objective';
    code = '5-0';
    name = 'Agrupación 5-0 · Control de fosa y alma';
    why = 'Punto de alma cercano: controlar la zona de Dragón en grupo decide la partida.';
  } else if (gameState === 'behind') {
    formationId = 'crossmap_comeback';
    code = '1-4';
    name = 'Remontada 1-4 · Cambio de mapa y recompensas';
    why = 'En desventaja conviene intercambiar torres lejanas y buscar recompensas aisladas.';
  } else if (
    matchup?.ally.primary === 'splitpush' ||
    (mode === 'soloq' && (role === 'TOP' || role === 'MIDDLE'))
  ) {
    if (gameState === 'ahead') {
      formationId = 'split_131';
      code = '1-3-1';
      name = 'Formación 1-3-1 · Doble presión lateral';
      why = 'Con ventaja en mid/late, abrir dos líneas obliga al rival a dividirse.';
    } else {
      formationId = 'split_140';
      code = '1-4-0';
      name = 'Formación 1-4-0 · Presión en lado opuesto';
      why = 'Evita el ARAM en Mid: oro y experiencia seguros en lateral mientras el equipo contiene.';
    }
  } else {
    formationId = 'group_50_objective';
    code = '5-0';
    name = 'Agrupación 5-0 · Visión 60 s y pelea ordenada';
    why = 'Preparar la zona del próximo épico antes que el rival da ventaja de posición.';
  }

  const allPhases = {
    early: buildPhasePlaybook('early', gameState, mode, role),
    mid: buildPhasePlaybook('mid', gameState, mode, role),
    late: buildPhasePlaybook('late', gameState, mode, role),
  };

  const stateVerdict =
    gameState === 'ahead'
      ? activePhase === 'late'
        ? 'Ventaja clara: cerrar con disciplina'
        : 'Por delante: acelerar mapa y torres'
      : gameState === 'behind'
        ? activePhase === 'late'
          ? 'En desventaja: paciencia en base y pick clave'
          : 'Remontada: frenar sangrado y cambiar mapa'
        : 'Partida pareja: visión y oleadas deciden';

  const nextPhasePreview =
    activePhase === 'early'
      ? 'Al min 14: caen las placas → rotación ADC+Sup a Mid y formación 1-4-0 / 1-3-1.'
      : activePhase === 'mid'
        ? 'Al min 25+: cada muerte cuesta Barón o Ancestral → resets simultáneos y cero paseos solos.'
        : 'Recta final: sincronizar dos oleadas con Barón o Ancestral para asegurar el nexo.';

  let proCoachTip: string;
  if (matchup?.clock === 'favors_ally') {
    proCoachTip =
      'El reloj favorece a tu composición: evitar peleas precipitadas al 50% aumenta tu ventaja.';
  } else if (matchup?.clock === 'favors_enemy') {
    proCoachTip =
      'El rival escala mejor con el tiempo: priorizar torres, placas y objetivos antes del minuto 25.';
  } else if (mode === 'soloq' && gameState === 'behind') {
    proCoachTip =
      'En Solo Q desde atrás rinde más farmear lateral y cazar una recompensa aislada que seguir peleas 3v5.';
  } else if (mode === 'soloq') {
    proCoachTip =
      'Regla pro de Solo Q: 15 súbditos equivalen a una kill completa; atrapar olas laterales antes de agrupar.';
  } else {
    proCoachTip =
      'Regla pro de equipo: resetear 45–60 s antes del próximo épico para pelear siempre con ítems recién comprados.';
  }

  const allyEvaluations = evaluateTeammates(live, role);
  const liveMomentCall = buildLiveMomentCall({
    live,
    role,
    gameState,
    allies: allyEvaluations,
  });
  const strongAlly = allyEvaluations.find((a) => a.verdict === 'STRONGSIDE');
  const coldAlly = allyEvaluations.find((a) => a.verdict === 'NO_FORZAR');
  const teamCallSummary =
    strongAlly && coldAlly
      ? `Prioriza jugar con ${strongAlly.championName} (${strongAlly.kda}) · No fuerces en ${coldAlly.championName} (${coldAlly.kda})`
      : strongAlly
        ? `Tu mejor condición de victoria: ${strongAlly.championName} (${strongAlly.kda})`
        : coldAlly
          ? `Evita forzar jugadas en ${coldAlly.championName} (${coldAlly.kda})`
          : 'Equipo parejo: decide el lado según visión y objetivos';

  return {
    activePhase,
    gameMinutes,
    gameState,
    mode,
    role,
    stateVerdict,
    formation: {
      id: formationId,
      code,
      name,
      why,
      lanes: buildFormationLanes(formationId, role),
    },
    currentPlaybook: allPhases[activePhase],
    allPhases,
    nextPhasePreview,
    proCoachTip,
    allyEvaluations,
    liveMomentCall,
    teamCallSummary,
  };
}

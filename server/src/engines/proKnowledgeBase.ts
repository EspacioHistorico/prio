import type {
  AllyCoachEvaluation,
  AllyPlayVerdict,
  LiveCoachMomentCall,
  LiveGameState,
  Role,
} from '../../../shared/types.js';
import { mapPosition } from '../connectors/lcu.js';
import { getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';

interface ProTimeWindow {
  maxSec: number;
  label: string;
  headline: Record<'ahead' | 'even' | 'behind', string>;
  action: Record<'ahead' | 'even' | 'behind', Record<Role, string>>;
  why: string;
  proPrinciple: string;
  urgency: 'high' | 'medium' | 'info';
}

const ROLE_LABELS: Record<Role, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

/**
 * Base de conocimiento macro profesional (LCK / LPL / LEC / Worlds / Challenger)
 * indexada por ventanas de tiempo reales de la Grieta del Invocador.
 */
export const PRO_TIME_WINDOWS: ProTimeWindow[] = [
  {
    maxSec: 179,
    label: '0:00 – 2:59 · Apertura',
    headline: {
      ahead: 'Asegura prioridad de nivel 2 sin gastar hechizos',
      even: 'Control de nivel 2 y primer ward defensivo',
      behind: 'Respeta el nivel 2 rival y protege tu barra de vida',
    },
    action: {
      ahead: {
        TOP: 'Empuja lento para llegar al nivel 2 primero y castiga el último golpe rival.',
        JUNGLE: 'Completa ruta limpia sin gastar Smite innecesario para disputar Escurridizo.',
        MIDDLE: 'Presiona los primeros 3 súbditos cuerpo a cuerpo y coloca ward en río al 2:30.',
        BOTTOM: 'Consigue nivel 2 antes (primera ola + 3 melees de la segunda) y amenaza trade.',
        UTILITY: 'Controla el arbusto lateral y prepara el pico de nivel 2 junto a tu ADC.',
      },
      even: {
        TOP: 'Intercambios cortos solo dentro de tus súbditos; prepara reset limpio.',
        JUNGLE: 'Revisa qué carril tendrá prioridad al 3:15 para elegir el lado del Escurridizo.',
        MIDDLE: 'Últimos golpes limpios y ward preventivo en el costado donde empieza su jungla.',
        BOTTOM: 'Cuenta los 9 súbditos del nivel 2 y posiciona cerca del arbusto.',
        UTILITY: 'Protege la subida al nivel 2 y guarda tu CC para cortar el engage rival.',
      },
      behind: {
        TOP: 'Cede 2–3 súbditos para no perder media vida antes del minuto 3.',
        JUNGLE: 'Haz ruta inversa si tu carril rival tiene prioridad para evitar invasión.',
        MIDDLE: 'Limpia desde rango máximo y mantén la oleada cerca de tu torre.',
        BOTTOM: 'Evita trades largos hasta igualar nivel 2; prioriza experiencia segura.',
        UTILITY: 'Quédate junto al ADC y usa escudos/CC defensivamente.',
      },
    },
    why: 'La primera ventaja de nivel 2 define el control del río y del primer gank (3:15).',
    proPrinciple: 'LCK: la prioridad de las 3 primeras oleadas decide qué lado del mapa domina el jungla.',
    urgency: 'info',
  },
  {
    maxSec: 299,
    label: '3:00 – 4:59 · Escurridizo y primer gank',
    headline: {
      ahead: 'Convierte tu prioridad en Escurridizo o presión en río',
      even: 'Ventana crítica de gank (3:15–3:45)',
      behind: 'Juega seguro en el lado opuesto al jungla rival',
    },
    action: {
      ahead: {
        TOP: 'Si tienes la ola empujada, ayuda al jungla o resetea con ventaja de componente.',
        JUNGLE: 'Disputa Escurridizo donde tus líneas empujan; no pelees sin prioridad.',
        MIDDLE: 'Coloca ward profundo en río y muévete primero si hay escaramuza.',
        BOTTOM: 'Cobra presión sin cruzar la mitad del río sin visión de su jungla.',
        UTILITY: 'Asegura visión en tribush/río antes del minuto 3:30.',
      },
      even: {
        TOP: 'Vigila el minimapa en 3:15: la mayoría de los ganks a Top ocurren aquí.',
        JUNGLE: 'Prioriza gank solo en líneas con CC seguro o empuje enemigo claro.',
        MIDDLE: 'Ladea hacia el lado donde tienes visión y mantén tu escape listo.',
        BOTTOM: 'Empuja lo justo para resetear con componente antes del minuto 5.',
        UTILITY: 'Ward en río a los 3:15 y ping si el jungla enemigo aparece en el otro lado.',
      },
      behind: {
        TOP: 'Mantén la ola pegada a tu torre para volverte ingankeable.',
        JUNGLE: 'Toma el Escurridizo opuesto y evita 1v1 en el río.',
        MIDDLE: 'Juega defensivo y usa tu ward en el acceso del jungla enemigo.',
        BOTTOM: 'Reset seguro en cuanto tengas oro para tu primer componente.',
        UTILITY: 'Guarda visión y habilidades de escape para proteger a tu ADC.',
      },
    },
    why: 'El primer Escurridizo y los resets del minuto 4 preparan la pelea del Dragón y Larvas.',
    proPrinciple: 'Challenger: nunca juegues agresivo sin saber dónde está el jungla rival entre 3:15 y 4:00.',
    urgency: 'medium',
  },
  {
    maxSec: 479,
    label: '5:00 – 7:59 · Primer Dragón y Larvas',
    headline: {
      ahead: 'Asegura primer objetivo épico jugando con tu lado fuerte',
      even: 'Prepara nivel 6 y visión antes del Dragón/Larvas',
      behind: 'Intercambia el objetivo opuesto si no puedes contestar',
    },
    action: {
      ahead: {
        TOP: 'Empuja antes de las Larvas para ser el primero en rotar al foso.',
        JUNGLE: 'Juega en el lado de tu carril ganador para asegurar Dragón o Larvas gratis.',
        MIDDLE: 'Empuja la ola y camina hacia el río antes de que salga el épico.',
        BOTTOM: 'Mantén prioridad para asegurar el primer Dragón con tu jungla.',
        UTILITY: 'Limpia visión enemiga en el Dragón 30–40 s antes de iniciarlo.',
      },
      even: {
        TOP: 'Busca nivel 6 limpio y no regales placas por rotar sin empujar.',
        JUNGLE: 'Decide entre Dragón (escalado de equipo) o Larvas (torres rápidas) según tus líneas.',
        MIDDLE: 'Llega con maná y vida alta al nivel 6 para acompañar la primera pelea.',
        BOTTOM: 'Empuja antes de ayudar al Dragón; perder 2 oleadas no vale un Dragón temprano.',
        UTILITY: 'Coloca pink en el foso del Dragón y controla el arbusto de río.',
      },
      behind: {
        TOP: 'Si el rival hace Dragón, cobra placas o presión en Top.',
        JUNGLE: 'NO contestes un objetivo en inferioridad: cruza el mapa y farmea campamentos rivales.',
        MIDDLE: 'Limpia oleadas para negar placas mientras esperas tu primer ítem.',
        BOTTOM: 'Protege la torre inferior y evita morir intentando robar un Dragón perdido.',
        UTILITY: 'Visión defensiva en tu propia jungla para evitar dives bajo torre.',
      },
    },
    why: 'Las primeras Larvas y el Dragón abren el ritmo de torres y ventaja de oro del mid game.',
    proPrinciple: 'LEC/LPL: si el rival se compromete en Dragón, tu respuesta óptima es cobrar Larvas o placas.',
    urgency: 'medium',
  },
  {
    maxSec: 839,
    label: '8:00 – 13:59 · Últimas placas de torre',
    headline: {
      ahead: 'Cobra placas antes del min 14 y transforma ventaja en primera torre',
      even: 'Asegura tu primer ítem completo y prepara la rotación de mid game',
      behind: 'Protege placas restantes y evita muertes repetidas antes del min 14',
    },
    action: {
      ahead: {
        TOP: 'Usa slow push para estrellar oleadas grandes y llevarte placas seguras.',
        JUNGLE: 'Rodea al carril con ventaja para asegurar primera torre antes del min 14.',
        MIDDLE: 'Empuja y apoya con rotaciones cortas hacia el carril más fuerte.',
        BOTTOM: 'Maximiza placas y resetea antes del min 14 para rotar a Mid.',
        UTILITY: 'Presiona visión profunda para que tu carry cobre placas sin sorpresas.',
      },
      even: {
        TOP: 'Intercambios medidos y cuidado con el Heraldo/Larvas rivales.',
        JUNGLE: 'Cubre el carril más avanzado y prepara visión hacia el Heraldo.',
        MIDDLE: 'Prioriza tu primer ítem completo y evita peleas sin definitiva.',
        BOTTOM: 'Controla el empuje para no regalar placas fáciles.',
        UTILITY: 'Rota al río si tu ADC puede farmear seguro 20 segundos.',
      },
      behind: {
        TOP: 'Si perdiste la ventaja, no fuerces 1v1: farmea con seguridad y espera el min 14.',
        JUNGLE: 'Abandona carriles muy atrás y apoya únicamente donde haya win condition real.',
        MIDDLE: 'Cambia oro por vida: limpiar oleada desde rango evita perder dos torres.',
        BOTTOM: 'Sostén la torre y completa tu primer ítem sin regalar racha.',
        UTILITY: 'Juega defensivo y prioriza visión en accesos de dive.',
      },
    },
    why: 'Las placas desaparecen exactamente al minuto 14:00 (125g cada una).',
    proPrinciple: 'Worlds: el oro de placas + primera torre financia el snowball de los minutos 14–20.',
    urgency: 'medium',
  },
  {
    maxSec: 1199,
    label: '14:00 – 19:59 · Mid Game y rotación Bot → Mid',
    headline: {
      ahead: 'Abre el mapa: ADC/Sup a Mid y presión en laterales',
      even: 'Ordena tus líneas para evitar el ARAM improductivo en Mid',
      behind: 'Cambia torres laterales y caza recompensas aisladas',
    },
    action: {
      ahead: {
        TOP: 'Empuja la línea opuesta al próximo Dragón para estirar al equipo rival.',
        JUNGLE: 'Controla visión enemiga 60 s antes de cada épico junto a tu Support.',
        MIDDLE: 'Toma la línea lateral (evita compartir XP con tu ADC en Mid).',
        BOTTOM: 'Rota a Mid para limpiar rápido y estar cerca de todos los objetivos.',
        UTILITY: 'Acompaña a tu ADC en Mid y domina el cuadrante del próximo Dragón.',
      },
      even: {
        TOP: 'Prepara la ola lateral antes de agrupar y llega con ventaja de tempo.',
        JUNGLE: 'Niega visión enemiga alrededor del río 45–60 s antes del épico.',
        MIDDLE: 'Atrapa olas laterales para sumar oro y experiencia propios.',
        BOTTOM: 'Juega Mid seguro para presionar torre central y llegar rápido al río.',
        UTILITY: 'Coordina wards con el jungla antes de que salga el próximo Dragón.',
      },
      behind: {
        TOP: 'Empuja hasta la mitad del mapa y regresa; cada muerte entrega una torre extra.',
        JUNGLE: 'Busca emboscadas 3v1 sobre el rival más aislado con recompensa.',
        MIDDLE: 'Limpia oleadas desde rango y alarga la partida hacia tu pico de 2–3 ítems.',
        BOTTOM: 'Farm seguro en Mid cerca del Support; evita caminar solo por río.',
        UTILITY: 'Pon visión defensiva en tu propia jungla para frenar emboscadas.',
      },
    },
    why: 'Después del min 14 ya no hay placas y la distribución correcta de oleadas define el oro total.',
    proPrinciple: 'LCK: llevar ADC+Support a Mid mantiene control central mientras el solo-laner escala en lateral.',
    urgency: 'high',
  },
  {
    maxSec: 1499,
    label: '20:00 – 24:59 · Ventana de Barón Nashor',
    headline: {
      ahead: 'Prepara Barón: visión total 60 s antes y cero muertes gratis',
      even: 'Respeta la zona de Barón: una baja aquí entrega el objetivo',
      behind: 'Visión defensiva y caza sobre rivales separados',
    },
    action: {
      ahead: {
        TOP: 'Mantén presión en Bot si tienes TP; obliga a dos rivales a responderte.',
        JUNGLE: 'Protégete y juega alrededor del foso: tu Castigo asegura el snowball.',
        MIDDLE: 'Empuja Mid antes de mover al Barón para que el rival pierda oleadas si contesta.',
        BOTTOM: 'Reset simultáneo antes de preparar Barón con tu equipo.',
        UTILITY: 'Limpia y controla los arbustos de entrada a la fosa superior.',
      },
      even: {
        TOP: 'No te muestres en Bot sin Teleport cuando Barón está vivo.',
        JUNGLE: 'Evita peleas 50/50 sin ventaja numérica ni visión profunda.',
        MIDDLE: 'Juega cerca del núcleo y espera el primer error enemigo.',
        BOTTOM: 'Mantén posición trasera en río; morir tarde regala el Barón.',
        UTILITY: 'Controla el arbusto pixel y entradas desde la jungla rival.',
      },
      behind: {
        TOP: 'No empujes lejos si el rival desaparece del minimapa.',
        JUNGLE: 'Mantén visión en Barón y busca robo solo si tu equipo puede aprovecharlo.',
        MIDDLE: 'Despeja oleadas rápido para evitar que te asedien gratis.',
        BOTTOM: 'Farm seguro y espera el error en el foso de Barón.',
        UTILITY: 'Visión defensiva para no caer en emboscadas rumbo al río.',
      },
    },
    why: 'Desde el minuto 20 un solo error en el lado inferior o una muerte suelta abre el Barón Nashor.',
    proPrinciple: 'Worlds: el 70% de los Barones nacen de una ventaja numérica previa, no de un 5v5 forzado.',
    urgency: 'high',
  },
  {
    maxSec: Number.POSITIVE_INFINITY,
    label: '25:00+ · Late Game decisivo',
    headline: {
      ahead: 'Cierre disciplinado: sincroniza oleadas con Barón o Ancestral',
      even: 'Una pelea limpia decide la partida: disciplina total',
      behind: 'Paciencia en base: una sola pelea ganada remonta todo',
    },
    action: {
      ahead: {
        TOP: 'Presiona dos líneas sincronizadas con tu equipo antes de entrar a base.',
        JUNGLE: 'Quédate vivo cerca del equipo: tu Castigo cierra el Ancestral/Barón.',
        MIDDLE: 'Evita perseguir kills sin objetivo: golpea inhibidor y nexo.',
        BOTTOM: 'Reset coordinado y ataca torres con oleada de cañón.',
        UTILITY: 'Cubre flancos con visión fresca y protege al carry principal.',
      },
      even: {
        TOP: 'Juega unido antes de cada épico decisivo; no regales pick.',
        JUNGLE: 'Llegar al Ancestral/Barón con vida completa es prioridad absoluta.',
        MIDDLE: 'Espera el primer error enemigo antes de gastar todas tus definitivas.',
        BOTTOM: 'Compra elixir al completar build o antes de la pelea final.',
        UTILITY: 'Guarda todo tu control de masas para proteger al carry.',
      },
      behind: {
        TOP: 'Defiende inhibidores junto al equipo y busca flanco solo si el rival se divide.',
        JUNGLE: 'Juega compactado en base y aguanta hasta igualar ítems clave.',
        MIDDLE: 'Limpia oleadas potenciadas desde rango para ganar tiempo.',
        BOTTOM: 'Una pelea limpia bajo torre da la vuelta completa al juego.',
        UTILITY: 'Visión en entradas de base y peel total sobre tu aliado más fuerte.',
      },
    },
    why: 'En late game los tiempos de reaparición superan los 45 s: cada muerte puede costar el nexo.',
    proPrinciple: 'Challenger: nunca pelees fuera de base sin un objetivo claro o ventaja numérica.',
    urgency: 'high',
  },
];

function roleLabelFor(pos: string): string {
  const mapped = mapPosition(pos);
  return mapped ? ROLE_LABELS[mapped] : pos ? pos.toUpperCase() : 'Aliado';
}

/**
 * Evalúa individualmente a tus 4 compañeros para decidir con quién jugar (Strongside)
 * y a quién NO gankear / no forzar jugadas (No Forzar / Weakside).
 */
export function evaluateTeammates(live: LiveGameState, playerRole: Role): AllyCoachEvaluation[] {
  const minutes = Math.max(1, live.gameTime / 60);
  const others = live.allies.filter((a) => !a.isActivePlayer);
  if (others.length === 0) return [];

  const scored = others.map((ally) => {
    const meta = resolveChampion(ally.championName, { warn: false });
    const kdaDiff = ally.kills - ally.deaths;
    const csPerMin = ally.creepScore / minutes;
    const role = mapPosition(ally.position);
    const csExpected = role === 'UTILITY' ? 1.0 : 5.5;
    const score =
      50 +
      ally.kills * 7 +
      ally.assists * 2.5 -
      ally.deaths * 9 +
      Math.max(-10, Math.min(10, (csPerMin - csExpected) * 3)) +
      (ally.level - (live.activePlayer.level || ally.level)) * 4;

    let verdict: AllyPlayVerdict = 'ESTABLE';
    let badgeText = 'ESTABLE';
    if (score >= 68 || (ally.kills >= 4 && ally.kills >= Math.max(1, ally.deaths) * 2)) {
      verdict = 'STRONGSIDE';
      badgeText = '★ STRONGSIDE';
    } else if (score <= 30 || (ally.deaths >= 4 && ally.deaths >= ally.kills + 3)) {
      if (meta && (meta.archetype === 'tank' || meta.archetype === 'engage') && ally.assists >= 4) {
        verdict = 'WEAKSIDE';
        badgeText = 'UTILIDAD / CC';
      } else {
        verdict = 'NO_FORZAR';
        badgeText = '✕ NO GANKEAR';
      }
    } else if (score <= 46 || (ally.deaths >= 2 && ally.deaths > ally.kills + 1)) {
      verdict = 'WEAKSIDE';
      badgeText = 'WEAKSIDE';
    }

    const rLabel = roleLabelFor(ally.position);
    const kda = `${ally.kills}/${ally.deaths}/${ally.assists}`;
    const isTankOrEngage = Boolean(meta && (meta.archetype === 'tank' || meta.archetype === 'engage'));
    const isScaling = Boolean(meta && meta.tags.includes('scaling'));
    const isSnowball = Boolean(meta && (meta.archetype === 'assassin' || meta.tags.includes('earlyDominant')));
    let advice: string;
    if (verdict === 'STRONGSIDE') {
      advice = isSnowball && meta?.powerspike
        ? `Está en su pico (${meta.powerspike}) con ${kda}: fuerza objetivos y cierra rápido en su lado.`
        : playerRole === 'JUNGLE'
          ? `Juega en su lado: acompaña sus oleadas y aseguren objetivos juntos (${kda}).`
          : playerRole === 'UTILITY'
            ? `Prioriza protegerlo y acompañarlo en peleas: es tu mejor condición de victoria (${kda}).`
            : `Apóyalo en rotaciones y peleas 2v2/3v3: está marcando diferencia (${kda}).`;
    } else if (verdict === 'NO_FORZAR') {
      advice =
        playerRole === 'JUNGLE'
          ? `NO gankees su línea (${kda}): un contragank regala doble kill. Invierte ese tiempo en tu carril fuerte.`
          : `No fuerces peleas para rescatarlo (${kda}): juega alrededor de tus aliados fuertes y escala seguro.`;
    } else if (verdict === 'WEAKSIDE') {
      if (isTankOrEngage && ally.assists >= 4) {
        advice = `Aunque va ${kda}, su iniciación (${meta?.keyThreatSpell || 'CC'}) sigue ganando peleas de objetivos: úsalo en 5v5.`;
      } else if (isScaling && live.gameTime < 960 && meta?.powerspike) {
        advice = `Déjalo farmear seguro hacia su pico (${meta.powerspike}, ${kda}) antes de forzar peleas tempranas.`;
      } else {
        advice =
          kdaDiff < 0
            ? `Déjalo farmear seguro en weakside (${kda}); solo ayuda si hay ventaja clara numérica.`
            : `Va un poco atrás (${kda}): prioriza objetivos seguros en el lado fuerte del mapa.`;
      }
    } else {
      advice = isScaling && live.gameTime < 960 && meta?.powerspike
        ? `Línea sólida (${kda}): protege su farm rumbo a su pico (${meta.powerspike}).`
        : `Línea sólida (${kda}): buen socio para controlar visión y pelear objetivos.`;
    }

    return {
      score,
      eval: {
        championName: meta?.name || ally.championName,
        iconUrl: ally.iconUrl || (meta ? getChampionIconUrl(meta.id) : ''),
        roleLabel: rLabel,
        kda,
        level: ally.level,
        cs: ally.creepScore,
        verdict,
        badgeText,
        advice,
      } satisfies AllyCoachEvaluation,
    };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.eval);
}

/**
 * Genera el consejo vivo que cambia minuto a minuto según el reloj de partida,
 * tu ventaja global y el rendimiento real de cada compañero.
 */
export function buildLiveMomentCall(params: {
  live: LiveGameState;
  role: Role;
  gameState: 'ahead' | 'even' | 'behind';
  allies: AllyCoachEvaluation[];
}): LiveCoachMomentCall {
  const { live, role, gameState, allies } = params;
  const win = PRO_TIME_WINDOWS.find((w) => live.gameTime <= w.maxSec) ?? PRO_TIME_WINDOWS[PRO_TIME_WINDOWS.length - 1];
  const playerMeta = resolveChampion(live.activePlayer.championName, { warn: false });
  const strongAlly = allies.find((a) => a.verdict === 'STRONGSIDE');
  const coldAlly = allies.find((a) => a.verdict === 'NO_FORZAR');

  let headline = win.headline[gameState];
  let action = win.action[gameState][role];
  let urgency = win.urgency;
  const why = playerMeta?.powerspike
    ? `${win.why} Tu pico clave (${playerMeta.name}): ${playerMeta.powerspike}.`
    : win.why;

  if (coldAlly && strongAlly) {
    action = `${action} Prioriza jugar con ${strongAlly.championName} (${strongAlly.kda}) y evita forzar jugadas en ${coldAlly.championName} (${coldAlly.kda}).`;
    urgency = 'high';
  } else if (strongAlly && gameState !== 'behind') {
    headline = `${win.headline[gameState]} · Juega con ${strongAlly.championName}`;
    action = `Conecta tu mapa con ${strongAlly.championName} (${strongAlly.kda}, ${strongAlly.roleLabel}). ${action}`;
  } else if (coldAlly && (role === 'JUNGLE' || role === 'MIDDLE' || role === 'UTILITY')) {
    headline = `No fuerces en ${coldAlly.championName} (${coldAlly.kda}) · Cambia de lado`;
    action = `Evita gastar tiempo o hechizos intentando rescatar a ${coldAlly.championName}. ${action}`;
    urgency = 'high';
  }

  return {
    windowLabel: win.label,
    headline,
    action,
    why,
    proPrinciple: win.proPrinciple,
    urgency,
  };
}

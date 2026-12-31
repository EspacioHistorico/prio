import type {
  AramBuildGuide,
  ArenaAugmentRec,
  ArenaBuildGuide,
  FlashKey,
  LoadoutSpellInfo,
  RunePagePayload,
} from '../../../shared/types.js';
import {
  getChampionIconUrl,
  getItemById,
  getItemIconUrl,
  getPatchVersion,
} from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import { sanitizeMetaForActivePatch } from './metaValidator.js';

function spellIcon(file: string): string {
  return `https://ddragon.leagueoflegends.com/cdn/${getPatchVersion()}/img/spell/${file}`;
}

function itemRef(itemId: number): { itemId: number; name: string; iconUrl: string } {
  const info = getItemById(itemId);
  return {
    itemId,
    name: info.name,
    iconUrl: getItemIconUrl(itemId),
  };
}

function buildAramSpells(
  archetype: string,
  tags: string[],
  flashKey: FlashKey
): { d: LoadoutSpellInfo & { key: 'D' }; f: LoadoutSpellInfo & { key: 'F' }; reason: string } {
  const flashOnD = flashKey === 'D';
  const flash: Omit<LoadoutSpellInfo, 'key'> = {
    id: 4,
    name: 'Destello',
    iconUrl: spellIcon('SummonerFlash.png'),
  };

  const isMeleeEngage =
    archetype === 'tank' ||
    archetype === 'engage' ||
    archetype === 'bruiser' ||
    archetype === 'fighter' ||
    archetype === 'assassin' ||
    archetype === 'skirmisher' ||
    tags.includes('frontline') ||
    tags.includes('assassin');

  const isAdc = archetype === 'marksman';

  let secondary: Omit<LoadoutSpellInfo, 'key'>;
  let reason: string;
  if (isMeleeEngage) {
    secondary = {
      id: 32,
      name: 'Marca (Bola de Nieve)',
      iconUrl: spellIcon('SummonerSnowball.png'),
    };
    reason = 'Iniciación rápida, acceso directo a la backline y esquive táctico en el Abismo.';
  } else if (isAdc) {
    secondary = {
      id: 6,
      name: 'Fantasma',
      iconUrl: spellIcon('SummonerHaste.png'),
    };
    reason = 'Kiteo continuo en peleas 5v5 y reposicionamiento constante en pasillo único.';
  } else {
    secondary = {
      id: 13,
      name: 'Claridad',
      iconUrl: spellIcon('SummonerMana.png'),
    };
    reason = 'Sostenimiento de maná para mantener poke y presión continua sobre la oleada.';
  }

  return flashOnD
    ? {
        d: { ...flash, key: 'D' },
        f: { ...secondary, key: 'F' },
        reason,
      }
    : {
        d: { ...secondary, key: 'D' },
        f: { ...flash, key: 'F' },
        reason,
      };
}

function aramTipsFor(archetype: string, tags: string[]): string[] {
  if (archetype === 'tank' || archetype === 'engage' || tags.includes('frontline')) {
    return [
      'Aporta el ángulo de entrada tras conectar Bola de Nieve, cuidando que tu equipo esté en rango.',
      'En el Abismo no hay base para curarse: administra vida antes de cada pelea de 5v5.',
      'Prioriza ítems de aguante con utilidad de aura (Corazón de Hielo / Solari / Kaenic según daño rival).',
    ];
  }
  if (archetype === 'marksman') {
    return [
      'Evita adelantarte a las reliquias sin cobertura y pega siempre al objetivo más cercano.',
      'Los ítems de robo de vida y cortacuras brillan muchísimo en peleas prolongadas de ARAM.',
      'Usa Fantasma antes de que el frente enemigo cierre la brecha para sostener DPS máximo.',
    ];
  }
  if (archetype === 'assassin' || tags.includes('assassin')) {
    return [
      'Espera a que se gasten los controles duros rivales antes de reactivar la Bola de Nieve.',
      'Aprovecha los arbustos centrales para amenazar flancos y forzar el posicionamiento rival.',
      'Si vas por delante, gasta el oro en el reset justo para mantener ventaja de objeto completo.',
    ];
  }
  return [
    'Limpia la oleada rápido para asegurar reliquias de salud y mantener presión sobre la torre rival.',
    'Gestiona tus tiempos de muerte: no mueras con poco oro si ya puedes completar un pico clave.',
    'Considera Claridad o ítems de regeneración para sostener peleas largas sin quedarte seco.',
  ];
}

export function buildAramGuide(
  champRef: string | number,
  flashKey: FlashKey = 'F'
): AramBuildGuide | null {
  const rawMeta = resolveChampion(champRef, { warn: false });
  if (!rawMeta) return null;
  const { meta } = sanitizeMetaForActivePatch(rawMeta);
  const patch = getPatchVersion();

  const starterIds =
    meta.damageType === 'AP'
      ? [3112, 1001]
      : meta.archetype === 'tank'
        ? [2051, 1001]
        : [3184, 1001];

  const starters = starterIds
    .filter((id) => getItemById(id).cost > 0)
    .map(itemRef);

  const core = meta.coreItems.slice(0, 4).map(itemRef);
  const sitIds = Array.from(
    new Set(
      [meta.antiHealItem, meta.penItem, meta.mrDefItem, meta.armorDefItem].filter(
        (id): id is number => Boolean(id && id > 0 && !meta.coreItems.includes(id))
      )
    )
  ).slice(0, 3);

  const runePage: RunePagePayload = {
    ...meta.defaultRunes,
    name: `Prio - ARAM ${meta.name}`,
    selectedPerkIds: [...meta.defaultRunes.selectedPerkIds],
    reason: `Optimizada para peleas continuas 5v5 en el Abismo de los Lamentos (${meta.defaultRunes.keystoneName}).`,
  };

  const playstyleTag =
    meta.archetype === 'tank' || meta.archetype === 'engage'
      ? 'Frontline / Engage'
      : meta.archetype === 'marksman'
        ? 'DPS 5v5'
        : meta.archetype === 'assassin'
          ? 'All-in / Flanco'
          : meta.archetype === 'enchanter'
            ? 'Utilidad / Sustain'
            : 'Poke / Control';

  return {
    championId: meta.key,
    championKey: meta.id,
    championName: meta.name,
    iconUrl: getChampionIconUrl(meta.id),
    patch,
    playstyleTag,
    spells: buildAramSpells(meta.archetype, meta.tags, flashKey),
    runePage,
    starters,
    boots: meta.bootsItem ? itemRef(meta.bootsItem) : null,
    core,
    situational: sitIds.map(itemRef),
    aramTips: aramTipsFor(meta.archetype, meta.tags),
  };
}

// === ARENA 2v2v2v2 ===

interface ArenaArchetypePreset {
  label: string;
  augments: ArenaAugmentRec[];
  prismaticItems: { name: string; why: string }[];
  duoKeys: { key: string; synergy: string }[];
  tips: string[];
}

const ARENA_PRESETS: Record<string, ArenaArchetypePreset> = {
  bruiser: {
    label: 'Luchador / Duelo',
    augments: [
      { name: 'Cuchillo de la Maestría', tier: 'S+', rarity: 'Prismático', why: 'Escala daño y curación en cada ronda de Arena.' },
      { name: 'Golems de Piedra', tier: 'S+', rarity: 'Prismático', why: 'Multiplica vida máxima y aguante en peleas largas.' },
      { name: 'Maestría en Armas', tier: 'S', rarity: 'Prismático', why: 'Combo continuo de habilidades y ataques básicos.' },
      { name: 'Cuerpo de Hierro', tier: 'S', rarity: 'Oro', why: 'Reducción clave frente a dúos de burst rápido.' },
      { name: 'Danza de la Muerte Ágil', tier: 'A', rarity: 'Oro', why: 'Velocidad de movimiento y sustain en escaramuzas.' },
      { name: 'Bruto', tier: 'A', rarity: 'Plata', why: 'Más daño adaptativo directo desde rondas tempranas.' },
    ],
    prismaticItems: [
      { name: 'Garras del Merodeador', why: 'Salto extra y presión brutal sobre carries rivales.' },
      { name: 'Coraza Gargolítica', why: 'Escudo masivo para sobrevivir al círculo final.' },
      { name: 'Espada del Segador', why: 'Robo de vida y daño sostenido en duelos 2v2.' },
    ],
    duoKeys: [
      { key: 'Yuumi', synergy: 'Curación infinita y velocidad para carrear el 2v2.' },
      { key: 'Lulu', synergy: 'Escudos y polimorfia contra asesinos y luchadores.' },
      { key: 'Nautilus', synergy: 'Cadena de CC para asegurar combos completos.' },
    ],
    tips: [
      'Asegura la planta de poder antes de comprometer todo tu kit en rondas cerradas.',
      'Controla el centro cuando el anillo de fuego se encoge: tu curación decide la ronda.',
      'Combina un ítem prismático ofensivo con uno defensivo para no caer en burst.',
    ],
  },
  tank: {
    label: 'Tanque / Control',
    augments: [
      { name: 'Goliat', tier: 'S+', rarity: 'Prismático', why: 'Vida, tamaño y daño adaptativo exponencial.' },
      { name: 'Coraje del Coloso', tier: 'S+', rarity: 'Prismático', why: 'Escudos masivos cada vez que conectas control.' },
      { name: 'Caparazón Espinado', tier: 'S', rarity: 'Oro', why: 'Castiga a tiradores y luchadores de velocidad de ataque.' },
      { name: 'Sismo Sónico', tier: 'S', rarity: 'Oro', why: 'Añade daño en área cada vez que inicias sobre el dúo.' },
      { name: 'Vigor Inagotable', tier: 'A', rarity: 'Oro', why: 'Sustain constante entre intercambios largos.' },
      { name: 'Piel de Piedra', tier: 'A', rarity: 'Plata', why: 'Resistencias planas muy sólidas en rondas iniciales.' },
    ],
    prismaticItems: [
      { name: 'Crueldad', why: 'Cada control desata daño explosivo en área.' },
      { name: 'Coraza Gargolítica', why: 'Escudo de emergencia imparable en el cierre.' },
      { name: 'Égida del Alba', why: 'Sustain híbrido y aguante contra ambos tipos de daño.' },
    ],
    duoKeys: [
      { key: 'Jinx', synergy: 'Protección frontal para que el hipercarry limpie el mapa.' },
      { key: 'Brand', synergy: 'Retención en área mientras el mago quema toda la arena.' },
      { key: 'Orianna', synergy: 'Iniciación limpia con la esfera para combos decisivos.' },
    ],
    tips: [
      'Empuja o mantén al rival fuera de las plantas mientras tu compañero recarga recursos.',
      'Contra dúos de doble tanque, prioriza porcentaje de vida y desgaste en el anillo final.',
      'Alterna tu control con el de tu dúo para no solapar aturdimientos.',
    ],
  },
  mage: {
    label: 'Mago / Explosión',
    augments: [
      { name: 'Guantelete Enjoyado', tier: 'S+', rarity: 'Prismático', why: 'Tus habilidades pueden golpear crítico con daño masivo.' },
      { name: 'Eureka', tier: 'S+', rarity: 'Prismático', why: 'Convierte tu poder de habilidad en aceleración extrema.' },
      { name: 'Mente Maestra', tier: 'S', rarity: 'Prismático', why: 'Escala daño mágico a medida que avanzan las rondas.' },
      { name: 'Fuego Infernal', tier: 'S', rarity: 'Oro', why: 'Quemadura extra perfecta contra tanques y luchadores.' },
      { name: 'Cazador Arcano', tier: 'A', rarity: 'Oro', why: 'Penetración adicional contra escudos y resistencias.' },
      { name: 'Destreza', tier: 'A', rarity: 'Plata', why: 'Velocidad de movimiento para kitear en espacios cortos.' },
    ],
    prismaticItems: [
      { name: 'Báculo del Detonador', why: 'Ejecuta a rivales con poca vida y multiplica tu burst.' },
      { name: 'Espejismo de Luna', why: 'Protección de hechizo y movilidad táctica.' },
      { name: 'Talisman de Ascensión', why: 'Estadísticas masivas si encuentras una tirada alta.' },
    ],
    duoKeys: [
      { key: 'Alistar', synergy: 'Retención sólida para acertar todo tu combo.' },
      { key: 'Vi', synergy: 'Aislamiento del carry rival para eliminarlo al instante.' },
      { key: 'Morgana', synergy: 'Escudo anti-CC y cadena de raíces brutal.' },
    ],
    tips: [
      'Juega alrededor de las esquinas y paredes para romper línea de visión entre rondas.',
      'Nunca gastes tu habilidad de escape antes de que el luchador rival use su entrada.',
      'Guarda las plantas para resetear enfriamientos y rematar la ronda.',
    ],
  },
  marksman: {
    label: 'Tirador / Hipercarry',
    augments: [
      { name: 'Empuña-Filos', tier: 'S+', rarity: 'Prismático', why: 'Alcance y velocidad de ataque desproporcionados.' },
      { name: 'Tiro en Cadena', tier: 'S+', rarity: 'Prismático', why: 'Proyectiles adicionales para fundir al dúo enemigo.' },
      { name: 'Sinfonía de Guerra', tier: 'S', rarity: 'Prismático', why: 'Doble ritmo de ataque y daño sostenido en 2v2.' },
      { name: 'Puntería Certera', tier: 'S', rarity: 'Oro', why: 'Más rango para mantener a salvo tu posicionamiento.' },
      { name: 'Robo de Vida Total', tier: 'A', rarity: 'Oro', why: 'Sustain constante frente a desgaste y quemaduras.' },
      { name: 'Celeridad', tier: 'A', rarity: 'Plata', why: 'Velocidad extra para kitear alrededor de obstáculos.' },
    ],
    prismaticItems: [
      { name: 'Espada del Dragón', why: 'Daño crítico y alcance sobresaliente.' },
      { name: 'Sable de Relámpagos', why: 'Impulso de velocidad de ataque y movilidad.' },
      { name: 'Arcoescudo Prismático', why: 'Seguro vital contra asesinos y burst instantáneo.' },
    ],
    duoKeys: [
      { key: 'Lulu', synergy: 'El mejor dúo clásico: escudo, vida y velocidad de ataque.' },
      { key: 'Braum', synergy: 'Muro protector y aturdimiento en menos de dos segundos.' },
      { key: 'Thresh', synergy: 'Linterna salvadora y pick seguro.' },
    ],
    tips: [
      'Sepárate ligeramente de tu compañero contra combos en área.',
      'Asegura botas y velocidad de movimiento temprano: kitear gana más que daño bruto.',
      'Rompe primero a la amenaza que puede alcanzarte antes de cambiar de objetivo.',
    ],
  },
  assassin: {
    label: 'Asesino / Pick',
    augments: [
      { name: 'Pacto de Sangre', tier: 'S+', rarity: 'Prismático', why: 'Amplificación letal para borrar al objetivo en un combo.' },
      { name: 'Maestro de las Sombras', tier: 'S+', rarity: 'Prismático', why: 'Entrada impredecible y reposicionamiento seguro.' },
      { name: 'Ejecución Precisa', tier: 'S', rarity: 'Prismático', why: 'Cierre automático en rivales por debajo de vida media.' },
      { name: 'Cazador Nocturno', tier: 'S', rarity: 'Oro', why: 'Letalidad y movilidad tras cada baja.' },
      { name: 'Daga de Escape', tier: 'A', rarity: 'Oro', why: 'Facilita salir vivo si no cae el primer objetivo.' },
      { name: 'Filo Rápido', tier: 'A', rarity: 'Plata', why: 'Daño inicial fuerte en las primeras tres rondas.' },
    ],
    prismaticItems: [
      { name: 'Garra de Letalidad', why: 'Ventana explosiva garantizada sobre el carry rival.' },
      { name: 'Báculo del Detonador', why: 'Remate instantáneo en combos híbridos o AP.' },
      { name: 'Sable del Demonio', why: 'Sustain rápido para jugar alrededor de plantas.' },
    ],
    duoKeys: [
      { key: 'Kayn', synergy: 'Doble presión de burst imposible de detener con un solo escudo.' },
      { key: 'Yuumi', synergy: 'Sigilo + curación sin revelar posición.' },
      { key: 'Pantheon', synergy: 'CC inmediato para confirmar la eliminación en 1 segundo.' },
    ],
    tips: [
      'Espera siempre en arbustos para forzar al rival a caminar hacia tu rango.',
      'Si el rival tiene escudo o Zhonya, fuerza el recurso primero y re-entra con la planta.',
      'Enfoca al campeón más frágil del dúo enemigo desde el primer segundo.',
    ],
  },
};

function presetKeyFor(archetype: string, damageType: string): keyof typeof ARENA_PRESETS {
  if (archetype === 'tank' || archetype === 'engage') return 'tank';
  if (archetype === 'marksman') return 'marksman';
  if (archetype === 'assassin' || archetype === 'skirmisher') return 'assassin';
  if (archetype === 'mage' || archetype === 'enchanter' || damageType === 'AP') return 'mage';
  return 'bruiser';
}

export function buildArenaGuide(champRef: string | number): ArenaBuildGuide | null {
  const rawMeta = resolveChampion(champRef, { warn: false });
  if (!rawMeta) return null;
  const { meta } = sanitizeMetaForActivePatch(rawMeta);
  const patch = getPatchVersion();
  const presetKey = presetKeyFor(meta.archetype, meta.damageType);
  const preset = ARENA_PRESETS[presetKey];

  const core = meta.coreItems.slice(0, 4).map(itemRef);
  const duos = preset.duoKeys
    .filter((d) => d.key !== meta.id)
    .map((d) => {
      const dm = resolveChampion(d.key, { warn: false });
      return {
        championKey: dm?.id || d.key,
        championName: dm?.name || d.key,
        iconUrl: getChampionIconUrl(dm?.id || d.key),
        synergy: d.synergy,
      };
    });

  // Garantizar siempre 3 dúos distintos si el campeón coincidió con uno de los preset
  if (duos.length < 3) {
    const backup = ['Thresh', 'Lulu', 'Jinx', 'Aatrox'].find(
      (k) => k !== meta.id && !duos.some((x) => x.championKey === k)
    );
    if (backup) {
      const bm = resolveChampion(backup, { warn: false });
      duos.push({
        championKey: bm?.id || backup,
        championName: bm?.name || backup,
        iconUrl: getChampionIconUrl(bm?.id || backup),
        synergy: 'Sinergia versátil de control y presión en 2v2v2v2.',
      });
    }
  }

  return {
    championId: meta.key,
    championKey: meta.id,
    championName: meta.name,
    iconUrl: getChampionIconUrl(meta.id),
    patch,
    archetypeLabel: preset.label,
    prismaticItems: preset.prismaticItems,
    core,
    augments: preset.augments.slice(0, 6),
    bestDuos: duos.slice(0, 3),
    arenaTips: preset.tips,
  };
}

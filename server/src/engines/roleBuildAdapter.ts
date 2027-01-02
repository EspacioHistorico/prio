import type { Role } from '../../../shared/types.js';
import type { ChampionMeta } from './championMeta.js';

export interface RoleBuildProfileResult {
  meta: ChampionMeta;
  starterIds: number[];
  roleNote: string;
  matchupTip?: string;
}

const DOT_AP_SUPPORTS = new Set(['brand', 'zyra', 'swain', 'velkoz', 'malzahar', 'shaco']);
const AD_SUPPORTS = new Set(['pyke', 'senna', 'pantheon', 'ashe', 'poppy']);
const AD_ASSASSINS = new Set(['zed', 'talon', 'qiyana', 'naafiri', 'yone', 'yasuo', 'kayn', 'khazix', 'rengar', 'akshan']);
const AP_BURST_OR_HOOK = new Set(['fizz', 'leblanc', 'syndra', 'ahri', 'katarina', 'akali', 'diana', 'ekko', 'blitzcrank', 'morgana', 'lux', 'nautilus', 'thresh', 'vex']);

const SUPPORT_AP_COMET_RUNES = {
  name: 'Soporte AP · Cometa Arcano',
  primaryStyleId: 8200,
  subStyleId: 8300,
  selectedPerkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001],
  keystoneName: 'Cometa Arcano',
  secondaryName: 'Inspiración',
  reason: 'Poke y control constante en carril inferior con economía de soporte.',
};

function ensureUnique(ids: number[], fallback: number[]): number[] {
  const out: number[] = [];
  for (const id of ids) {
    if (id > 0 && !out.includes(id)) out.push(id);
  }
  for (const id of fallback) {
    if (out.length >= 4) break;
    if (id > 0 && !out.includes(id)) out.push(id);
  }
  return out.slice(0, 4);
}

/**
 * Adapta ítems iniciales, core, botas, runas y consejos según el ROL real del jugador
 * (ej. Lux Support != Lux Mid) y el rival directo de línea cuando se conoce.
 */
export function applyRoleBuildProfile(
  baseMeta: ChampionMeta,
  role: Role,
  enemyMeta?: ChampionMeta | null
): RoleBuildProfileResult {
  const champKey = baseMeta.id.toLowerCase();
  const enemyKey = (enemyMeta?.id || '').toLowerCase();
  let meta: ChampionMeta = { ...baseMeta, coreItems: [...baseMeta.coreItems] };
  let starterIds: number[] = [1055, 2003];
  let roleNote = `Build óptima para ${role}`;
  let matchupTip: string | undefined;

  if (role === 'UTILITY') {
    starterIds = [3865, 2003]; // Atlas Mundial + Poción
    if (AD_SUPPORTS.has(champKey) || meta.damageType === 'AD') {
      meta.coreItems = ensureUnique([3877, 3179, 3142, 3814], meta.coreItems);
      meta.bootsItem = meta.bootsItem || 3009;
      roleNote = 'Build de Soporte AD (Atlas Mundial + Canto de Sangre · visión y presión)';
    } else if (meta.archetype === 'engage' || meta.archetype === 'tank') {
      meta.coreItems = ensureUnique([3876, 3190, 3109, 3050], meta.coreItems);
      meta.bootsItem = meta.bootsItem || 3009;
      roleNote = 'Build de Soporte Engage/Tanque (Atlas Mundial + Trineo del Solsticio)';
    } else if (meta.archetype === 'enchanter') {
      meta.coreItems = ensureUnique([3870, 6617, 3504, 3107], meta.coreItems);
      meta.bootsItem = 3158;
      roleNote = 'Build de Soporte Enchanter (Atlas Mundial + Creador de Sueños)';
    } else {
      // Magos flex en Support: Lux, Brand, Xerath, Zyra, Vel'Koz, Morgana, Swain, Hwei, Neeko, Karma, Seraphine, Annie, Heimerdinger
      const core = DOT_AP_SUPPORTS.has(champKey)
        ? [3871, 6653, 3116, 3157]
        : [3871, 3118, 4628, 3157];
      meta.coreItems = ensureUnique(core, meta.coreItems);
      meta.bootsItem = 3020;
      meta.defaultRunes = {
        ...SUPPORT_AP_COMET_RUNES,
        selectedPerkIds: [...SUPPORT_AP_COMET_RUNES.selectedPerkIds],
      };
      roleNote = "Build de Soporte AP (Atlas Mundial + Zaz'Zak · presión 2v2 y visión)";
    }
  } else if (role === 'JUNGLE') {
    starterIds = [1101, 2003]; // Mascota de Jungla + Poción
    roleNote = 'Build de Jungla (Mascota de Jungla · ritmo de campamentos y objetivos)';
  } else if (role === 'MIDDLE') {
    starterIds = meta.damageType === 'AP' ? [1056, 2003] : [1055, 2003];
    if (champKey === 'lux') {
      meta.coreItems = [6655, 4645, 3089, 3157];
      meta.bootsItem = 3020;
      roleNote = 'Build de Mid Carry (Anillo de Doran · burst y limpieza de oleadas)';
    } else {
      roleNote =
        meta.damageType === 'AP'
          ? 'Build de Mid AP (Anillo de Doran · presión de carril y rotación)'
          : 'Build de Mid AD (Espada de Doran · duelos y presión temprana)';
    }
  } else if (role === 'TOP') {
    starterIds =
      meta.archetype === 'tank' || enemyMeta?.tags?.includes('poke')
        ? [1054, 2003]
        : meta.damageType === 'AP'
          ? [1056, 2003]
          : [1055, 2003];
    roleNote = 'Build de Top Lane (control de oleadas y duelos 1v1)';
  } else if (role === 'BOTTOM') {
    starterIds = [1055, 2003];
    roleNote = 'Build de ADC (Espada de Doran · daño sostenido y posicionamiento)';
  }

  // Adaptación de contrarresto cuando se conoce el rival directo
  if (enemyMeta) {
    const enemyTags = enemyMeta.tags || [];
    const isPlayerAp = meta.damageType === 'AP';

    if (
      isPlayerAp &&
      (AD_ASSASSINS.has(enemyKey) || (enemyMeta.archetype === 'assassin' && enemyMeta.damageType === 'AD'))
    ) {
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], 3157, ...meta.coreItems.slice(1)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: prioriza Reloj de Arena de Zhonya temprano y guarda tu CC para cuando se lance.`;
    } else if (isPlayerAp && (AP_BURST_OR_HOOK.has(enemyKey) || (enemyMeta.archetype === 'assassin' && enemyMeta.damageType === 'AP'))) {
      if (role !== 'UTILITY' || !meta.coreItems.includes(3102)) {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], meta.coreItems[1], 3102, ...meta.coreItems.slice(2)],
          meta.coreItems
        );
      }
      if (enemyMeta.damageType === 'AP') {
        meta.bootsItem = 3111;
      }
      matchupTip = `Vs ${enemyMeta.name}: Botas de Mercurio / Velo de la Banshee te protegen de su combo de entrada.`;
    } else if (enemyTags.includes('heavyHeal')) {
      const antiHeal = isPlayerAp ? 3165 : meta.archetype === 'marksman' ? 3033 : 6609;
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], antiHeal, ...meta.coreItems.slice(1)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: añade cortacuras temprano (${isPlayerAp ? 'Orbe del Olvido / Morello' : 'Heridas Graves'}) para anular su curación.`;
    } else if (enemyTags.includes('frontline') && meta.archetype !== 'enchanter' && meta.archetype !== 'tank') {
      const pen = isPlayerAp ? 3135 : meta.archetype === 'marksman' ? 3036 : 3071;
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], meta.coreItems[1], pen, ...meta.coreItems.slice(2)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: incluye penetración (${isPlayerAp ? 'Báculo del Vacío' : 'Recuerdos de Lord Dominik / Cuchilla Negra'}) para derretir su armadura/MR.`;
    }
  }

  return { meta, starterIds, roleNote, matchupTip };
}

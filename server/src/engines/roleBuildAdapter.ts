import type { Role } from '../../../shared/types.js';
import type { ChampionMeta } from './championMeta.js';

export interface RoleBuildProfileResult {
  meta: ChampionMeta;
  starterIds: number[];
  roleNote: string;
  matchupTip?: string;
}

const SUPPORT_QUEST_ITEMS = new Set([3865, 3869, 3870, 3871, 3876, 3877]);
const JUNGLE_PET_ITEMS = new Set([1101, 1102, 1103]);

const DOT_AP_SUPPORTS = new Set([
  'brand',
  'zyra',
  'swain',
  'velkoz',
  'malzahar',
  'shaco',
  'heimerdinger',
  'teemo',
  'rumble',
  'hwei',
  'lillia',
  'cassiopeia',
  'karthus',
  'fiddlesticks',
  'morgana',
  'aurelionsol',
]);

const AD_SUPPORTS = new Set(['pyke', 'senna', 'pantheon', 'ashe', 'poppy']);

const SUPPORT_AP_COMET_RUNES = {
  name: 'Soporte AP · Cometa Arcano',
  primaryStyleId: 8200,
  subStyleId: 8300,
  selectedPerkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001],
  keystoneName: 'Cometa Arcano',
  secondaryName: 'Inspiración',
  reason: 'Poke y control constante en carril inferior con economía de soporte.',
};

function stripRoleSpecificItems(ids: number[]): number[] {
  return ids.filter((id) => id > 0 && !SUPPORT_QUEST_ITEMS.has(id) && !JUNGLE_PET_ITEMS.has(id));
}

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

function isMeleeChampion(meta: ChampionMeta): boolean {
  return meta.archetype === 'tank' || meta.archetype === 'bruiser' || meta.archetype === 'engage';
}

/**
 * Adapta ítems iniciales, core, botas, runas y consejos según el ROL real del jugador
 * para los 173 campeones x 5 roles x 173 rivales.
 */
export function applyRoleBuildProfile(
  baseMeta: ChampionMeta,
  role: Role,
  enemyMeta?: ChampionMeta | null
): RoleBuildProfileResult {
  const champKey = baseMeta.id.toLowerCase();
  const baseRunes = {
    ...baseMeta.defaultRunes,
    selectedPerkIds: [...baseMeta.defaultRunes.selectedPerkIds],
  };
  let meta: ChampionMeta = {
    ...baseMeta,
    coreItems: [...baseMeta.coreItems],
    defaultRunes: baseRunes,
  };
  let starterIds: number[] = [1055, 2003];
  let roleNote = `Build óptima para ${role}`;
  let matchupTip: string | undefined;

  if (role === 'UTILITY') {
    starterIds = [3865, 2003]; // Atlas Mundial + Poción
    if (meta.archetype === 'enchanter') {
      meta.coreItems = ensureUnique([3870, 6617, 3504, 3107], stripRoleSpecificItems(meta.coreItems));
      meta.bootsItem = 3158;
      roleNote = 'Build de Soporte Enchanter (Atlas Mundial + Creador de Sueños)';
    } else if (meta.archetype === 'engage' || meta.archetype === 'tank') {
      meta.coreItems = ensureUnique([3876, 3190, 3109, 3050], stripRoleSpecificItems(meta.coreItems));
      meta.bootsItem = meta.bootsItem || 3009;
      roleNote = 'Build de Soporte Engage/Tanque (Atlas Mundial + Trineo del Solsticio)';
    } else if (AD_SUPPORTS.has(champKey) || meta.damageType === 'AD' || meta.archetype === 'marksman') {
      meta.coreItems = ensureUnique([3877, 3179, 3142, 3814], stripRoleSpecificItems(meta.coreItems));
      meta.bootsItem = meta.bootsItem || 3009;
      roleNote = 'Build de Soporte AD (Atlas Mundial + Canto de Sangre · visión y presión)';
    } else {
      const core = DOT_AP_SUPPORTS.has(champKey)
        ? [3871, 6653, 3116, 3157]
        : [3871, 3118, 4628, 3157];
      meta.coreItems = ensureUnique(core, stripRoleSpecificItems(meta.coreItems));
      meta.bootsItem = 3020;
      meta.defaultRunes = {
        ...SUPPORT_AP_COMET_RUNES,
        selectedPerkIds: [...SUPPORT_AP_COMET_RUNES.selectedPerkIds],
      };
      roleNote = "Build de Soporte AP (Atlas Mundial + Zaz'Zak · presión 2v2 y visión)";
    }
  } else if (role === 'JUNGLE') {
    const cleanCore = stripRoleSpecificItems(meta.coreItems);
    if (meta.archetype === 'tank' || meta.archetype === 'engage') {
      starterIds = [1103, 2003]; // Mascota verde (aguante/tenacidad)
    } else if (meta.tags.includes('ganker') || meta.archetype === 'mage' || meta.archetype === 'enchanter') {
      starterIds = [1102, 2003]; // Mascota azul (velocidad/rotación)
    } else {
      starterIds = [1101, 2003]; // Mascota roja (daño/duelos)
    }

    if (meta.archetype === 'engage') {
      meta.coreItems = ensureUnique([3068, 3190, 3075, 6665], cleanCore);
      meta.bootsItem = meta.bootsItem || 3047;
    } else if (meta.archetype === 'enchanter' && champKey !== 'ivern') {
      meta.coreItems = ensureUnique([2503, 6653, 3116, 3157], cleanCore);
      meta.bootsItem = 3020;
    } else {
      meta.coreItems = ensureUnique(cleanCore, [3068, 3075, 6665, 2504]);
    }
    roleNote = 'Build de Jungla (Mascota de Jungla · ritmo de campamentos y objetivos)';
  } else if (role === 'MIDDLE') {
    const cleanCore = stripRoleSpecificItems(meta.coreItems);
    if (champKey === 'lux') {
      starterIds = [1056, 2003];
      meta.coreItems = [6655, 4645, 3089, 3157];
      meta.bootsItem = 3020;
      roleNote = 'Build de Mid Carry (Anillo de Doran · burst y limpieza de oleadas)';
    } else if (champKey === 'pyke') {
      starterIds = [1055, 2003];
      meta.coreItems = [3142, 6697, 6694, 3814];
      meta.bootsItem = 3158;
      roleNote = 'Build de Mid Asesino AD (Espada de Doran · roaming y snowball)';
    } else if (meta.archetype === 'enchanter') {
      starterIds = [1056, 2003];
      meta.coreItems = [2503, 6653, 4645, 3089];
      meta.bootsItem = 3020;
      meta.defaultRunes = {
        primaryStyleId: SUPPORT_AP_COMET_RUNES.primaryStyleId,
        subStyleId: SUPPORT_AP_COMET_RUNES.subStyleId,
        keystoneName: SUPPORT_AP_COMET_RUNES.keystoneName,
        secondaryName: SUPPORT_AP_COMET_RUNES.secondaryName,
        selectedPerkIds: [...SUPPORT_AP_COMET_RUNES.selectedPerkIds],
        reason: 'Limpieza de oleadas y poke constante en carril central.',
      };
      roleNote = 'Build de Mid AP Carry (Anillo de Doran · escalado y control de oleadas)';
    } else if (meta.archetype === 'engage') {
      starterIds = [1056, 2003];
      meta.coreItems = [3152, 6653, 3157, 3068];
      meta.bootsItem = 3020;
      roleNote = 'Build de Mid AP/Tanque (Anillo de Doran · empuje e iniciación)';
    } else {
      meta.coreItems = ensureUnique(cleanCore, meta.damageType === 'AP' ? [6655, 4645, 3089, 3157] : [6692, 3071, 6333, 3026]);
      starterIds = meta.damageType === 'AP' ? [1056, 2003] : [1055, 2003];
      roleNote =
        meta.damageType === 'AP'
          ? 'Build de Mid AP (Anillo de Doran · presión de carril y rotación)'
          : 'Build de Mid AD (Espada de Doran · duelos y presión temprana)';
    }
  } else if (role === 'TOP') {
    const cleanCore = stripRoleSpecificItems(meta.coreItems);
    if (meta.archetype === 'enchanter') {
      starterIds = [1056, 2003];
      meta.coreItems = [2503, 6653, 3116, 3157];
      meta.bootsItem = 3158;
      roleNote = 'Build de Top AP/Haste (Anillo de Doran · utilidad y desgaste)';
    } else if (meta.archetype === 'engage') {
      starterIds = [1054, 2003];
      meta.coreItems = [3068, 3075, 6665, 2504];
      meta.bootsItem = 3047;
      roleNote = 'Build de Top Tanque (Escudo de Doran · aguante y frontline)';
    } else {
      meta.coreItems = ensureUnique(cleanCore, meta.damageType === 'AP' ? [6653, 4633, 3157, 3116] : [6610, 3071, 3053, 6333]);
      starterIds =
        meta.archetype === 'tank' || enemyMeta?.tags?.includes('poke')
          ? [1054, 2003]
          : meta.damageType === 'AP'
            ? [1056, 2003]
            : [1055, 2003];
      roleNote = 'Build de Top Lane (control de oleadas y duelos 1v1)';
    }
  } else if (role === 'BOTTOM') {
    const cleanCore = stripRoleSpecificItems(meta.coreItems);
    if (meta.archetype === 'enchanter') {
      starterIds = [1056, 2003];
      meta.coreItems = [2503, 6653, 4645, 3089];
      meta.bootsItem = 3020;
      roleNote = 'Build de Bot APC (Anillo de Doran · limpieza y control de línea)';
    } else if (meta.damageType === 'AP' && meta.archetype !== 'marksman') {
      starterIds = [1056, 2003];
      meta.coreItems = ensureUnique(cleanCore, [6655, 4645, 3089, 3157]);
      roleNote = 'Build de Bot APC (Anillo de Doran · daño mágico sostenido)';
    } else {
      starterIds = [1055, 2003];
      meta.coreItems = ensureUnique(cleanCore, [3032, 3031, 3036, 3026]);
      roleNote = 'Build de ADC (Espada de Doran · daño sostenido y posicionamiento)';
    }
  }

  // Adaptación de contrarresto universal 173 x 173 basada en archetype, damageType y tags
  if (enemyMeta) {
    const enemyTags = enemyMeta.tags || [];
    const isPlayerAp = meta.damageType === 'AP';
    const isEnchanter = meta.archetype === 'enchanter';
    const isTankOrEngage = meta.archetype === 'tank' || meta.archetype === 'engage';
    const isAdAssassinEnemy =
      enemyMeta.damageType === 'AD' &&
      (enemyMeta.archetype === 'assassin' || enemyTags.includes('assassin'));
    const isApBurstOrHeavyCc =
      (enemyMeta.damageType === 'AP' &&
        (enemyMeta.archetype === 'assassin' || enemyTags.includes('assassin'))) ||
      enemyTags.includes('heavyCC');

    if (enemyTags.includes('heavyHeal')) {
      const antiHeal = isPlayerAp
        ? 3165
        : meta.archetype === 'marksman'
          ? 3033
          : isTankOrEngage
            ? 3075
            : 6609;
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], antiHeal, ...meta.coreItems.slice(1)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: añade cortacuras temprano (${
        isPlayerAp ? 'Orbe del Olvido / Morellonomicón' : 'Heridas Graves / Cota de Espinas'
      }) para anular su curación.`;
    } else if (isAdAssassinEnemy) {
      if (isPlayerAp && !isEnchanter) {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], 3157, ...meta.coreItems.slice(1)],
          meta.coreItems
        );
      } else if (meta.archetype === 'marksman') {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], meta.coreItems[1], 3026, ...meta.coreItems.slice(2)],
          meta.coreItems
        );
      } else if (isTankOrEngage) {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], 3075, ...meta.coreItems.slice(1)],
          meta.coreItems
        );
        meta.bootsItem = 3047;
      } else if (!isEnchanter) {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], meta.coreItems[1], 6333, ...meta.coreItems.slice(2)],
          meta.coreItems
        );
        meta.bootsItem = 3047;
      }
      matchupTip = `Vs ${enemyMeta.name}: prioriza armadura/estasis (${
        isPlayerAp ? 'Zhonya' : 'Tabi de Ninja / Danza de la Muerte / Ángel Guardián'
      }) y guarda tu CC para cuando se lance.`;
    } else if (isApBurstOrHeavyCc) {
      if (isPlayerAp && !isEnchanter) {
        if (!meta.coreItems.includes(3102)) {
          meta.coreItems = ensureUnique(
            [meta.coreItems[0], meta.coreItems[1], 3102, ...meta.coreItems.slice(2)],
            meta.coreItems
          );
        }
      } else if (isTankOrEngage) {
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], 2504, ...meta.coreItems.slice(1)],
          meta.coreItems
        );
      } else if (!isEnchanter) {
        const mrItem = meta.archetype === 'marksman' ? 3091 : 3156;
        meta.coreItems = ensureUnique(
          [meta.coreItems[0], meta.coreItems[1], mrItem, ...meta.coreItems.slice(2)],
          meta.coreItems
        );
      }
      if (
        !isEnchanter &&
        meta.bootsItem !== 3009 &&
        (enemyMeta.damageType === 'AP' || enemyTags.includes('heavyCC'))
      ) {
        meta.bootsItem = 3111;
      }
      if (enemyTags.includes('heavyCC') && meta.defaultRunes.selectedPerkIds.length >= 9) {
        meta.defaultRunes.selectedPerkIds[8] = 5013; // Fila 3 Defensa: Tenacidad válida
      }
      matchupTip = `Vs ${enemyMeta.name}: Botas de Mercurio / ${
        isPlayerAp ? 'Velo de la Banshee' : 'Rukerno Kaénico / Fauces'
      } y Tenacidad (fila 3) reducen su combo y CC.`;
    } else if (enemyTags.includes('shieldHeavy') && !isEnchanter && !isTankOrEngage) {
      const antiShield = isPlayerAp ? 4645 : 6695;
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], meta.coreItems[1], antiShield, ...meta.coreItems.slice(2)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: añade ${
        isPlayerAp ? 'Llamasombría' : 'Colmillo de Serpiente'
      } para castigar sus escudos.`;
    } else if (enemyTags.includes('frontline') && !isEnchanter && !isTankOrEngage) {
      const pen = isPlayerAp ? 3135 : meta.archetype === 'marksman' ? 3036 : 3071;
      meta.coreItems = ensureUnique(
        [meta.coreItems[0], meta.coreItems[1], pen, ...meta.coreItems.slice(2)],
        meta.coreItems
      );
      matchupTip = `Vs ${enemyMeta.name}: incluye penetración (${
        isPlayerAp ? 'Báculo del Vacío' : 'Recuerdos de Lord Dominik / Cuchilla Negra'
      }) para derretir su armadura/MR.`;
    } else if (enemyTags.includes('poke') && isMeleeChampion(meta) && (role === 'TOP' || role === 'MIDDLE')) {
      starterIds = [1054, 2003];
      matchupTip = `Vs ${enemyMeta.name}: sal con Escudo de Doran para aguantar su desgaste y busca all-in cuando falle su habilidad clave.`;
    }

    if (!matchupTip) {
      matchupTip = `Vs ${enemyMeta.name}: juega alrededor de su amenaza (${
        enemyMeta.keyThreatSpell || enemyMeta.powerspike
      }) y adapta botas según el daño dominante.`;
    }
  }

  return { meta, starterIds, roleNote, matchupTip };
}

import { getItemById, getPatchVersion } from '../ddragon.js';
import type { ChampionMeta } from './championMeta.js';

const CORE_FALLBACKS_BY_PROFILE: Record<string, number[]> = {
  ap_mage: [6655, 6653, 4645, 3157, 3089, 3118, 2503, 3116, 4628, 3135],
  ap_bruiser: [6653, 4633, 3116, 3157, 3115, 2510, 6665, 3089],
  ad_bruiser: [6610, 3071, 3053, 6333, 6631, 3078, 6692, 3161],
  ad_assassin: [3142, 6697, 6694, 3814, 6692, 6698, 6699, 3026],
  ad_marksman: [3032, 3031, 3036, 6672, 3085, 3046, 3153, 3026],
  tank: [3068, 3075, 6665, 2504, 3110, 3143, 3065, 3742],
  engage: [3190, 3109, 3050, 2524, 3075, 3110, 3107],
  enchanter: [6617, 3504, 6616, 3107, 3222, 6620, 3190],
};

const BOOTS_FALLBACKS_BY_PROFILE: Record<string, number[]> = {
  ap: [3020, 3009, 3158, 3111, 3047],
  ad_marksman: [3006, 3009, 3158, 3047, 3111],
  ad_bruiser: [3047, 3111, 3158, 3009],
  ad_assassin: [3158, 3009, 3047, 3111],
  tank: [3047, 3111, 3009, 3158],
  enchanter: [3158, 3009, 3111, 3047],
};

function isItemValidForPatch(itemId: number): boolean {
  if (!itemId || itemId <= 0) return false;
  const info = getItemById(itemId);
  if (!info || info.cost <= 0) return false;
  if (info.purchasable === false) return false;
  if (info.map11 === false) return false;
  return true;
}

function profileKeyFor(meta: ChampionMeta): string {
  if (meta.archetype === 'enchanter') return 'enchanter';
  if (meta.archetype === 'engage') return 'engage';
  if (meta.archetype === 'tank') return 'tank';
  if (meta.archetype === 'marksman') return 'ad_marksman';
  if (meta.archetype === 'assassin') {
    return meta.damageType === 'AP' ? 'ap_mage' : 'ad_assassin';
  }
  if (meta.archetype === 'bruiser') {
    return meta.damageType === 'AP' ? 'ap_bruiser' : 'ad_bruiser';
  }
  return 'ap_mage';
}

function bootsProfileFor(meta: ChampionMeta): string {
  if (meta.archetype === 'enchanter') return 'enchanter';
  if (meta.archetype === 'tank' || meta.archetype === 'engage') return 'tank';
  if (meta.archetype === 'marksman') return 'ad_marksman';
  if (meta.damageType === 'AP') return 'ap';
  if (meta.archetype === 'assassin') return 'ad_assassin';
  return 'ad_bruiser';
}

function pickFirstValid(candidates: number[], exclude: Set<number>): number | null {
  for (const id of candidates) {
    if (exclude.has(id)) continue;
    if (isItemValidForPatch(id)) return id;
  }
  return null;
}

export function sanitizeMetaForActivePatch(meta: ChampionMeta): {
  meta: ChampionMeta;
  replacedCount: number;
  activePatch: string;
} {
  const activePatch = getPatchVersion();
  const profile = profileKeyFor(meta);
  const coreFallbacks = CORE_FALLBACKS_BY_PROFILE[profile] || CORE_FALLBACKS_BY_PROFILE.ap_mage;
  const bootsFallbacks = BOOTS_FALLBACKS_BY_PROFILE[bootsProfileFor(meta)] || BOOTS_FALLBACKS_BY_PROFILE.ad_bruiser;
  const isAp = meta.damageType === 'AP';

  let replacedCount = 0;

  // 1. Core items (sin duplicados)
  const usedCore = new Set<number>();
  const nextCore: number[] = [];
  for (const id of meta.coreItems) {
    if (isItemValidForPatch(id) && !usedCore.has(id)) {
      usedCore.add(id);
      nextCore.push(id);
    } else {
      const replacement = pickFirstValid(coreFallbacks, usedCore);
      if (replacement !== null) {
        usedCore.add(replacement);
        nextCore.push(replacement);
        replacedCount += 1;
      }
    }
  }

  // 2. Boots
  let bootsItem = meta.bootsItem;
  if (!isItemValidForPatch(bootsItem)) {
    const replacement = pickFirstValid(bootsFallbacks, new Set());
    if (replacement !== null) {
      bootsItem = replacement;
      replacedCount += 1;
    }
  }

  // 3. Anti-heal, Armor, MR, Pen, First component
  const ensureSlot = (current: number, fallbacks: number[], allowZero = false): number => {
    if (allowZero && current === 0) return 0;
    if (isItemValidForPatch(current)) return current;
    const replacement = pickFirstValid(fallbacks, new Set());
    if (replacement !== null) {
      replacedCount += 1;
      return replacement;
    }
    return current;
  };

  const antiHealItem = ensureSlot(meta.antiHealItem, isAp ? [3165, 3075] : [3033, 6609, 3075]);
  const antiHealComponent = ensureSlot(meta.antiHealComponent, isAp ? [3916, 3076] : [3123, 3076]);
  const armorDefItem = ensureSlot(meta.armorDefItem, isAp ? [3157, 3143] : [6333, 3026, 3742, 3143]);
  const armorDefComponent = ensureSlot(meta.armorDefComponent, isAp ? [2420, 1031] : [1031, 1029]);
  const mrDefItem = ensureSlot(meta.mrDefItem, isAp ? [3102, 2504] : [3156, 3091, 4401, 2504]);
  const mrDefComponent = ensureSlot(meta.mrDefComponent, isAp ? [1033, 1057] : [3155, 1057, 1033]);
  const penItem = ensureSlot(meta.penItem, isAp ? [3135, 3137] : [3036, 6694, 3071], true);
  const firstComponent = ensureSlot(meta.firstComponent, isAp ? [3802, 1052, 1026] : [1036, 1037, 1043]);

  if (replacedCount === 0) {
    return { meta, replacedCount: 0, activePatch };
  }

  return {
    meta: {
      ...meta,
      coreItems: nextCore,
      bootsItem,
      antiHealItem,
      antiHealComponent,
      armorDefItem,
      armorDefComponent,
      mrDefItem,
      mrDefComponent,
      penItem,
      firstComponent,
    },
    replacedCount,
    activePatch,
  };
}

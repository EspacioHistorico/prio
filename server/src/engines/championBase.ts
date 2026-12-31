import type { Role, RunePagePayload } from '../../../shared/types.js';
import type { ChampTag } from './championMeta.js';

export type BuildTemplateId =
  | 'mage_mana'
  | 'mage_dot'
  | 'mage_nomana'
  | 'ap_assassin'
  | 'ap_bruiser'
  | 'ap_onhit'
  | 'ad_bruiser'
  | 'ad_assassin'
  | 'ad_crit'
  | 'ad_onhit'
  | 'ad_caster'
  | 'tank'
  | 'engage'
  | 'enchanter';

export type BaseRunePresetId =
  | 'COMET'
  | 'ELECTROCUTE'
  | 'CONQUEROR'
  | 'LT'
  | 'GRASP'
  | 'AFTERSHOCK'
  | 'AERY'
  | 'PTA'
  | 'DARK_HARVEST'
  | 'FLEET'
  | 'PHASE_RUSH'
  | 'HAIL_OF_BLADES'
  | 'GUARDIAN';

export interface BuildTemplate {
  id: BuildTemplateId;
  archetype: 'assassin' | 'mage' | 'bruiser' | 'tank' | 'marksman' | 'enchanter' | 'engage';
  coreItems: number[];
  bootsItem: number;
  antiHealItem: number;
  antiHealComponent: number;
  armorDefItem: number;
  armorDefComponent: number;
  mrDefItem: number;
  mrDefComponent: number;
  penItem: number;
  firstComponent: number;
  runePreset: BaseRunePresetId;
}

export const RUNES_BY_PRESET: Record<BaseRunePresetId, Omit<RunePagePayload, 'name'>> = {
  ELECTROCUTE: {
    primaryStyleId: 8100,
    subStyleId: 8200,
    selectedPerkIds: [8112, 8126, 8140, 8106, 8226, 8210, 5008, 5008, 5001],
    keystoneName: 'Electrocutar',
    secondaryName: 'Brujería (Trascendencia)',
    reason: 'Burst rápido para intercambios cortos.',
  },
  COMET: {
    primaryStyleId: 8200,
    subStyleId: 8300,
    selectedPerkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001],
    keystoneName: 'Cometa Arcano',
    secondaryName: 'Inspiración',
    reason: 'Poke seguro en línea.',
  },
  AERY: {
    primaryStyleId: 8200,
    subStyleId: 8300,
    selectedPerkIds: [8214, 8226, 8210, 8237, 8304, 8347, 5005, 5008, 5001],
    keystoneName: 'Invocar a Aery',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Hostigamiento constante y escudos reforzados.',
  },
  CONQUEROR: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8010, 9111, 9104, 8299, 8473, 8242, 5005, 5008, 5001],
    keystoneName: 'Conquistador',
    secondaryName: 'Valor (Coraza Ósea)',
    reason: 'Daño sostenido en peleas largas.',
  },
  LT: {
    primaryStyleId: 8000,
    subStyleId: 8300,
    selectedPerkIds: [8008, 9111, 9103, 8014, 8304, 8345, 5005, 5008, 5001],
    keystoneName: 'Cadencia Letal',
    secondaryName: 'Inspiración',
    reason: 'Velocidad de ataque y DPS sostenido.',
  },
  GRASP: {
    primaryStyleId: 8400,
    subStyleId: 8000,
    selectedPerkIds: [8437, 8446, 8473, 8451, 9111, 9105, 5005, 5001, 5001],
    keystoneName: 'Garras del Inmortal',
    secondaryName: 'Precisión',
    reason: 'Intercambios cortos con sustain en línea.',
  },
  AFTERSHOCK: {
    primaryStyleId: 8400,
    subStyleId: 8300,
    selectedPerkIds: [8439, 8446, 8473, 8242, 8306, 8347, 5007, 5001, 5001],
    keystoneName: 'Réplica',
    secondaryName: 'Inspiración (Destello Hextech)',
    reason: 'Resistencias al iniciar con CC.',
  },
  PTA: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8005, 9111, 9104, 8299, 8473, 8451, 5005, 5008, 5001],
    keystoneName: 'Ataque Intensificado',
    secondaryName: 'Valor (Coraza Ósea)',
    reason: 'Trades cortos y daño amplificado tras 3 ataques básicos.',
  },
  DARK_HARVEST: {
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [8128, 8126, 8140, 8106, 9111, 9104, 5005, 5008, 5001],
    keystoneName: 'Cosecha Oscura',
    secondaryName: 'Precisión (Triunfo)',
    reason: 'Burst creciente contra enemigos bajos de vida y presión de definitiva.',
  },
  FLEET: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8021, 9111, 9104, 8299, 8444, 8451, 5005, 5008, 5001],
    keystoneName: 'Pies Veloces',
    secondaryName: 'Valor (Segundo Aire)',
    reason: 'Sustain seguro y movilidad en línea frente a desgaste.',
  },
  PHASE_RUSH: {
    primaryStyleId: 8200,
    subStyleId: 8400,
    selectedPerkIds: [8230, 8275, 8234, 8236, 8444, 8451, 5008, 5008, 5001],
    keystoneName: 'Fase Veloz',
    secondaryName: 'Valor (Segundo Aire)',
    reason: 'Explosión de velocidad de movimiento para entrar y salir de intercambios.',
  },
  HAIL_OF_BLADES: {
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [9923, 8143, 8140, 8135, 9111, 9104, 5005, 5008, 5001],
    keystoneName: 'Lluvia de Cuchillas',
    secondaryName: 'Precisión (Triunfo)',
    reason: 'Ráfaga de ataques básicos muy rápida para ganar el trade corto.',
  },
  GUARDIAN: {
    primaryStyleId: 8400,
    subStyleId: 8300,
    selectedPerkIds: [8465, 8463, 8473, 8453, 8304, 8347, 5007, 5001, 5001],
    keystoneName: 'Guardián',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Protección y escudo reactivo para tu compañero de línea.',
  },
};

export const BUILD_TEMPLATES: Record<BuildTemplateId, BuildTemplate> = {
  mage_mana: {
    id: 'mage_mana', archetype: 'mage',
    coreItems: [6655, 4645, 3157, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033,
    penItem: 3135, firstComponent: 3802, runePreset: 'COMET',
  },
  mage_dot: {
    id: 'mage_dot', archetype: 'mage',
    coreItems: [2503, 6653, 3116, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033,
    penItem: 3135, firstComponent: 3802, runePreset: 'COMET',
  },
  mage_nomana: {
    id: 'mage_nomana', archetype: 'mage',
    coreItems: [3152, 4645, 3157, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033,
    penItem: 3135, firstComponent: 3145, runePreset: 'COMET',
  },
  ap_assassin: {
    id: 'ap_assassin', archetype: 'assassin',
    coreItems: [4646, 3100, 3157, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033,
    penItem: 3135, firstComponent: 3145, runePreset: 'ELECTROCUTE',
  },
  ap_bruiser: {
    id: 'ap_bruiser', archetype: 'bruiser',
    coreItems: [6653, 4633, 3157, 3116], bootsItem: 3111,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 8020, mrDefComponent: 1057,
    penItem: 3135, firstComponent: 3147, runePreset: 'CONQUEROR',
  },
  ap_onhit: {
    id: 'ap_onhit', archetype: 'marksman',
    coreItems: [3115, 3124, 3089, 3157], bootsItem: 3006,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3091, mrDefComponent: 1057,
    penItem: 3135, firstComponent: 1043, runePreset: 'LT',
  },
  ad_bruiser: {
    id: 'ad_bruiser', archetype: 'bruiser',
    coreItems: [6610, 3071, 3053, 6333], bootsItem: 3047,
    antiHealItem: 6609, antiHealComponent: 3123,
    armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 3155,
    penItem: 6694, firstComponent: 3044, runePreset: 'CONQUEROR',
  },
  ad_assassin: {
    id: 'ad_assassin', archetype: 'assassin',
    coreItems: [3142, 6697, 6694, 3814], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123,
    armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 3155,
    penItem: 6694, firstComponent: 3134, runePreset: 'ELECTROCUTE',
  },
  ad_crit: {
    id: 'ad_crit', archetype: 'marksman',
    coreItems: [3032, 3031, 3036, 3026], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123,
    armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 3155,
    penItem: 3036, firstComponent: 1037, runePreset: 'LT',
  },
  ad_onhit: {
    id: 'ad_onhit', archetype: 'marksman',
    coreItems: [3153, 3124, 3302, 3091], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123,
    armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057,
    penItem: 3302, firstComponent: 1043, runePreset: 'LT',
  },
  ad_caster: {
    id: 'ad_caster', archetype: 'marksman',
    coreItems: [3078, 3004, 6694, 3026], bootsItem: 3158,
    antiHealItem: 3033, antiHealComponent: 3123,
    armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 3155,
    penItem: 6694, firstComponent: 3057, runePreset: 'CONQUEROR',
  },
  tank: {
    id: 'tank', archetype: 'tank',
    coreItems: [3068, 3075, 6665, 2504], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076,
    armorDefItem: 3110, armorDefComponent: 1031,
    mrDefItem: 2504, mrDefComponent: 1057,
    penItem: 0, firstComponent: 6660, runePreset: 'GRASP',
  },
  engage: {
    id: 'engage', archetype: 'engage',
    coreItems: [3190, 3109, 3050, 3075], bootsItem: 3111,
    antiHealItem: 3075, antiHealComponent: 3076,
    armorDefItem: 3109, armorDefComponent: 1029,
    mrDefItem: 3190, mrDefComponent: 1033,
    penItem: 0, firstComponent: 1029, runePreset: 'AFTERSHOCK',
  },
  enchanter: {
    id: 'enchanter', archetype: 'enchanter',
    coreItems: [6617, 3504, 6616, 3107], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916,
    armorDefItem: 3190, armorDefComponent: 1029,
    mrDefItem: 3222, mrDefComponent: 1033,
    penItem: 0, firstComponent: 4642, runePreset: 'AERY',
  },
};

export interface ChampionBaseEntry {
  id: string;
  roles: Role[];
  damageType: 'AD' | 'AP' | 'MIXED';
  template: BuildTemplateId;
  tags: ChampTag[];
  coreItems?: number[];
  bootsItem?: number;
  runePreset?: BaseRunePresetId;
  firstComponent?: number;
}

// 118 campeones base (los 4 curados — Heimerdinger, Shaco, Shen, Teemo — viven en championMeta.ts)
export const CHAMPION_BASE_TABLE: ChampionBaseEntry[] = [
  { id: 'Akshan', roles: ['MIDDLE', 'TOP'], damageType: 'AD', template: 'ad_crit', tags: ['earlyDominant'] },
  { id: 'Alistar', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'dive'], coreItems: [3190, 2524, 3109, 3050], bootsItem: 3009, runePreset: 'AFTERSHOCK' },
  { id: 'Ambessa', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'earlyDominant'] },
  { id: 'Anivia', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'scaling'], coreItems: [6657, 3003, 2522, 3157], bootsItem: 3020, runePreset: 'ELECTROCUTE' },
  { id: 'Annie', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC'] },
  { id: 'Aphelios', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
  { id: 'AurelionSol', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling'] },
  { id: 'Aurora', roles: ['MIDDLE', 'TOP'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'Azir', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['scaling', 'poke'] },
  { id: 'Bard', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'ganker'] },
  { id: 'Belveth', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling', 'dive'] },
  { id: 'Brand', roles: ['UTILITY', 'MIDDLE', 'JUNGLE'], damageType: 'AP', template: 'mage_dot', tags: ['poke', 'antiTank'] },
  { id: 'Braum', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'shieldHeavy'], coreItems: [3190, 2524, 3109, 3075], bootsItem: 3047, runePreset: 'GUARDIAN' },
  { id: 'Briar', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'dive', 'earlyDominant', 'ganker'] },
  { id: 'Cassiopeia', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling', 'antiTank'] },
  { id: 'Chogath', roles: ['TOP'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'scaling'], coreItems: [3084, 2502, 3075, 6665], bootsItem: 3009, runePreset: 'GRASP' },
  { id: 'Corki', roles: ['MIDDLE', 'BOTTOM'], damageType: 'MIXED', template: 'ad_crit', tags: ['poke', 'scaling'] },
  { id: 'Diana', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['dive', 'assassin'], coreItems: [3115, 2510, 3157, 3089], bootsItem: 3020, runePreset: 'CONQUEROR' },
  { id: 'Draven', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['earlyDominant'] },
  { id: 'DrMundo', roles: ['TOP', 'JUNGLE'], damageType: 'MIXED', template: 'tank', tags: ['heavyHeal', 'frontline', 'scaling'], coreItems: [3084, 3083, 2501, 3065], bootsItem: 3009, runePreset: 'GRASP' },
  { id: 'Ekko', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'dive'], coreItems: [3100, 3146, 4645, 3089], bootsItem: 3020, runePreset: 'ELECTROCUTE' },
  { id: 'Elise', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_assassin', tags: ['earlyDominant', 'ganker', 'heavyCC'] },
  { id: 'Evelynn', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'scaling'] },
  { id: 'Fiddlesticks', roles: ['JUNGLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'heavyHeal'], coreItems: [3118, 4645, 3157, 3135], bootsItem: 3020, runePreset: 'DARK_HARVEST' },
  { id: 'Fiora', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'scaling', 'antiTank'], coreItems: [3074, 3078, 6333, 3053], bootsItem: 3047, runePreset: 'CONQUEROR' },
  { id: 'Fizz', roles: ['MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'dive'] },
  { id: 'Galio', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'ap_bruiser', tags: ['heavyCC', 'frontline'] },
  { id: 'Gangplank', roles: ['TOP'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'poke'] },
  { id: 'Gnar', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyCC', 'frontline', 'poke'] },
  { id: 'Gragas', roles: ['JUNGLE', 'TOP', 'UTILITY'], damageType: 'AP', template: 'ap_bruiser', tags: ['heavyCC', 'dive'] },
  { id: 'Gwen', roles: ['TOP', 'JUNGLE'], damageType: 'AP', template: 'ap_bruiser', tags: ['scaling', 'antiTank', 'heavyHeal'], coreItems: [3115, 2510, 4633, 3089], bootsItem: 3047, runePreset: 'CONQUEROR' },
  { id: 'Hecarim', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'ganker', 'heavyHeal'] },
  { id: 'Illaoi', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'frontline'], coreItems: [3071, 6610, 3053, 3065], bootsItem: 3047, runePreset: 'GRASP' },
  { id: 'Irelia', roles: ['TOP', 'MIDDLE'], damageType: 'AD', template: 'ad_onhit', tags: ['dive', 'earlyDominant', 'heavyHeal'] },
  { id: 'Ivern', roles: ['JUNGLE'], damageType: 'AP', template: 'enchanter', tags: ['shieldHeavy', 'heavyCC'] },
  { id: 'Janna', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['shieldHeavy', 'heavyCC'] },
  { id: 'Jayce', roles: ['TOP', 'MIDDLE'], damageType: 'AD', template: 'ad_assassin', tags: ['poke', 'earlyDominant'] },
  { id: 'Kalista', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_onhit', tags: ['earlyDominant'] },
  { id: 'Karthus', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling'] },
  { id: 'Kassadin', roles: ['MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['scaling', 'assassin', 'dive'] },
  { id: 'Kayle', roles: ['TOP', 'MIDDLE'], damageType: 'AP', template: 'ap_onhit', tags: ['scaling'], coreItems: [3115, 2510, 3089, 4645], bootsItem: 3009, runePreset: 'PTA' },
  { id: 'Kennen', roles: ['TOP'], damageType: 'AP', template: 'mage_nomana', tags: ['heavyCC', 'poke'] },
  { id: 'Kindred', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling'] },
  { id: 'Kled', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'earlyDominant'], coreItems: [3074, 6692, 6610, 3053], bootsItem: 3047, runePreset: 'CONQUEROR' },
  { id: 'KogMaw', roles: ['BOTTOM'], damageType: 'MIXED', template: 'ad_onhit', tags: ['scaling', 'antiTank'] },
  { id: 'KSante', roles: ['TOP'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline'] },
  { id: 'Lillia', roles: ['JUNGLE', 'TOP'], damageType: 'AP', template: 'mage_dot', tags: ['scaling', 'heavyCC'] },
  { id: 'Lissandra', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'dive'] },
  { id: 'Locke', roles: ['MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin'] },
  { id: 'Malzahar', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['heavyCC'] },
  { id: 'Maokai', roles: ['UTILITY', 'JUNGLE', 'TOP'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline'] },
  { id: 'MasterYi', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling', 'dive'] },
  { id: 'Mel', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'Milio', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['shieldHeavy', 'heavyHeal'] },
  { id: 'MonkeyKing', roles: ['TOP', 'JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyCC', 'dive'] },
  { id: 'Morgana', roles: ['UTILITY', 'MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['heavyCC', 'shieldHeavy'] },
  { id: 'Naafiri', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'dive'] },
  { id: 'Nasus', roles: ['TOP'], damageType: 'AD', template: 'tank', tags: ['scaling', 'frontline'], coreItems: [3078, 3110, 3065, 3742], bootsItem: 3158, runePreset: 'FLEET' },
  { id: 'Neeko', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC'] },
  { id: 'Nidalee', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_assassin', tags: ['poke', 'earlyDominant', 'ganker'] },
  { id: 'Nilah', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['dive', 'scaling'] },
  { id: 'Nocturne', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'ganker'] },
  { id: 'Nunu', roles: ['JUNGLE'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'ganker'] },
  { id: 'Olaf', roles: ['TOP', 'JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'earlyDominant', 'dive'] },
  { id: 'Pantheon', roles: ['UTILITY', 'MIDDLE', 'TOP', 'JUNGLE'], damageType: 'AD', template: 'ad_assassin', tags: ['earlyDominant', 'dive', 'ganker'] },
  { id: 'Poppy', roles: ['TOP', 'JUNGLE', 'UTILITY'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline'] },
  { id: 'Qiyana', roles: ['MIDDLE', 'JUNGLE'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'heavyCC'] },
  { id: 'Quinn', roles: ['TOP'], damageType: 'AD', template: 'ad_assassin', tags: ['earlyDominant', 'ganker'] },
  { id: 'Rakan', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'dive'] },
  { id: 'Rammus', roles: ['JUNGLE'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'ganker'] },
  { id: 'RekSai', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'ganker', 'heavyCC'] },
  { id: 'Rell', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'dive'], coreItems: [3190, 2524, 3050, 3109], bootsItem: 3009, runePreset: 'AFTERSHOCK' },
  { id: 'Renata', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['heavyCC', 'shieldHeavy'] },
  { id: 'Renekton', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'dive', 'heavyHeal'], coreItems: [6692, 3071, 3053, 6333], bootsItem: 3047, runePreset: 'PTA' },
  { id: 'Rengar', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'dive'] },
  { id: 'Riven', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'dive'], coreItems: [6692, 6610, 6333, 6694], bootsItem: 3158, runePreset: 'CONQUEROR' },
  { id: 'Rumble', roles: ['TOP', 'MIDDLE'], damageType: 'AP', template: 'mage_nomana', tags: ['earlyDominant', 'poke'] },
  { id: 'Ryze', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['scaling'], coreItems: [6657, 3003, 2522, 3089], bootsItem: 3158, runePreset: 'PHASE_RUSH' },
  { id: 'Samira', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['dive', 'earlyDominant'] },
  { id: 'Sejuani', roles: ['JUNGLE'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'dive'] },
  { id: 'Senna', roles: ['UTILITY', 'BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'poke', 'heavyHeal'] },
  { id: 'Seraphine', roles: ['UTILITY', 'MIDDLE', 'BOTTOM'], damageType: 'AP', template: 'enchanter', tags: ['heavyCC', 'shieldHeavy', 'scaling'] },
  { id: 'Shyvana', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_bruiser', tags: ['scaling', 'dive'] },
  { id: 'Singed', roles: ['TOP'], damageType: 'AP', template: 'ap_bruiser', tags: ['frontline', 'scaling'], coreItems: [6653, 3116, 4633, 6665], bootsItem: 3009, runePreset: 'CONQUEROR' },
  { id: 'Sion', roles: ['TOP'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline', 'scaling'] },
  { id: 'Sivir', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
  { id: 'Skarner', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline'] },
  { id: 'Smolder', roles: ['BOTTOM', 'MIDDLE'], damageType: 'AD', template: 'ad_caster', tags: ['scaling', 'poke'] },
  { id: 'Sona', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['heavyHeal', 'scaling'] },
  { id: 'Swain', roles: ['UTILITY', 'MIDDLE', 'BOTTOM'], damageType: 'AP', template: 'mage_dot', tags: ['heavyHeal', 'heavyCC', 'frontline'], coreItems: [2503, 3116, 6653, 3157], bootsItem: 3020, runePreset: 'CONQUEROR' },
  { id: 'TahmKench', roles: ['TOP', 'UTILITY'], damageType: 'AP', template: 'tank', tags: ['frontline', 'heavyHeal', 'heavyCC'] },
  { id: 'Taliyah', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke', 'ganker'] },
  { id: 'Talon', roles: ['MIDDLE', 'JUNGLE'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'ganker'] },
  { id: 'Taric', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyHeal', 'heavyCC', 'frontline'] },
  { id: 'Tristana', roles: ['BOTTOM', 'MIDDLE'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'earlyDominant'] },
  { id: 'Trundle', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['antiTank', 'heavyHeal'] },
  { id: 'Tryndamere', roles: ['TOP'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'dive'], coreItems: [6672, 6675, 3031, 3033], bootsItem: 3006, runePreset: 'LT' },
  { id: 'TwistedFate', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'ganker'] },
  { id: 'Twitch', roles: ['BOTTOM', 'JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling'], coreItems: [3153, 3085, 2512, 3031], bootsItem: 3006, runePreset: 'LT' },
  { id: 'Udyr', roles: ['JUNGLE', 'TOP'], damageType: 'MIXED', template: 'tank', tags: ['frontline', 'heavyHeal'] },
  { id: 'Urgot', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['frontline', 'earlyDominant'] },
  { id: 'Varus', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_onhit', tags: ['poke', 'heavyCC'] },
  { id: 'Velkoz', roles: ['UTILITY', 'MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke', 'antiTank'] },
  { id: 'Vex', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC'] },
  { id: 'Vladimir', roles: ['MIDDLE', 'TOP'], damageType: 'AP', template: 'mage_nomana', tags: ['heavyHeal', 'scaling'] },
  { id: 'Volibear', roles: ['TOP', 'JUNGLE'], damageType: 'MIXED', template: 'ap_bruiser', tags: ['heavyCC', 'frontline', 'dive', 'heavyHeal'], coreItems: [6657, 6675, 3065, 3110], bootsItem: 3158, runePreset: 'PTA' },
  { id: 'Xayah', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'heavyCC'] },
  { id: 'Xerath', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'XinZhao', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'ganker', 'dive'] },
  { id: 'Yorick', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['scaling', 'heavyHeal'], coreItems: [3078, 3161, 3071, 3053], bootsItem: 3047, runePreset: 'CONQUEROR' },
  { id: 'Yunara', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'], coreItems: [3032, 2512, 3031, 3036], bootsItem: 3006, runePreset: 'LT' },
  { id: 'Yuumi', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['heavyHeal', 'scaling', 'shieldHeavy'] },
  { id: 'Zaahen', roles: ['TOP', 'JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'scaling'] },
  { id: 'Zeri', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
  { id: 'Ziggs', roles: ['BOTTOM', 'MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'Zilean', roles: ['UTILITY', 'MIDDLE'], damageType: 'AP', template: 'enchanter', tags: ['heavyCC', 'scaling'] },
  { id: 'Zoe', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke', 'heavyCC'] },
  { id: 'Zyra', roles: ['UTILITY'], damageType: 'AP', template: 'mage_dot', tags: ['poke', 'heavyCC'] },
];

export const CHAMPION_BASE_BY_ID = new Map<string, ChampionBaseEntry>(
  CHAMPION_BASE_TABLE.map((e) => [e.id.toLowerCase(), e])
);

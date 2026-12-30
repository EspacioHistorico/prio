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
  | 'AERY';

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
}

// 118 campeones base (los 4 curados — Heimerdinger, Shaco, Shen, Teemo — viven en championMeta.ts)
export const CHAMPION_BASE_TABLE: ChampionBaseEntry[] = [
  { id: 'Akshan', roles: ['MIDDLE', 'TOP'], damageType: 'AD', template: 'ad_crit', tags: ['earlyDominant'] },
  { id: 'Alistar', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'dive'] },
  { id: 'Ambessa', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'earlyDominant'] },
  { id: 'Anivia', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'scaling'] },
  { id: 'Annie', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC'] },
  { id: 'Aphelios', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
  { id: 'AurelionSol', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling'] },
  { id: 'Aurora', roles: ['MIDDLE', 'TOP'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'Azir', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['scaling', 'poke'] },
  { id: 'Bard', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'ganker'] },
  { id: 'Belveth', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling', 'dive'] },
  { id: 'Brand', roles: ['UTILITY', 'MIDDLE', 'JUNGLE'], damageType: 'AP', template: 'mage_dot', tags: ['poke', 'antiTank'] },
  { id: 'Braum', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'shieldHeavy'] },
  { id: 'Briar', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'dive', 'earlyDominant', 'ganker'] },
  { id: 'Cassiopeia', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling', 'antiTank'] },
  { id: 'Chogath', roles: ['TOP'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'scaling'] },
  { id: 'Corki', roles: ['MIDDLE', 'BOTTOM'], damageType: 'MIXED', template: 'ad_crit', tags: ['poke', 'scaling'] },
  { id: 'Diana', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['dive', 'assassin'] },
  { id: 'Draven', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['earlyDominant'] },
  { id: 'DrMundo', roles: ['TOP', 'JUNGLE'], damageType: 'MIXED', template: 'tank', tags: ['heavyHeal', 'frontline', 'scaling'] },
  { id: 'Ekko', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'dive'] },
  { id: 'Elise', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_assassin', tags: ['earlyDominant', 'ganker', 'heavyCC'] },
  { id: 'Evelynn', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'scaling'] },
  { id: 'Fiddlesticks', roles: ['JUNGLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'heavyHeal'] },
  { id: 'Fiora', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'scaling', 'antiTank'] },
  { id: 'Fizz', roles: ['MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['assassin', 'dive'] },
  { id: 'Galio', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'ap_bruiser', tags: ['heavyCC', 'frontline'] },
  { id: 'Gangplank', roles: ['TOP'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'poke'] },
  { id: 'Gnar', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyCC', 'frontline', 'poke'] },
  { id: 'Gragas', roles: ['JUNGLE', 'TOP', 'UTILITY'], damageType: 'AP', template: 'ap_bruiser', tags: ['heavyCC', 'dive'] },
  { id: 'Gwen', roles: ['TOP', 'JUNGLE'], damageType: 'AP', template: 'ap_bruiser', tags: ['scaling', 'antiTank', 'heavyHeal'] },
  { id: 'Hecarim', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'ganker', 'heavyHeal'] },
  { id: 'Illaoi', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['heavyHeal', 'frontline'] },
  { id: 'Irelia', roles: ['TOP', 'MIDDLE'], damageType: 'AD', template: 'ad_onhit', tags: ['dive', 'earlyDominant', 'heavyHeal'] },
  { id: 'Ivern', roles: ['JUNGLE'], damageType: 'AP', template: 'enchanter', tags: ['shieldHeavy', 'heavyCC'] },
  { id: 'Janna', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['shieldHeavy', 'heavyCC'] },
  { id: 'Jayce', roles: ['TOP', 'MIDDLE'], damageType: 'AD', template: 'ad_assassin', tags: ['poke', 'earlyDominant'] },
  { id: 'Kalista', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_onhit', tags: ['earlyDominant'] },
  { id: 'Karthus', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'mage_dot', tags: ['scaling'] },
  { id: 'Kassadin', roles: ['MIDDLE'], damageType: 'AP', template: 'ap_assassin', tags: ['scaling', 'assassin', 'dive'] },
  { id: 'Kayle', roles: ['TOP', 'MIDDLE'], damageType: 'AP', template: 'ap_onhit', tags: ['scaling'] },
  { id: 'Kennen', roles: ['TOP'], damageType: 'AP', template: 'mage_nomana', tags: ['heavyCC', 'poke'] },
  { id: 'Kindred', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling'] },
  { id: 'Kled', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['dive', 'earlyDominant'] },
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
  { id: 'Nasus', roles: ['TOP'], damageType: 'AD', template: 'tank', tags: ['scaling', 'frontline'] },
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
  { id: 'Rell', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyCC', 'frontline', 'dive'] },
  { id: 'Renata', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['heavyCC', 'shieldHeavy'] },
  { id: 'Renekton', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'dive', 'heavyHeal'] },
  { id: 'Rengar', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'dive'] },
  { id: 'Riven', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'dive'] },
  { id: 'Rumble', roles: ['TOP', 'MIDDLE'], damageType: 'AP', template: 'mage_nomana', tags: ['earlyDominant', 'poke'] },
  { id: 'Ryze', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['scaling'] },
  { id: 'Samira', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['dive', 'earlyDominant'] },
  { id: 'Sejuani', roles: ['JUNGLE'], damageType: 'AP', template: 'tank', tags: ['heavyCC', 'frontline', 'dive'] },
  { id: 'Senna', roles: ['UTILITY', 'BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'poke', 'heavyHeal'] },
  { id: 'Seraphine', roles: ['UTILITY', 'MIDDLE', 'BOTTOM'], damageType: 'AP', template: 'enchanter', tags: ['heavyCC', 'shieldHeavy', 'scaling'] },
  { id: 'Shyvana', roles: ['JUNGLE'], damageType: 'AP', template: 'ap_bruiser', tags: ['scaling', 'dive'] },
  { id: 'Singed', roles: ['TOP'], damageType: 'AP', template: 'ap_bruiser', tags: ['frontline', 'scaling'] },
  { id: 'Sion', roles: ['TOP'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline', 'scaling'] },
  { id: 'Sivir', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
  { id: 'Skarner', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'tank', tags: ['heavyCC', 'frontline'] },
  { id: 'Smolder', roles: ['BOTTOM', 'MIDDLE'], damageType: 'AD', template: 'ad_caster', tags: ['scaling', 'poke'] },
  { id: 'Sona', roles: ['UTILITY'], damageType: 'AP', template: 'enchanter', tags: ['heavyHeal', 'scaling'] },
  { id: 'Swain', roles: ['UTILITY', 'MIDDLE', 'BOTTOM'], damageType: 'AP', template: 'mage_dot', tags: ['heavyHeal', 'heavyCC', 'frontline'] },
  { id: 'TahmKench', roles: ['TOP', 'UTILITY'], damageType: 'AP', template: 'tank', tags: ['frontline', 'heavyHeal', 'heavyCC'] },
  { id: 'Taliyah', roles: ['JUNGLE', 'MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke', 'ganker'] },
  { id: 'Talon', roles: ['MIDDLE', 'JUNGLE'], damageType: 'AD', template: 'ad_assassin', tags: ['assassin', 'ganker'] },
  { id: 'Taric', roles: ['UTILITY'], damageType: 'AP', template: 'engage', tags: ['heavyHeal', 'heavyCC', 'frontline'] },
  { id: 'Tristana', roles: ['BOTTOM', 'MIDDLE'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'earlyDominant'] },
  { id: 'Trundle', roles: ['JUNGLE', 'TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['antiTank', 'heavyHeal'] },
  { id: 'Tryndamere', roles: ['TOP'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'dive'] },
  { id: 'TwistedFate', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC', 'ganker'] },
  { id: 'Twitch', roles: ['BOTTOM', 'JUNGLE'], damageType: 'AD', template: 'ad_onhit', tags: ['scaling'] },
  { id: 'Udyr', roles: ['JUNGLE', 'TOP'], damageType: 'MIXED', template: 'tank', tags: ['frontline', 'heavyHeal'] },
  { id: 'Urgot', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['frontline', 'earlyDominant'] },
  { id: 'Varus', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_onhit', tags: ['poke', 'heavyCC'] },
  { id: 'Velkoz', roles: ['UTILITY', 'MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['poke', 'antiTank'] },
  { id: 'Vex', roles: ['MIDDLE'], damageType: 'AP', template: 'mage_mana', tags: ['heavyCC'] },
  { id: 'Vladimir', roles: ['MIDDLE', 'TOP'], damageType: 'AP', template: 'mage_nomana', tags: ['heavyHeal', 'scaling'] },
  { id: 'Volibear', roles: ['TOP', 'JUNGLE'], damageType: 'MIXED', template: 'ap_bruiser', tags: ['heavyCC', 'frontline', 'dive', 'heavyHeal'] },
  { id: 'Xayah', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling', 'heavyCC'] },
  { id: 'Xerath', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', template: 'mage_mana', tags: ['poke'] },
  { id: 'XinZhao', roles: ['JUNGLE'], damageType: 'AD', template: 'ad_bruiser', tags: ['earlyDominant', 'ganker', 'dive'] },
  { id: 'Yorick', roles: ['TOP'], damageType: 'AD', template: 'ad_bruiser', tags: ['scaling', 'heavyHeal'] },
  { id: 'Yunara', roles: ['BOTTOM'], damageType: 'AD', template: 'ad_crit', tags: ['scaling'] },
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

import fs from 'node:fs';
import path from 'node:path';
import { ensureDataDir, getDataDir, migrateLegacyDataIfNeeded } from './config.js';

export const DDRAGON_SCHEMA_VERSION = 2;

export interface DDragonItemInfo {
  id: number;
  name: string;
  cost: number;
  baseCost?: number;
  tags: string[];
  stats: Record<string, number>;
  purchasable?: boolean;
  map11?: boolean;
  from?: number[];
  into?: number[];
  maxStacks?: number;
  consumed?: boolean;
}

export interface DDragonChampionInfo {
  id: string; // ej. "MonkeyKing" o "Ahri"
  key: number; // ID numérico de Riot
  name: string; // Nombre en es_MX
  tags?: string[];
  info?: { attack: number; defense: number; magic: number; difficulty: number };
  attackRange?: number;
  ultimateName?: string;
  enemytips?: string[];
  spellsTooltipHtml?: string[];
  passiveDescHtml?: string;
}

export interface DDragonCache {
  schemaVersion?: number;
  patch: string;
  updatedAt: string;
  champions: Record<string, DDragonChampionInfo>;
  championsByKey: Record<number, DDragonChampionInfo>;
  championsById: Record<string, DDragonChampionInfo>;
  items: Record<number, DDragonItemInfo>;
}

function getCachePath(): string {
  return path.join(getDataDir(), 'ddragon-cache.json');
}
const DEFAULT_PATCH = '16.24.1';

const FALLBACK_ITEMS: Record<number, DDragonItemInfo> = {
  1001: { id: 1001, name: 'Botas', cost: 300, tags: ['Boots'], stats: {}, into: [3006, 3008, 3009, 3010, 3020, 3047, 3111, 3117, 3158] },
  1026: { id: 1026, name: 'Vara Explosiva', cost: 850, baseCost: 850, tags: ['SpellDamage'], stats: { FlatMagicDamageMod: 45 } },
  1027: { id: 1027, name: 'Cristal de Zafiro', cost: 300, baseCost: 300, tags: ['Mana'], stats: {} },
  1029: { id: 1029, name: 'Armadura de Tela', cost: 300, baseCost: 300, tags: ['Armor'], stats: { FlatArmorMod: 15 } },
  1031: { id: 1031, name: 'Chaleco de Cadena', cost: 800, tags: ['Armor'], stats: { FlatArmorMod: 40 }, from: [1029] },
  1033: { id: 1033, name: 'Manto de Anulación de Magia', cost: 400, tags: ['SpellBlock'], stats: { FlatSpellBlockMod: 20 } },
  1036: { id: 1036, name: 'Espada Larga', cost: 350, tags: ['Damage'], stats: { FlatPhysicalDamageMod: 10 } },
  1037: { id: 1037, name: 'Pico', cost: 875, tags: ['Damage'], stats: { FlatPhysicalDamageMod: 25 } },
  1038: { id: 1038, name: 'Espadón', cost: 1300, tags: ['Damage'], stats: { FlatPhysicalDamageMod: 40 } },
  1043: { id: 1043, name: 'Arco Recurvo', cost: 700, tags: ['AttackSpeed'], stats: {} },
  1052: { id: 1052, name: 'Tomo Amplificador', cost: 400, tags: ['SpellDamage'], stats: { FlatMagicDamageMod: 20 } },
  1055: { id: 1055, name: 'Espada de Doran', cost: 450, tags: ['Damage'], stats: {} },
  1056: { id: 1056, name: 'Anillo de Doran', cost: 400, tags: ['SpellDamage'], stats: {} },
  1057: { id: 1057, name: 'Capa de Negatrones', cost: 850, tags: ['SpellBlock'], stats: { FlatSpellBlockMod: 45 } },
  1058: { id: 1058, name: 'Vara Innecesariamente Grande', cost: 1200, tags: ['SpellDamage'], stats: { FlatMagicDamageMod: 65 } },
  1082: { id: 1082, name: 'Sello Oscuro', cost: 350, tags: ['SpellDamage'], stats: {} },
  2003: { id: 2003, name: 'Poción de Vida', cost: 50, baseCost: 50, tags: ['Consumable'], stats: {}, maxStacks: 5, consumed: true },
  2022: { id: 2022, name: 'Mota Brillante', cost: 250, baseCost: 250, tags: ['CooldownReduction'], stats: {} },
  2055: { id: 2055, name: 'Centinela de Control', cost: 75, baseCost: 75, tags: ['Vision'], stats: {}, maxStacks: 2, consumed: true },
  2420: { id: 2420, name: 'Guardabrazo del Buscador', cost: 1600, baseCost: 500, tags: ['SpellDamage', 'Armor'], stats: { FlatArmorMod: 25 }, from: [1052, 1029, 1052], into: [3157] },
  2422: { id: 2422, name: 'Calzado Ligeramente Mágico', cost: 300, tags: ['Boots'], stats: {}, into: [3006, 3008, 3009, 3020, 3047, 3111, 3117, 3158] },
  2501: { id: 2501, name: 'Cota Sangrienta del Soberano', cost: 3300, tags: ['Damage', 'Health'], stats: {} },
  2502: { id: 2502, name: 'Desesperanza Eterna', cost: 2800, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 35, FlatSpellBlockMod: 35 } },
  2503: { id: 2503, name: 'Antorcha de Fuego Oscuro', cost: 2800, tags: ['SpellDamage', 'Mana'], stats: {} },
  2504: { id: 2504, name: 'Rookern Kaénico', cost: 2900, tags: ['SpellBlock', 'Health'], stats: { FlatSpellBlockMod: 80 } },
  2510: { id: 2510, name: 'Ocaso y Alba', cost: 3100, tags: ['SpellDamage', 'Health', 'AttackSpeed'], stats: {} },
  2512: { id: 2512, name: 'Proyectiles Cazademonios', cost: 2650, tags: ['AttackSpeed', 'CriticalStrike'], stats: {} },
  2522: { id: 2522, name: 'Actualizador', cost: 2800, tags: ['SpellDamage', 'Mana'], stats: {} },
  2524: { id: 2524, name: 'Flautas de Bandle', cost: 2300, tags: ['Armor', 'SpellBlock', 'Health'], stats: { FlatArmorMod: 25, FlatSpellBlockMod: 25 } },
  3003: { id: 3003, name: 'Báculo del Arcángel', cost: 2900, tags: ['SpellDamage', 'Mana'], stats: {} },
  3004: { id: 3004, name: 'Manamune', cost: 2900, tags: ['Damage', 'Mana'], stats: {} },
  3006: { id: 3006, name: 'Grebas del Berserker', cost: 1100, tags: ['Boots'], stats: {}, from: [1001, 1042, 1042], into: [3172] },
  3008: { id: 3008, name: 'Grebas Glotonas', cost: 1100, tags: ['Boots'], stats: {}, from: [1001], into: [3168] },
  3009: { id: 3009, name: 'Botas de Rapidez', cost: 1000, tags: ['Boots'], stats: {}, from: [1001], into: [3170] },
  3010: { id: 3010, name: 'Botas Simbióticas', cost: 900, tags: ['Boots'], stats: {}, from: [1001], into: [3013] },
  3013: { id: 3013, name: 'Botas Sincronizadas', cost: 900, tags: ['Boots'], stats: {}, from: [3010], into: [3176] },
  3020: { id: 3020, name: 'Botas del Hechicero', cost: 1100, tags: ['Boots'], stats: {}, from: [1001], into: [3175] },
  3026: { id: 3026, name: 'Ángel Guardián', cost: 3200, tags: ['Armor', 'Damage'], stats: { FlatArmorMod: 45 } },
  3031: { id: 3031, name: 'Filo del Infinito', cost: 3400, tags: ['Damage', 'CriticalStrike'], stats: {} },
  3032: { id: 3032, name: 'Flechas Salvajes de Yun Tal', cost: 3000, tags: ['Damage', 'CriticalStrike'], stats: {} },
  3033: { id: 3033, name: 'Recordatorio Mortal', cost: 3200, tags: ['Damage', 'ArmorPenetration'], stats: {} },
  3036: { id: 3036, name: 'Recuerdos de Lord Dominik', cost: 3000, tags: ['Damage', 'ArmorPenetration'], stats: {} },
  3044: { id: 3044, name: 'Bacteriófago', cost: 1100, tags: ['Damage', 'Health'], stats: {} },
  3046: { id: 3046, name: 'Bailarín Espectral', cost: 2650, tags: ['AttackSpeed', 'CriticalStrike'], stats: {} },
  3047: { id: 3047, name: 'Punteras de Acero Revestidas', cost: 1200, tags: ['Boots', 'Armor'], stats: { FlatArmorMod: 25 }, from: [1001, 1029], into: [3174] },
  3050: { id: 3050, name: 'Convergencia de Zeke', cost: 2200, tags: ['Armor', 'SpellBlock'], stats: { FlatArmorMod: 25, FlatSpellBlockMod: 25 } },
  3053: { id: 3053, name: 'Guantelete de Sterak', cost: 3200, tags: ['Health', 'Damage'], stats: {} },
  3057: { id: 3057, name: 'Brillo', cost: 900, tags: ['Spellblade'], stats: {} },
  3065: { id: 3065, name: 'Apariencia Espiritual', cost: 2700, tags: ['SpellBlock', 'Health'], stats: { FlatSpellBlockMod: 50 } },
  3068: { id: 3068, name: 'Égida de Fuego Solar', cost: 2700, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 50 } },
  3071: { id: 3071, name: 'Cuchilla Oscura', cost: 3000, tags: ['Damage', 'Health'], stats: {} },
  3074: { id: 3074, name: 'Hidra Voraz', cost: 3300, tags: ['Damage', 'LifeSteal'], stats: {} },
  3075: { id: 3075, name: 'Cota de Espinas', cost: 2450, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 75 } },
  3076: { id: 3076, name: 'Chaleco de Zarzas', cost: 800, tags: ['Armor'], stats: { FlatArmorMod: 30 }, from: [1029, 1029] },
  3078: { id: 3078, name: 'Fuerza de la Trinidad', cost: 3333, tags: ['Damage', 'AttackSpeed'], stats: {} },
  3084: { id: 3084, name: 'Corazón de Acero', cost: 3000, tags: ['Health'], stats: {} },
  3085: { id: 3085, name: 'Huracán de Runaan', cost: 2650, tags: ['AttackSpeed', 'CriticalStrike'], stats: {} },
  3087: { id: 3087, name: 'Navaja de Statikk', cost: 3000, tags: ['Damage', 'AttackSpeed'], stats: {}, from: [1037, 1043] },
  3089: { id: 3089, name: 'Sombrero Mortífero de Rabadon', cost: 3500, baseCost: 1100, tags: ['SpellDamage'], stats: {}, from: [1058, 1058] },
  3091: { id: 3091, name: 'Final del Ingenio', cost: 2800, tags: ['SpellBlock', 'AttackSpeed'], stats: { FlatSpellBlockMod: 45 } },
  3094: { id: 3094, name: 'Cañón de Fuego Rápido', cost: 2650, tags: ['AttackSpeed', 'CriticalStrike'], stats: {} },
  3100: { id: 3100, name: 'Maldición del Liche', cost: 2900, tags: ['SpellDamage'], stats: {} },
  3102: { id: 3102, name: 'Velo de la Banshee', cost: 3000, tags: ['SpellDamage', 'SpellBlock'], stats: { FlatSpellBlockMod: 40 }, from: [1033] },
  3107: { id: 3107, name: 'Redención', cost: 2300, tags: ['Health', 'Support'], stats: {} },
  3109: { id: 3109, name: 'Promesa de Caballero', cost: 2200, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 40 } },
  3110: { id: 3110, name: 'Corazón de Hielo', cost: 2500, tags: ['Armor', 'Mana'], stats: { FlatArmorMod: 75 } },
  3111: { id: 3111, name: 'Botas de Mercurio', cost: 1250, tags: ['Boots', 'SpellBlock'], stats: { FlatSpellBlockMod: 20 }, from: [1001, 1033], into: [3173] },
  3115: { id: 3115, name: 'Diente de Nashor', cost: 2900, tags: ['SpellDamage', 'AttackSpeed'], stats: {} },
  3116: { id: 3116, name: 'Cetro de Cristal de Rylai', cost: 2600, tags: ['SpellDamage', 'Health'], stats: {} },
  3117: { id: 3117, name: 'Botas de Movilidad', cost: 1000, tags: ['Boots'], stats: {}, from: [1001] },
  3118: { id: 3118, name: 'Maldad', cost: 2700, baseCost: 650, tags: ['SpellDamage', 'Mana'], stats: {}, from: [3802, 1026] },
  3123: { id: 3123, name: 'Llamado del Verdugo', cost: 800, baseCost: 450, tags: ['Damage'], stats: {}, from: [1036] },
  3124: { id: 3124, name: 'Espadafuria de Guinsoo', cost: 3000, tags: ['Damage', 'SpellDamage', 'AttackSpeed'], stats: {} },
  3134: { id: 3134, name: 'Daga Dentada', cost: 1000, baseCost: 300, tags: ['Damage'], stats: {}, from: [1036, 1036] },
  3135: { id: 3135, name: 'Báculo del Vacío', cost: 3000, tags: ['SpellDamage', 'MagicPenetration'], stats: {} },
  3137: { id: 3137, name: 'Criptoflor', cost: 2850, tags: ['SpellDamage', 'MagicPenetration'], stats: {} },
  3142: { id: 3142, name: 'Espada Fantasma de Youmuu', cost: 2800, tags: ['Damage'], stats: {} },
  3143: { id: 3143, name: 'Presagio de Randuin', cost: 2700, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 75 } },
  3145: { id: 3145, name: 'Alternador Hextech', cost: 1100, baseCost: 300, tags: ['SpellDamage'], stats: {}, from: [1052, 1052] },
  3146: { id: 3146, name: 'Sablepistola Hextech', cost: 3000, tags: ['Damage', 'SpellDamage'], stats: {} },
  3147: { id: 3147, name: 'Máscara Abisal', cost: 1300, tags: ['SpellDamage', 'Health'], stats: {} },
  3152: { id: 3152, name: 'Cinturón Cohete Hextech', cost: 2650, tags: ['SpellDamage', 'Health'], stats: {} },
  3153: { id: 3153, name: 'Espada del Rey Arruinado', cost: 3200, tags: ['Damage', 'LifeSteal'], stats: {} },
  3155: { id: 3155, name: 'Sorbemaleficios', cost: 1300, tags: ['Damage', 'SpellBlock'], stats: { FlatSpellBlockMod: 25 }, from: [1036, 1033, 1036] },
  3156: { id: 3156, name: 'Fauces de Malmortius', cost: 3100, tags: ['Damage', 'SpellBlock'], stats: { FlatSpellBlockMod: 40 }, from: [3155] },
  3157: { id: 3157, name: 'Reloj de Arena de Zhonya', cost: 3250, tags: ['SpellDamage', 'Armor'], stats: { FlatArmorMod: 50 }, from: [1058, 2420] },
  3158: { id: 3158, name: 'Botas Jonias de la Lucidez', cost: 900, tags: ['Boots'], stats: {}, from: [1001, 2022], into: [3171] },
  3161: { id: 3161, name: 'Lanza de Shojin', cost: 3100, tags: ['Damage', 'Health'], stats: {} },
  3165: { id: 3165, name: 'Morellonomicón', cost: 2950, tags: ['SpellDamage'], stats: {} },
  3168: { id: 3168, name: 'Camino Inmortal', cost: 1100, tags: ['Boots'], stats: {}, from: [3008] },
  3170: { id: 3170, name: 'Botas de Marcha Rápida', cost: 1000, tags: ['Boots'], stats: {}, from: [3009] },
  3171: { id: 3171, name: 'Botas de Lucidez Carmesí', cost: 900, tags: ['Boots'], stats: {}, from: [3158] },
  3172: { id: 3172, name: 'Grebas Blindadas de Acero', cost: 1100, tags: ['Boots'], stats: {}, from: [3006] },
  3173: { id: 3173, name: 'Trituradoras Aceradas', cost: 1250, tags: ['Boots', 'SpellBlock'], stats: {}, from: [3111] },
  3174: { id: 3174, name: 'Blindadas de Avance', cost: 1200, tags: ['Boots', 'Armor'], stats: {}, from: [3047] },
  3175: { id: 3175, name: 'Zapatos de Lanzahechizos', cost: 1100, tags: ['Boots', 'MagicPenetration'], stats: {}, from: [3020] },
  3176: { id: 3176, name: 'Avance Implacable', cost: 900, tags: ['Boots'], stats: {}, from: [3013] },
  3179: { id: 3179, name: 'Guja Sombría', cost: 2600, tags: ['Damage'], stats: {} },
  3190: { id: 3190, name: 'Medallón de los Solari de Hierro', cost: 2200, tags: ['Armor', 'SpellBlock'], stats: { FlatArmorMod: 25, FlatSpellBlockMod: 25 } },
  3222: { id: 3222, name: 'Bendición de Mikael', cost: 2300, tags: ['Support'], stats: {} },
  3302: { id: 3302, name: 'Terminus', cost: 3000, tags: ['Damage', 'AttackSpeed'], stats: {} },
  3504: { id: 3504, name: 'Incensario Ardiente', cost: 2200, tags: ['Support', 'SpellDamage'], stats: {} },
  3508: { id: 3508, name: 'Saqueador de Esencias', cost: 3050, tags: ['Damage', 'CriticalStrike'], stats: {} },
  3742: { id: 3742, name: 'Coraza del Muerto', cost: 2900, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 55 } },
  3748: { id: 3748, name: 'Hidra Titánica', cost: 3300, tags: ['Damage', 'Health'], stats: {} },
  3802: { id: 3802, name: 'Capítulo Perdido', cost: 1200, baseCost: 250, tags: ['SpellDamage', 'Mana'], stats: {}, from: [1052, 1027, 2022] },
  3814: { id: 3814, name: 'Filo de la Noche', cost: 3000, tags: ['Damage', 'Health'], stats: {} },
  3916: { id: 3916, name: 'Orbe del Olvido', cost: 800, baseCost: 400, tags: ['SpellDamage'], stats: {}, from: [1052] },
  4401: { id: 4401, name: 'Fuerza de la Naturaleza', cost: 2800, tags: ['SpellBlock', 'Health'], stats: { FlatSpellBlockMod: 55 } },
  4628: { id: 4628, name: 'Enfoque al Horizonte', cost: 2700, tags: ['SpellDamage'], stats: {} },
  4633: { id: 4633, name: 'Creagrietas', cost: 3100, tags: ['SpellDamage', 'Health'], stats: {} },
  4642: { id: 4642, name: 'Espejo de Cristal de Bandle', cost: 900, tags: ['Support'], stats: {} },
  4645: { id: 4645, name: 'Llama Sombría', cost: 3200, tags: ['SpellDamage'], stats: {} },
  4646: { id: 4646, name: 'Súbita Tempestad', cost: 2800, tags: ['SpellDamage'], stats: {} },
  6333: { id: 6333, name: 'Danza de la Muerte', cost: 3300, tags: ['Damage', 'Armor'], stats: { FlatArmorMod: 50 } },
  6609: { id: 6609, name: 'Espada Sierra Quimtech', cost: 2800, tags: ['Damage'], stats: {} },
  6610: { id: 6610, name: 'Cielo Desgarrado', cost: 3100, tags: ['Damage', 'Health'], stats: {} },
  6616: { id: 6616, name: 'Báculo de Agua Fluyente', cost: 2250, tags: ['Support', 'SpellDamage'], stats: {} },
  6617: { id: 6617, name: 'Renovación de Piedra Lunar', cost: 2200, tags: ['Support'], stats: {} },
  6620: { id: 6620, name: 'Ecos de Helia', cost: 2200, tags: ['Support', 'SpellDamage'], stats: {} },
  6631: { id: 6631, name: 'Cortasendas', cost: 3300, tags: ['Damage', 'Health'], stats: {} },
  6653: { id: 6653, name: 'Tormento de Liandry', cost: 3000, tags: ['SpellDamage', 'Health'], stats: {} },
  6655: { id: 6655, name: 'Compañero de Luden', cost: 2750, tags: ['SpellDamage', 'Mana'], stats: {}, from: [3802, 3145] },
  6657: { id: 6657, name: 'Vara de las Edades', cost: 2600, tags: ['SpellDamage', 'Health'], stats: {} },
  6660: { id: 6660, name: 'Rescoldo de Bami', cost: 900, tags: ['Health'], stats: {} },
  6662: { id: 6662, name: 'Guantelete de Hielo', cost: 2900, tags: ['Armor', 'Health'], stats: { FlatArmorMod: 50 } },
  6664: { id: 6664, name: 'Resplandor Vacuo', cost: 2800, tags: ['SpellBlock', 'Health'], stats: { FlatSpellBlockMod: 40 } },
  6665: { id: 6665, name: "Jak'Sho, el Proteico", cost: 3200, tags: ['Armor', 'SpellBlock'], stats: { FlatArmorMod: 45, FlatSpellBlockMod: 45 } },
  6672: { id: 6672, name: 'Verdugo de Krakens', cost: 3100, tags: ['Damage', 'AttackSpeed'], stats: {} },
  6673: { id: 6673, name: 'Arcoescudo Inmortal', cost: 3000, tags: ['Damage', 'LifeSteal'], stats: {} },
  6675: { id: 6675, name: 'Espada Relámpago de Navori', cost: 2650, tags: ['AttackSpeed', 'CriticalStrike'], stats: {} },
  6676: { id: 6676, name: 'El Coleccionista', cost: 3000, tags: ['Damage', 'CriticalStrike'], stats: {} },
  6692: { id: 6692, name: 'Eclipse', cost: 2900, tags: ['Damage'], stats: {} },
  6694: { id: 6694, name: 'Rencor de Serylda', cost: 3000, tags: ['Damage', 'ArmorPenetration'], stats: {} },
  6697: { id: 6697, name: 'Hibris', cost: 3000, tags: ['Damage'], stats: {} },
  6698: { id: 6698, name: 'Hidra Profana', cost: 3200, tags: ['Damage'], stats: {} },
  6699: { id: 6699, name: 'Espada Voltaica de Ciclos', cost: 2900, tags: ['Damage'], stats: {} },
  8020: { id: 8020, name: 'Máscara Abisal', cost: 2650, tags: ['SpellBlock', 'Health'], stats: { FlatSpellBlockMod: 45 } },
};

let cache: DDragonCache = {
  schemaVersion: DDRAGON_SCHEMA_VERSION,
  patch: DEFAULT_PATCH,
  updatedAt: new Date(0).toISOString(),
  champions: {},
  championsByKey: {},
  championsById: {},
  items: { ...FALLBACK_ITEMS },
};

export function normalizeLookupText(input: string): string {
  return (input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function indexChampion(target: DDragonCache, info: DDragonChampionInfo): void {
  target.championsByKey[info.key] = info;
  target.championsById[info.id.toLowerCase()] = info;
  target.champions[normalizeLookupText(info.id)] = info;
  target.champions[normalizeLookupText(info.name)] = info;
}

export function setDDragonCacheForTest(next: DDragonCache): void {
  const version = next.schemaVersion ?? 1;
  cache = {
    ...next,
    schemaVersion: version,
    champions: { ...next.champions },
    championsByKey: { ...next.championsByKey },
    championsById: { ...next.championsById },
    items: version >= DDRAGON_SCHEMA_VERSION ? { ...FALLBACK_ITEMS, ...next.items } : { ...next.items },
  };
}

export function initDDragonFromDisk(): void {
  migrateLegacyDataIfNeeded();
  ensureDataDir();
  const cachePath = getCachePath();
  try {
    if (fs.existsSync(cachePath)) {
      const parsed = JSON.parse(fs.readFileSync(cachePath, 'utf8')) as Partial<DDragonCache>;
      if (parsed && parsed.patch) {
        const version = parsed.schemaVersion ?? 1;
        const rebuilt: DDragonCache = {
          schemaVersion: version,
          patch: parsed.patch,
          updatedAt: parsed.updatedAt || new Date(0).toISOString(),
          champions: {},
          championsByKey: {},
          championsById: {},
          items: { ...FALLBACK_ITEMS, ...(parsed.items || {}) },
        };
        for (const info of Object.values(parsed.championsByKey || {})) {
          indexChampion(rebuilt, info);
        }
        cache = rebuilt;
      }
    }
  } catch (err) {
    console.warn('[ddragon] No se pudo cargar caché local, usando fallback:', err);
  }
}

export async function refreshDDragonCache(): Promise<string> {
  initDDragonFromDisk();
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const verRes = await fetch('https://ddragon.leagueoflegends.com/api/versions.json', {
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (!verRes.ok) return cache.patch;
    const versions = (await verRes.json()) as string[];
    const latest = versions[0];
    if (!latest) return cache.patch;

    const sampleChamp = Object.values(cache.championsByKey)[0];
    const hasFullData = Boolean(sampleChamp && sampleChamp.ultimateName && sampleChamp.tags);
    if (
      cache.schemaVersion === DDRAGON_SCHEMA_VERSION &&
      cache.patch === latest &&
      Object.keys(cache.championsByKey).length >= 170 &&
      Object.keys(cache.items).length > 100 &&
      hasFullData
    ) {
      return cache.patch;
    }

    const [champRes, itemRes] = await Promise.all([
      fetch(`https://ddragon.leagueoflegends.com/cdn/${latest}/data/es_MX/championFull.json`),
      fetch(`https://ddragon.leagueoflegends.com/cdn/${latest}/data/es_MX/item.json`),
    ]);

    if (champRes.ok && itemRes.ok) {
      const champJson = (await champRes.json()) as {
        data: Record<
          string,
          {
            id: string;
            key: string;
            name: string;
            tags?: string[];
            info?: { attack: number; defense: number; magic: number; difficulty: number };
            stats?: { attackrange?: number };
            enemytips?: string[];
            spells?: { name?: string; tooltip?: string }[];
            passive?: { description?: string };
          }
        >;
      };
      const itemJson = (await itemRes.json()) as {
        data: Record<
          string,
          {
            name: string;
            gold?: { total?: number; base?: number; purchasable?: boolean };
            maps?: Record<string, boolean>;
            tags?: string[];
            stats?: Record<string, number>;
            from?: string[];
            into?: string[];
            stacks?: number;
            consumed?: boolean;
          }
        >;
      };

      const nextCache: DDragonCache = {
        schemaVersion: DDRAGON_SCHEMA_VERSION,
        patch: latest,
        updatedAt: new Date().toISOString(),
        champions: {},
        championsByKey: {},
        championsById: {},
        items: { ...FALLBACK_ITEMS },
      };

      for (const c of Object.values(champJson.data)) {
        const keyNum = Number(c.key);
        const info: DDragonChampionInfo = {
          id: c.id,
          key: keyNum,
          name: c.name,
          tags: c.tags || [],
          info: c.info,
          attackRange: c.stats?.attackrange,
          ultimateName: c.spells?.[3]?.name,
          enemytips: c.enemytips || [],
          spellsTooltipHtml: (c.spells || []).map((s) => s.tooltip || ''),
          passiveDescHtml: c.passive?.description || '',
        };
        indexChampion(nextCache, info);
      }

      for (const [idStr, item] of Object.entries(itemJson.data)) {
        const idNum = Number(idStr);
        const total = item.gold?.total ?? 0;
        nextCache.items[idNum] = {
          id: idNum,
          name: item.name,
          cost: total,
          baseCost: item.gold?.base ?? total,
          tags: item.tags ?? [],
          stats: item.stats ?? {},
          purchasable: item.gold?.purchasable ?? true,
          map11: item.maps?.['11'] ?? false,
          from: Array.isArray(item.from) ? item.from.map(Number).filter((n) => n > 0) : [],
          into: Array.isArray(item.into) ? item.into.map(Number).filter((n) => n > 0) : [],
          maxStacks: typeof item.stacks === 'number' && item.stacks > 0 ? item.stacks : 1,
          consumed: Boolean(item.consumed),
        };
      }

      cache = nextCache;
      ensureDataDir();
      const cachePath = getCachePath();
      const tmpPath = `${cachePath}.${process.pid}.${Date.now()}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(cache), 'utf8');
      fs.renameSync(tmpPath, cachePath);
      console.log(`[ddragon] Caché actualizada al parche ${latest} (schema v${DDRAGON_SCHEMA_VERSION}, ${Object.keys(nextCache.championsByKey).length} campeones, championFull).`);
    }
  } catch {
    console.warn(`[ddragon] Sin conexión a DataDragon, operando con parche fallback ${cache.patch}.`);
  }
  return cache.patch;
}

export function getPatchVersion(): string {
  return cache.patch || DEFAULT_PATCH;
}

export function getAllDDragonChampions(): DDragonChampionInfo[] {
  return Object.values(cache.championsByKey);
}

export function getDDragonChampionByKey(key: number): DDragonChampionInfo | undefined {
  return cache.championsByKey[key];
}

export function getDDragonChampionById(id: string): DDragonChampionInfo | undefined {
  return cache.championsById[(id || '').trim().toLowerCase()];
}

export function getDDragonChampionByNormalizedName(norm: string): DDragonChampionInfo | undefined {
  if (!norm) return undefined;
  return cache.champions[norm];
}

const SPECIAL_CHAMP_KEYS: Record<string, string> = {
  wukong: 'MonkeyKing',
  monkeyking: 'MonkeyKing',
  nunuwillump: 'Nunu',
  nunuywillump: 'Nunu',
  nunu: 'Nunu',
  kaisa: 'Kaisa',
  khazix: 'Khazix',
  velkoz: 'Velkoz',
  chogath: 'Chogath',
  reksai: 'RekSai',
  belveth: 'Belveth',
  ksante: 'KSante',
  drmundo: 'DrMundo',
  jarvaniv: 'JarvanIV',
  leesin: 'LeeSin',
  masteryi: 'MasterYi',
  maestroyi: 'MasterYi',
  missfortune: 'MissFortune',
  twistedfate: 'TwistedFate',
  xinzhao: 'XinZhao',
  aurelionsol: 'AurelionSol',
  tahmkench: 'TahmKench',
  renataglasc: 'Renata',
  renata: 'Renata',
  bardo: 'Bard',
  bard: 'Bard',
};

export function normalizeChampionKey(nameOrId: string): string {
  const norm = normalizeLookupText(nameOrId);
  if (SPECIAL_CHAMP_KEYS[norm]) return SPECIAL_CHAMP_KEYS[norm];
  const cached = cache.champions[norm];
  if (cached) return cached.id;
  return (nameOrId || '').replace(/[^a-zA-Z0-9]/g, '');
}

export function getChampionByNumericKey(key: number): DDragonChampionInfo | undefined {
  return cache.championsByKey[key];
}

export function getChampionIconUrl(nameOrId: string): string {
  const key = normalizeChampionKey(nameOrId);
  if (!key) return '';
  return `https://ddragon.leagueoflegends.com/cdn/${getPatchVersion()}/img/champion/${key}.png`;
}

export function getChampionSplashUrl(id: string): string {
  const key = normalizeChampionKey(id);
  if (!key) return '';
  const splashKey = key === 'Fiddlesticks' ? 'FiddleSticks' : key;
  return `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${splashKey}_0.jpg`;
}

export function getItemIconUrl(itemId: number): string {
  if (!itemId || itemId <= 0) return '';
  return `https://ddragon.leagueoflegends.com/cdn/${getPatchVersion()}/img/item/${itemId}.png`;
}

export function isDiscountDataAvailable(): boolean {
  return cache.schemaVersion === DDRAGON_SCHEMA_VERSION;
}

export function getAllDDragonItems(): DDragonItemInfo[] {
  return Object.values(cache.items);
}

export function getItemById(itemId: number): DDragonItemInfo {
  const fromCache = cache.items[itemId];
  const fallback = FALLBACK_ITEMS[itemId];
  if (fromCache) {
    if (cache.schemaVersion !== DDRAGON_SCHEMA_VERSION) {
      return {
        ...fromCache,
        baseCost: fromCache.baseCost ?? fromCache.cost,
        from: fromCache.from ?? [],
        into: fromCache.into ?? [],
        maxStacks: fromCache.maxStacks ?? 1,
        consumed: Boolean(fromCache.consumed),
      };
    }
    return {
      ...fromCache,
      baseCost: fromCache.baseCost ?? fromCache.cost,
      from: fromCache.from && fromCache.from.length > 0 ? fromCache.from : (fallback?.from ?? []),
      into: fromCache.into && fromCache.into.length > 0 ? fromCache.into : (fallback?.into ?? []),
      maxStacks: fromCache.maxStacks ?? fallback?.maxStacks ?? 1,
      consumed: fromCache.consumed ?? fallback?.consumed ?? false,
    };
  }
  return (
    fallback || {
      id: itemId,
      name: `Ítem #${itemId}`,
      cost: 0,
      baseCost: 0,
      tags: [],
      stats: {},
      from: [],
      into: [],
      maxStacks: 1,
      consumed: false,
    }
  );
}

const ITEM_FROM_FALLBACK: Record<number, number[]> = {
  1031: [1029],
  2420: [1052, 1029, 1052],
  3006: [1001, 1042, 1042],
  3008: [1001],
  3009: [1001],
  3010: [1001],
  3013: [3010],
  3020: [1001],
  3047: [1001, 1029],
  3076: [1029, 1029],
  3102: [1033],
  3111: [1001, 1033],
  3117: [1001],
  3118: [3802],
  3155: [1036, 1033, 1036],
  3156: [3155],
  3157: [1058, 2420],
  3158: [1001, 2022],
  3168: [3008],
  3170: [3009],
  3171: [3158],
  3172: [3006],
  3173: [3111],
  3174: [3047],
  3175: [3020],
  3176: [3013],
  6655: [3802, 3145],
};

export function getItemFrom(itemId: number): number[] {
  const cached = cache.items[itemId];
  if (cached?.from && cached.from.length > 0) return cached.from;
  return ITEM_FROM_FALLBACK[itemId] || FALLBACK_ITEMS[itemId]?.from || [];
}

export function ownsOrUpgraded(targetId: number, ownedIds: Iterable<number>, maxDepth = 6): boolean {
  if (!targetId || targetId <= 0) return false;
  const owned = ownedIds instanceof Set ? ownedIds : new Set(ownedIds);
  if (owned.has(targetId)) return true;

  for (const ownedId of owned) {
    if (!ownedId || ownedId <= 0) continue;
    let level = getItemFrom(ownedId);
    const visited = new Set<number>([ownedId]);
    let depth = 0;
    while (level.length > 0 && depth < maxDepth) {
      const next: number[] = [];
      for (const id of level) {
        if (id === targetId) return true;
        if (visited.has(id)) continue;
        visited.add(id);
        next.push(...getItemFrom(id));
      }
      level = next;
      depth += 1;
    }
  }
  return false;
}

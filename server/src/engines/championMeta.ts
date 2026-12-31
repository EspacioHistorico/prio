import type {
  ChampionCatalogEntry,
  ChampionCoverage,
  LiveItem,
  Role,
  RunePagePayload,
} from '../../../shared/types.js';
import {
  getAllDDragonChampions,
  getChampionIconUrl,
  getChampionSplashUrl,
  getDDragonChampionById,
  getDDragonChampionByKey,
  getDDragonChampionByNormalizedName,
  normalizeLookupText,
} from '../ddragon.js';
import { BUILD_TEMPLATES, CHAMPION_BASE_BY_ID, CHAMPION_BASE_TABLE, RUNES_BY_PRESET } from './championBase.js';
import { classifyChampionAuto } from './championClassifier.js';

export type ChampTag =
  | 'heavyHeal'
  | 'heavyCC'
  | 'frontline'
  | 'dive'
  | 'poke'
  | 'scaling'
  | 'earlyDominant'
  | 'shieldHeavy'
  | 'antiTank'
  | 'assassin'
  | 'ganker';

export interface ChampionVariant {
  id: string;
  label: string;
  playstyle?: string;
  damageType: 'AD' | 'AP';
  defaultRoles?: Role[];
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
  runes: Omit<RunePagePayload, 'name'>;
}

export interface ChampionMeta {
  id: string;
  key: number;
  name: string;
  roles: Role[];
  damageType: 'AD' | 'AP' | 'MIXED';
  archetype: 'assassin' | 'mage' | 'bruiser' | 'tank' | 'marksman' | 'enchanter' | 'engage';
  tags: ChampTag[];
  coverage?: ChampionCoverage;
  powerspike: string;
  keyThreatSpell: string;
  playTip?: string;
  tradeTip: string;
  defaultRunes: Omit<RunePagePayload, 'name'>;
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
  variants?: ChampionVariant[];
}

const RUNES_SHACO_AD = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8100,
  subStyleId: 8200,
  selectedPerkIds: [8112, 8126, 8140, 8106, 8233, 8236, 5008, 5008, 5001],
  keystoneName: 'Electrocutar',
  secondaryName: 'Brujería (Celeridad)',
  reason,
});

const RUNES_SHACO_AP = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8100,
  subStyleId: 8200,
  selectedPerkIds: [8128, 8126, 8141, 8106, 8210, 8237, 5008, 5008, 5001],
  keystoneName: 'Cosecha Oscura',
  secondaryName: 'Brujería (Trascendencia)',
  reason,
});

const RUNES_ELECTROCUTE = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8100, // Domination
  subStyleId: 8200, // Sorcery
  selectedPerkIds: [8112, 8126, 8140, 8106, 8226, 8210, 5008, 5008, 5001],
  keystoneName: 'Electrocutar',
  secondaryName: 'Brujería (Trascendencia)',
  reason,
});

const RUNES_AERY = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8200, // Sorcery
  subStyleId: 8300, // Inspiration
  selectedPerkIds: [8214, 8226, 8210, 8237, 8304, 8347, 5005, 5008, 5001],
  keystoneName: 'Invocar a Aery',
  secondaryName: 'Inspiración (Botas Mágicas)',
  reason,
});

const RUNES_COMET = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8200,
  subStyleId: 8300,
  selectedPerkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001],
  keystoneName: 'Cometa Arcano',
  secondaryName: 'Inspiración',
  reason,
});

const RUNES_CONQUEROR = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8000, // Precision
  subStyleId: 8400, // Resolve
  selectedPerkIds: [8010, 9111, 9104, 8299, 8473, 8242, 5005, 5008, 5001],
  keystoneName: 'Conquistador',
  secondaryName: 'Valor (Coraza Ósea)',
  reason,
});

const RUNES_LT = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8000,
  subStyleId: 8300,
  selectedPerkIds: [8008, 9111, 9103, 8014, 8304, 8345, 5005, 5008, 5001],
  keystoneName: 'Cadencia Letal',
  secondaryName: 'Inspiración',
  reason,
});

const RUNES_FIRST_STRIKE = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8300,
  subStyleId: 8200,
  selectedPerkIds: [8369, 8304, 8345, 8347, 8226, 8210, 5008, 5008, 5001],
  keystoneName: 'Primer Golpe',
  secondaryName: 'Brujería',
  reason,
});

const RUNES_AFTERSHOCK = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8400,
  subStyleId: 8300,
  selectedPerkIds: [8439, 8446, 8473, 8242, 8306, 8347, 5007, 5001, 5001],
  keystoneName: 'Réplica',
  secondaryName: 'Inspiración (Destello Hextech)',
  reason,
});

const RUNES_GRASP = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8400,
  subStyleId: 8000,
  selectedPerkIds: [8437, 8446, 8473, 8451, 9111, 9105, 5005, 5001, 5001],
  keystoneName: 'Garras del Inmortal',
  secondaryName: 'Precisión',
  reason,
});

const RUNES_PTA = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8000,
  subStyleId: 8400,
  selectedPerkIds: [8005, 9111, 9104, 8299, 8473, 8451, 5005, 5008, 5001],
  keystoneName: 'Ataque Intensificado',
  secondaryName: 'Valor (Coraza Ósea)',
  reason,
});

const RUNES_DARK_HARVEST_PRECISION = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8100,
  subStyleId: 8000,
  selectedPerkIds: [8128, 8126, 8140, 8106, 9111, 9104, 5005, 5008, 5001],
  keystoneName: 'Cosecha Oscura',
  secondaryName: 'Precisión (Triunfo)',
  reason,
});

const RUNES_PHASE_RUSH = (reason: string): Omit<RunePagePayload, 'name'> => ({
  primaryStyleId: 8200,
  subStyleId: 8400,
  selectedPerkIds: [8230, 8275, 8234, 8236, 8444, 8451, 5008, 5008, 5001],
  keystoneName: 'Fase Veloz',
  secondaryName: 'Valor (Segundo Aire)',
  reason,
});

const CHAMPION_LIST: ChampionMeta[] = [
  // ================= TOP =================
  {
    id: 'Aatrox', key: 266, name: 'Aatrox', roles: ['TOP'], damageType: 'AD', archetype: 'bruiser',
    tags: ['heavyHeal', 'frontline', 'heavyCC', 'earlyDominant'],
    powerspike: 'Nivel 4 y Eclipse / Cielo Desgarrado',
    keyThreatSpell: 'Q3 (Filo de los Oscuros) + W (Cadenas Infernales)',
    tradeTip: 'Esquiva la zona dulce de su Q1/Q2 hacia los lados y respeta su R para curarse.',
    defaultRunes: RUNES_CONQUEROR('Sustain máximo en peleas largas con Q y R.'),
    coreItems: [6610, 6692, 3053, 6333], bootsItem: 3047,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Darius', key: 122, name: 'Darius', roles: ['TOP'], damageType: 'AD', archetype: 'bruiser',
    tags: ['heavyHeal', 'frontline', 'earlyDominant'],
    powerspike: 'Nivel 1–3 y Botas + Fuerza de la Trinidad',
    keyThreatSpell: 'E (Aprehender) + 5 acumulaciones de Hemorragia',
    tradeTip: 'Nunca hagas trades largos; si gasta la E tienes 20s para castigarlo o farmear seguro.',
    defaultRunes: RUNES_CONQUEROR('Fuerza bruta en all-ins con Fantasma.'),
    coreItems: [6631, 3053, 3742, 4401], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3742, armorDefComponent: 1031,
    mrDefItem: 4401, mrDefComponent: 1057, penItem: 3071, firstComponent: 1036,
    variants: [
      {
        id: 'stride',
        label: 'Rompeavances',
        playstyle: 'Meta 26.24 · Pegajosidad en teamfights',
        damageType: 'AD',
        defaultRoles: ['TOP'],
        coreItems: [6631, 3053, 3742, 4401],
        bootsItem: 3047,
        antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3742, armorDefComponent: 1031,
        mrDefItem: 4401, mrDefComponent: 1057, penItem: 3071, firstComponent: 1036,
        runes: RUNES_CONQUEROR('Meta 26.24: Rompeavances para conectar Q y 5 cargas.'),
      },
      {
        id: 'trinity',
        label: 'Trinidad',
        playstyle: 'Duelo y split-push',
        damageType: 'AD',
        coreItems: [3078, 3053, 3742, 4401],
        bootsItem: 3047,
        antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3742, armorDefComponent: 1031,
        mrDefItem: 4401, mrDefComponent: 1057, penItem: 3071, firstComponent: 3057,
        runes: RUNES_CONQUEROR('Mayor daño a torres y duelos 1v1 con Brillo.'),
      },
    ],
  },
  {
    id: 'Garen', key: 86, name: 'Garen', roles: ['TOP'], damageType: 'AD', archetype: 'bruiser',
    tags: ['frontline', 'earlyDominant'],
    powerspike: 'Nivel 6 (ejecución R) y Cortasendas',
    keyThreatSpell: 'Q (Golpe Decisivo) + E + R (Justicia Demaciana)',
    tradeTip: 'Si bajas del 35% de vida en línea, te ejecuta con Q+Ignite+R. Juega al desgaste.',
    defaultRunes: RUNES_CONQUEROR('Intercambios rápidos con Q+E.'),
    coreItems: [6631, 3046, 3033, 3742], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3742, armorDefComponent: 1031,
    mrDefItem: 4401, mrDefComponent: 1057, penItem: 3033, firstComponent: 1036,
    variants: [
      {
        id: 'conq',
        label: 'Conquistador',
        playstyle: 'Meta 26.24 · Rompeavances + Bailarín',
        damageType: 'AD',
        defaultRoles: ['TOP'],
        coreItems: [6631, 3046, 3033, 3742],
        bootsItem: 3006,
        antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3742, armorDefComponent: 1031,
        mrDefItem: 4401, mrDefComponent: 1057, penItem: 3033, firstComponent: 1036,
        runes: RUNES_CONQUEROR('Daño máximo con E y presión de empuje.'),
      },
      {
        id: 'phase',
        label: 'Fase Veloz',
        playstyle: 'Trades seguros vs slow/rango',
        damageType: 'AD',
        coreItems: [6631, 3046, 3742, 4401],
        bootsItem: 3006,
        antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3742, armorDefComponent: 1031,
        mrDefItem: 4401, mrDefComponent: 1057, penItem: 3033, firstComponent: 1036,
        runes: RUNES_PHASE_RUSH('Entrar con Q+E+Rompeavances y salir rápido.'),
      },
    ],
  },
  {
    id: 'Camille', key: 164, name: 'Camille', roles: ['TOP'], damageType: 'AD', archetype: 'bruiser',
    tags: ['dive', 'scaling', 'heavyCC', 'antiTank'],
    powerspike: 'Fuerza de la Trinidad (1 ítem)',
    keyThreatSpell: 'E (Tiro de Gancho) + R (Ultimátum Hextech)',
    tradeTip: 'No te pares cerca de las paredes cuando tiene la E lista.',
    defaultRunes: RUNES_GRASP('Trades cortos seguros con escudo pasivo.'),
    coreItems: [3078, 3074, 3053, 6333], bootsItem: 3047,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3071, firstComponent: 1036,
  },
  {
    id: 'Jax', key: 24, name: 'Jax', roles: ['TOP', 'JUNGLE'], damageType: 'MIXED', archetype: 'bruiser',
    tags: ['scaling', 'dive', 'heavyCC'],
    powerspike: 'Nivel 6 y Fuerza de la Trinidad',
    keyThreatSpell: 'E (Contraataque) — bloquea ataques básicos',
    tradeTip: 'Guarda tu movilidad para salir de su E; si la falla, pierde el intercambio.',
    defaultRunes: RUNES_CONQUEROR('Duelista imparable en mid/late game.'),
    coreItems: [3078, 6610, 3053, 3026], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3071, firstComponent: 1036,
  },
  {
    id: 'Malphite', key: 54, name: 'Malphite', roles: ['TOP', 'UTILITY'], damageType: 'AP', archetype: 'tank',
    tags: ['frontline', 'heavyCC', 'dive'],
    powerspike: 'Nivel 6 (R) y primer ítem de armadura',
    keyThreatSpell: 'R (Fuerza Imparable) — iniciación instantánea',
    tradeTip: 'No te agrupes en teamfights cuando tiene R; obliga a usar Flash.',
    defaultRunes: RUNES_GRASP('Intercambios con Garras y aguante en Top.'),
    coreItems: [3068, 6662, 3075, 2504], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3110, armorDefComponent: 1031,
    mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 1029,
    variants: [
      {
        id: 'tank',
        label: 'Tanque / Armadura',
        playstyle: 'Meta 26.24 · Frontline vs AD',
        damageType: 'AP',
        defaultRoles: ['TOP'],
        coreItems: [3068, 6662, 3075, 2504],
        bootsItem: 3047,
        antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3110, armorDefComponent: 1031,
        mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 6660,
        runes: RUNES_GRASP('Aguante y trades cortos con Garras del Inmortal.'),
      },
      {
        id: 'ap_burst',
        label: 'AP / Cometa',
        playstyle: 'Poke con Q + burst de R',
        damageType: 'AP',
        defaultRoles: ['UTILITY'],
        coreItems: [3118, 4645, 3157, 3089],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_COMET('Poke molesto en línea y burst contra objetivos frágiles.'),
      },
    ],
  },
  {
    id: 'Ornn', key: 516, name: 'Ornn', roles: ['TOP'], damageType: 'MIXED', archetype: 'tank',
    tags: ['frontline', 'heavyCC', 'scaling'],
    powerspike: 'Nivel 6 y mejoras de Obra Maestra (nv 13+)',
    keyThreatSpell: 'R (Llamado del Dios de la Forja)',
    tradeTip: 'Escala gratis para todo su equipo; castiga su línea antes del nivel 6.',
    defaultRunes: RUNES_GRASP('Intercambios con Fragilidad + Garra.'),
    coreItems: [3068, 3075, 2504, 6665], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
    mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Mordekaiser', key: 82, name: 'Mordekaiser', roles: ['TOP'], damageType: 'AP', archetype: 'bruiser',
    tags: ['frontline', 'heavyHeal', 'antiTank'],
    powerspike: 'Nivel 6 (Reino de la Muerte) y Tormento de Liandry',
    keyThreatSpell: 'E (Garra Inexorable) + R (1v1 forzado)',
    tradeTip: 'No dejes que te aísle con R si no puedes sobrevivir 7 segundos.',
    defaultRunes: RUNES_CONQUEROR('Daño sostenido mágico con pasiva.'),
    coreItems: [3116, 4633, 6653, 3157], bootsItem: 3047,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3065, mrDefComponent: 1057, penItem: 3135, firstComponent: 1052,
  },
  {
    id: 'Yasuo', key: 157, name: 'Yasuo', roles: ['MIDDLE', 'TOP'], damageType: 'AD', archetype: 'bruiser',
    tags: ['scaling', 'earlyDominant', 'dive'],
    powerspike: '100% crítico (2 ítems)',
    keyThreatSpell: 'W (Muro de Viento) + Q3 Tornado',
    playTip: 'Acumula Q con la oleada y entra con el tornado; guarda el Muro de Viento para la habilidad clave.',
    tradeTip: 'Pelea lejos de tu ola de minions aliados para quitarle movilidad.',
    defaultRunes: RUNES_LT('DPS constante y Q más rápida.'),
    coreItems: [6672, 6673, 3031, 6333], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1036,
  },
  {
    id: 'Yone', key: 777, name: 'Yone', roles: ['TOP', 'MIDDLE'], damageType: 'AD', archetype: 'bruiser',
    tags: ['scaling', 'dive', 'heavyCC'],
    powerspike: '2 ítems de crítico + Nivel 11',
    keyThreatSpell: 'E (Alma Desatada) + R (Destino Sellado)',
    tradeTip: 'Su E lo deja vulnerable si le haces cc o le esperas en su sombra.',
    defaultRunes: RUNES_LT('Escalado explosivo en trades.'),
    coreItems: [3153, 6673, 3031, 6333], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1036,
  },
  {
    id: 'Sett', key: 875, name: 'Sett', roles: ['TOP', 'UTILITY'], damageType: 'AD', archetype: 'bruiser',
    tags: ['frontline', 'earlyDominant', 'heavyCC', 'shieldHeavy'],
    powerspike: 'Nivel 1–3 y Cortasendas',
    keyThreatSpell: 'W (El Plato Fuerte) — daño verdadero en el centro',
    tradeTip: 'Al pelear contra él, camina siempre lateralmente para esquivar el centro de su W.',
    defaultRunes: RUNES_CONQUEROR('All-ins fuertes en línea.'),
    coreItems: [6631, 2501, 3053, 3742], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3742, armorDefComponent: 1031,
    mrDefItem: 3065, mrDefComponent: 1057, penItem: 3071, firstComponent: 1036,
  },
  // ================= JUNGLE =================
  {
    id: 'LeeSin', key: 64, name: 'Lee Sin', roles: ['JUNGLE'], damageType: 'AD', archetype: 'bruiser',
    tags: ['earlyDominant', 'ganker', 'dive'],
    powerspike: 'Nivel 3 (gank temprano) y Eclipse',
    keyThreatSpell: 'Q (Onda Sónica) + R (Ira del Dragón / Insec)',
    tradeTip: 'Pone presión extrema en min 3:00–4:00; wardeá el río temprano.',
    defaultRunes: RUNES_CONQUEROR('Peleas 2v2 tempranas en río.'),
    coreItems: [6692, 6610, 3071, 6333], bootsItem: 3047,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Viego', key: 234, name: 'Viego', roles: ['JUNGLE'], damageType: 'AD', archetype: 'bruiser',
    tags: ['heavyHeal', 'scaling', 'dive'],
    powerspike: 'Verdugo de Krakens / Fuerza de la Trinidad',
    keyThreatSpell: 'Pasiva (Soberano) — resets si muere un aliado',
    tradeTip: 'No le entregues un asesinato rápido al inicio de la pelea o hará snowball en cadena.',
    defaultRunes: RUNES_CONQUEROR('DPS y curación en escaramuzas.'),
    coreItems: [6672, 6610, 3053, 6333], bootsItem: 3047,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1036,
  },
  {
    id: 'Kayn', key: 141, name: 'Kayn', roles: ['JUNGLE'], damageType: 'AD', archetype: 'assassin',
    tags: ['heavyHeal', 'dive', 'ganker', 'assassin'],
    powerspike: 'Transformación (min 10–14)',
    keyThreatSpell: 'E (Pasos de Sombra) — ganks desde paredes',
    tradeTip: 'Wardeá ángulos de muro profundos; respeta su transformación roja (curación masiva).',
    defaultRunes: RUNES_CONQUEROR('Excelente para Rhaast (curación y peleas largas).'),
    coreItems: [6692, 3071, 6694, 6333], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Zac', key: 154, name: 'Zac', roles: ['JUNGLE', 'TOP'], damageType: 'AP', archetype: 'tank',
    tags: ['heavyHeal', 'frontline', 'heavyCC', 'ganker', 'dive'],
    powerspike: 'Nivel 5 (rango de E) y Égida de Fuego Solar',
    keyThreatSpell: 'E (Honda Elástica) — ganks desde fuera de visión',
    tradeTip: 'Rompe su curación con Cortacuras y pon wards profundos en los arbustos lejanos.',
    defaultRunes: RUNES_AFTERSHOCK('Máxima resistencia tras aterrizar con E.'),
    coreItems: [3068, 3065, 3075, 6665], bootsItem: 3158,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
    mrDefItem: 3065, mrDefComponent: 1057, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Vi', key: 254, name: 'Vi', roles: ['JUNGLE'], damageType: 'AD', archetype: 'bruiser',
    tags: ['heavyCC', 'dive', 'ganker'],
    powerspike: 'Nivel 6 (R point-and-click)',
    keyThreatSpell: 'R (Asalto y Lesión) — lock directo al carry',
    tradeTip: 'Compra Zhonya/Ángel Guardián o juega cerca de tu peel si eres el objetivo de su R.',
    defaultRunes: RUNES_CONQUEROR('Buen duelo y resistencia en mid game.'),
    coreItems: [6610, 3071, 3053, 6333], bootsItem: 3047,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 6333, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3071, firstComponent: 1036,
  },
  {
    id: 'Amumu', key: 32, name: 'Amumu', roles: ['JUNGLE', 'UTILITY'], damageType: 'AP', archetype: 'tank',
    tags: ['frontline', 'heavyCC', 'ganker'],
    powerspike: 'Nivel 6 (Maldición de la Momia Triste)',
    keyThreatSpell: 'Q doble + R en área',
    tradeTip: 'Excelente engage y CC en equipo; evita pelear junto en pasillos estrechos.',
    defaultRunes: RUNES_AFTERSHOCK('Dureza extrema en iniciaciones 5v5.'),
    coreItems: [6653, 3068, 3075, 2504], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
    mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 1029,
    variants: [
      {
        id: 'tank_burn',
        label: 'Tanque / Liandry',
        playstyle: 'Meta 26.24 · Limpieza rápida + CC',
        damageType: 'AP',
        defaultRoles: ['JUNGLE'],
        coreItems: [6653, 3068, 3075, 2504],
        bootsItem: 3047,
        antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
        mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 1029,
        runes: RUNES_CONQUEROR('Daño sostenido en jungla y peleas largas.'),
      },
      {
        id: 'full_tank',
        label: 'Full Tanque',
        playstyle: 'Máximo aguante al iniciar',
        damageType: 'AP',
        defaultRoles: ['UTILITY'],
        coreItems: [3068, 3075, 3190, 2504],
        bootsItem: 3047,
        antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
        mrDefItem: 2504, mrDefComponent: 1057, penItem: 3135, firstComponent: 6660,
        runes: RUNES_AFTERSHOCK('Dureza extrema en iniciaciones 5v5.'),
      },
    ],
  },
  {
    id: 'JarvanIV', key: 59, name: 'Jarvan IV', roles: ['JUNGLE'], damageType: 'AD', archetype: 'bruiser',
    tags: ['earlyDominant', 'ganker', 'frontline', 'heavyCC', 'dive'],
    powerspike: 'Nivel 2–3 (combo E+Q)',
    keyThreatSpell: 'E+Q + R (Cataclismo)',
    tradeTip: 'Gankea muy rápido al nivel 3; guarda tu Flash/dash para salir de su R.',
    defaultRunes: RUNES_CONQUEROR('Escaramuzas sólidas y flexibilidad tank/bruiser.'),
    coreItems: [6610, 3071, 3053, 6333], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 3742, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3071, firstComponent: 1036,
  },
  {
    id: 'Khazix', key: 121, name: "Kha'Zix", roles: ['JUNGLE'], damageType: 'AD', archetype: 'assassin',
    tags: ['assassin', 'dive', 'ganker'],
    powerspike: 'Nivel 6 (evolución Q/R) y 1 ítem de Letalidad',
    keyThreatSpell: 'Q aislada — daño explosivo masivo',
    tradeTip: 'No camines solo por la jungla; estar junto a aliados anula su pasiva de Aislamiento.',
    defaultRunes: RUNES_FIRST_STRIKE('Acelera tu pico de Letalidad.'),
    coreItems: [3142, 6697, 6694, 3026], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Warwick', key: 19, name: 'Warwick', roles: ['JUNGLE', 'TOP'], damageType: 'MIXED', archetype: 'bruiser',
    tags: ['heavyHeal', 'earlyDominant', 'ganker', 'frontline'],
    powerspike: 'Nivel 3–6',
    keyThreatSpell: 'E (Aullido Primitivo) + R (Opresión Infinita)',
    tradeTip: 'Su curación se dispara debajo del 50% de vida; compra Cortacuras pronto.',
    defaultRunes: RUNES_LT('Curación y DPS constantes.'),
    coreItems: [3153, 6631, 3065, 3075], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3075, armorDefComponent: 3076,
    mrDefItem: 3065, mrDefComponent: 1057, penItem: 3071, firstComponent: 1036,
  },
  {
    id: 'Graves', key: 104, name: 'Graves', roles: ['JUNGLE'], damageType: 'AD', archetype: 'marksman',
    tags: ['scaling', 'earlyDominant'],
    powerspike: '2 ítems de Letalidad/Crítico',
    keyThreatSpell: 'W (Pantalla de Humo) — ceguera en pelea',
    tradeTip: 'Fuera de su rango de escopeta y evita pelearle en jungla cerrada.',
    defaultRunes: RUNES_CONQUEROR('Escaramuzas sólidas con armadura de la E.'),
    coreItems: [3142, 6676, 3036, 3031], bootsItem: 3047,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1036,
  },
  // ================= MIDDLE =================
  {
    id: 'Ahri', key: 103, name: 'Ahri', roles: ['MIDDLE'], damageType: 'AP', archetype: 'mage',
    tags: ['poke', 'heavyCC', 'dive'],
    powerspike: 'Nivel 6 (R) y Maldad / Capítulo Perdido',
    keyThreatSpell: 'E (Encanto) + R (Impulso Espiritual)',
    tradeTip: 'Mantén presión con Q, guarda E para frenar engages enemigos y rota al río al nv 6.',
    defaultRunes: RUNES_ELECTROCUTE('Burst rápido y presión en línea con Q+W+AA o E+Q+W.'),
    coreItems: [3118, 4628, 3089, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
    variants: [
      {
        id: 'malignance',
        label: 'Maldad / Pick',
        playstyle: 'Meta 26.24 · R frecuente',
        damageType: 'AP',
        defaultRoles: ['MIDDLE'],
        coreItems: [3118, 4628, 3089, 3157],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_ELECTROCUTE('Burst rápido y presión en línea con Q+W+AA o E+Q+W.'),
      },
      {
        id: 'actualizer',
        label: 'Actualizador',
        playstyle: 'Peleas extendidas · Temporada 2026',
        damageType: 'AP',
        coreItems: [2522, 4645, 3089, 3157],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_ELECTROCUTE('Daño amplificado con activa de Actualizador.'),
      },
    ],
  },
  {
    id: 'Zed', key: 238, name: 'Zed', roles: ['MIDDLE', 'JUNGLE'], damageType: 'AD', archetype: 'assassin',
    tags: ['assassin', 'dive', 'earlyDominant'],
    powerspike: 'Nivel 6 (Marca de la Muerte) y 1 ítem de Letalidad',
    keyThreatSpell: 'W+E+Q (combo de sombra) + R (Marca de la Muerte)',
    tradeTip: 'Si usa W para pokearte, tienes ~18s para castigarlo. Siempre respeta su all-in al nv 6.',
    defaultRunes: RUNES_ELECTROCUTE('Burst letal contra campeones frágiles.'),
    coreItems: [3142, 6697, 6694, 3026], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Orianna', key: 61, name: 'Orianna', roles: ['MIDDLE'], damageType: 'AP', archetype: 'mage',
    tags: ['scaling', 'poke', 'heavyCC', 'shieldHeavy'],
    powerspike: 'Capítulo Perdido + Nivel 9 (Q máx)',
    keyThreatSpell: 'R (Onda de Choque) — cambia teamfights completas',
    tradeTip: 'Domina el centro de la línea con la Bola y castiga al rival cada vez que vaya por un CS.',
    defaultRunes: RUNES_AERY('Hostigamiento constante con Q+W+AA y escudo mejorado.'),
    coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Syndra', key: 134, name: 'Syndra', roles: ['MIDDLE'], damageType: 'AP', archetype: 'mage',
    tags: ['scaling', 'poke', 'heavyCC'],
    powerspike: '40 esquirlas (Q mejorada) y 1 ítem',
    keyThreatSpell: 'E (Dispersar a los Débiles) — stun de largo alcance',
    tradeTip: 'Usa E para cancelar saltos de asesinos y nunca gastes E sin necesidad si el jungla no está visible.',
    defaultRunes: RUNES_FIRST_STRIKE('Acelera tu escalado de esquirlas y oro.'),
    coreItems: [6655, 4645, 3089, 3135], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Lux', key: 99, name: 'Lux', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', archetype: 'mage',
    tags: ['poke', 'heavyCC', 'shieldHeavy'],
    powerspike: 'Compañero de Luden + Nivel 6',
    keyThreatSpell: 'Q (Hechizo Luminoso) — pick instantáneo',
    tradeTip: 'Juega a rango máximo detrás de tus minions; si aciertas Q es kill o Flash.',
    defaultRunes: RUNES_COMET('Poke seguro y constante con E.'),
    coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Viktor', key: 112, name: 'Viktor', roles: ['MIDDLE'], damageType: 'AP', archetype: 'mage',
    tags: ['scaling', 'poke', 'heavyCC'],
    powerspike: 'E evolucionada (100 fragmentos) + Antorcha/Liandry',
    keyThreatSpell: 'W (Campo Gravitatorio) + E (Rayo de la Muerte)',
    tradeTip: 'Prioriza farmear y asistencias para evolucionar E lo antes posible; luego controlas todo el mapa.',
    defaultRunes: RUNES_AERY('Poke confiable con Q+AA y E.'),
    coreItems: [2503, 2522, 6653, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Sylas', key: 517, name: 'Sylas', roles: ['MIDDLE', 'JUNGLE'], damageType: 'AP', archetype: 'bruiser',
    tags: ['heavyHeal', 'dive', 'heavyCC'],
    powerspike: 'Nivel 3 y Nivel 6 (robo de R)',
    keyThreatSpell: 'W (Matarreyes) — curación explosiva',
    tradeTip: 'No dejes que te conecte E2; respeta su curación en duelos cerrados.',
    defaultRunes: RUNES_CONQUEROR('Excelente para trades largos con W.'),
    coreItems: [3157, 4645, 3089, 3137], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3137, firstComponent: 3145,
  },
  {
    id: 'Katarina', key: 55, name: 'Katarina', roles: ['MIDDLE'], damageType: 'AP', archetype: 'assassin',
    tags: ['assassin', 'dive', 'scaling'],
    powerspike: 'Nivel 6 y Diente de Nashor / Liche',
    keyThreatSpell: 'R (Loto Mortal) + resets de E',
    tradeTip: 'Guarda tu CC exclusivamente para cortar su R. Nunca pises sus dagas en el suelo.',
    defaultRunes: RUNES_ELECTROCUTE('Burst en intercambios rápidos.'),
    coreItems: [3146, 3115, 4645, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3145,
    variants: [
      {
        id: 'ap_gunblade',
        label: 'Sablepistola AP',
        playstyle: 'Meta 2026 · Sustain + Burst',
        damageType: 'AP',
        defaultRoles: ['MIDDLE'],
        coreItems: [3146, 3115, 4645, 3157],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3145,
        runes: RUNES_ELECTROCUTE('Sablepistola Hextech vuelve en 2026 para burst con ralentización.'),
      },
      {
        id: 'ad_onhit',
        label: 'On-Hit / Conquistador',
        playstyle: 'Peleas largas vs bruisers',
        damageType: 'AD',
        coreItems: [3153, 6672, 3091, 3026],
        bootsItem: 3006,
        antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
        mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1043,
        runes: RUNES_CONQUEROR('Resets con daño mixto y velocidad de ataque.'),
      },
    ],
  },
  {
    id: 'Akali', key: 84, name: 'Akali', roles: ['MIDDLE', 'TOP'], damageType: 'AP', archetype: 'assassin',
    tags: ['assassin', 'dive', 'earlyDominant'],
    powerspike: 'Nivel 6 (Ejecución Perfecta)',
    keyThreatSpell: 'E (Maniobra de Shuriken) + W (Velo del Crepúsculo)',
    tradeTip: 'No te quedes en línea si ella desaparece; hace roaming letal tras nivel 6.',
    defaultRunes: RUNES_ELECTROCUTE('Burst alto en trades cortos.'),
    coreItems: [3146, 4645, 3157, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3145,
    variants: [
      {
        id: 'gunblade',
        label: 'Sablepistola 2026',
        playstyle: 'Meta 2026 · Sustain + All-in',
        damageType: 'AP',
        defaultRoles: ['MIDDLE', 'TOP'],
        coreItems: [3146, 4645, 3157, 3089],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3145,
        runes: RUNES_ELECTROCUTE('Sablepistola Hextech da sustain y ralentización para asegurar E.'),
      },
      {
        id: 'burst',
        label: 'Liche + Lumbría',
        playstyle: 'One-shot rápido a carries',
        damageType: 'AP',
        coreItems: [3100, 4645, 3157, 3089],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3145,
        runes: RUNES_ELECTROCUTE('Burst puro para eliminar al tirador rival.'),
      },
    ],
  },
  {
    id: 'Leblanc', key: 7, name: 'LeBlanc', roles: ['MIDDLE'], damageType: 'AP', archetype: 'assassin',
    tags: ['assassin', 'earlyDominant', 'poke'],
    powerspike: 'Nivel 3 y Nivel 6',
    keyThreatSpell: 'W (Distorsión) + E (Cadenas Etéreas)',
    tradeTip: 'Empuja la ola temprano para obligarla a usar W en minions y no en ti.',
    defaultRunes: RUNES_ELECTROCUTE('Trades explosivos desde nivel 2.'),
    coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Hwei', key: 910, name: 'Hwei', roles: ['MIDDLE', 'UTILITY'], damageType: 'AP', archetype: 'mage',
    tags: ['poke', 'scaling', 'heavyCC'],
    powerspike: '1 ítem de maná + Liandry',
    keyThreatSpell: 'EE+QQ / EQ (miedo en línea recta)',
    tradeTip: 'Buen control de espacio; mantente detrás de minions ante su EQ.',
    defaultRunes: RUNES_COMET('Control de línea y poke de largo alcance.'),
    coreItems: [2503, 6653, 4628, 3157], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  {
    id: 'Veigar', key: 45, name: 'Veigar', roles: ['MIDDLE', 'BOTTOM'], damageType: 'AP', archetype: 'mage',
    tags: ['scaling', 'heavyCC'],
    powerspike: '250+ cargas + Sombrero de Rabadon',
    keyThreatSpell: 'E (Horizonte de Sucesos) — jaula que gana peleas',
    tradeTip: 'Castígalo antes del minuto 15 y no dejes que escale gratis.',
    defaultRunes: RUNES_FIRST_STRIKE('Acelera Rabadon y escalado.'),
    coreItems: [6657, 3089, 3157, 3135], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
  },
  // ================= BOTTOM =================
  {
    id: 'Jinx', key: 222, name: 'Jinx', roles: ['BOTTOM'], damageType: 'AD', archetype: 'marksman',
    tags: ['scaling', 'antiTank'],
    powerspike: '2–3 ítems de crítico',
    keyThreatSpell: 'Pasiva (¡A Tope!) — si cae uno, barre la pelea',
    tradeTip: 'Juega seguro en early; en teamfights tu posición lo es todo para conseguir el primer reset.',
    defaultRunes: RUNES_LT('Máximo DPS en peleas largas con cohetes.'),
    coreItems: [3032, 3085, 3031, 3036], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1038,
  },
  {
    id: 'Kaisa', key: 145, name: "Kai'Sa", roles: ['BOTTOM'], damageType: 'MIXED', archetype: 'marksman',
    tags: ['scaling', 'dive', 'antiTank'],
    powerspike: 'Q evolucionada (100 AD) + E evolucionada',
    keyThreatSpell: 'R (Instinto Asesino) — dive al backline',
    tradeTip: 'Ideal contra tanques; mezcla daño físico y mágico.',
    defaultRunes: RUNES_LT('Activa pasiva de plasma velozmente.'),
    coreItems: [6672, 3115, 3089, 3157], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1037,
  },
  {
    id: 'Caitlyn', key: 51, name: 'Caitlyn', roles: ['BOTTOM'], damageType: 'AD', archetype: 'marksman',
    tags: ['earlyDominant', 'poke', 'scaling'],
    powerspike: 'Dominio min 1–10 y 3 ítems de crítico',
    keyThreatSpell: 'Trampas (W) + Disparo a la Cabeza',
    tradeTip: 'Presiona placas de torre temprano; respeta el valle de poder en mid-game (2 ítems).',
    defaultRunes: RUNES_FIRST_STRIKE('Acelera tu spike de crítico.'),
    coreItems: [3032, 6676, 3031, 3036], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1038,
  },
  {
    id: 'Ezreal', key: 81, name: 'Ezreal', roles: ['BOTTOM'], damageType: 'MIXED', archetype: 'marksman',
    tags: ['poke', 'scaling'],
    powerspike: 'Fuerza de la Trinidad + Muramana (2 ítems)',
    keyThreatSpell: 'Q (Disparo Místico) — poke constante',
    playTip: 'Pega con Q desde detrás de tu frontline y guarda la E para escapar.',
    tradeTip: 'Quédate detrás de minions para bloquear su Q en línea.',
    defaultRunes: RUNES_CONQUEROR('Buen daño sostenido en peleas largas.'),
    coreItems: [3078, 3004, 6694, 3026], bootsItem: 3158,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  {
    id: 'Jhin', key: 202, name: 'Jhin', roles: ['BOTTOM'], damageType: 'AD', archetype: 'marksman',
    tags: ['poke', 'heavyCC', 'earlyDominant'],
    powerspike: 'El Coleccionista + Filo del Infinito',
    keyThreatSpell: '4ª bala + W (Florecer Mortal)',
    tradeTip: 'Fuerte para atrapar enemigos con CC aliado; sufre un poco contra tanques duros.',
    defaultRunes: RUNES_FIRST_STRIKE('Oro extra y burst con 4ª bala.'),
    coreItems: [6676, 3031, 3036, 3026], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1038,
  },
  {
    id: 'Lucian', key: 236, name: 'Lucian', roles: ['BOTTOM'], damageType: 'AD', archetype: 'marksman',
    tags: ['earlyDominant', 'dive'],
    powerspike: 'Nivel 2 y 1 ítem de crítico',
    keyThreatSpell: 'Combo E+AA+Q+AA+W',
    tradeTip: 'Muy agresivo en early con soporte de encantamiento; no le des all-in gratis al nivel 2.',
    defaultRunes: RUNES_PTA('Burst instantáneo con pasiva de doble disparo.'),
    coreItems: [3508, 6675, 3031, 3036], bootsItem: 3158,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1038,
  },
  {
    id: 'MissFortune', key: 21, name: 'Miss Fortune', roles: ['BOTTOM'], damageType: 'AD', archetype: 'marksman',
    tags: ['poke', 'earlyDominant'],
    powerspike: 'Nivel 6 (Lluvia de Balas) y 1 ítem',
    keyThreatSpell: 'R (Lluvia de Balas) — daño masivo en área',
    tradeTip: 'No te pares detrás de minions bajos de vida por su Q rebotada.',
    defaultRunes: RUNES_FIRST_STRIKE('Aumenta brutalmente el daño de tu R.'),
    coreItems: [6676, 3142, 3036, 3031], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 3036, firstComponent: 1038,
  },
  {
    id: 'Ashe', key: 22, name: 'Ashe', roles: ['BOTTOM', 'UTILITY'], damageType: 'AD', archetype: 'marksman',
    tags: ['heavyCC', 'earlyDominant'],
    powerspike: 'Nivel 6 (Flecha de Cristal) y Verdugo de Krakens',
    keyThreatSpell: 'R (Flecha de Cristal Encantada)',
    tradeTip: 'Genera picks con R desde larga distancia y provee visión con E.',
    defaultRunes: RUNES_LT('Ralentizaciones constantes con máximo AS.'),
    coreItems: [6672, 3031, 3036, 3026], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1036,
  },
  {
    id: 'Vayne', key: 67, name: 'Vayne', roles: ['BOTTOM', 'TOP'], damageType: 'AD', archetype: 'marksman',
    tags: ['scaling', 'antiTank'],
    powerspike: '2–3 ítems de velocidad de ataque',
    keyThreatSpell: 'W (Proyectiles de Plata) + R+Q invisible',
    tradeTip: 'Destruye tanques en late game, pero es muy débil en línea antes del nivel 6.',
    defaultRunes: RUNES_LT('Procs masivos de W verdadera.'),
    coreItems: [3153, 3124, 2512, 3091], bootsItem: 3006,
    antiHealItem: 3033, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3091, mrDefComponent: 1057, penItem: 3036, firstComponent: 1036,
  },
  // ================= UTILITY (SUPPORT) =================
  {
    id: 'Thresh', key: 412, name: 'Thresh', roles: ['UTILITY'], damageType: 'AP', archetype: 'engage',
    tags: ['heavyCC', 'frontline'],
    powerspike: 'Nivel 2 (Q+E) y Solari',
    keyThreatSpell: 'Q (Sentencia de Muerte) + W (Linterna)',
    tradeTip: 'Pelea al nivel 2 antes que el rival; guarda W para salvar a tu carry.',
    defaultRunes: RUNES_AFTERSHOCK('Resistencia inmediata al entrar con Q2.'),
    coreItems: [3190, 3109, 3050, 3107], bootsItem: 3158,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3109, armorDefComponent: 1029,
    mrDefItem: 3190, mrDefComponent: 1033, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Nautilus', key: 111, name: 'Nautilus', roles: ['UTILITY'], damageType: 'AP', archetype: 'engage',
    tags: ['heavyCC', 'frontline', 'dive'],
    powerspike: 'Nivel 2 y Nivel 6 (R)',
    keyThreatSpell: 'Q (Línea de Dragado) + R (Carga de Profundidad)',
    tradeTip: 'Uno de los mejores engages y peel del juego; busca peleas con Flash+R.',
    defaultRunes: RUNES_AFTERSHOCK('Imposible de explotar al iniciar.'),
    coreItems: [3190, 2524, 3109, 3075], bootsItem: 3111,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3109, armorDefComponent: 1029,
    mrDefItem: 3190, mrDefComponent: 1033, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Leona', key: 89, name: 'Leona', roles: ['UTILITY'], damageType: 'AP', archetype: 'engage',
    tags: ['heavyCC', 'frontline', 'dive', 'earlyDominant'],
    powerspike: 'Nivel 2–3 y Nivel 6',
    keyThreatSpell: 'E (Hoja del Cenit) + Q + R',
    tradeTip: 'Inicia peleas cuando su ola empuja; su CC en cadena garantiza kills.',
    defaultRunes: RUNES_AFTERSHOCK('Tanque instantáneo con W + Réplica.'),
    coreItems: [3190, 2524, 3109, 3075], bootsItem: 3111,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3109, armorDefComponent: 1029,
    mrDefItem: 3190, mrDefComponent: 1033, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Lulu', key: 117, name: 'Lulu', roles: ['UTILITY'], damageType: 'AP', archetype: 'enchanter',
    tags: ['shieldHeavy', 'scaling', 'heavyCC'],
    powerspike: 'Piedra Lunar + Incensario Ardiente',
    keyThreatSpell: 'W (Polimorfia) — apaga a cualquier asesino o diver',
    tradeTip: 'Guarda tu W específicamente para el asesino enemigo que salte a tu ADC.',
    defaultRunes: RUNES_AERY('Escudos gigantes y poke seguro.'),
    coreItems: [6617, 3504, 3107, 3222], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3190, armorDefComponent: 1029,
    mrDefItem: 3222, mrDefComponent: 1033, penItem: 3135, firstComponent: 1052,
  },
  {
    id: 'Soraka', key: 16, name: 'Soraka', roles: ['UTILITY'], damageType: 'AP', archetype: 'enchanter',
    tags: ['heavyHeal', 'scaling'],
    powerspike: 'Nivel 6 (R global) y Piedra Lunar',
    keyThreatSpell: 'W (Infusión Astral) + E (Equinoccio silencio)',
    tradeTip: 'Foco #1 del equipo enemigo; obligas a todo el equipo rival a gastar oro en Cortacuras.',
    defaultRunes: RUNES_AERY('Curación reforzada en cada W y R.'),
    coreItems: [6617, 3107, 6616, 3222], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3190, armorDefComponent: 1029,
    mrDefItem: 3222, mrDefComponent: 1033, penItem: 3135, firstComponent: 1052,
  },
  {
    id: 'Nami', key: 267, name: 'Nami', roles: ['UTILITY'], damageType: 'AP', archetype: 'enchanter',
    tags: ['heavyHeal', 'heavyCC', 'earlyDominant'],
    powerspike: 'Nivel 1–3 y Mandato / Ecos de Helia',
    keyThreatSpell: 'Q (Prisión de Agua) + R (Maremoto)',
    tradeTip: 'Excelente con ADCs agresivos (Lucian/Draven); pokea con W rebotada.',
    defaultRunes: RUNES_AERY('Trades ganados automáticamente con E+W.'),
    coreItems: [6620, 6617, 6616, 3107], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3190, armorDefComponent: 1029,
    mrDefItem: 3222, mrDefComponent: 1033, penItem: 3135, firstComponent: 1052,
  },
  {
    id: 'Blitzcrank', key: 53, name: 'Blitzcrank', roles: ['UTILITY'], damageType: 'AP', archetype: 'engage',
    tags: ['heavyCC', 'earlyDominant'],
    powerspike: 'Nivel 1 (invasión) y Nivel 2',
    keyThreatSpell: 'Q (Agarre Cohete)',
    tradeTip: 'Presiona sin siquiera tirar el gancho; controla arbustos con lentes.',
    defaultRunes: RUNES_AFTERSHOCK('Resistir burst al iniciar peleas.'),
    coreItems: [3190, 3050, 3109, 3742], bootsItem: 3158,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3109, armorDefComponent: 1029,
    mrDefItem: 3190, mrDefComponent: 1033, penItem: 3135, firstComponent: 1029,
  },
  {
    id: 'Karma', key: 43, name: 'Karma', roles: ['UTILITY', 'MIDDLE'], damageType: 'AP', archetype: 'enchanter',
    tags: ['poke', 'shieldHeavy', 'earlyDominant'],
    powerspike: 'Nivel 1 (R+Q) y control de línea',
    keyThreatSpell: 'R+Q (Fulgor del Alma) / R+E (escudo grupal)',
    tradeTip: 'Domina los primeros 5 minutos y luego habilita al equipo con R+E.',
    defaultRunes: RUNES_COMET('Poke opresivo en bot/mid desde nivel 1.'),
    coreItems: [6617, 6616, 3504, 3107], bootsItem: 3158,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3190, armorDefComponent: 1029,
    mrDefItem: 3222, mrDefComponent: 1033, penItem: 3135, firstComponent: 1052,
  },
  {
    id: 'Pyke', key: 555, name: 'Pyke', roles: ['UTILITY'], damageType: 'AD', archetype: 'assassin',
    tags: ['assassin', 'heavyCC', 'earlyDominant', 'ganker'],
    powerspike: 'Nivel 6 (R ejecuta y duplica oro)',
    keyThreatSpell: 'Q (Espetón de Hueso) + R (De lo Profundo)',
    tradeTip: 'Rota hacia mid/jungla en cuanto ganes prioridad; cierra partidas rápido antes del minuto 30.',
    defaultRunes: RUNES_AFTERSHOCK('Supervivencia en engages tempranos.'),
    coreItems: [3142, 3179, 3026, 3156], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 1033, penItem: 6694, firstComponent: 1036,
  },
  // ================= MAINS DEL USUARIO (curados Sprint 1) =================
  {
    id: 'Shaco', key: 35, name: 'Shaco', roles: ['JUNGLE', 'UTILITY'], damageType: 'MIXED', archetype: 'assassin',
    tags: ['assassin', 'ganker', 'earlyDominant'],
    powerspike: 'Nivel 3 con Q, W y E; luego primer ítem',
    keyThreatSpell: 'Q (Engaño) y W (Caja Sorpresa)',
    playTip: 'Prepara cajas antes de cada pelea y ataca por la espalda para activar la pasiva.',
    tradeTip: 'Guarda visión en la entrada de tu jungla y no lo persigas hacia sus cajas.',
    defaultRunes: RUNES_SHACO_AD('Burst y movilidad para ganks tempranos (variante AD).'),
    coreItems: [3142, 6697, 6694, 3814], bootsItem: 3158,
    antiHealItem: 6609, antiHealComponent: 3123, armorDefItem: 3026, armorDefComponent: 1031,
    mrDefItem: 3156, mrDefComponent: 3155, penItem: 6694, firstComponent: 3134,
    variants: [
      {
        id: 'ad',
        label: 'AD (Letalidad)',
        damageType: 'AD',
        defaultRoles: ['JUNGLE'],
        coreItems: [3142, 6697, 6694, 3814],
        bootsItem: 3158,
        antiHealItem: 6609,
        antiHealComponent: 3123,
        armorDefItem: 3026,
        armorDefComponent: 1031,
        mrDefItem: 3156,
        mrDefComponent: 3155,
        penItem: 6694,
        firstComponent: 3134,
        runes: RUNES_SHACO_AD('Burst físico y snowball en jungla.'),
      },
      {
        id: 'ap',
        label: 'AP (Cajas)',
        damageType: 'AP',
        defaultRoles: ['UTILITY'],
        coreItems: [6653, 2503, 4645, 3157],
        bootsItem: 3020,
        antiHealItem: 3165,
        antiHealComponent: 3916,
        armorDefItem: 3157,
        armorDefComponent: 2420,
        mrDefItem: 3102,
        mrDefComponent: 1033,
        penItem: 3135,
        firstComponent: 3802,
        runes: RUNES_SHACO_AP('Control de zona con cajas y daño quemado.'),
      },
    ],
  },
  {
    id: 'Teemo', key: 17, name: 'Teemo', roles: ['TOP', 'UTILITY', 'JUNGLE'], damageType: 'AP', archetype: 'mage',
    tags: ['poke'],
    powerspike: 'Botas de Rapidez + Navaja de Statikk (limpieza y presión total en Top)',
    keyThreatSpell: 'Q (Dardo Cegador) y R (Trampa Nociva)',
    playTip: 'Castiga cada last hit con autoataques y deja hongos en rutas y objetivos.',
    tradeTip: 'Lleva Lente del Oráculo y pelea cuando haya gastado la Q.',
    defaultRunes: RUNES_PTA('Meta 26.24: Trades explosivos en Top con 3 básicos + Q y presión total de oleada.'),
    coreItems: [3087, 6653, 3118, 4645], bootsItem: 3009,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 1037,
    variants: [
      {
        id: 'ap_push',
        label: 'AP / Empuje (Meta)',
        playstyle: 'Meta 26.24 · Statikk + Liandry',
        damageType: 'AP',
        defaultRoles: ['TOP'],
        coreItems: [3087, 6653, 3118, 4645],
        bootsItem: 3009,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 1037,
        runes: RUNES_PTA('Meta 26.24: Trades explosivos en Top con 3 básicos + Q y presión total de oleada.'),
      },
      {
        id: 'shrooms_dh',
        label: 'Setas / Cosecha',
        playstyle: 'Burst de setas · Cosecha Oscura',
        damageType: 'AP',
        defaultRoles: ['UTILITY', 'JUNGLE'],
        coreItems: [3087, 6653, 3118, 3089],
        bootsItem: 3009,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_DARK_HARVEST_PRECISION('Cosecha Oscura + Cazador Definitivo para setas letales.'),
      },
      {
        id: 'onhit_hybrid',
        label: 'On-Hit / Híbrido',
        playstyle: 'DPS continuo · Ocaso y Alba',
        damageType: 'AP',
        coreItems: [3087, 3115, 2510, 6653],
        bootsItem: 3009,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3091, mrDefComponent: 1057, penItem: 3135, firstComponent: 1043,
        runes: RUNES_PTA('DPS sostenido con Navaja de Statikk, Nashor y Ocaso y Alba.'),
      },
    ],
  },
  {
    id: 'Shen', key: 98, name: 'Shen', roles: ['TOP', 'UTILITY'], damageType: 'AP', archetype: 'tank',
    tags: ['frontline', 'heavyCC', 'shieldHeavy'],
    powerspike: 'Nivel 6 (Unidos)',
    keyThreatSpell: 'E (Ataque de Sombra) y R (Unidos)',
    playTip: 'Empuja la oleada antes de usar la R y revisa el mapa cuando esté lista.',
    tradeTip: 'Esquiva la provocación y castiga; avisa cuando pueda usar la R.',
    defaultRunes: RUNES_GRASP('Intercambios cortos con escudo pasivo y Garra.'),
    coreItems: [3068, 3748, 6665, 2502], bootsItem: 3047,
    antiHealItem: 3075, antiHealComponent: 3076, armorDefItem: 3143, armorDefComponent: 1031,
    mrDefItem: 2504, mrDefComponent: 1057, penItem: 0, firstComponent: 6660,
  },
  {
    id: 'Heimerdinger', key: 74, name: 'Heimerdinger', roles: ['MIDDLE', 'TOP', 'UTILITY'], damageType: 'AP', archetype: 'mage',
    tags: ['poke', 'heavyCC'],
    powerspike: 'Nivel 3 con torretas y nivel 6',
    keyThreatSpell: 'E (Granada CH-2) y Q mejorada con R',
    playTip: 'Pelea dentro de tus torretas y guarda la E para frenar el gank.',
    tradeTip: 'Destruye torretas con la oleada; no pelees dentro de su zona.',
    defaultRunes: RUNES_COMET('Presión constante de línea con torretas y W.'),
    coreItems: [2503, 6653, 3157, 3089], bootsItem: 3020,
    antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
    mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
    variants: [
      {
        id: 'burn',
        label: 'Quemado / Torretas',
        playstyle: 'Meta 26.24 · Antorcha + Liandry',
        damageType: 'AP',
        defaultRoles: ['MIDDLE', 'TOP', 'UTILITY'],
        coreItems: [2503, 6653, 3157, 3089],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_COMET('Presión constante de línea con torretas y quemado.'),
      },
      {
        id: 'burst',
        label: 'Luden / Burst',
        playstyle: 'Ráfaga contra objetivos frágiles',
        damageType: 'AP',
        coreItems: [6655, 4645, 3157, 3089],
        bootsItem: 3020,
        antiHealItem: 3165, antiHealComponent: 3916, armorDefItem: 3157, armorDefComponent: 2420,
        mrDefItem: 3102, mrDefComponent: 1033, penItem: 3135, firstComponent: 3802,
        runes: RUNES_COMET('Explosión con E + W + R mejorada.'),
      },
    ],
  },
];

// Marcar explícitamente todos los curados
for (const c of CHAMPION_LIST) {
  c.coverage = 'curated';
}

const CURATED_BY_KEY = new Map<number, ChampionMeta>();
const CURATED_BY_NORM = new Map<string, ChampionMeta>();
for (const c of CHAMPION_LIST) {
  CURATED_BY_KEY.set(c.key, c);
  CURATED_BY_NORM.set(normalizeLookupText(c.id), c);
  CURATED_BY_NORM.set(normalizeLookupText(c.name), c);
}

const ALIAS_TO_ID: Record<string, string> = {
  wukong: 'MonkeyKing',
  monkeyking: 'MonkeyKing',
  nunuywillump: 'Nunu',
  nunuwillump: 'Nunu',
  nunu: 'Nunu',
  maestroyi: 'MasterYi',
  masteryi: 'MasterYi',
  bardo: 'Bard',
  bard: 'Bard',
  renataglasc: 'Renata',
  renata: 'Renata',
  kaisa: 'Kaisa',
  ksante: 'KSante',
  khazix: 'Khazix',
  velkoz: 'Velkoz',
  chogath: 'Chogath',
  reksai: 'RekSai',
  belveth: 'Belveth',
  drmundo: 'DrMundo',
  jarvaniv: 'JarvanIV',
  leesin: 'LeeSin',
  missfortune: 'MissFortune',
  twistedfate: 'TwistedFate',
  xinzhao: 'XinZhao',
  aurelionsol: 'AurelionSol',
  tahmkench: 'TahmKench',
};

function buildBaseMeta(ddId: string): ChampionMeta | null {
  const entry = CHAMPION_BASE_BY_ID.get(ddId.toLowerCase());
  if (!entry) return null;

  const ddInfo = getDDragonChampionById(entry.id);
  const template = BUILD_TEMPLATES[entry.template];
  const baseRunes = RUNES_BY_PRESET[entry.runePreset || template.runePreset];
  const ultName = ddInfo?.ultimateName ? `R (${ddInfo.ultimateName})` : 'Definitiva (R)';
  const enemyTip = ddInfo?.enemytips?.[0]?.trim();

  return {
    id: ddInfo?.id || entry.id,
    key: ddInfo?.key ?? 0,
    name: ddInfo?.name || entry.id,
    roles: [...entry.roles],
    damageType: entry.damageType,
    archetype: template.archetype,
    tags: [...entry.tags],
    coverage: 'base',
    powerspike: 'Nivel 6 y primer ítem completo',
    keyThreatSpell: ultName,
    tradeTip:
      enemyTip ||
      'Juega alrededor de sus cooldowns y respeta la visión del jungla enemigo.',
    defaultRunes: {
      ...baseRunes,
      reason: 'Guía meta 2026 de Prio para este campeón.',
    },
    coreItems: entry.coreItems ? [...entry.coreItems] : [...template.coreItems],
    bootsItem: entry.bootsItem ?? template.bootsItem,
    antiHealItem: template.antiHealItem,
    antiHealComponent: template.antiHealComponent,
    armorDefItem: template.armorDefItem,
    armorDefComponent: template.armorDefComponent,
    mrDefItem: template.mrDefItem,
    mrDefComponent: template.mrDefComponent,
    penItem: template.penItem,
    firstComponent: entry.firstComponent ?? template.firstComponent,
  };
}

export function getAllCuratedChampions(): ChampionMeta[] {
  return CHAMPION_LIST;
}

export function resolveChampion(
  ref: string | number | null | undefined,
  options?: { warn?: boolean }
): ChampionMeta | null {
  if (ref === null || ref === undefined || ref === '' || ref === 0) return null;

  // 1) Por ID numérico
  if (typeof ref === 'number') {
    const curated = CURATED_BY_KEY.get(ref);
    if (curated) return curated;

    const dd = getDDragonChampionByKey(ref);
    if (dd) {
      return buildBaseMeta(dd.id) || classifyChampionAuto(dd);
    }
    if (options?.warn !== false) {
      console.warn(`[championMeta] No se pudo resolver campeón con ID numérico: ${ref}`);
    }
    return null;
  }

  // 2) Limpiar prefijo de Live Client Data API (game_character_displayname_Shaco)
  let cleaned = ref.trim();
  if (cleaned.toLowerCase().startsWith('game_character_displayname_')) {
    cleaned = cleaned.slice('game_character_displayname_'.length);
  }
  if (!cleaned) return null;

  const norm = normalizeLookupText(cleaned);
  if (!norm) return null;

  // 3) Alias conocidos
  const aliasId = ALIAS_TO_ID[norm];
  if (aliasId) {
    const curatedAlias = CURATED_BY_NORM.get(normalizeLookupText(aliasId));
    if (curatedAlias) return curatedAlias;
    const baseAlias = buildBaseMeta(aliasId);
    if (baseAlias) return baseAlias;
    const ddAlias = getDDragonChampionById(aliasId);
    if (ddAlias) return classifyChampionAuto(ddAlias);
  }

  // 4) Curado directo
  const curated = CURATED_BY_NORM.get(norm);
  if (curated) return curated;

  // 5) Base directo por ID
  const directBase = buildBaseMeta(cleaned);
  if (directBase) return directBase;

  // 6) DataDragon (ID o nombre en es_MX normalizado) -> Base o Auto
  const dd = getDDragonChampionById(cleaned) || getDDragonChampionByNormalizedName(norm);
  if (dd) {
    return buildBaseMeta(dd.id) || classifyChampionAuto(dd);
  }

  if (options?.warn !== false) {
    console.warn(`[championMeta] Campeón no reconocido: "${ref}"`);
  }
  return null;
}

export function selectChampionVariant(
  meta: ChampionMeta,
  role: Role,
  opts?: { manualVariantId?: string; gamesInRole?: number; magicShare?: number | null }
): { meta: ChampionMeta; variantId?: string } {
  if (!meta.variants || meta.variants.length === 0) {
    return { meta };
  }

  // Regla 1: variante elegida manualmente en la sesión
  let chosen = opts?.manualVariantId
    ? meta.variants.find((v) => v.id === opts.manualVariantId)
    : undefined;

  // Regla 2: >=3 partidas en ese rol -> AP si magicShare >= 0.6, AD si no
  if (
    !chosen &&
    typeof opts?.gamesInRole === 'number' &&
    opts.gamesInRole >= 3 &&
    typeof opts?.magicShare === 'number'
  ) {
    const targetId = opts.magicShare >= 0.6 ? 'ap' : 'ad';
    chosen = meta.variants.find((v) => v.id === targetId);
  }

  // Regla 3: predeterminada del rol
  if (!chosen) {
    chosen = meta.variants.find((v) => v.defaultRoles?.includes(role)) || meta.variants[0];
  }

  return {
    variantId: chosen.id,
    meta: {
      ...meta,
      damageType: chosen.damageType,
      coreItems: [...chosen.coreItems],
      bootsItem: chosen.bootsItem,
      antiHealItem: chosen.antiHealItem,
      antiHealComponent: chosen.antiHealComponent,
      armorDefItem: chosen.armorDefItem,
      armorDefComponent: chosen.armorDefComponent,
      mrDefItem: chosen.mrDefItem,
      mrDefComponent: chosen.mrDefComponent,
      penItem: chosen.penItem,
      firstComponent: chosen.firstComponent,
      defaultRunes: chosen.runes,
    },
  };
}

const AP_HINT_ITEMS = new Set([6653, 2503, 4645, 3157, 3020, 3118, 6655, 3135, 3089, 3165, 3102, 3802, 3145]);
const AD_HINT_ITEMS = new Set([3142, 6697, 6694, 3814, 6692, 6698, 6609, 3026, 3134, 3031, 3036, 3032, 3071]);

export function inferLiveVariantDamage(
  meta: ChampionMeta,
  items: LiveItem[]
): 'AD' | 'AP' | 'MIXED' {
  if (!meta.variants || meta.variants.length === 0) return meta.damageType;
  let adScore = 0;
  let apScore = 0;
  for (const it of items || []) {
    if (AD_HINT_ITEMS.has(it.itemId)) adScore += 1;
    if (AP_HINT_ITEMS.has(it.itemId)) apScore += 1;
  }
  if (adScore > apScore) return 'AD';
  if (apScore > adScore) return 'AP';
  return 'MIXED';
}

export function getChampionsForRole(role: Role): ChampionMeta[] {
  const seen = new Set<string>();
  const out: ChampionMeta[] = [];
  const push = (m: ChampionMeta | null) => {
    if (!m || !m.roles.includes(role)) return;
    const key = m.id.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    out.push(m);
  };
  for (const c of CHAMPION_LIST) push(c);
  for (const b of CHAMPION_BASE_TABLE) push(buildBaseMeta(b.id));
  return out;
}

export function getChampionCatalog(): ChampionCatalogEntry[] {
  const seen = new Set<string>();
  const entries: ChampionCatalogEntry[] = [];

  const pushMeta = (m: ChampionMeta) => {
    const k = m.id.toLowerCase();
    if (seen.has(k)) return;
    seen.add(k);
    entries.push({
      championId: m.key,
      championKey: m.id,
      championName: m.name,
      iconUrl: getChampionIconUrl(m.id),
      splashUrl: getChampionSplashUrl(m.id),
      roles: m.roles,
      damageType: m.damageType,
      coverage: m.coverage || 'base',
      variants: (m.variants || []).map((v) => ({ id: v.id, label: v.label })),
    });
  };

  for (const c of CHAMPION_LIST) pushMeta(c);
  for (const b of CHAMPION_BASE_TABLE) {
    const m = buildBaseMeta(b.id);
    if (m) pushMeta(m);
  }
  for (const dd of getAllDDragonChampions()) {
    if (!seen.has(dd.id.toLowerCase())) {
      pushMeta(classifyChampionAuto(dd));
    }
  }

  return entries.sort((a, b) => a.championName.localeCompare(b.championName, 'es'));
}

export function getChampionMeta(nameOrId: string, fallbackRole: Role = 'MIDDLE'): ChampionMeta {
  const resolved = resolveChampion(nameOrId, { warn: false });
  if (resolved) return resolved;

  const displayName = nameOrId?.trim() || 'Desconocido';
  const isAP = fallbackRole === 'MIDDLE' || fallbackRole === 'UTILITY';
  return {
    id: displayName.replace(/[^a-zA-Z0-9]/g, ''),
    key: 0,
    name: displayName,
    roles: [fallbackRole],
    damageType: isAP ? 'AP' : 'AD',
    archetype: fallbackRole === 'BOTTOM' ? 'marksman' : isAP ? 'mage' : 'bruiser',
    tags: [],
    coverage: 'auto',
    powerspike: 'Nivel 6 y primer ítem completo',
    keyThreatSpell: 'Definitiva (R)',
    tradeTip: 'Juega alrededor de tus cooldowns y respeta la visión del jungla enemigo.',
    defaultRunes: isAP
      ? RUNES_COMET('Estimado automáticamente por Prio.')
      : RUNES_CONQUEROR('Estimado automáticamente por Prio.'),
    coreItems: isAP ? [6655, 4645, 3089, 3157] : [6692, 3071, 3053, 6333],
    bootsItem: isAP ? 3020 : 3047,
    antiHealItem: isAP ? 3165 : 6609,
    antiHealComponent: isAP ? 3916 : 3123,
    armorDefItem: isAP ? 3157 : 6333,
    armorDefComponent: isAP ? 2420 : 1031,
    mrDefItem: isAP ? 3102 : 3156,
    mrDefComponent: 1033,
    penItem: isAP ? 3135 : 3036,
    firstComponent: isAP ? 3802 : 1036,
  };
}

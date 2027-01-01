import type {
  BuildOptionCategory,
  DraftBuildOption,
  DraftBuildPreviewItem,
  Role,
  RunePagePayload,
} from '../../../shared/types.js';
import { getItemById, getItemIconUrl } from '../ddragon.js';
import { getLiveProBuildsForChampion } from '../services/proSyncService.js';
import type { ChampionMeta } from './championMeta.js';
import { sanitizeMetaForActivePatch } from './metaValidator.js';

export type VerifiedRuneKey =
  | 'PTA'
  | 'CONQUEROR'
  | 'LT'
  | 'FLEET'
  | 'ELECTROCUTE'
  | 'DARK_HARVEST'
  | 'HAIL_OF_BLADES'
  | 'AERY'
  | 'COMET'
  | 'PHASE_RUSH'
  | 'FIRST_STRIKE'
  | 'GRASP'
  | 'AFTERSHOCK'
  | 'GUARDIAN';

export const VERIFIED_RUNES: Record<VerifiedRuneKey, Omit<RunePagePayload, 'name'>> = {
  PTA: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8005, 9111, 9104, 8299, 8473, 8451, 5005, 5008, 5001],
    keystoneName: 'Ataque Intensificado',
    secondaryName: 'Valor (Coraza Ósea)',
    reason: 'Trades cortos y daño amplificado tras 3 básicos.',
  },
  CONQUEROR: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8010, 9111, 9104, 8299, 8473, 8242, 5005, 5008, 5001],
    keystoneName: 'Conquistador',
    secondaryName: 'Valor (Coraza Ósea)',
    reason: 'Daño y sustain sostenido en peleas largas.',
  },
  LT: {
    primaryStyleId: 8000,
    subStyleId: 8300,
    selectedPerkIds: [8008, 9111, 9103, 8014, 8304, 8345, 5005, 5008, 5001],
    keystoneName: 'Cadencia Letal',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Velocidad de ataque y DPS sostenido en peleas extendidas.',
  },
  FLEET: {
    primaryStyleId: 8000,
    subStyleId: 8400,
    selectedPerkIds: [8021, 9111, 9104, 8299, 8444, 8451, 5005, 5008, 5001],
    keystoneName: 'Pies Veloces',
    secondaryName: 'Valor (Segundo Aire)',
    reason: 'Sustain seguro y movilidad en línea frente a desgaste.',
  },
  ELECTROCUTE: {
    primaryStyleId: 8100,
    subStyleId: 8200,
    selectedPerkIds: [8112, 8126, 8140, 8106, 8226, 8210, 5008, 5008, 5001],
    keystoneName: 'Electrocutar',
    secondaryName: 'Brujería (Trascendencia)',
    reason: 'Burst rápido en intercambios cortos.',
  },
  DARK_HARVEST: {
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [8128, 8126, 8140, 8106, 9111, 9104, 5005, 5008, 5001],
    keystoneName: 'Cosecha Oscura',
    secondaryName: 'Precisión (Triunfo)',
    reason: 'Burst creciente contra objetivos bajos de vida y presión de R.',
  },
  HAIL_OF_BLADES: {
    primaryStyleId: 8100,
    subStyleId: 8000,
    selectedPerkIds: [9923, 8143, 8140, 8135, 9111, 9104, 5005, 5008, 5001],
    keystoneName: 'Lluvia de Cuchillas',
    secondaryName: 'Precisión (Triunfo)',
    reason: 'Ráfaga de ataques básicos rápida para dominar el early.',
  },
  AERY: {
    primaryStyleId: 8200,
    subStyleId: 8300,
    selectedPerkIds: [8214, 8226, 8210, 8237, 8304, 8347, 5005, 5008, 5001],
    keystoneName: 'Invocar a Aery',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Hostigamiento constante y escudos reforzados.',
  },
  COMET: {
    primaryStyleId: 8200,
    subStyleId: 8300,
    selectedPerkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001],
    keystoneName: 'Cometa Arcano',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Poke seguro en línea y presión de rango.',
  },
  PHASE_RUSH: {
    primaryStyleId: 8200,
    subStyleId: 8400,
    selectedPerkIds: [8230, 8275, 8234, 8236, 8444, 8451, 5008, 5008, 5001],
    keystoneName: 'Fase Veloz',
    secondaryName: 'Valor (Segundo Aire)',
    reason: 'Explosión de velocidad para entrar y salir sin recibir daño.',
  },
  FIRST_STRIKE: {
    primaryStyleId: 8300,
    subStyleId: 8200,
    selectedPerkIds: [8369, 8304, 8345, 8347, 8226, 8210, 5008, 5008, 5001],
    keystoneName: 'Primer Golpe',
    secondaryName: 'Brujería (Trascendencia)',
    reason: 'Acelera picos de ítem con oro y daño extra al iniciar el combo.',
  },
  GRASP: {
    primaryStyleId: 8400,
    subStyleId: 8000,
    selectedPerkIds: [8437, 8446, 8473, 8451, 9111, 9105, 5005, 5001, 5001],
    keystoneName: 'Garras del Inmortal',
    secondaryName: 'Precisión (Triunfo)',
    reason: 'Intercambios cortos con curación y vida permanente.',
  },
  AFTERSHOCK: {
    primaryStyleId: 8400,
    subStyleId: 8300,
    selectedPerkIds: [8439, 8446, 8473, 8242, 8306, 8347, 5007, 5001, 5001],
    keystoneName: 'Réplica',
    secondaryName: 'Inspiración (Destello Hextech)',
    reason: 'Resistencias inmediatas al iniciar con control de masas.',
  },
  GUARDIAN: {
    primaryStyleId: 8400,
    subStyleId: 8300,
    selectedPerkIds: [8465, 8463, 8473, 8453, 8304, 8347, 5007, 5001, 5001],
    keystoneName: 'Guardián',
    secondaryName: 'Inspiración (Botas Mágicas)',
    reason: 'Escudo reactivo para proteger al tirador aliado.',
  },
};

interface SignatureProBuild {
  id: string;
  player: string;
  region: string;
  category: 'pro' | 'otp';
  subtitle: string;
  runeKey: VerifiedRuneKey;
  coreItems: number[];
  bootsItem: number;
  damageType?: 'AD' | 'AP' | 'MIXED';
  spellPair?: [number, number];
}

const SIGNATURE_PRO_BUILDS: Record<string, SignatureProBuild[]> = {
  // === TOP ===
  Teemo: [
    { id: 'otp_ipav', player: 'iPav', region: 'NA OTP', category: 'otp', subtitle: 'Statikk + Liandry + Nashor · Empuje', runeKey: 'PTA', coreItems: [3087, 6653, 3115, 4645], bootsItem: 3009, spellPair: [4, 14] },
    { id: 'otp_alan234', player: 'Alan234', region: 'EUW OTP', category: 'otp', subtitle: 'Cosecha + Maldad + Liandry · Setas', runeKey: 'DARK_HARVEST', coreItems: [3118, 6653, 4645, 3089], bootsItem: 3009, spellPair: [4, 14] },
    { id: 'otp_manco', player: 'Manco1', region: 'NA OTP', category: 'otp', subtitle: 'Pies Veloces · Statikk + Liandry', runeKey: 'FLEET', coreItems: [3087, 6653, 3118, 3157], bootsItem: 3009, spellPair: [4, 14] },
    { id: 'pro_broxah_teemo', player: 'Broxah', region: 'NA Pro', category: 'pro', subtitle: 'PTA · Statikk + Liandry + Ocaso y Alba', runeKey: 'PTA', coreItems: [3087, 6653, 2510, 4645], bootsItem: 3009, spellPair: [4, 14] },
  ],
  Aatrox: [
    { id: 'pro_zeus_aatrox', player: 'Zeus', region: 'HLE LCK', category: 'pro', subtitle: 'Cielo Desgarrado + Eclipse · Teamfight', runeKey: 'CONQUEROR', coreItems: [6610, 6692, 3053, 6333], bootsItem: 3047 },
    { id: 'otp_naayil', player: 'Naayil', region: 'EUW OTP', category: 'otp', subtitle: 'Eclipse + Serylda · Snowball', runeKey: 'CONQUEROR', coreItems: [6692, 6610, 6694, 6333], bootsItem: 3158 },
    { id: 'pro_bin_aatrox', player: 'Bin', region: 'BLG LPL', category: 'pro', subtitle: 'Cielo Desgarrado + Sterak + Danza', runeKey: 'CONQUEROR', coreItems: [6610, 3053, 6333, 3071], bootsItem: 3047 },
    { id: 'pro_kiin_aatrox', player: 'Kiin', region: 'GEN LCK', category: 'pro', subtitle: 'Shojin + Cielo Desgarrado · Sustain', runeKey: 'CONQUEROR', coreItems: [3161, 6610, 3053, 6333], bootsItem: 3047 },
  ],
  Darius: [
    { id: 'otp_dariking', player: 'Dariking', region: 'KR OTP', category: 'otp', subtitle: 'Rompeavances + Sterak + Coraza', runeKey: 'CONQUEROR', coreItems: [6631, 3053, 3742, 4401], bootsItem: 3047, spellPair: [4, 6] },
    { id: 'pro_bin_darius', player: 'Bin', region: 'BLG LPL', category: 'pro', subtitle: 'Trinidad + Sterak · Split-push', runeKey: 'CONQUEROR', coreItems: [3078, 3053, 3742, 4401], bootsItem: 3047, spellPair: [4, 6] },
    { id: 'otp_raider', player: 'RaiderGO', region: 'EUW OTP', category: 'otp', subtitle: 'Rompeavances + Coraza + Naturaleza', runeKey: 'CONQUEROR', coreItems: [6631, 3742, 3053, 4401], bootsItem: 3009, spellPair: [4, 6] },
    { id: 'pro_adam_darius', player: 'Adam', region: 'LEC', category: 'pro', subtitle: 'Rompeavances + Danza · Frontline', runeKey: 'CONQUEROR', coreItems: [6631, 3053, 6333, 3742], bootsItem: 3047, spellPair: [4, 6] },
  ],
  Garen: [
    { id: 'otp_riste', player: 'Riste', region: 'NA OTP', category: 'otp', subtitle: 'Fase Veloz · Rompeavances + Bailarín', runeKey: 'PHASE_RUSH', coreItems: [6631, 3046, 3742, 4401], bootsItem: 3006, spellPair: [4, 14] },
    { id: 'otp_palco', player: 'Palco', region: 'EUW OTP', category: 'otp', subtitle: 'Conquistador · Daño crítico + R', runeKey: 'CONQUEROR', coreItems: [6631, 3046, 3033, 3742], bootsItem: 3006, spellPair: [4, 14] },
  ],
  Malphite: [
    { id: 'pro_369_malph', player: '369', region: 'LPL', category: 'pro', subtitle: 'Égida + Guantelete · Frontline vs AD', runeKey: 'GRASP', coreItems: [3068, 6662, 3075, 2504], bootsItem: 3047 },
    { id: 'pro_kiin_malph', player: 'Kiin', region: 'LCK', category: 'pro', subtitle: 'Cometa · Maldad + Lumbría burst', runeKey: 'COMET', coreItems: [3118, 4645, 3157, 3089], bootsItem: 3020 },
  ],
  Mordekaiser: [
    { id: 'otp_federals', player: 'Federals1', region: 'EUW OTP', category: 'otp', subtitle: 'Rylai + Creagrietas + Liandry', runeKey: 'CONQUEROR', coreItems: [3116, 4633, 6653, 3157], bootsItem: 3047 },
  ],
  Jax: [
    { id: 'pro_bin_jax', player: 'Bin', region: 'LPL', category: 'pro', subtitle: 'Trinidad + Cielo Desgarrado · Duelo', runeKey: 'CONQUEROR', coreItems: [3078, 6610, 3053, 3026], bootsItem: 3047 },
    { id: 'otp_tfblade', player: 'TFBlade', region: 'NA OTP', category: 'otp', subtitle: 'Trinidad + Rey Arruinado · Side', runeKey: 'LT', coreItems: [3078, 3153, 3053, 6333], bootsItem: 3047 },
  ],
  Camille: [
    { id: 'pro_bin_camille', player: 'Bin', region: 'LPL', category: 'pro', subtitle: 'Trinidad + Hidra Voraz · Pick', runeKey: 'GRASP', coreItems: [3078, 3074, 3053, 6333], bootsItem: 3047 },
    { id: 'otp_liubai', player: 'Liubai', region: 'CN OTP', category: 'otp', subtitle: 'Trinidad + Shojin · Esquirla', runeKey: 'CONQUEROR', coreItems: [3078, 3161, 3053, 6333], bootsItem: 3047 },
  ],
  Fiora: [
    { id: 'otp_jjking', player: 'JJKing', region: 'CN OTP', category: 'otp', subtitle: 'Hidra Voraz + Trinidad · 1v1 puro', runeKey: 'CONQUEROR', coreItems: [3074, 3078, 6333, 3053], bootsItem: 3047 },
  ],
  Riven: [
    { id: 'otp_alois_riven', player: 'AloisNL', region: 'EUW OTP', category: 'otp', subtitle: 'Eclipse + Cielo Desgarrado · Snowball', runeKey: 'CONQUEROR', coreItems: [6692, 6610, 6333, 6694], bootsItem: 3158, spellPair: [4, 14] },
  ],
  Tryndamere: [
    { id: 'otp_rangerzx', player: 'Rangerzx', region: 'EUW OTP', category: 'otp', subtitle: 'Matakrakens + Navori + Filo Infinito', runeKey: 'LT', coreItems: [6672, 6675, 3031, 3033], bootsItem: 3006, spellPair: [4, 6] },
  ],
  Kled: [
    { id: 'otp_soulmario', player: 'Soulmario', region: 'NA OTP', category: 'otp', subtitle: 'Hidra Voraz + Eclipse · All-in Nv 3', runeKey: 'CONQUEROR', coreItems: [3074, 6692, 6610, 3053], bootsItem: 3047, spellPair: [4, 14] },
  ],
  Singed: [
    { id: 'otp_minishcap', player: 'Minishcap1', region: 'NA OTP', category: 'otp', subtitle: 'Liandry + Rylai + Creagrietas', runeKey: 'CONQUEROR', coreItems: [6653, 3116, 4633, 6665], bootsItem: 3009, spellPair: [4, 6] },
  ],
  Shen: [
    { id: 'otp_xpetu', player: 'xPetu', region: 'EUW OTP', category: 'otp', subtitle: 'Égida + Hidra Titánica + Jak\'Sho', runeKey: 'GRASP', coreItems: [3068, 3748, 6665, 2502], bootsItem: 3047 },
  ],
  Sett: [
    { id: 'otp_geishu', player: 'Geishu', region: 'EUW OTP', category: 'otp', subtitle: 'Rompeavances + Cota Sangrienta 2026', runeKey: 'CONQUEROR', coreItems: [6631, 2501, 3053, 3742], bootsItem: 3047, spellPair: [4, 14] },
  ],
  Ornn: [
    { id: 'otp_makkro', player: 'Makkro', region: 'EUW OTP', category: 'otp', subtitle: 'Égida + Cota + Rukerno Kaénico', runeKey: 'GRASP', coreItems: [3068, 3075, 2504, 6665], bootsItem: 3047 },
  ],
  Gwen: [
    { id: 'pro_zeus_gwen', player: 'Zeus', region: 'LCK', category: 'pro', subtitle: 'Nashor + Ocaso y Alba 2026', runeKey: 'CONQUEROR', coreItems: [3115, 2510, 4633, 3089], bootsItem: 3047 },
  ],
  Kayle: [
    { id: 'otp_nemesis_kayle', player: 'Nemesis', region: 'EUW', category: 'pro', subtitle: 'PTA · Nashor + Ocaso y Alba 2026', runeKey: 'PTA', coreItems: [3115, 2510, 3089, 4645], bootsItem: 3009 },
  ],
  Illaoi: [
    { id: 'otp_dirtymobs', player: 'DirtyMobs', region: 'NA OTP', category: 'otp', subtitle: 'Cuchilla + Cielo Desgarrado + Sterak', runeKey: 'GRASP', coreItems: [3071, 6610, 3053, 3065], bootsItem: 3047 },
  ],
  Yorick: [
    { id: 'otp_slogdog', player: 'Slogdog', region: 'OCE OTP', category: 'otp', subtitle: 'Trinidad + Shojin + Cuchilla', runeKey: 'CONQUEROR', coreItems: [3078, 3161, 3071, 3053], bootsItem: 3047 },
  ],
  Nasus: [
    { id: 'otp_carnarius', player: 'Carnarius', region: 'EUW OTP', category: 'otp', subtitle: 'Pies Veloces · Trinidad + Corazón', runeKey: 'FLEET', coreItems: [3078, 3110, 3065, 3742], bootsItem: 3158 },
  ],
  Sion: [
    { id: 'otp_baus', player: 'Thebausffs', region: 'EUW OTP', category: 'otp', subtitle: 'Corazón de Acero + Desesperación', runeKey: 'GRASP', coreItems: [3084, 2502, 3075, 6665], bootsItem: 3009 },
  ],
  DrMundo: [
    { id: 'otp_alois_mundo', player: 'AloisNL', region: 'EUW OTP', category: 'otp', subtitle: 'Corazón + Cota Sangrienta 2026', runeKey: 'GRASP', coreItems: [3084, 2501, 3065, 3075], bootsItem: 3009 },
  ],
  Renekton: [
    { id: 'pro_369_renek', player: '369', region: 'LPL', category: 'pro', subtitle: 'PTA · Eclipse + Cuchilla Oscura', runeKey: 'PTA', coreItems: [6692, 3071, 3053, 6333], bootsItem: 3047, spellPair: [4, 14] },
  ],
  Yasuo: [
    { id: 'otp_pzzzang', player: 'Pz Zzang', region: 'KR OTP', category: 'otp', subtitle: 'Cadencia Letal · Kraken + Arcoescudo', runeKey: 'LT', coreItems: [6672, 6673, 3031, 6333], bootsItem: 3006 },
  ],
  Yone: [
    { id: 'otp_dzukill', player: 'Dzukill', region: 'EUW OTP', category: 'otp', subtitle: 'Rey Arruinado + Arcoescudo + IE', runeKey: 'LT', coreItems: [3153, 6673, 3031, 6333], bootsItem: 3006 },
  ],
  // === JUNGLE ===
  Shaco: [
    { id: 'otp_pinkward', player: 'Pink Ward', region: 'NA OTP', category: 'otp', subtitle: 'AP Cajas · Liandry + Antorcha', runeKey: 'DARK_HARVEST', coreItems: [6653, 2503, 4645, 3157], bootsItem: 3020, damageType: 'AP' },
    { id: 'otp_chaseshaco', player: 'ChaseShaco', region: 'NA OTP', category: 'otp', subtitle: 'AD Letalidad · Youmuu + Arrogancia', runeKey: 'HAIL_OF_BLADES', coreItems: [3142, 6697, 6694, 3814], bootsItem: 3158, damageType: 'AD' },
  ],
  LeeSin: [
    { id: 'pro_canyon_lee', player: 'Canyon', region: 'LCK', category: 'pro', subtitle: 'Eclipse + Cielo Desgarrado · Early', runeKey: 'CONQUEROR', coreItems: [6692, 6610, 3071, 6333], bootsItem: 3047 },
    { id: 'pro_oner_lee', player: 'Oner', region: 'T1 LCK', category: 'pro', subtitle: 'Cielo Desgarrado + Sterak · Engage', runeKey: 'CONQUEROR', coreItems: [6610, 3071, 3053, 6333], bootsItem: 3047 },
  ],
  Viego: [
    { id: 'pro_canyon_viego', player: 'Canyon', region: 'LCK', category: 'pro', subtitle: 'Matakrakens + Cielo Desgarrado', runeKey: 'CONQUEROR', coreItems: [6672, 6610, 3053, 6333], bootsItem: 3047 },
  ],
  Kayn: [
    { id: 'otp_karasmai', player: 'Karasmai', region: 'NA OTP', category: 'otp', subtitle: 'Rhaast · Eclipse + Cuchilla + Serylda', runeKey: 'CONQUEROR', coreItems: [6692, 3071, 6694, 6333], bootsItem: 3158 },
  ],
  Amumu: [
    { id: 'otp_agurin_amumu', player: 'Agurin', region: 'EUW Rank 1', category: 'pro', subtitle: 'Liandry + Égida + Cota · Clear rápido', runeKey: 'CONQUEROR', coreItems: [6653, 3068, 3075, 2504], bootsItem: 3047 },
  ],
  Fiddlesticks: [
    { id: 'otp_kingfidd', player: 'KingFidd', region: 'KR OTP', category: 'otp', subtitle: 'Cosecha · Maldad + Lumbría + Zhonya', runeKey: 'DARK_HARVEST', coreItems: [3118, 4645, 3157, 3135], bootsItem: 3020 },
  ],
  Khazix: [
    { id: 'otp_agurin_kha', player: 'Agurin', region: 'EUW Rank 1', category: 'pro', subtitle: 'Youmuu + Arrogancia + Serylda', runeKey: 'FIRST_STRIKE', coreItems: [3142, 6697, 6694, 3026], bootsItem: 3158 },
  ],
  Hecarim: [
    { id: 'otp_dantes', player: 'Dantes', region: 'NA OTP', category: 'otp', subtitle: 'Shojin + Eclipse + Serylda', runeKey: 'PHASE_RUSH', coreItems: [3161, 6692, 6694, 6333], bootsItem: 3158, spellPair: [6, 11] },
  ],
  Diana: [
    { id: 'pro_canyon_diana', player: 'Canyon', region: 'LCK', category: 'pro', subtitle: 'Nashor + Ocaso y Alba 2026', runeKey: 'CONQUEROR', coreItems: [3115, 2510, 3157, 3089], bootsItem: 3020 },
  ],
  Ekko: [
    { id: 'otp_xlb', player: 'Xiao Lao Ban', region: 'CN OTP', category: 'otp', subtitle: 'Liche + Sablepistola Hextech 2026', runeKey: 'ELECTROCUTE', coreItems: [3100, 3146, 4645, 3089], bootsItem: 3020 },
  ],
  Zac: [
    { id: 'pro_oner_zac', player: 'Oner', region: 'T1 LCK', category: 'pro', subtitle: 'Égida + Apariencia + Cota', runeKey: 'AFTERSHOCK', coreItems: [3068, 3065, 3075, 6665], bootsItem: 3158 },
  ],
  Vi: [
    { id: 'pro_oner_vi', player: 'Oner', region: 'T1 LCK', category: 'pro', subtitle: 'Cielo Desgarrado + Cuchilla + Sterak', runeKey: 'CONQUEROR', coreItems: [6610, 3071, 3053, 6333], bootsItem: 3047 },
  ],
  JarvanIV: [
    { id: 'otp_agurin_j4', player: 'Agurin', region: 'EUW Rank 1', category: 'pro', subtitle: 'Cielo Desgarrado + Cuchilla · Tempo', runeKey: 'CONQUEROR', coreItems: [6610, 3071, 3053, 6333], bootsItem: 3158 },
  ],
  Warwick: [
    { id: 'otp_parnellyx', player: 'Parnellyx', region: 'NA OTP', category: 'otp', subtitle: 'Rey Arruinado + Rompeavances', runeKey: 'LT', coreItems: [3153, 6631, 3065, 3075], bootsItem: 3047 },
  ],
  Graves: [
    { id: 'pro_canyon_graves', player: 'Canyon', region: 'LCK', category: 'pro', subtitle: 'Youmuu + Coleccionista + LDR', runeKey: 'FLEET', coreItems: [3142, 6676, 3036, 3031], bootsItem: 3047 },
  ],
  Nidalee: [
    { id: 'pro_canyon_nid', player: 'Canyon', region: 'LCK', category: 'pro', subtitle: 'Liche + Lumbría + Zhonya', runeKey: 'DARK_HARVEST', coreItems: [3100, 4645, 3157, 3089], bootsItem: 3020 },
  ],
  // === MID ===
  Ahri: [
    { id: 'pro_faker_ahri', player: 'Faker', region: 'T1 LCK', category: 'pro', subtitle: 'Maldad + Enfoque al Horizonte · Pick', runeKey: 'ELECTROCUTE', coreItems: [3118, 4628, 3089, 3157], bootsItem: 3020 },
    { id: 'pro_chovy_ahri', player: 'Chovy', region: 'GEN LCK', category: 'pro', subtitle: 'Actualizador 2026 + Lumbría', runeKey: 'AERY', coreItems: [2522, 4645, 3089, 3157], bootsItem: 3020 },
  ],
  Zed: [
    { id: 'otp_zed99', player: 'Zed99', region: 'KR OTP', category: 'otp', subtitle: 'Youmuu + Arrogancia + Serylda', runeKey: 'ELECTROCUTE', coreItems: [3142, 6697, 6694, 3026], bootsItem: 3158 },
    { id: 'otp_onzed', player: 'Onzed', region: 'KR OTP', category: 'otp', subtitle: 'Conquistador · Eclipse + Cuchilla', runeKey: 'CONQUEROR', coreItems: [6692, 3071, 6694, 3026], bootsItem: 3158 },
  ],
  Orianna: [
    { id: 'pro_faker_ori', player: 'Faker', region: 'T1 LCK', category: 'pro', subtitle: 'Luden + Lumbría + Rabadon', runeKey: 'AERY', coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020 },
  ],
  Syndra: [
    { id: 'pro_chovy_syndra', player: 'Chovy', region: 'GEN LCK', category: 'pro', subtitle: 'Primer Golpe · Luden + Lumbría', runeKey: 'FIRST_STRIKE', coreItems: [6655, 4645, 3089, 3135], bootsItem: 3020 },
  ],
  Lux: [
    { id: 'pro_keria_lux', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Luden + Lumbría + Rabadon', runeKey: 'COMET', coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020 },
  ],
  Viktor: [
    { id: 'pro_showmaker_vik', player: 'ShowMaker', region: 'DK LCK', category: 'pro', subtitle: 'Antorcha + Actualizador 2026', runeKey: 'AERY', coreItems: [2503, 2522, 6653, 3089], bootsItem: 3020 },
  ],
  Sylas: [
    { id: 'pro_chovy_sylas', player: 'Chovy', region: 'GEN LCK', category: 'pro', subtitle: 'Conquistador · Zhonya + Lumbría', runeKey: 'CONQUEROR', coreItems: [3157, 4645, 3089, 3137], bootsItem: 3158 },
  ],
  Katarina: [
    { id: 'otp_katevolved', player: 'Katevolved', region: 'NA OTP', category: 'otp', subtitle: 'Sablepistola 2026 + Nashor', runeKey: 'ELECTROCUTE', coreItems: [3146, 3115, 4645, 3157], bootsItem: 3020 },
  ],
  Akali: [
    { id: 'pro_chovy_akali', player: 'Chovy', region: 'GEN LCK', category: 'pro', subtitle: 'Sablepistola 2026 + Lumbría', runeKey: 'ELECTROCUTE', coreItems: [3146, 4645, 3157, 3089], bootsItem: 3020 },
  ],
  Leblanc: [
    { id: 'pro_faker_lb', player: 'Faker', region: 'T1 LCK', category: 'pro', subtitle: 'Luden + Lumbría · All-in Nv 3', runeKey: 'ELECTROCUTE', coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020 },
  ],
  Azir: [
    { id: 'pro_faker_azir', player: 'Faker', region: 'T1 LCK', category: 'pro', subtitle: 'Nashor + Ocaso y Alba + Zhonya', runeKey: 'CONQUEROR', coreItems: [3115, 2510, 3157, 3089], bootsItem: 3020 },
  ],
  Ryze: [
    { id: 'pro_faker_ryze', player: 'Faker', region: 'T1 LCK', category: 'pro', subtitle: 'Vara + Arcángel + Actualizador 2026', runeKey: 'PHASE_RUSH', coreItems: [6657, 3003, 2522, 3089], bootsItem: 3158 },
  ],
  Swain: [
    { id: 'otp_husum', player: 'HusumLOL', region: 'EUW OTP', category: 'otp', subtitle: 'Antorcha + Rylai + Liandry', runeKey: 'CONQUEROR', coreItems: [2503, 3116, 6653, 3157], bootsItem: 3020 },
  ],
  Heimerdinger: [
    { id: 'otp_heisendong', player: 'Heisendong', region: 'NA OTP', category: 'otp', subtitle: 'Antorcha + Liandry + Zhonya', runeKey: 'COMET', coreItems: [2503, 6653, 3157, 3089], bootsItem: 3020 },
  ],
  Hwei: [
    { id: 'pro_nemesis_hwei', player: 'Nemesis', region: 'EUW', category: 'pro', subtitle: 'Antorcha + Liandry + Enfoque', runeKey: 'COMET', coreItems: [2503, 6653, 4628, 3157], bootsItem: 3020 },
  ],
  Veigar: [
    { id: 'otp_veigarv2', player: 'VeigarV2', region: 'EUW OTP', category: 'otp', subtitle: 'Vara de las Edades + Rabadon', runeKey: 'FIRST_STRIKE', coreItems: [6657, 3089, 3157, 3135], bootsItem: 3020 },
  ],
  // === ADC ===
  Jinx: [
    { id: 'pro_guma_jinx', player: 'Gumayusi', region: 'T1 LCK', category: 'pro', subtitle: 'Yun Tal + Runaan + Filo Infinito', runeKey: 'LT', coreItems: [3032, 3085, 3031, 3036], bootsItem: 3006 },
  ],
  Kaisa: [
    { id: 'pro_viper_kaisa', player: 'Viper', region: 'HLE LCK', category: 'pro', subtitle: 'Kraken + Nashor + Rabadon', runeKey: 'LT', coreItems: [6672, 3115, 3089, 3157], bootsItem: 3006 },
  ],
  Caitlyn: [
    { id: 'pro_guma_cait', player: 'Gumayusi', region: 'T1 LCK', category: 'pro', subtitle: 'Yun Tal + Coleccionista + IE', runeKey: 'FIRST_STRIKE', coreItems: [3032, 6676, 3031, 3036], bootsItem: 3006 },
  ],
  Ezreal: [
    { id: 'pro_ruler_ez', player: 'Ruler', region: 'GEN LCK', category: 'pro', subtitle: 'Trinidad + Manamune + Serylda', runeKey: 'CONQUEROR', coreItems: [3078, 3004, 6694, 3026], bootsItem: 3158 },
  ],
  Jhin: [
    { id: 'pro_guma_jhin', player: 'Gumayusi', region: 'T1 LCK', category: 'pro', subtitle: 'Coleccionista + Filo + LDR', runeKey: 'FLEET', coreItems: [6676, 3031, 3036, 3026], bootsItem: 3006 },
  ],
  Lucian: [
    { id: 'pro_ruler_lucian', player: 'Ruler', region: 'GEN LCK', category: 'pro', subtitle: 'PTA · Saqueador + Navori + IE', runeKey: 'PTA', coreItems: [3508, 6675, 3031, 3036], bootsItem: 3158 },
  ],
  Vayne: [
    { id: 'otp_gosu', player: 'Gosu', region: 'NA OTP', category: 'otp', subtitle: 'Rey Arruinado + Guinsoo + Proyectiles', runeKey: 'LT', coreItems: [3153, 3124, 2512, 3091], bootsItem: 3006 },
  ],
  Ashe: [
    { id: 'pro_ruler_ashe', player: 'Ruler', region: 'GEN LCK', category: 'pro', subtitle: 'Kraken + Filo Infinito + LDR', runeKey: 'LT', coreItems: [6672, 3031, 3036, 3026], bootsItem: 3006 },
  ],
  MissFortune: [
    { id: 'pro_viper_mf', player: 'Viper', region: 'HLE LCK', category: 'pro', subtitle: 'Coleccionista + Youmuu + LDR', runeKey: 'FIRST_STRIKE', coreItems: [6676, 3142, 3036, 3031], bootsItem: 3006 },
  ],
  Twitch: [
    { id: 'otp_ratirl', player: 'RatIRL', region: 'EUW OTP', category: 'otp', subtitle: 'Rey Arruinado + Runaan + Proyectiles', runeKey: 'LT', coreItems: [3153, 3085, 2512, 3031], bootsItem: 3006 },
  ],
  Draven: [
    { id: 'pro_hans_draven', player: 'Hans Sama', region: 'LEC', category: 'pro', subtitle: 'Coleccionista + Filo + LDR', runeKey: 'CONQUEROR', coreItems: [6676, 3031, 3036, 3026], bootsItem: 3006 },
  ],
  Aphelios: [
    { id: 'pro_guma_aph', player: 'Gumayusi', region: 'T1 LCK', category: 'pro', subtitle: 'Yun Tal + Filo + LDR · Late', runeKey: 'PTA', coreItems: [3032, 3031, 3036, 3026], bootsItem: 3006 },
  ],
  // === SUPPORT ===
  Thresh: [
    { id: 'pro_keria_thresh', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Solari + Promesa + Zeke', runeKey: 'AFTERSHOCK', coreItems: [3190, 3109, 3050, 3107], bootsItem: 3158 },
  ],
  Nautilus: [
    { id: 'pro_keria_naut', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Solari + Flautas de Bandle 2026', runeKey: 'AFTERSHOCK', coreItems: [3190, 2524, 3109, 3075], bootsItem: 3111 },
  ],
  Leona: [
    { id: 'pro_on_leona', player: 'ON', region: 'BLG LPL', category: 'pro', subtitle: 'Solari + Flautas de Bandle 2026', runeKey: 'AFTERSHOCK', coreItems: [3190, 2524, 3109, 3075], bootsItem: 3111 },
  ],
  Alistar: [
    { id: 'pro_mikyx_ali', player: 'Mikyx', region: 'LEC', category: 'pro', subtitle: 'Solari + Flautas de Bandle · Engage', runeKey: 'AFTERSHOCK', coreItems: [3190, 2524, 3109, 3050], bootsItem: 3009 },
  ],
  Braum: [
    { id: 'pro_keria_braum', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Guardián · Solari + Flautas 2026', runeKey: 'GUARDIAN', coreItems: [3190, 2524, 3109, 3075], bootsItem: 3047 },
  ],
  Blitzcrank: [
    { id: 'pro_keria_blitz', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Solari + Zeke + Coraza', runeKey: 'AFTERSHOCK', coreItems: [3190, 3050, 3109, 3742], bootsItem: 3158 },
  ],
  Pyke: [
    { id: 'otp_davemon', player: 'Davemon', region: 'NA OTP', category: 'otp', subtitle: 'Youmuu + Guja Sombría · Roam', runeKey: 'HAIL_OF_BLADES', coreItems: [3142, 3179, 3026, 3156], bootsItem: 3158 },
  ],
  Lulu: [
    { id: 'pro_keria_lulu', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Piedra Lunar + Incensario + Redención', runeKey: 'AERY', coreItems: [6617, 3504, 3107, 3222], bootsItem: 3158 },
  ],
  Soraka: [
    { id: 'pro_keria_soraka', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Piedra Lunar + Redención + Báculo', runeKey: 'AERY', coreItems: [6617, 3107, 6616, 3222], bootsItem: 3158 },
  ],
  Nami: [
    { id: 'pro_mikyx_nami', player: 'Mikyx', region: 'LEC', category: 'pro', subtitle: 'Ecos de Helia + Piedra Lunar', runeKey: 'AERY', coreItems: [6620, 6617, 6616, 3107], bootsItem: 3158 },
  ],
  Karma: [
    { id: 'pro_keria_karma', player: 'Keria', region: 'T1 LCK', category: 'pro', subtitle: 'Cometa · Piedra Lunar + Báculo', runeKey: 'COMET', coreItems: [6617, 6616, 3504, 3107], bootsItem: 3158 },
  ],
  Bard: [
    { id: 'otp_lathyrus', player: 'Lathyrus', region: 'EUW OTP', category: 'otp', subtitle: 'Solari + Flautas + Coraza · Roam', runeKey: 'FLEET', coreItems: [3190, 2524, 3742, 3107], bootsItem: 3009 },
  ],
};

export interface ResolvedBuildOption {
  id: string;
  label: string;
  category: BuildOptionCategory;
  badge: string;
  subtitle: string;
  proTag?: string;
  region?: string;
  damageType: 'AD' | 'AP' | 'MIXED';
  runePage: RunePagePayload;
  coreItems: number[];
  bootsItem: number;
  starters: number[];
  situational: number[];
  recommendedSpellPair?: [number, number];
  isLiveMatch?: boolean;
  kda?: string;
  win?: boolean;
  enemyName?: string;
  playedAt?: string;
  sourceLabel?: string;
  metaPatch: ChampionMeta;
}

function starterIdsFor(meta: ChampionMeta, role: Role): number[] {
  if (role === 'JUNGLE') return [1101, 2003];
  if (role === 'UTILITY') return [3865, 2003];
  if (meta.archetype === 'tank') return [1054, 2003];
  if (meta.damageType === 'AP') return [1056, 2003];
  return [1055, 2003];
}

function situationalIdsFor(meta: ChampionMeta): number[] {
  return Array.from(
    new Set([meta.armorDefItem, meta.mrDefItem, meta.antiHealItem, meta.penItem].filter((id) => id > 0 && !meta.coreItems.includes(id)))
  ).slice(0, 4);
}

function makeValidatedOption(params: {
  id: string;
  label: string;
  category: BuildOptionCategory;
  badge: string;
  subtitle: string;
  proTag?: string;
  region?: string;
  baseMeta: ChampionMeta;
  role: Role;
  coreItems: number[];
  bootsItem: number;
  damageType?: 'AD' | 'AP' | 'MIXED';
  runePage: RunePagePayload;
  recommendedSpellPair?: [number, number];
  isLiveMatch?: boolean;
  kda?: string;
  win?: boolean;
  enemyName?: string;
  playedAt?: string;
  sourceLabel?: string;
}): ResolvedBuildOption {
  const rawCandidate: ChampionMeta = {
    ...params.baseMeta,
    damageType: params.damageType ?? params.baseMeta.damageType,
    coreItems: [...params.coreItems],
    bootsItem: params.bootsItem,
    defaultRunes: {
      keystoneName: params.runePage.keystoneName,
      secondaryName: params.runePage.secondaryName,
      primaryStyleId: params.runePage.primaryStyleId,
      subStyleId: params.runePage.subStyleId,
      selectedPerkIds: [...params.runePage.selectedPerkIds],
      reason: params.runePage.reason,
    },
  };
  const validated = sanitizeMetaForActivePatch(rawCandidate).meta;
  return {
    id: params.id,
    label: params.label,
    category: params.category,
    badge: params.badge,
    subtitle: params.subtitle,
    proTag: params.proTag,
    region: params.region,
    damageType: validated.damageType,
    runePage: params.runePage,
    coreItems: [...validated.coreItems],
    bootsItem: validated.bootsItem,
    starters: starterIdsFor(validated, params.role),
    situational: situationalIdsFor(validated),
    recommendedSpellPair: params.recommendedSpellPair,
    isLiveMatch: params.isLiveMatch,
    kda: params.kda,
    win: params.win,
    enemyName: params.enemyName,
    playedAt: params.playedAt,
    sourceLabel: params.sourceLabel,
    metaPatch: validated,
  };
}

function buildArchetypeAlternative(meta: ChampionMeta, role: Role): ResolvedBuildOption {
  const isAp = meta.damageType === 'AP';
  if (meta.archetype === 'enchanter') {
    return makeValidatedOption({
      id: 'wr_peel',
      label: 'Peel / Guardián',
      category: 'winrate',
      badge: 'WR+',
      subtitle: 'Escudo reactivo · Solari + Redención',
      baseMeta: meta,
      role,
      coreItems: [3190, 6617, 3107, 3222],
      bootsItem: 3158,
      runePage: { ...VERIFIED_RUNES.GUARDIAN, name: `Prio - ${meta.name} (Peel)` },
    });
  }
  if (meta.archetype === 'engage') {
    return makeValidatedOption({
      id: 'wr_bandle',
      label: 'Flautas / Engage 2026',
      category: 'winrate',
      badge: 'WR+',
      subtitle: 'Solari + Flautas de Bandle + Rapidez',
      baseMeta: meta,
      role,
      coreItems: [3190, 2524, 3109, 3050],
      bootsItem: 3009,
      runePage: { ...VERIFIED_RUNES.AFTERSHOCK, name: `Prio - ${meta.name} (Engage)` },
    });
  }
  if (meta.archetype === 'tank') {
    return makeValidatedOption({
      id: 'wr_scaling_tank',
      label: 'Escalado / Corazón',
      category: 'winrate',
      badge: 'WR+',
      subtitle: 'Vida máxima + Desesperación Eterna',
      baseMeta: meta,
      role,
      coreItems: [3084, 2502, 3075, 6665],
      bootsItem: 3009,
      runePage: { ...VERIFIED_RUNES.GRASP, name: `Prio - ${meta.name} (Escalado)` },
    });
  }
  if (meta.archetype === 'marksman') {
    const usesOnhit = meta.coreItems.includes(3124) || meta.coreItems.includes(3153);
    return makeValidatedOption({
      id: usesOnhit ? 'wr_crit' : 'wr_onhit',
      label: usesOnhit ? 'Crítico / Burst' : 'On-Hit / DPS',
      category: 'winrate',
      badge: 'WR+',
      subtitle: usesOnhit ? 'Yun Tal + Filo Infinito + LDR' : 'Rey Arruinado + Guinsoo + Proyectiles',
      baseMeta: meta,
      role,
      coreItems: usesOnhit ? [3032, 3031, 3036, 3026] : [3153, 3124, 2512, 3091],
      bootsItem: 3006,
      runePage: {
        ...(usesOnhit ? VERIFIED_RUNES.PTA : VERIFIED_RUNES.LT),
        name: `Prio - ${meta.name} (${usesOnhit ? 'Crítico' : 'On-Hit'})`,
      },
    });
  }
  if (meta.archetype === 'assassin') {
    return makeValidatedOption({
      id: isAp ? 'wr_gunblade' : 'wr_bruiser',
      label: isAp ? 'Sablepistola 2026' : 'Conquistador / Duelo',
      category: 'winrate',
      badge: 'WR+',
      subtitle: isAp ? 'Sablepistola + Lumbría + Zhonya' : 'Eclipse + Cuchilla + Serylda',
      baseMeta: meta,
      role,
      coreItems: isAp ? [3146, 4645, 3157, 3089] : [6692, 3071, 6694, 3026],
      bootsItem: isAp ? 3020 : 3158,
      runePage: {
        ...(isAp ? VERIFIED_RUNES.ELECTROCUTE : VERIFIED_RUNES.CONQUEROR),
        name: `Prio - ${meta.name} (Alternativa)`,
      },
    });
  }
  if (meta.archetype === 'bruiser') {
    return makeValidatedOption({
      id: isAp ? 'wr_ap_burst' : 'wr_bruiser_side',
      label: isAp ? 'Ocaso y Alba 2026' : 'Split-Push / Duelo',
      category: 'winrate',
      badge: 'WR+',
      subtitle: isAp ? 'Nashor + Ocaso y Alba + Liandry' : 'Trinidad + Shojin + Sterak',
      baseMeta: meta,
      role,
      coreItems: isAp ? [3115, 2510, 6653, 3157] : [3078, 3161, 3053, 6333],
      bootsItem: 3047,
      runePage: {
        ...(isAp ? VERIFIED_RUNES.CONQUEROR : VERIFIED_RUNES.PTA),
        name: `Prio - ${meta.name} (Duelo)`,
      },
    });
  }
  // Mage default alternative
  return makeValidatedOption({
    id: 'wr_actualizer',
    label: 'Escalado / Actualizador',
    category: 'winrate',
    badge: 'WR+',
    subtitle: 'Antorcha + Actualizador 2026 + Liandry',
    baseMeta: meta,
    role,
    coreItems: [2503, 2522, 6653, 3089],
    bootsItem: 3020,
    runePage: { ...VERIFIED_RUNES.FIRST_STRIKE, name: `Prio - ${meta.name} (Escalado)` },
  });
}

function buildGenericProPair(meta: ChampionMeta, role: Role): SignatureProBuild[] {
  const isAp = meta.damageType === 'AP';
  if (meta.archetype === 'enchanter') {
    return [
      { id: 'pro_kr_enchanter', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Piedra Lunar + Redención · Tempo', runeKey: 'AERY', coreItems: [6617, 3107, 6616, 3222], bootsItem: 3158 },
      { id: 'otp_soloq_enchanter', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Ecos de Helia + Incensario · Agresivo', runeKey: 'COMET', coreItems: [6620, 3504, 6617, 3107], bootsItem: 3158 },
    ];
  }
  if (meta.archetype === 'engage') {
    return [
      { id: 'pro_kr_engage', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Solari + Flautas de Bandle 2026', runeKey: 'AFTERSHOCK', coreItems: [3190, 2524, 3109, 3075], bootsItem: 3009 },
      { id: 'otp_soloq_engage', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Guardián · Solari + Promesa', runeKey: 'GUARDIAN', coreItems: [3190, 3109, 3050, 3107], bootsItem: 3111 },
    ];
  }
  if (meta.archetype === 'tank') {
    return [
      { id: 'pro_kr_tank', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Égida + Cota + Rukerno · Teamfight', runeKey: 'GRASP', coreItems: [3068, 3075, 2504, 6665], bootsItem: 3047 },
      { id: 'otp_soloq_tank', player: 'OTP Solo Q', region: 'NA', category: 'otp', subtitle: 'Corazón de Acero + Desesperación', runeKey: 'GRASP', coreItems: [3084, 2502, 3075, 6665], bootsItem: 3009 },
    ];
  }
  if (meta.archetype === 'marksman') {
    return [
      { id: 'pro_kr_adc', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Yun Tal + Filo Infinito + LDR', runeKey: 'PTA', coreItems: [3032, 3031, 3036, 3026], bootsItem: 3006 },
      { id: 'otp_soloq_adc', player: 'OTP Solo Q', region: 'KR', category: 'otp', subtitle: 'Kraken + Proyectiles 2026', runeKey: 'LT', coreItems: [6672, 2512, 3031, 3036], bootsItem: 3006 },
    ];
  }
  if (meta.archetype === 'assassin') {
    return isAp
      ? [
          { id: 'pro_kr_ap_ass', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Sablepistola 2026 + Lumbría', runeKey: 'ELECTROCUTE', coreItems: [3146, 4645, 3157, 3089], bootsItem: 3020 },
          { id: 'otp_soloq_ap_ass', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Cosecha + Liche + Rabadon', runeKey: 'DARK_HARVEST', coreItems: [3100, 4645, 3157, 3089], bootsItem: 3020 },
        ]
      : [
          { id: 'pro_kr_ad_ass', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Youmuu + Arrogancia + Serylda', runeKey: 'ELECTROCUTE', coreItems: [3142, 6697, 6694, 3814], bootsItem: 3158 },
          { id: 'otp_soloq_ad_ass', player: 'OTP Solo Q', region: 'KR', category: 'otp', subtitle: 'Conquistador · Eclipse + Cuchilla', runeKey: 'CONQUEROR', coreItems: [6692, 3071, 6694, 3026], bootsItem: 3158 },
        ];
  }
  if (meta.archetype === 'bruiser') {
    return isAp
      ? [
          { id: 'pro_kr_ap_br', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Liandry + Creagrietas + Zhonya', runeKey: 'CONQUEROR', coreItems: [6653, 4633, 3157, 3116], bootsItem: 3047 },
          { id: 'otp_soloq_ap_br', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Nashor + Ocaso y Alba 2026', runeKey: 'PTA', coreItems: [3115, 2510, 4633, 3089], bootsItem: 3009 },
        ]
      : [
          { id: 'pro_kr_ad_br', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Cielo Desgarrado + Cuchilla + Sterak', runeKey: 'CONQUEROR', coreItems: [6610, 3071, 3053, 6333], bootsItem: 3047 },
          { id: 'otp_soloq_ad_br', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Eclipse + Shojin + Danza', runeKey: 'PTA', coreItems: [6692, 3161, 3053, 6333], bootsItem: 3047 },
        ];
  }
  // Mage
  return [
    { id: 'pro_kr_mage', player: 'KR Challenger', region: 'LCK', category: 'pro', subtitle: 'Luden + Lumbría + Rabadon', runeKey: 'AERY', coreItems: [6655, 4645, 3089, 3157], bootsItem: 3020 },
    { id: 'otp_soloq_mage', player: 'OTP Solo Q', region: 'EUW', category: 'otp', subtitle: 'Antorcha + Liandry + Zhonya', runeKey: 'COMET', coreItems: [2503, 6653, 3157, 3089], bootsItem: 3020 },
  ];
}

export function buildChampionBuildCatalog(params: {
  rawMeta: ChampionMeta;
  activeMeta: ChampionMeta;
  role: Role;
  enemyMeta?: ChampionMeta | null;
  riotLivePages?: RunePagePayload[];
  patch?: string;
}): ResolvedBuildOption[] {
  const { rawMeta, activeMeta, role, enemyMeta, riotLivePages, patch } = params;
  const out: ResolvedBuildOption[] = [];
  const seenIds = new Set<string>();

  const pushUnique = (opt: ResolvedBuildOption) => {
    if (seenIds.has(opt.id)) return;
    seenIds.add(opt.id);
    out.push(opt);
  };

  // 1. Variantes curadas del campeón (si tiene) o su build principal Meta
  if (rawMeta.variants && rawMeta.variants.length > 0) {
    rawMeta.variants.forEach((v, idx) => {
      pushUnique(
        makeValidatedOption({
          id: v.id,
          label: v.label,
          category: idx === 0 ? 'meta' : 'winrate',
          badge: idx === 0 ? 'META' : 'WR+',
          subtitle: v.playstyle || `${v.runes.keystoneName}`,
          baseMeta: {
            ...rawMeta,
            antiHealItem: v.antiHealItem,
            antiHealComponent: v.antiHealComponent,
            armorDefItem: v.armorDefItem,
            armorDefComponent: v.armorDefComponent,
            mrDefItem: v.mrDefItem,
            mrDefComponent: v.mrDefComponent,
            penItem: v.penItem,
            firstComponent: v.firstComponent,
          },
          role,
          coreItems: v.coreItems,
          bootsItem: v.bootsItem,
          damageType: v.damageType,
          runePage: { ...v.runes, name: `Prio - ${rawMeta.name} (${v.label})` },
        })
      );
    });
  } else {
    pushUnique(
      makeValidatedOption({
        id: 'meta_default',
        label: 'Meta Principal',
        category: 'meta',
        badge: 'META',
        subtitle: `${activeMeta.defaultRunes.keystoneName} · Parche ${patch || '16.24.1'}`,
        baseMeta: activeMeta,
        role,
        coreItems: activeMeta.coreItems,
        bootsItem: activeMeta.bootsItem,
        damageType: activeMeta.damageType,
        runePage: { ...activeMeta.defaultRunes, name: `Prio - ${rawMeta.name}` },
      })
    );
    pushUnique(buildArchetypeAlternative(activeMeta, role));
  }

  // 2. Build adaptada contra el rival de línea detectado
  if (enemyMeta) {
    const enemyTags = enemyMeta.tags || [];
    const bootsVsEnemy = enemyTags.includes('heavyCC')
      ? 3111
      : enemyMeta.damageType === 'AD' && activeMeta.archetype !== 'marksman' && activeMeta.archetype !== 'enchanter'
        ? 3047
        : enemyMeta.damageType === 'AP' && activeMeta.archetype !== 'enchanter'
          ? 3111
          : activeMeta.bootsItem;
    const pivotItem = enemyTags.includes('heavyHeal')
      ? activeMeta.antiHealItem
      : enemyMeta.damageType === 'AP'
        ? activeMeta.mrDefItem
        : activeMeta.armorDefItem;
    const matchupCore = [
      activeMeta.coreItems[0],
      activeMeta.coreItems[1],
      pivotItem > 0 ? pivotItem : activeMeta.coreItems[2],
      activeMeta.coreItems[3] || activeMeta.coreItems[2],
    ].filter((id, i, arr) => id > 0 && arr.indexOf(id) === i);
    while (matchupCore.length < 4 && activeMeta.coreItems.length >= matchupCore.length + 1) {
      matchupCore.push(activeMeta.coreItems[matchupCore.length]);
    }

    const matchupRunes = {
      ...activeMeta.defaultRunes,
      selectedPerkIds: [...activeMeta.defaultRunes.selectedPerkIds],
      name: `Prio - ${rawMeta.name} vs ${enemyMeta.name}`,
      reason: `Adaptada contra ${enemyMeta.name}: respuesta temprana y aguante óptimo.`,
    };
    if (enemyTags.includes('heavyCC') && matchupRunes.selectedPerkIds.length >= 9) {
      matchupRunes.selectedPerkIds[8] = 5013;
    }

    pushUnique(
      makeValidatedOption({
        id: 'matchup_counter',
        label: `vs ${enemyMeta.name}`,
        category: 'matchup',
        badge: 'VS',
        subtitle: enemyTags.includes('heavyHeal')
          ? 'Cortacuras temprano + línea segura'
          : enemyMeta.damageType === 'AP'
            ? 'Resistencia mágica + Tenacidad'
            : 'Armadura temprana + aguante',
        baseMeta: activeMeta,
        role,
        coreItems: matchupCore,
        bootsItem: bootsVsEnemy,
        damageType: activeMeta.damageType,
        runePage: matchupRunes,
      })
    );
  }

  // 3a. Partidas REALES recientes de Riot Match-V5 / Cloud Feed (prioridad máxima)
  const liveMatches = getLiveProBuildsForChampion(rawMeta.id, role);
  for (const lm of liveMatches) {
    pushUnique(
      makeValidatedOption({
        id: lm.id,
        label: lm.player,
        category: 'pro',
        badge: 'EN VIVO',
        subtitle: `${lm.win ? 'V' : 'D'} ${lm.kda}${lm.enemyChampion ? ` vs ${lm.enemyChampion}` : ''}`,
        proTag: `${lm.player} · ${lm.region}`,
        region: lm.region,
        baseMeta: activeMeta,
        role: lm.role,
        coreItems: lm.coreItems,
        bootsItem: lm.bootsItem,
        runePage: lm.runePage,
        recommendedSpellPair: lm.spellPair,
        isLiveMatch: true,
        kda: lm.kda,
        win: lm.win,
        enemyName: lm.enemyChampion ?? undefined,
        playedAt: lm.playedAt,
        sourceLabel: lm.source,
      })
    );
  }

  // 3b. Builds Pro & OTP 100% DESBLOQUEADAS para los 173 campeones
  const proEntries = SIGNATURE_PRO_BUILDS[rawMeta.id] || buildGenericProPair(activeMeta, role);
  for (const pro of proEntries) {
    const runeDef = VERIFIED_RUNES[pro.runeKey];
    pushUnique(
      makeValidatedOption({
        id: pro.id,
        label: pro.player,
        category: pro.category,
        badge: pro.category === 'otp' ? 'OTP' : 'PRO',
        subtitle: pro.subtitle,
        proTag: `${pro.player} · ${pro.region}`,
        region: pro.region,
        baseMeta: activeMeta,
        role,
        coreItems: pro.coreItems,
        bootsItem: pro.bootsItem,
        damageType: pro.damageType ?? activeMeta.damageType,
        runePage: {
          ...runeDef,
          name: `Prio - ${rawMeta.name} (${pro.player})`,
          reason: `Referencia ${pro.category === 'otp' ? 'OTP' : 'Pro'} (${pro.player} · ${pro.region}) · Parche ${patch || '16.24.1'}.`,
        },
        recommendedSpellPair: pro.spellPair,
      })
    );
  }

  // Garantizar al menos 3 builds Pro/OTP para CADA UNO de los 173 campeones
  const currentProCount = out.filter((o) => o.category === 'pro' || o.category === 'otp').length;
  if (currentProCount < 3) {
    const extras = [
      ...buildGenericProPair(activeMeta, role),
      {
        id: 'pro_lec_extra',
        player: 'LEC / LPL Pro',
        region: 'EUW/CN',
        category: 'pro' as const,
        subtitle: `Adaptación competitiva · Parche ${patch || '16.24.1'}`,
        runeKey: (activeMeta.damageType === 'AP' ? 'AERY' : activeMeta.archetype === 'tank' ? 'GRASP' : 'CONQUEROR') as VerifiedRuneKey,
        coreItems: activeMeta.coreItems,
        bootsItem: activeMeta.bootsItem,
      },
    ];
    for (const extra of extras) {
      if (out.filter((o) => o.category === 'pro' || o.category === 'otp').length >= 3) break;
      const runeDef = VERIFIED_RUNES[extra.runeKey];
      pushUnique(
        makeValidatedOption({
          id: `${extra.id}_alt`,
          label: extra.player,
          category: extra.category,
          badge: extra.category === 'otp' ? 'OTP' : 'PRO',
          subtitle: extra.subtitle,
          proTag: `${extra.player} · ${extra.region}`,
          region: extra.region,
          baseMeta: activeMeta,
          role,
          coreItems: extra.coreItems,
          bootsItem: extra.bootsItem,
          damageType: activeMeta.damageType,
          runePage: {
            ...runeDef,
            name: `Prio - ${rawMeta.name} (${extra.player})`,
            reason: `Referencia ${extra.category === 'otp' ? 'OTP' : 'Pro'} (${extra.player} · ${extra.region}) · Parche ${patch || '16.24.1'}.`,
          },
        })
      );
    }
  }

  // 4. Página oficial de Riot en vivo (si LCU está abierto)
  const livePage = riotLivePages?.[0];
  if (livePage && livePage.selectedPerkIds[0] !== out[0]?.runePage.selectedPerkIds[0]) {
    pushUnique(
      makeValidatedOption({
        id: 'riot_live',
        label: `Riot En Vivo`,
        category: 'riot_live',
        badge: 'RIOT LIVE',
        subtitle: `Recomendación oficial del cliente (${patch || '16.24.1'})`,
        baseMeta: activeMeta,
        role,
        coreItems: activeMeta.coreItems,
        bootsItem: activeMeta.bootsItem,
        damageType: activeMeta.damageType,
        runePage: livePage,
      })
    );
  }

  return out;
}

function toPreviewItem(id: number): DraftBuildPreviewItem {
  const info = getItemById(id);
  return {
    itemId: id,
    name: info.name,
    iconUrl: getItemIconUrl(id),
  };
}

export function serializeBuildOption(opt: ResolvedBuildOption): DraftBuildOption {
  return {
    id: opt.id,
    label: opt.label,
    category: opt.category,
    badge: opt.badge,
    subtitle: opt.subtitle,
    proTag: opt.proTag,
    region: opt.region,
    damageType: opt.damageType,
    runePage: opt.runePage,
    coreItems: opt.coreItems.map(toPreviewItem),
    bootsItem: opt.bootsItem ? toPreviewItem(opt.bootsItem) : null,
    starters: opt.starters.map(toPreviewItem),
    situational: opt.situational.map(toPreviewItem),
    recommendedSpellPair: opt.recommendedSpellPair,
    isLiveMatch: opt.isLiveMatch,
    kda: opt.kda,
    win: opt.win,
    enemyName: opt.enemyName,
    playedAt: opt.playedAt,
    sourceLabel: opt.sourceLabel,
  };
}

export function findBuildOptionInCatalog(
  catalog: ResolvedBuildOption[],
  selectedId?: string | null
): ResolvedBuildOption | null {
  if (!selectedId) return null;
  return catalog.find((o) => o.id === selectedId) ?? null;
}

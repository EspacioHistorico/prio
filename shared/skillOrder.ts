export type SkillKey = 'Q' | 'W' | 'E';
export type SkillLevelKey = 'Q' | 'W' | 'E' | 'R';

export interface SkillOrderPlan {
  maxOrder: [SkillKey, SkillKey, SkillKey];
  levels: SkillLevelKey[]; // 18 entradas (nivel 1..18)
}

function norm(name: string): string {
  return (name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

const CURATED_MAX_ORDERS: Record<string, [SkillKey, SkillKey, SkillKey]> = {
  // Top
  kled: ['Q', 'W', 'E'],
  tryndamere: ['Q', 'E', 'W'],
  malphite: ['Q', 'E', 'W'],
  teemo: ['E', 'Q', 'W'],
  singed: ['Q', 'E', 'W'],
  heimerdinger: ['Q', 'W', 'E'],
  darius: ['Q', 'E', 'W'],
  garen: ['E', 'Q', 'W'],
  aatrox: ['Q', 'E', 'W'],
  mordekaiser: ['Q', 'E', 'W'],
  sett: ['Q', 'W', 'E'],
  jax: ['W', 'Q', 'E'],
  shen: ['Q', 'E', 'W'],
  poppy: ['Q', 'E', 'W'],
  ornn: ['Q', 'W', 'E'],
  sion: ['Q', 'W', 'E'],
  illaoi: ['E', 'Q', 'W'],
  nasus: ['Q', 'W', 'E'],
  renekton: ['Q', 'E', 'W'],
  fiora: ['Q', 'E', 'W'],
  camille: ['Q', 'E', 'W'],
  irelia: ['Q', 'E', 'W'],
  kayle: ['E', 'Q', 'W'],
  gangplank: ['Q', 'E', 'W'],
  yorick: ['Q', 'E', 'W'],
  volibear: ['W', 'Q', 'E'],
  tahmkench: ['Q', 'W', 'E'],
  // Jungle
  amumu: ['E', 'Q', 'W'],
  leesin: ['Q', 'W', 'E'],
  viego: ['Q', 'W', 'E'],
  kayn: ['Q', 'W', 'E'],
  warwick: ['Q', 'W', 'E'],
  nocturne: ['Q', 'E', 'W'],
  rammus: ['Q', 'E', 'W'],
  shaco: ['E', 'W', 'Q'],
  trundle: ['Q', 'W', 'E'],
  gragas: ['Q', 'E', 'W'],
  ekko: ['Q', 'E', 'W'],
  zac: ['E', 'W', 'Q'],
  sejuani: ['W', 'Q', 'E'],
  // Mid
  ahri: ['Q', 'W', 'E'],
  lux: ['E', 'Q', 'W'],
  syndra: ['Q', 'E', 'W'],
  orianna: ['Q', 'W', 'E'],
  viktor: ['E', 'Q', 'W'],
  yasuo: ['Q', 'E', 'W'],
  yone: ['Q', 'E', 'W'],
  zed: ['Q', 'E', 'W'],
  katarina: ['Q', 'E', 'W'],
  galio: ['Q', 'W', 'E'],
  vex: ['Q', 'W', 'E'],
  lissandra: ['Q', 'W', 'E'],
  annie: ['Q', 'W', 'E'],
  fizz: ['E', 'W', 'Q'],
  sylas: ['W', 'Q', 'E'],
  swain: ['Q', 'E', 'W'],
  // ADC
  jinx: ['Q', 'W', 'E'],
  kaisa: ['Q', 'E', 'W'],
  caitlyn: ['Q', 'W', 'E'],
  jhin: ['Q', 'W', 'E'],
  ezreal: ['Q', 'E', 'W'],
  vayne: ['W', 'Q', 'E'],
  draven: ['Q', 'W', 'E'],
  sivir: ['Q', 'W', 'E'],
  // Support
  thresh: ['Q', 'E', 'W'],
  nautilus: ['Q', 'E', 'W'],
  blitzcrank: ['Q', 'E', 'W'],
  leona: ['W', 'E', 'Q'],
  morgana: ['W', 'Q', 'E'],
  alistar: ['Q', 'W', 'E'],
  soraka: ['W', 'Q', 'E'],
  pyke: ['Q', 'E', 'W'],
  lulu: ['E', 'W', 'Q'],
};

function buildStandard18Levels(order: [SkillKey, SkillKey, SkillKey]): SkillLevelKey[] {
  const [first, second, third] = order;
  return [
    first,  // 1
    second, // 2
    third,  // 3
    first,  // 4
    first,  // 5
    'R',    // 6
    first,  // 7
    second, // 8
    first,  // 9 (first maxed: 5)
    second, // 10
    'R',    // 11
    second, // 12
    second, // 13 (second maxed: 5)
    third,  // 14
    third,  // 15
    'R',    // 16
    third,  // 17
    third,  // 18 (third maxed: 5)
  ];
}

export function getSkillOrderPlan(championNameOrKey: string): SkillOrderPlan {
  const maxOrder = CURATED_MAX_ORDERS[norm(championNameOrKey)] || ['Q', 'E', 'W'];
  return {
    maxOrder,
    levels: buildStandard18Levels(maxOrder),
  };
}

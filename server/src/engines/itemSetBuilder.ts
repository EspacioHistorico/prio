import crypto from 'node:crypto';
import type { Role } from '../../../shared/types.js';
import { getItemById } from '../ddragon.js';
import { resolveChampion, type ChampionMeta } from './championMeta.js';

export interface LcuItemSetBlockItem {
  id: string;
  count: number;
}

export interface LcuItemSetBlock {
  type: string;
  hideIfSummonerSpell: string;
  showIfSummonerSpell: string;
  items: LcuItemSetBlockItem[];
}

export interface LcuItemSet {
  uid: string;
  title: string;
  type: 'custom';
  mode: 'any';
  map: 'any';
  startedFrom: 'blank';
  sortrank: number;
  associatedChampions: number[];
  associatedMaps: number[];
  preferredItemSlots: number[];
  blocks: LcuItemSetBlock[];
  [extraKey: string]: unknown;
}

export interface LcuItemSetsPayload {
  accountId: number | string;
  timestamp: number;
  itemSets: Record<string, unknown>[];
  [extraKey: string]: unknown;
}

function isPurchasableOnMap11(itemId: number): boolean {
  if (!itemId || itemId <= 0) return false;
  const info = getItemById(itemId);
  if (info.cost <= 0) return false;
  if (info.purchasable === false) return false;
  if (info.map11 === false) return false;
  return true;
}

function makeBlockItems(entries: { id: number; count?: number }[]): LcuItemSetBlockItem[] {
  const seen = new Set<number>();
  const out: LcuItemSetBlockItem[] = [];
  for (const e of entries) {
    if (!e.id || seen.has(e.id)) continue;
    if (!isPurchasableOnMap11(e.id)) continue;
    seen.add(e.id);
    out.push({ id: String(e.id), count: e.count ?? 1 });
  }
  return out;
}

function makeBlock(title: string, entries: { id: number; count?: number }[]): LcuItemSetBlock | null {
  const items = makeBlockItems(entries);
  if (items.length === 0) return null;
  return {
    type: title,
    hideIfSummonerSpell: '',
    showIfSummonerSpell: '',
    items,
  };
}

function starterEntriesFor(meta: ChampionMeta, role: Role): { id: number; count?: number }[] {
  if (role === 'JUNGLE') {
    return [{ id: 1101 }, { id: 1102 }, { id: 1103 }, { id: 2003, count: 1 }];
  }
  if (role === 'UTILITY') {
    return [{ id: 3865 }, { id: 2003, count: 2 }];
  }
  if (meta.archetype === 'tank') {
    return [{ id: 1054 }, { id: 2003, count: 1 }];
  }
  if (meta.damageType === 'AP') {
    return [{ id: 1056 }, { id: 2003, count: 2 }];
  }
  return [{ id: 1055 }, { id: 2003, count: 1 }];
}

function firstBackEntriesFor(meta: ChampionMeta): { id: number; count?: number }[] {
  const firstCore = meta.coreItems[0];
  const coreFrom = getItemById(firstCore).from ?? [];
  const entries: { id: number; count?: number }[] = [
    { id: meta.firstComponent },
    ...coreFrom.map((id) => ({ id })),
    { id: 1001 },
  ];
  return entries;
}

function buildEnemyLabel(
  enemies: ChampionMeta[],
  confirmedEnemyLaner: string | null
): string {
  if (confirmedEnemyLaner) return `vs ${confirmedEnemyLaner}`;
  const adCount = enemies.filter((e) => e.damageType === 'AD').length;
  const apCount = enemies.filter((e) => e.damageType === 'AP').length;
  if (adCount >= 3 && adCount > apCount) return 'vs AD';
  if (apCount >= 3 && apCount > adCount) return 'vs AP';
  return 'vs mixto';
}

export function buildPrioItemSet(params: {
  uid: string;
  playerMeta: ChampionMeta;
  role: Role;
  enemies: (string | number | null | undefined)[];
  confirmedEnemyLaner: string | null;
}): LcuItemSet {
  const { uid, playerMeta, role, confirmedEnemyLaner } = params;
  const enemyMetas = params.enemies
    .map((ref) => resolveChampion(ref, { warn: false }))
    .filter((m): m is ChampionMeta => m !== null);

  const adCount = enemyMetas.filter((e) => e.damageType === 'AD').length;
  const apCount = enemyMetas.filter((e) => e.damageType === 'AP').length;
  const hasHeavyHeal = enemyMetas.some((e) => e.tags.includes('heavyHeal'));
  const hasTank = enemyMetas.some((e) => e.tags.includes('frontline'));

  const title = `Prio - ${playerMeta.name} ${buildEnemyLabel(enemyMetas, confirmedEnemyLaner)}`;

  const blocks: (LcuItemSetBlock | null)[] = [];

  // 1. Salida
  blocks.push(makeBlock('Salida', starterEntriesFor(playerMeta, role)));
  // 2. Primer back
  blocks.push(makeBlock('Primer back', firstBackEntriesFor(playerMeta)));
  // 3. Tu núcleo
  blocks.push(makeBlock('Tu núcleo', playerMeta.coreItems.map((id) => ({ id }))));
  // 4. Botas: elige según la partida
  blocks.push(
    makeBlock('Botas: elige según la partida', [
      { id: playerMeta.bootsItem },
      { id: 3047 },
      { id: 3111 },
    ])
  );

  // 5–7. Orden dinámico según composición enemiga visible
  const adBlock = makeBlock('Si te castiga su AD', [
    { id: playerMeta.armorDefItem },
    { id: playerMeta.armorDefComponent },
  ]);
  const apBlock = makeBlock('Si te castiga su AP', [
    { id: playerMeta.mrDefItem },
    { id: playerMeta.mrDefComponent },
  ]);
  const healBlock = hasHeavyHeal
    ? makeBlock('Contra curación', [
        { id: playerMeta.antiHealComponent },
        { id: playerMeta.antiHealItem },
      ])
    : null;
  const tankBlock =
    playerMeta.penItem > 0
      ? makeBlock('Contra tanques', [{ id: playerMeta.penItem }])
      : null;

  const situational: { priority: number; block: LcuItemSetBlock | null }[] = [
    { priority: adCount >= apCount ? 3 : 2, block: adBlock },
    { priority: apCount > adCount ? 3 : 2, block: apBlock },
    { priority: hasHeavyHeal ? 4 : 0, block: healBlock },
    { priority: hasTank ? 2.5 : 1, block: tankBlock },
  ];
  situational
    .sort((a, b) => b.priority - a.priority)
    .forEach((s) => blocks.push(s.block));

  // 8. Visión y consumibles
  blocks.push(makeBlock('Visión y consumibles', [{ id: 2055 }, { id: 2003 }]));

  return {
    uid,
    title,
    type: 'custom',
    mode: 'any',
    map: 'any',
    startedFrom: 'blank',
    sortrank: 0,
    associatedChampions: playerMeta.key > 0 ? [playerMeta.key] : [],
    associatedMaps: [11],
    preferredItemSlots: [],
    blocks: blocks.filter((b): b is LcuItemSetBlock => b !== null),
  };
}

export function itemSetContentHash(set: LcuItemSet): string {
  const comparable = {
    title: set.title,
    associatedChampions: set.associatedChampions,
    blocks: set.blocks,
  };
  return crypto.createHash('sha256').update(JSON.stringify(comparable)).digest('hex').slice(0, 16);
}

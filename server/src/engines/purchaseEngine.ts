import type {
  BackOption,
  ConsumedItemRef,
  LiveItem,
  RecommendedBuy,
} from '../../../shared/types.js';
import {
  getItemById,
  getItemIconUrl,
  type DDragonItemInfo,
} from '../ddragon.js';

export type ItemLookup = (id: number) => DDragonItemInfo;

export const MAX_ITEM_SLOTS = 6;
export const MAX_RECIPE_DEPTH = 6;

export const TRINKET_IDS = new Set([3340, 3363, 3364, 3330]);
export const CONSUMABLE_IDS = new Set([2003, 2031, 2055, 2138, 2139, 2140]);
export const STARTER_IDS = new Set([1054, 1055, 1056, 1082, 1083, 1101, 1102, 1103]);
export const COMPLETED_BOOTS_IDS = new Set([
  3006, 3008, 3009, 3010, 3013, 3020, 3047, 3111, 3117, 3158,
  3168, 3170, 3171, 3172, 3173, 3174, 3175, 3176,
]);

export interface PurchaseState {
  gold: number;
  inventory: Map<number, number>;
}

export interface QuoteResult {
  itemId: number;
  fullCost: number;
  credit: number;
  payNow: number;
  consumed: number[];
  inventoryAfter: Map<number, number>;
}

export function isTrinketItem(item: LiveItem): boolean {
  return TRINKET_IDS.has(item.itemId) || item.slot === 6;
}

export function isCompletedItem(item: LiveItem, lookup: ItemLookup = getItemById): boolean {
  if (!item || item.itemId <= 0 || isTrinketItem(item)) return false;
  if (CONSUMABLE_IDS.has(item.itemId) || STARTER_IDS.has(item.itemId)) return false;
  if (COMPLETED_BOOTS_IDS.has(item.itemId)) return true;
  const info = lookup(item.itemId);
  if (info.cost >= 2200) return true;
  if (info.cost >= 1500 && (!info.into || info.into.length === 0)) return true;
  return false;
}

export function isBuildComplete(items: LiveItem[], lookup: ItemLookup = getItemById): boolean {
  const nonTrinket = (items || []).filter((i) => i.itemId > 0 && !isTrinketItem(i));
  return nonTrinket.length >= MAX_ITEM_SLOTS && nonTrinket.every((i) => isCompletedItem(i, lookup));
}

export function buildInventoryMap(items: LiveItem[]): Map<number, number> {
  const inv = new Map<number, number>();
  for (const item of items || []) {
    if (!item || item.itemId <= 0 || isTrinketItem(item)) continue;
    const qty = Math.max(1, item.count ?? 1);
    inv.set(item.itemId, (inv.get(item.itemId) ?? 0) + qty);
  }
  return inv;
}

export function countUsedSlots(
  inventory: Map<number, number>,
  lookup: ItemLookup = getItemById
): number {
  let slots = 0;
  for (const [id, qty] of inventory.entries()) {
    if (qty <= 0) continue;
    const maxStacks = Math.max(1, lookup(id).maxStacks ?? 1);
    slots += Math.ceil(qty / maxStacks);
  }
  return slots;
}

export function ownsCompletedBoots(inventory: Map<number, number>): boolean {
  for (const bootId of COMPLETED_BOOTS_IDS) {
    if ((inventory.get(bootId) ?? 0) > 0) return true;
  }
  return false;
}

export function ownsOrUpgraded(
  targetId: number,
  inventory: Map<number, number>,
  opts?: { lookup?: ItemLookup; maxDepth?: number }
): boolean {
  if (!targetId || targetId <= 0) return false;
  if ((inventory.get(targetId) ?? 0) > 0) return true;

  const lookup = opts?.lookup ?? getItemById;
  const maxDepth = opts?.maxDepth ?? MAX_RECIPE_DEPTH;

  for (const [ownedId, qty] of inventory.entries()) {
    if (!ownedId || ownedId <= 0 || qty <= 0) continue;
    let level = [...(lookup(ownedId).from ?? [])];
    const visited = new Set<number>([ownedId]);
    let depth = 0;
    while (level.length > 0 && depth < maxDepth) {
      const next: number[] = [];
      for (const id of level) {
        if (id === targetId) return true;
        if (visited.has(id)) continue;
        visited.add(id);
        next.push(...(lookup(id).from ?? []));
      }
      level = next;
      depth += 1;
    }
  }
  return false;
}

export function quote(
  targetId: number,
  inventory: Map<number, number>,
  opts?: { lookup?: ItemLookup; discountAvailable?: boolean; maxDepth?: number }
): QuoteResult {
  const lookup = opts?.lookup ?? getItemById;
  const discountAvailable = opts?.discountAvailable ?? true;
  const maxDepth = opts?.maxDepth ?? MAX_RECIPE_DEPTH;
  const target = lookup(targetId);
  const fullCost = Math.max(0, target.cost ?? 0);

  if (!discountAvailable) {
    return {
      itemId: targetId,
      fullCost,
      credit: 0,
      payNow: fullCost,
      consumed: [],
      inventoryAfter: new Map(inventory),
    };
  }

  const inv = new Map(inventory);
  const consumed: number[] = [];
  let rawCredit = 0;
  let level = [...(target.from ?? [])];
  let depth = 0;

  while (level.length > 0 && depth < maxDepth) {
    const next: number[] = [];
    for (const id of level) {
      if ((inv.get(id) ?? 0) > 0) {
        inv.set(id, inv.get(id)! - 1);
        if (inv.get(id) === 0) inv.delete(id);
        consumed.push(id);
        rawCredit += Math.max(0, lookup(id).cost ?? 0);
      } else {
        const subFrom = lookup(id).from ?? [];
        if (subFrom.length > 0) {
          next.push(...subFrom);
        }
      }
    }
    level = next;
    depth += 1;
  }

  const credit = Math.min(fullCost, Math.max(0, rawCredit));
  const payNow = Math.max(0, fullCost - credit);

  return {
    itemId: targetId,
    fullCost,
    credit,
    payNow,
    consumed,
    inventoryAfter: inv,
  };
}

export function canFitPurchase(
  targetId: number,
  quoteRes: QuoteResult,
  lookup: ItemLookup = getItemById
): boolean {
  const nextInv = new Map(quoteRes.inventoryAfter);
  nextInv.set(targetId, (nextInv.get(targetId) ?? 0) + 1);
  return countUsedSlots(nextInv, lookup) <= MAX_ITEM_SLOTS;
}

function applyPurchaseToState(
  state: PurchaseState,
  targetId: number,
  quoteRes: QuoteResult
): PurchaseState {
  const nextInv = new Map(quoteRes.inventoryAfter);
  nextInv.set(targetId, (nextInv.get(targetId) ?? 0) + 1);
  return {
    gold: Math.max(0, state.gold - quoteRes.payNow),
    inventory: nextInv,
  };
}

function makeRecommendedBuy(
  targetId: number,
  quoteRes: QuoteResult,
  reason: string,
  lookup: ItemLookup,
  iconUrl: (id: number) => string,
  urgent = false
): RecommendedBuy {
  const info = lookup(targetId);
  const consumes: ConsumedItemRef[] = quoteRes.consumed.map((cid) => ({
    itemId: cid,
    name: lookup(cid).name,
    iconUrl: iconUrl(cid),
  }));
  return {
    itemId: targetId,
    name: info.name,
    cost: quoteRes.fullCost,
    payNow: quoteRes.payNow,
    discount: quoteRes.credit,
    consumes,
    reason,
    iconUrl: iconUrl(targetId),
    urgent,
  };
}

function collectMissingComponents(
  targetId: number,
  inventory: Map<number, number>,
  lookup: ItemLookup,
  discountAvailable: boolean,
  maxDepth = MAX_RECIPE_DEPTH
): number[] {
  if (!discountAvailable) return [];
  const inv = new Map(inventory);
  const missing: number[] = [];
  let level = [...(lookup(targetId).from ?? [])];
  let depth = 0;

  while (level.length > 0 && depth < maxDepth) {
    const next: number[] = [];
    for (const id of level) {
      if ((inv.get(id) ?? 0) > 0) {
        inv.set(id, inv.get(id)! - 1);
      } else {
        missing.push(id);
        const sub = lookup(id).from ?? [];
        if (sub.length > 0) next.push(...sub);
      }
    }
    level = next;
    depth += 1;
  }

  return missing;
}

export function planTargetPurchase(
  initialState: PurchaseState,
  targetId: number,
  reason: string,
  opts?: {
    lookup?: ItemLookup;
    discountAvailable?: boolean;
    urgent?: boolean;
    iconUrl?: (id: number) => string;
    componentReason?: (compName: string, targetName: string) => string;
  }
): { buys: RecommendedBuy[]; stateAfter: PurchaseState } {
  const lookup = opts?.lookup ?? getItemById;
  const discountAvailable = opts?.discountAvailable ?? true;
  const iconUrl = opts?.iconUrl ?? getItemIconUrl;
  const buys: RecommendedBuy[] = [];

  let state: PurchaseState = {
    gold: Math.max(0, initialState.gold),
    inventory: new Map(initialState.inventory),
  };

  if (!targetId || targetId <= 0) return { buys, stateAfter: state };
  if (ownsOrUpgraded(targetId, state.inventory, { lookup })) return { buys, stateAfter: state };

  const targetInfo = lookup(targetId);
  if (targetInfo.cost <= 0) return { buys, stateAfter: state };

  const directQuote = quote(targetId, state.inventory, { lookup, discountAvailable });
  if (directQuote.payNow <= state.gold && canFitPurchase(targetId, directQuote, lookup)) {
    buys.push(makeRecommendedBuy(targetId, directQuote, reason, lookup, iconUrl, opts?.urgent));
    state = applyPurchaseToState(state, targetId, directQuote);
    return { buys, stateAfter: state };
  }

  // No alcanza el ítem completo: comprar el componente faltante asequible de mayor valor en orden
  for (let step = 0; step < 6; step++) {
    if (ownsOrUpgraded(targetId, state.inventory, { lookup })) break;

    const retryFull = quote(targetId, state.inventory, { lookup, discountAvailable });
    if (retryFull.payNow <= state.gold && canFitPurchase(targetId, retryFull, lookup)) {
      buys.push(makeRecommendedBuy(targetId, retryFull, reason, lookup, iconUrl, opts?.urgent));
      state = applyPurchaseToState(state, targetId, retryFull);
      break;
    }

    const missing = collectMissingComponents(targetId, state.inventory, lookup, discountAvailable);
    if (missing.length === 0) break;

    const candidates = Array.from(new Set(missing))
      .map((cid) => ({
        id: cid,
        q: quote(cid, state.inventory, { lookup, discountAvailable }),
      }))
      .filter((c) => c.q.fullCost > 0 && c.q.payNow <= state.gold && canFitPurchase(c.id, c.q, lookup))
      .sort((a, b) => b.q.fullCost - a.q.fullCost);

    if (candidates.length === 0) break;

    const best = candidates[0];
    const compName = lookup(best.id).name;
    const compReason = opts?.componentReason
      ? opts.componentReason(compName, targetInfo.name)
      : `Componente para ${targetInfo.name}`;
    buys.push(makeRecommendedBuy(best.id, best.q, compReason, lookup, iconUrl, opts?.urgent));
    state = applyPurchaseToState(state, best.id, best.q);
  }

  return { buys, stateAfter: state };
}

function tryAddControlWard(
  state: PurchaseState,
  reason: string,
  lookup: ItemLookup,
  discountAvailable: boolean,
  iconUrl: (id: number) => string
): { buy: RecommendedBuy | null; stateAfter: PurchaseState } {
  const q = quote(2055, state.inventory, { lookup, discountAvailable });
  if (q.fullCost <= 0 || q.payNow > state.gold || !canFitPurchase(2055, q, lookup)) {
    return { buy: null, stateAfter: state };
  }
  return {
    buy: makeRecommendedBuy(2055, q, reason, lookup, iconUrl, false),
    stateAfter: applyPurchaseToState(state, 2055, q),
  };
}

function finalizeOption(
  id: BackOption['id'],
  label: string,
  buys: RecommendedBuy[],
  initialGold: number
): BackOption | null {
  if (buys.length === 0) return null;
  const totalSpend = buys.reduce((sum, b) => sum + b.payNow, 0);
  return {
    id,
    label,
    buys,
    totalSpend,
    remainingGold: Math.max(0, initialGold - totalSpend),
  };
}

export interface BuildBackOptionsParams {
  currentGold: number;
  inventory: Map<number, number>;
  nextSpikeId: number | null;
  nextSpikeReason?: string;
  bootsId: number;
  responseTargets: { itemId: number; reason: string; urgent?: boolean }[];
  discountAvailable: boolean;
  lookup?: ItemLookup;
  iconUrl?: (id: number) => string;
}

export function buildBackOptions(params: BuildBackOptionsParams): BackOption[] {
  const lookup = params.lookup ?? getItemById;
  const iconUrl = params.iconUrl ?? getItemIconUrl;
  const initialState: PurchaseState = {
    gold: Math.max(0, params.currentGold),
    inventory: new Map(params.inventory),
  };

  const candidates: BackOption[] = [];

  // Opción 1: Avanzar tu build (spike)
  if (params.nextSpikeId) {
    const spikePlan = planTargetPurchase(
      initialState,
      params.nextSpikeId,
      params.nextSpikeReason || 'Siguiente ítem clave de tu ruta',
      { lookup, discountAvailable: params.discountAvailable, iconUrl }
    );
    const buys = [...spikePlan.buys];
    let state = spikePlan.stateAfter;
    const ward = tryAddControlWard(
      state,
      'Control de visión para tu próximo objetivo',
      lookup,
      params.discountAvailable,
      iconUrl
    );
    if (ward.buy) {
      buys.push(ward.buy);
      state = ward.stateAfter;
    }
    const opt = finalizeOption('spike', 'Avanzar tu build', buys, initialState.gold);
    if (opt) candidates.push(opt);
  }

  // Opción 2: Respuesta situacional (defensa / cortacuras / penetración)
  if (params.responseTargets.length > 0) {
    const buys: RecommendedBuy[] = [];
    let state: PurchaseState = {
      gold: initialState.gold,
      inventory: new Map(initialState.inventory),
    };
    for (const target of params.responseTargets) {
      if (ownsOrUpgraded(target.itemId, state.inventory, { lookup })) continue;
      const plan = planTargetPurchase(state, target.itemId, target.reason, {
        lookup,
        discountAvailable: params.discountAvailable,
        urgent: target.urgent,
        iconUrl,
      });
      if (plan.buys.length > 0) {
        buys.push(...plan.buys);
        state = plan.stateAfter;
      }
    }
    const ward = tryAddControlWard(
      state,
      'Control de visión para evitar emboscadas',
      lookup,
      params.discountAvailable,
      iconUrl
    );
    if (ward.buy) buys.push(ward.buy);
    const opt = finalizeOption('respuesta', 'Respuesta situacional', buys, initialState.gold);
    if (opt) candidates.push(opt);
  }

  // Opción 3: Flexible (botas y visión + componente restante)
  {
    const buys: RecommendedBuy[] = [];
    let state: PurchaseState = {
      gold: initialState.gold,
      inventory: new Map(initialState.inventory),
    };

    if (!ownsCompletedBoots(state.inventory) && params.bootsId > 0) {
      const bootsPlan = planTargetPurchase(
        state,
        params.bootsId,
        'Movilidad para rotar y esquivar habilidades',
        { lookup, discountAvailable: params.discountAvailable, iconUrl }
      );
      buys.push(...bootsPlan.buys);
      state = bootsPlan.stateAfter;
    }

    const ward = tryAddControlWard(
      state,
      'Control de visión para el próximo objetivo',
      lookup,
      params.discountAvailable,
      iconUrl
    );
    if (ward.buy) {
      buys.push(ward.buy);
      state = ward.stateAfter;
    }

    if (params.nextSpikeId && !ownsOrUpgraded(params.nextSpikeId, state.inventory, { lookup })) {
      const extra = planTargetPurchase(
        state,
        params.nextSpikeId,
        'Avanza tu siguiente ítem con el oro restante',
        { lookup, discountAvailable: params.discountAvailable, iconUrl }
      );
      buys.push(...extra.buys);
    }

    const opt = finalizeOption('flexible', 'Botas y visión', buys, initialState.gold);
    if (opt) candidates.push(opt);
  }

  // Eliminar planes duplicados manteniendo el orden y hasta 3 opciones
  const seen = new Set<string>();
  const unique: BackOption[] = [];
  for (const opt of candidates) {
    const sig = opt.buys.map((b) => `${b.itemId}:${b.payNow}`).join('|');
    if (seen.has(sig)) continue;
    seen.add(sig);
    unique.push(opt);
    if (unique.length >= 3) break;
  }

  return unique;
}

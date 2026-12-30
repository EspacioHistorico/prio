import type {
  ActiveMissionProgress,
  AdaptiveBuildAdvice,
  AdaptiveItemSlot,
  ChampionPersonalStats,
  EnemyThreat,
  LiveGameState,
  LiveItem,
  MissionCard,
  RecommendedBuy,
  Role,
} from '../../../shared/types.js';
import {
  getChampionIconUrl,
  getItemById,
  getItemFrom,
  getItemIconUrl,
  ownsOrUpgraded,
} from '../ddragon.js';
import { mapPosition } from '../connectors/lcu.js';
import {
  getChampionMeta,
  inferLiveVariantDamage,
  resolveChampion,
  selectChampionVariant,
} from './championMeta.js';

const HEALING_ITEM_IDS = new Set([3074, 3153, 6673, 6617, 6610, 3065, 3152]);
const ARMOR_ITEM_IDS = new Set([3047, 3068, 3075, 3110, 3157, 3190, 3109, 3742, 6333, 6662, 6665, 2502, 3026, 1031, 3076]);
const MR_ITEM_IDS = new Set([3111, 3065, 4401, 2504, 3102, 3156, 3091, 6664, 6665, 1057, 1033]);
const TRINKET_IDS = new Set([3340, 3363, 3364, 3330]);
const CONSUMABLE_IDS = new Set([2003, 2031, 2055, 2138, 2139, 2140]);
const STARTER_IDS = new Set([1054, 1055, 1056, 1082, 1083, 1101, 1102, 1103]);
const COMPLETED_BOOTS_IDS = new Set([
  3006, 3008, 3009, 3010, 3013, 3020, 3047, 3111, 3117, 3158, 3168, 3170, 3171, 3172, 3173, 3174, 3175, 3176,
]);

function isTrinketItem(item: LiveItem): boolean {
  return TRINKET_IDS.has(item.itemId) || item.slot === 6;
}

function isCompletedItem(item: LiveItem): boolean {
  if (!item || item.itemId <= 0 || isTrinketItem(item)) return false;
  if (CONSUMABLE_IDS.has(item.itemId) || STARTER_IDS.has(item.itemId)) return false;
  if (COMPLETED_BOOTS_IDS.has(item.itemId)) return true;
  const info = getItemById(item.itemId);
  if (info.cost >= 2200) return true;
  if (info.cost >= 1500 && (!info.into || info.into.length === 0)) return true;
  return false;
}

function makeBuy(itemId: number, reason: string, urgent = false): RecommendedBuy {
  const info = getItemById(itemId);
  return {
    itemId,
    name: info.name,
    cost: info.cost,
    reason,
    iconUrl: getItemIconUrl(itemId),
    urgent,
  };
}

export interface AdaptiveBuildOptions {
  variantId?: string;
  playerRole?: Role;
  personalStats?: ChampionPersonalStats[];
}

export function computeAdaptiveBuild(
  live: LiveGameState,
  activeMission: MissionCard | null,
  options?: AdaptiveBuildOptions
): AdaptiveBuildAdvice {
  const rawPlayerMeta =
    resolveChampion(live.activePlayer.championName) ||
    getChampionMeta(live.activePlayer.championName);
  const activeAlly = live.allies.find((a) => a.isActivePlayer);
  const playerRole: Role =
    mapPosition(activeAlly?.position) ??
    options?.playerRole ??
    rawPlayerMeta.roles[0] ??
    'MIDDLE';

  let playerMeta = rawPlayerMeta;
  if (rawPlayerMeta.variants && rawPlayerMeta.variants.length > 0) {
    if (options?.variantId) {
      playerMeta = selectChampionVariant(rawPlayerMeta, playerRole, {
        manualVariantId: options.variantId,
      }).meta;
    } else {
      const inferred = inferLiveVariantDamage(rawPlayerMeta, live.activePlayer.items);
      if (inferred === 'AP' || inferred === 'AD') {
        playerMeta = selectChampionVariant(rawPlayerMeta, playerRole, {
          manualVariantId: inferred.toLowerCase(),
        }).meta;
      } else {
        const roleStat = options?.personalStats?.find(
          (s) => s.championId === rawPlayerMeta.key && s.role === playerRole
        );
        playerMeta = selectChampionVariant(rawPlayerMeta, playerRole, {
          gamesInRole: roleStat?.games,
          magicShare: roleStat?.magicShare,
        }).meta;
      }
    }
  }

  const nonTrinketItems = live.activePlayer.items.filter((i) => i.itemId > 0 && !isTrinketItem(i));
  const ownedNonTrinketIds = new Set(nonTrinketItems.map((i) => i.itemId));
  const hasCompletedBoots = nonTrinketItems.some((i) => COMPLETED_BOOTS_IDS.has(i.itemId));
  const isOwnedPlannedItem = (itemId: number): boolean => {
    if (COMPLETED_BOOTS_IDS.has(itemId) && hasCompletedBoots) return true;
    return ownsOrUpgraded(itemId, ownedNonTrinketIds);
  };
  const buildComplete = nonTrinketItems.length >= 6 && nonTrinketItems.every(isCompletedItem);
  const currentGold = Math.max(0, Math.round(live.activePlayer.currentGold));

  let adWeight = 0;
  let apWeight = 0;
  let trueWeight = 0;
  let healSources = 0;
  let enemyArmorItems = 0;
  let enemyMrItems = 0;

  const enemyThreats: EnemyThreat[] = live.enemies
    .map((e): EnemyThreat | null => {
      const meta = resolveChampion(e.championName);
      if (!meta) return null;
      const effectiveDamage = inferLiveVariantDamage(meta, e.items);
      const kdaNum = e.kills * 1.4 + e.assists * 0.5 - e.deaths * 0.8;
      const itemPower = e.items.filter((i) => (getItemById(i.itemId).cost || i.cost) >= 2200).length;
      const rawScore = 30 + kdaNum * 11 + itemPower * 9 + e.level * 1.5;
      const threatScore = Math.max(10, Math.min(100, Math.round(rawScore)));
      const isFed = e.kills >= 3 && e.kills > e.deaths + 1;

      let threatLevel: EnemyThreat['threatLevel'] = 'BAJA';
      if (threatScore >= 82 || e.kills >= 5) threatLevel = 'EXTREMA';
      else if (threatScore >= 65 || isFed) threatLevel = 'ALTA';
      else if (threatScore >= 45) threatLevel = 'MEDIA';

      // Ponderar daño por amenaza real
      const w = Math.max(1, threatScore / 25);
      if (effectiveDamage === 'AD') adWeight += w;
      else if (effectiveDamage === 'AP') apWeight += w;
      else {
        adWeight += w * 0.5;
        apWeight += w * 0.5;
        trueWeight += w * 0.1;
      }

      const hasHealItem = e.items.some((i) => HEALING_ITEM_IDS.has(i.itemId));
      if (meta.tags.includes('heavyHeal') || hasHealItem) healSources += 1;

      for (const item of e.items) {
        if (ARMOR_ITEM_IDS.has(item.itemId)) enemyArmorItems += 1;
        if (MR_ITEM_IDS.has(item.itemId)) enemyMrItems += 1;
      }

      let reason = `Nv ${e.level} · ${meta.archetype}`;
      if (threatLevel === 'EXTREMA') {
        reason = `Carry enemigo fedeado (${e.kills}/${e.deaths}) · Prioriza respuesta defensiva`;
      } else if (threatLevel === 'ALTA') {
        reason = `Amenaza fuerte (${e.kills}/${e.deaths}) · Daño ${effectiveDamage}`;
      } else if (meta.tags.includes('heavyHeal')) {
        reason = 'Curación alta en peleas largas';
      }

      return {
        championName: meta.name,
        kda: `${e.kills}/${e.deaths}/${e.assists}`,
        level: e.level,
        threatScore,
        threatLevel,
        damageType: effectiveDamage,
        coverage: meta.coverage || 'curated',
        reason,
        keyItems: e.items
          .filter((i) => i.itemId > 0)
          .slice(0, 4)
          .map((i) => ({
            ...i,
            iconUrl: i.iconUrl || getItemIconUrl(i.itemId),
          })),
        iconUrl: e.iconUrl || getChampionIconUrl(meta.id),
      } satisfies EnemyThreat;
    })
    .filter((t): t is EnemyThreat => t !== null);

  enemyThreats.sort((a, b) => b.threatScore - a.threatScore);

  const totalWeight = Math.max(1, adWeight + apWeight);
  const adPct = Math.round((adWeight / totalWeight) * 100);
  const enemyDamageSplit = {
    ad: adPct,
    ap: 100 - adPct,
    trueDmg: 0,
  };

  const topThreat = enemyThreats[0];
  const fedADThreat = enemyThreats.find(
    (t) => t.damageType === 'AD' && (t.threatLevel === 'EXTREMA' || t.threatLevel === 'ALTA')
  );
  const fedAPThreat = enemyThreats.find(
    (t) => t.damageType === 'AP' && (t.threatLevel === 'EXTREMA' || t.threatLevel === 'ALTA')
  );

  const hasAntiHeal =
    ownsOrUpgraded(playerMeta.antiHealItem, ownedNonTrinketIds) ||
    ownsOrUpgraded(playerMeta.antiHealComponent, ownedNonTrinketIds);
  const antiHealNeeded = healSources >= 2 && !hasAntiHeal;
  const antiHealReason = antiHealNeeded
    ? `${healSources} enemigos con curación fuerte. Un componente de 800g corta cientos de HP por pelea.`
    : undefined;

  const isPlayerAP = playerMeta.damageType === 'AP';
  const relevantResCount = isPlayerAP ? enemyMrItems : enemyArmorItems;
  const allowPen = playerMeta.penItem > 0;
  const penetrationNeeded =
    allowPen && relevantResCount >= 3 && !ownsOrUpgraded(playerMeta.penItem, ownedNonTrinketIds);
  const penetrationReason = penetrationNeeded
    ? `El rival acumula ${relevantResCount} ítems de ${isPlayerAP ? 'Resistencia Mágica' : 'Armadura'}. Sube la prioridad de ${getItemById(playerMeta.penItem).name}.`
    : undefined;

  // Orden adaptativo de ítems (hasta 6 slots incluyendo botas)
  const plannedOrder: { itemId: number; reason: string; pivoted?: boolean }[] = [];
  plannedOrder.push({ itemId: playerMeta.coreItems[0], reason: 'Core #1 · Powerspike principal' });
  plannedOrder.push({
    itemId:
      enemyDamageSplit.ad >= 65 && !isPlayerAP
        ? 3047
        : enemyDamageSplit.ap >= 65
          ? 3111
          : playerMeta.bootsItem,
    reason:
      enemyDamageSplit.ap >= 65
        ? 'Botas adaptadas vs alto daño AP'
        : enemyDamageSplit.ad >= 65 && !isPlayerAP
          ? 'Botas adaptadas vs alto daño AD'
          : 'Botas óptimas del campeón',
    pivoted: enemyDamageSplit.ap >= 65 && playerMeta.bootsItem !== 3111,
  });

  if (fedADThreat && fedADThreat.threatLevel === 'EXTREMA') {
    plannedOrder.push({
      itemId: playerMeta.armorDefItem,
      reason: `Pivote vs ${fedADThreat.championName} (${fedADThreat.kda})`,
      pivoted: true,
    });
  } else if (fedAPThreat && fedAPThreat.threatLevel === 'EXTREMA') {
    plannedOrder.push({
      itemId: playerMeta.mrDefItem,
      reason: `Pivote vs ${fedAPThreat.championName} (${fedAPThreat.kda})`,
      pivoted: true,
    });
  }

  if (healSources >= 2) {
    plannedOrder.push({
      itemId: playerMeta.antiHealItem,
      reason: `Cortacuras vs ${healSources} fuentes de curación`,
      pivoted: true,
    });
  }

  if (allowPen && relevantResCount >= 3) {
    plannedOrder.push({
      itemId: playerMeta.penItem,
      reason: `Penetración vs ${relevantResCount} ítems defensivos`,
      pivoted: true,
    });
  }

  for (const cid of playerMeta.coreItems.slice(1)) {
    if (!plannedOrder.some((p) => p.itemId === cid)) {
      plannedOrder.push({ itemId: cid, reason: 'Escalado de daño core' });
    }
  }

  let markedNext = false;
  const adaptiveItemOrder: AdaptiveItemSlot[] = plannedOrder.slice(0, 6).map((p, idx) => {
    const info = getItemById(p.itemId);
    let status: AdaptiveItemSlot['status'] = 'planned';
    if (isOwnedPlannedItem(p.itemId)) {
      status = 'owned';
    } else if (!buildComplete && !markedNext) {
      status = 'next';
      markedNext = true;
    }
    return {
      slot: idx + 1,
      itemId: p.itemId,
      name: info.name,
      cost: info.cost,
      reason: p.reason,
      status,
      pivoted: p.pivoted,
      iconUrl: getItemIconUrl(p.itemId),
    };
  });

  // === CALCULADORA DE PRÓXIMO BACK ===
  const recommendedBuys: RecommendedBuy[] = [];
  let budget = currentGold;
  let usedSlots = Math.min(6, nonTrinketItems.length);
  let urgentPivot: string | undefined;

  const itemConsumesOwned = (itemId: number): boolean => {
    const from = getItemFrom(itemId);
    if (from.length === 0) return false;
    return from.some((compId) => ownedNonTrinketIds.has(compId) || ownsOrUpgraded(compId, ownedNonTrinketIds));
  };

  const canStackOwned = (itemId: number): boolean => {
    if (itemId !== 2055) return false;
    const existing = nonTrinketItems.find((i) => i.itemId === 2055);
    return Boolean(existing && (existing.count ?? 1) < 2);
  };

  const tryBuy = (itemId: number, reason: string, urgent = false): boolean => {
    if (buildComplete) return false;
    if (isOwnedPlannedItem(itemId) || recommendedBuys.some((b) => b.itemId === itemId)) return false;
    const info = getItemById(itemId);
    if (info.cost <= 0 || info.cost > budget) return false;
    const consumes = itemConsumesOwned(itemId);
    const stacks = canStackOwned(itemId);
    if (usedSlots >= 6 && !consumes && !stacks) return false;
    recommendedBuys.push(makeBuy(itemId, reason, urgent));
    budget -= info.cost;
    if (!consumes && !stacks) usedSlots += 1;
    return true;
  };

  const hasArmorDefItem = ownsOrUpgraded(playerMeta.armorDefItem, ownedNonTrinketIds);
  const hasArmorDefComponent =
    ownedNonTrinketIds.has(playerMeta.armorDefComponent) ||
    ownsOrUpgraded(playerMeta.armorDefComponent, ownedNonTrinketIds);
  const hasMrDefItem = ownsOrUpgraded(playerMeta.mrDefItem, ownedNonTrinketIds);
  const hasMrDefComponent =
    ownedNonTrinketIds.has(playerMeta.mrDefComponent) ||
    ownsOrUpgraded(playerMeta.mrDefComponent, ownedNonTrinketIds);

  const nextSpikeSlot = buildComplete
    ? undefined
    : adaptiveItemOrder.find((s) => s.status === 'next') || adaptiveItemOrder[0];

  if (!buildComplete) {
    // Prioridad 1: respuesta urgente a enemigo fedeado EXTREMO
    if (fedADThreat && fedADThreat.threatLevel === 'EXTREMA' && !hasArmorDefItem && !hasArmorDefComponent) {
      urgentPivot = `${fedADThreat.championName} va ${fedADThreat.kda} con daño ${fedADThreat.damageType}: prioriza respuesta de Armadura antes de tu build estándar.`;
      if (!tryBuy(playerMeta.armorDefComponent, `Frena el burst de ${fedADThreat.championName} (${fedADThreat.kda})`, true)) {
        if (!ownedNonTrinketIds.has(1029) && !ownsOrUpgraded(1029, ownedNonTrinketIds)) {
          tryBuy(1029, `Armadura inmediata vs ${fedADThreat.championName}`, true);
        }
      }
    } else if (fedAPThreat && fedAPThreat.threatLevel === 'EXTREMA' && !hasMrDefItem && !hasMrDefComponent) {
      urgentPivot = `${fedAPThreat.championName} va ${fedAPThreat.kda} con daño AP: prioriza Resistencia Mágica ya mismo.`;
      tryBuy(playerMeta.mrDefComponent, `Reduce el daño mágico de ${fedAPThreat.championName}`, true);
    }

    // Prioridad 2: Cortacuras si hay >=2 fuentes y alcanza el oro
    if (antiHealNeeded) {
      tryBuy(
        playerMeta.antiHealComponent,
        `Corta curación de ${healSources} enemigos`,
        true
      );
    }

    // Prioridad 3: completar bota o primer componente ofensivo si queda oro
    if (nextSpikeSlot && budget >= nextSpikeSlot.cost) {
      tryBuy(nextSpikeSlot.itemId, `Completa tu siguiente ítem clave`);
    } else {
      if (
        !ownsOrUpgraded(playerMeta.coreItems[0], ownedNonTrinketIds) &&
        !ownedNonTrinketIds.has(playerMeta.firstComponent)
      ) {
        tryBuy(playerMeta.firstComponent, 'Componente clave para tu powerspike');
      }
      if (isPlayerAP) {
        tryBuy(1052, 'AP eficiente con el oro restante');
      } else {
        tryBuy(1036, 'AD eficiente con el oro restante');
      }
      if (!hasCompletedBoots && !ownsOrUpgraded(1001, ownedNonTrinketIds)) {
        tryBuy(1001, 'Movilidad para rotar y esquivar skillshots');
      }
      tryBuy(2055, 'Control de visión para el próximo objetivo');
    }

    if (recommendedBuys.length === 0) {
      const fallbackCost = 75;
      if (currentGold >= fallbackCost) {
        tryBuy(2055, 'Visión barata para tu línea');
      }
    }
  }

  const totalSpend = buildComplete ? 0 : recommendedBuys.reduce((acc, b) => acc + b.cost, 0);
  const remainingGold = buildComplete ? currentGold : Math.max(0, currentGold - totalSpend);
  const spikeItemName = buildComplete
    ? 'Build completa'
    : nextSpikeSlot?.name || getItemById(playerMeta.coreItems[0]).name;
  const goldNeededForSpike = buildComplete
    ? 0
    : Math.max(0, (nextSpikeSlot?.cost || 2800) - currentGold);

  // Progreso en vivo de la Misión Activa
  let activeMissionProgress: ActiveMissionProgress = {
    title: activeMission?.title || 'Mantén 7.0 CS/min',
    current: live.activePlayer.csPerMin,
    target: activeMission?.target || 7,
    unit: activeMission?.unit || 'CS/min',
    onTrack: live.activePlayer.csPerMin >= (activeMission?.target || 7),
    statusText:
      live.activePlayer.csPerMin >= (activeMission?.target || 7)
        ? 'En ritmo óptimo'
        : `Faltan ${(Math.max(0, (activeMission?.target || 7) - live.activePlayer.csPerMin)).toFixed(1)} CS/min`,
  };

  if (activeMission?.category === 'survival') {
    const isEarlyWindow = typeof activeMission.untilSec === 'number';
    const countedDeaths = isEarlyWindow
      ? (live.activePlayer.deathTimes || []).filter((t) => t < activeMission.untilSec!).length
      : live.activePlayer.deaths;
    const ok = countedDeaths <= activeMission.target;
    activeMissionProgress = {
      title: activeMission.title,
      current: countedDeaths,
      target: activeMission.target,
      unit: activeMission.unit || 'muertes',
      onTrack: ok,
      statusText: ok ? '¡Cumpliendo objetivo!' : 'Juega más seguro en tus próximas peleas',
    };
  }

  if (!urgentPivot && topThreat && topThreat.threatLevel === 'EXTREMA') {
    urgentPivot = `Atención: ${topThreat.championName} (${topThreat.kda}) domina la partida rival.`;
  }

  return {
    nextBack: {
      currentGold,
      recommendedBuys,
      totalSpend,
      remainingGold,
      goldNeededForSpike,
      spikeItemName,
      buildComplete,
      urgentPivot,
    },
    enemyThreats,
    enemyDamageSplit,
    antiHealNeeded,
    antiHealReason,
    penetrationNeeded,
    penetrationReason,
    adaptiveItemOrder,
    activeMissionProgress,
  };
}

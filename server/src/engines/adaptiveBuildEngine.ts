import type {
  ActiveMissionProgress,
  AdaptiveBuildAdvice,
  AdaptiveItemSlot,
  BackOption,
  ChampionPersonalStats,
  EnemyThreat,
  LiveBenchmarks,
  LiveGameState,
  MissionCard,
  Role,
} from '../../../shared/types.js';
import { mapPosition } from '../connectors/lcu.js';
import {
  getChampionIconUrl,
  getItemById,
  getItemIconUrl,
  isDiscountDataAvailable,
} from '../ddragon.js';
import {
  getChampionMeta,
  inferLiveVariantDamage,
  resolveChampion,
  selectChampionVariant,
} from './championMeta.js';
import {
  buildBackOptions,
  buildInventoryMap,
  COMPLETED_BOOTS_IDS,
  isBuildComplete,
  ownsCompletedBoots,
  ownsOrUpgraded,
  quote,
} from './purchaseEngine.js';
import { applyRoleBuildProfile } from './roleBuildAdapter.js';

const HEALING_ITEM_IDS = new Set([3074, 3153, 6673, 6617, 6610, 3065, 3152]);
const ARMOR_ITEM_IDS = new Set([3047, 3068, 3075, 3110, 3157, 3190, 3109, 3742, 6333, 6662, 6665, 2502, 3026, 1031, 3076]);
const MR_ITEM_IDS = new Set([3111, 3065, 4401, 2504, 3102, 3156, 3091, 6664, 6665, 1057, 1033]);

export interface AdaptiveBuildOptions {
  variantId?: string;
  playerRole?: Role;
  personalStats?: ChampionPersonalStats[];
  discountAvailable?: boolean;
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

  // Asegurar que la build base respete el ROL real (ej. Lux Support != Lux Mid)
  if (!options?.variantId) {
    playerMeta = applyRoleBuildProfile(playerMeta, playerRole).meta;
  }

  const discountAvailable = options?.discountAvailable ?? isDiscountDataAvailable();
  const inventory = buildInventoryMap(live.activePlayer.items);
  const hasCompletedBoots = ownsCompletedBoots(inventory);
  const isOwnedPlannedItem = (itemId: number): boolean => {
    if (COMPLETED_BOOTS_IDS.has(itemId) && hasCompletedBoots) return true;
    return ownsOrUpgraded(itemId, inventory);
  };
  const buildComplete = isBuildComplete(live.activePlayer.items);
  const currentGold = Math.max(0, Math.round(live.activePlayer.currentGold));

  let adWeight = 0;
  let apWeight = 0;
  let healSources = 0;
  let enemyArmorItems = 0;
  let enemyMrItems = 0;

  const scoredThreats = live.enemies
    .map((e) => {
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

      const w = Math.max(1, threatScore / 25);
      if (effectiveDamage === 'AD') adWeight += w;
      else if (effectiveDamage === 'AP') apWeight += w;
      else {
        adWeight += w * 0.5;
        apWeight += w * 0.5;
      }

      const hasHealItem = e.items.some((i) => HEALING_ITEM_IDS.has(i.itemId));
      if (meta.tags.includes('heavyHeal') || hasHealItem) healSources += 1;

      for (const item of e.items) {
        if (ARMOR_ITEM_IDS.has(item.itemId)) enemyArmorItems += 1;
        if (MR_ITEM_IDS.has(item.itemId)) enemyMrItems += 1;
      }

      let reason = `Nv ${e.level} · ${meta.archetype}`;
      if (threatLevel === 'EXTREMA') {
        reason = `Carry enemigo fedeado (${e.kills}/${e.deaths}) · Evalúa respuesta defensiva`;
      } else if (threatLevel === 'ALTA') {
        reason = `Amenaza fuerte (${e.kills}/${e.deaths}) · Daño ${effectiveDamage}`;
      } else if (meta.tags.includes('heavyHeal')) {
        reason = 'Curación alta en peleas largas';
      }

      return {
        rawScore,
        kills: e.kills,
        threat: {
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
        } satisfies EnemyThreat,
      };
    })
    .filter((t): t is NonNullable<typeof t> => t !== null);

  scoredThreats.sort(
    (a, b) =>
      b.rawScore - a.rawScore ||
      b.kills - a.kills ||
      b.threat.level - a.threat.level
  );
  const enemyThreats: EnemyThreat[] = scoredThreats.map((s) => s.threat);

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
    ownsOrUpgraded(playerMeta.antiHealItem, inventory) ||
    ownsOrUpgraded(playerMeta.antiHealComponent, inventory);
  const antiHealNeeded = healSources >= 2 && !hasAntiHeal;
  const antiHealReason = antiHealNeeded
    ? `${healSources} enemigos con curación fuerte. Un componente de 800g puede reducir su aguante en peleas largas.`
    : undefined;

  const isPlayerAP = playerMeta.damageType === 'AP';
  const relevantResCount = isPlayerAP ? enemyMrItems : enemyArmorItems;
  const allowPen = playerMeta.penItem > 0;
  const penetrationNeeded =
    allowPen && relevantResCount >= 3 && !ownsOrUpgraded(playerMeta.penItem, inventory);
  const penetrationReason = penetrationNeeded
    ? `${getItemById(playerMeta.penItem).name} es una buena opción si te preocupan sus ${relevantResCount} ítems de ${isPlayerAP ? 'Resistencia Mágica' : 'Armadura'}.`
    : undefined;

  const recommendedBootsId =
    enemyDamageSplit.ad >= 65 && !isPlayerAP
      ? 3047
      : enemyDamageSplit.ap >= 65
        ? 3111
        : playerMeta.bootsItem;

  // Orden adaptativo de ítems (hasta 6 slots incluyendo botas)
  const plannedOrder: { itemId: number; reason: string; pivoted?: boolean }[] = [];
  plannedOrder.push({ itemId: playerMeta.coreItems[0], reason: 'Core #1 · Powerspike principal' });
  plannedOrder.push({
    itemId: recommendedBootsId,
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
    const owned = isOwnedPlannedItem(p.itemId);
    const q = owned ? null : quote(p.itemId, inventory, { discountAvailable });
    let status: AdaptiveItemSlot['status'] = 'planned';
    if (owned) {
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
      payNow: q ? q.payNow : 0,
      discount: q ? q.credit : 0,
      reason: p.reason,
      status,
      pivoted: p.pivoted,
      iconUrl: getItemIconUrl(p.itemId),
    };
  });

  const defaultPlannedOrder: { itemId: number; reason: string }[] = [
    { itemId: playerMeta.coreItems[0], reason: 'Core #1 predeterminado del rol' },
    { itemId: playerMeta.bootsItem, reason: 'Botas predeterminadas del rol' },
  ];
  for (const cid of playerMeta.coreItems.slice(1)) {
    if (!defaultPlannedOrder.some((p) => p.itemId === cid)) {
      defaultPlannedOrder.push({ itemId: cid, reason: 'Core estándar del campeón' });
    }
  }
  const defaultDefId = playerMeta.damageType === 'AP' ? playerMeta.armorDefItem : playerMeta.mrDefItem;
  if (defaultDefId > 0 && !defaultPlannedOrder.some((p) => p.itemId === defaultDefId)) {
    defaultPlannedOrder.push({ itemId: defaultDefId, reason: 'Defensa estándar' });
  }
  let markedDefaultNext = false;
  const defaultItemOrder: AdaptiveItemSlot[] = defaultPlannedOrder.slice(0, 6).map((p, idx) => {
    const info = getItemById(p.itemId);
    const owned = isOwnedPlannedItem(p.itemId);
    const q = owned ? null : quote(p.itemId, inventory, { discountAvailable });
    let status: AdaptiveItemSlot['status'] = 'planned';
    if (owned) {
      status = 'owned';
    } else if (!buildComplete && !markedDefaultNext) {
      status = 'next';
      markedDefaultNext = true;
    }
    return {
      slot: idx + 1,
      itemId: p.itemId,
      name: info.name,
      cost: info.cost,
      payNow: q ? q.payNow : 0,
      discount: q ? q.credit : 0,
      reason: p.reason,
      status,
      pivoted: false,
      iconUrl: getItemIconUrl(p.itemId),
    };
  });

  const pivotedItems = adaptiveItemOrder.filter((s) => s.pivoted);
  const adaptiveSummary =
    pivotedItems.length > 0
      ? `Build viva adaptada (${pivotedItems.length} pivote${pivotedItems.length > 1 ? 's' : ''}): ${pivotedItems.map((p) => p.name).join(' · ')}`
      : 'Sin pivotes urgentes: sigue tu build óptima del rol.';

  // === CALCULADORA DE PRÓXIMO BACK (opciones exactas con descuento) ===
  let urgentPivot: string | undefined;
  const responseTargets: { itemId: number; reason: string; urgent?: boolean }[] = [];

  const hasArmorDefItem = ownsOrUpgraded(playerMeta.armorDefItem, inventory);
  const hasArmorDefComponent = ownsOrUpgraded(playerMeta.armorDefComponent, inventory);
  const hasMrDefItem = ownsOrUpgraded(playerMeta.mrDefItem, inventory);
  const hasMrDefComponent = ownsOrUpgraded(playerMeta.mrDefComponent, inventory);

  if (fedADThreat && fedADThreat.threatLevel === 'EXTREMA' && !hasArmorDefItem) {
    const defName = getItemById(playerMeta.armorDefItem).name;
    urgentPivot = `${defName} es una buena respuesta si te preocupa ${fedADThreat.championName} (${fedADThreat.kda}).`;
    if (!hasArmorDefComponent) {
      responseTargets.push({
        itemId: playerMeta.armorDefComponent,
        reason: `Opción defensiva vs ${fedADThreat.championName} (${fedADThreat.kda})`,
        urgent: true,
      });
    } else {
      responseTargets.push({
        itemId: playerMeta.armorDefItem,
        reason: `Completa tu defensa vs ${fedADThreat.championName} (${fedADThreat.kda})`,
        urgent: true,
      });
    }
  } else if (fedAPThreat && fedAPThreat.threatLevel === 'EXTREMA' && !hasMrDefItem) {
    const defName = getItemById(playerMeta.mrDefItem).name;
    urgentPivot = `${defName} es una buena respuesta si te preocupa ${fedAPThreat.championName} (${fedAPThreat.kda}).`;
    if (!hasMrDefComponent) {
      responseTargets.push({
        itemId: playerMeta.mrDefComponent,
        reason: `Opción defensiva vs ${fedAPThreat.championName} (${fedAPThreat.kda})`,
        urgent: true,
      });
    } else {
      responseTargets.push({
        itemId: playerMeta.mrDefItem,
        reason: `Completa tu defensa vs ${fedAPThreat.championName} (${fedAPThreat.kda})`,
        urgent: true,
      });
    }
  }

  if (antiHealNeeded) {
    responseTargets.push({
      itemId: playerMeta.antiHealComponent,
      reason: `Reduce la curación de ${healSources} enemigos`,
      urgent: true,
    });
  }

  if (penetrationNeeded && allowPen) {
    responseTargets.push({
      itemId: playerMeta.penItem,
      reason: `Opción útil frente a sus ${relevantResCount} ítems defensivos`,
    });
  }

  const nextSpikeSlot = buildComplete
    ? undefined
    : adaptiveItemOrder.find((s) => s.status === 'next') || adaptiveItemOrder[0];

  const optionsList: BackOption[] = buildComplete
    ? []
    : buildBackOptions({
        currentGold,
        inventory,
        nextSpikeId: nextSpikeSlot && nextSpikeSlot.status !== 'owned' ? nextSpikeSlot.itemId : null,
        nextSpikeReason: nextSpikeSlot ? `Avanza hacia ${nextSpikeSlot.name}` : undefined,
        bootsId: recommendedBootsId,
        responseTargets,
        discountAvailable,
      });

  // Si hay respuesta situacional urgente y existe como opción, ponerla primero para mantener respuesta inmediata
  const spikeItemName = buildComplete
    ? 'Build completa'
    : nextSpikeSlot?.name || getItemById(playerMeta.coreItems[0]).name;
  const goldNeededForSpike =
    buildComplete || !nextSpikeSlot || nextSpikeSlot.status === 'owned'
      ? 0
      : Math.max(0, nextSpikeSlot.payNow - currentGold);

  const primaryOption = optionsList[0];
  const recommendedBuys = primaryOption?.buys ?? [];
  const totalSpend = primaryOption?.totalSpend ?? 0;
  const remainingGold = primaryOption?.remainingGold ?? currentGold;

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

  const playerItemsGold = live.activePlayer.items.reduce(
    (sum, it) => sum + (getItemById(it.itemId).cost || it.cost || 0) * (it.count ?? 1),
    0
  );
  const myPos = (live.allies.find((a) => a.isActivePlayer)?.position || '').toUpperCase();
  const isSupport = myPos === 'UTILITY';
  const targetCsPerMin = isSupport ? 1.5 : myPos === 'JUNGLE' ? 6.0 : 7.0;
  const csPerMin = live.activePlayer.csPerMin || 0;
  const csStatus: LiveBenchmarks['csStatus'] =
    csPerMin >= targetCsPerMin ? 'ahead' : csPerMin >= targetCsPerMin - 1.2 ? 'on_track' : 'behind';

  const directEnemy = live.enemies.find(
    (e) => myPos && (e.position || '').toUpperCase() === myPos
  ) || live.enemies[0] || null;
  const enemyItemsGold = directEnemy
    ? directEnemy.items.reduce((sum, it) => sum + (getItemById(it.itemId).cost || it.cost || 0) * (it.count ?? 1), 0)
    : null;
  const itemGoldDiff = enemyItemsGold !== null ? playerItemsGold - enemyItemsGold : null;
  const wardScore = live.telemetry?.allyWardScore ?? live.allies.find((a) => a.isActivePlayer)?.wardScore ?? null;
  const expectedWard = Math.max(2, Math.floor((live.gameTime / 60) * (isSupport ? 1.3 : 0.6)));
  const wardReminder =
    wardScore !== null && wardScore < expectedWard
      ? `Ritmo de visión bajo (${wardScore} vs ~${expectedWard})`
      : 'Buen control de visión';

  const liveBenchmarks: LiveBenchmarks = {
    csPerMin,
    targetCsPerMin,
    csStatus,
    playerItemsGold,
    enemyLanerName: directEnemy?.championName ?? null,
    enemyItemsGold,
    itemGoldDiff,
    wardReminder,
  };

  return {
    nextBack: {
      currentGold,
      recommendedBuys,
      totalSpend,
      remainingGold,
      goldNeededForSpike,
      spikeItemName,
      buildComplete,
      discountAvailable,
      options: optionsList,
      urgentPivot,
    },
    enemyThreats,
    enemyDamageSplit,
    antiHealNeeded,
    antiHealReason,
    penetrationNeeded,
    penetrationReason,
    adaptiveItemOrder,
    defaultItemOrder,
    adaptiveSummary,
    activeMissionProgress,
    liveBenchmarks,
  };
}

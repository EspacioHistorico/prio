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
const SHIELD_ITEM_IDS = new Set([3190, 3156, 6673, 3053, 3040, 3119, 3222, 6617, 3504, 3003]);
const CRIT_ITEM_IDS = new Set([3031, 3032, 3033, 3036, 3046, 3085, 3087, 3094, 3095, 3097, 3124, 6672, 6673, 6675, 6676, 6692]);

type PlannedSlot = { itemId: number; reason: string; pivoted?: boolean };

function pushUniqueSlot(list: PlannedSlot[], entry: PlannedSlot): boolean {
  if (!entry.itemId || entry.itemId <= 0) return false;
  const isBoot = COMPLETED_BOOTS_IDS.has(entry.itemId);
  const existingIdx = list.findIndex(
    (item) => item.itemId === entry.itemId || (isBoot && COMPLETED_BOOTS_IDS.has(item.itemId))
  );
  if (existingIdx >= 0) {
    const existing = list[existingIdx];
    if (entry.pivoted && !existing.pivoted) {
      list[existingIdx] = {
        ...existing,
        pivoted: true,
        reason: entry.reason,
      };
    }
    return false;
  }
  list.push(entry);
  return true;
}

function pickFirstUnique(candidates: number[], list: PlannedSlot[]): number {
  for (const id of candidates) {
    if (!id || id <= 0) continue;
    if (COMPLETED_BOOTS_IDS.has(id) && list.some((it) => COMPLETED_BOOTS_IDS.has(it.itemId))) continue;
    if (!list.some((it) => it.itemId === id)) return id;
  }
  return 0;
}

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
  let shieldSources = 0;
  let frontlineCount = 0;
  let critEnemies = 0;
  let ccEnemies = 0;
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

      const hasShieldItem = e.items.some((i) => SHIELD_ITEM_IDS.has(i.itemId));
      if (meta.tags.includes('shieldHeavy') || hasShieldItem) shieldSources += 1;

      if (meta.tags.includes('frontline') || meta.archetype === 'tank') {
        frontlineCount += 1;
      }

      const hasCritItem = e.items.some((i) => CRIT_ITEM_IDS.has(i.itemId));
      if (meta.archetype === 'marksman' || hasCritItem) critEnemies += 1;

      if (meta.tags.includes('heavyCC')) ccEnemies += 1;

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
  const fedHealThreat = enemyThreats.find((t) => {
    const meta = resolveChampion(t.championName, { warn: false });
    const hasHeal = meta?.tags.includes('heavyHeal') || t.keyItems.some((i) => HEALING_ITEM_IDS.has(i.itemId));
    return Boolean(hasHeal) && (t.threatLevel === 'EXTREMA' || t.threatLevel === 'ALTA');
  });

  const hasAntiHeal =
    ownsOrUpgraded(playerMeta.antiHealItem, inventory) ||
    ownsOrUpgraded(playerMeta.antiHealComponent, inventory);
  const antiHealNeeded = (healSources >= 2 || Boolean(fedHealThreat)) && !hasAntiHeal;
  const antiHealReason = antiHealNeeded
    ? fedHealThreat
      ? `${fedHealThreat.championName} (${fedHealThreat.kda}) y ${healSources} fuente${healSources > 1 ? 's' : ''} de curación. Cortacuras prioritario.`
      : `${healSources} enemigos con curación fuerte. Un componente de 800g puede reducir su aguante en peleas largas.`
    : undefined;

  const isPlayerAP = playerMeta.damageType === 'AP';
  const relevantResCount = isPlayerAP ? enemyMrItems : enemyArmorItems;
  const allowPen = playerMeta.penItem > 0;
  const penetrationNeeded =
    allowPen && (relevantResCount >= 2 || frontlineCount >= 2) && !ownsOrUpgraded(playerMeta.penItem, inventory);
  const penetrationReason = penetrationNeeded
    ? relevantResCount >= 2
      ? `${getItemById(playerMeta.penItem).name} es clave frente a sus ${relevantResCount} ítems de ${isPlayerAP ? 'Resistencia Mágica' : 'Armadura'}.`
      : `${getItemById(playerMeta.penItem).name} rinde alto frente a su línea frontal (${frontlineCount} tanques/engage).`
    : undefined;

  const isEnchanter = playerMeta.archetype === 'enchanter';
  const isTankOrEngage = playerMeta.archetype === 'tank' || playerMeta.tags.includes('frontline');
  const keepSwiftness = playerMeta.bootsItem === 3009;
  const recommendedBootsId =
    isEnchanter || keepSwiftness
      ? playerMeta.bootsItem
      : enemyDamageSplit.ad >= 60 && !isPlayerAP
        ? 3047
        : enemyDamageSplit.ap >= 60 || ccEnemies >= 2
          ? 3111
          : playerMeta.bootsItem;
  const bootsPivoted = recommendedBootsId !== playerMeta.bootsItem;

  // Orden táctico de ítems (estrictamente único, máx 1 bota, hasta 6 slots)
  const plannedOrder: PlannedSlot[] = [];
  pushUniqueSlot(plannedOrder, { itemId: playerMeta.coreItems[0], reason: 'Core #1 · Powerspike principal' });
  pushUniqueSlot(plannedOrder, {
    itemId: recommendedBootsId,
    reason:
      recommendedBootsId === 3111 && bootsPivoted
        ? ccEnemies >= 2
          ? `Tenacidad vs ${ccEnemies} enemigos con CC`
          : `Botas adaptadas vs ${enemyDamageSplit.ap}% daño AP`
        : recommendedBootsId === 3047 && bootsPivoted
          ? `Botas adaptadas vs ${enemyDamageSplit.ad}% daño AD`
          : 'Botas óptimas del campeón',
    pivoted: bootsPivoted,
  });

  const heavyADComp = enemyDamageSplit.ad >= 62;
  const heavyAPComp = enemyDamageSplit.ap >= 62;

  const adFallbackPool = isTankOrEngage
    ? [playerMeta.armorDefItem, 3143, 3110, 3075, 2502, 3742]
    : isPlayerAP
      ? [playerMeta.armorDefItem, 3157, 3102]
      : playerMeta.archetype === 'marksman'
        ? [playerMeta.armorDefItem, 3026, 3091]
        : [playerMeta.armorDefItem, 6333, 3026];

  const apFallbackPool = isTankOrEngage
    ? [playerMeta.mrDefItem, 2504, 8020, 3065, 4401]
    : isPlayerAP
      ? [playerMeta.mrDefItem, 3102, 3157]
      : playerMeta.archetype === 'marksman'
        ? [playerMeta.mrDefItem, 3091, 3156]
        : [playerMeta.mrDefItem, 3156, 3091];

  if (fedADThreat || heavyADComp) {
    const adDefId =
      critEnemies >= 2 && isTankOrEngage
        ? pickFirstUnique([3143, ...adFallbackPool], plannedOrder)
        : pickFirstUnique(adFallbackPool, plannedOrder);
    if (adDefId > 0) {
      pushUniqueSlot(plannedOrder, {
        itemId: adDefId,
        reason: fedADThreat
          ? `Pivote vs ${fedADThreat.championName} (${fedADThreat.kda})`
          : critEnemies >= 2
            ? `Anticrítico vs ${critEnemies} carries AD`
            : `Armadura vs ${enemyDamageSplit.ad}% daño AD`,
        pivoted: true,
      });
    }
  } else if (fedAPThreat || heavyAPComp) {
    const apDefId = pickFirstUnique(apFallbackPool, plannedOrder);
    if (apDefId > 0) {
      pushUniqueSlot(plannedOrder, {
        itemId: apDefId,
        reason: fedAPThreat
          ? `Pivote vs ${fedAPThreat.championName} (${fedAPThreat.kda})`
          : `Resistencia Mágica vs ${enemyDamageSplit.ap}% daño AP`,
        pivoted: true,
      });
    }
  }

  if (healSources >= 2 || fedHealThreat) {
    pushUniqueSlot(plannedOrder, {
      itemId: playerMeta.antiHealItem,
      reason: fedHealThreat
        ? `Cortacuras vs ${fedHealThreat.championName} (${fedHealThreat.kda})`
        : `Cortacuras vs ${healSources} fuentes de curación`,
      pivoted: true,
    });
  }

  if (allowPen && (relevantResCount >= 2 || frontlineCount >= 2)) {
    pushUniqueSlot(plannedOrder, {
      itemId: playerMeta.penItem,
      reason:
        relevantResCount >= 2
          ? `Penetración vs ${relevantResCount} ítems defensivos`
          : `Penetración vs ${frontlineCount} tanques/frontline`,
      pivoted: true,
    });
  }

  if (shieldSources >= 2 && !isEnchanter && !isTankOrEngage) {
    const antiShieldId = isPlayerAP ? 4645 : 6695;
    pushUniqueSlot(plannedOrder, {
      itemId: antiShieldId,
      reason: `Antiescudos vs ${shieldSources} fuentes de escudo`,
      pivoted: true,
    });
  }

  for (const cid of playerMeta.coreItems.slice(1)) {
    pushUniqueSlot(plannedOrder, { itemId: cid, reason: 'Escalado de daño core' });
  }

  const archetypeFillPool = isTankOrEngage
    ? [3075, 2502, 8020, 3065, 3110, 3143, 3742, 6665]
    : isPlayerAP
      ? [3157, 3089, 3102, 4645, 3135, 3116]
      : playerMeta.archetype === 'marksman'
        ? [3031, 3036, 3026, 3091, 3072, 3046]
        : [6333, 3156, 3026, 3071, 6692, 3053];
  for (const fid of archetypeFillPool) {
    if (plannedOrder.length >= 6) break;
    pushUniqueSlot(plannedOrder, { itemId: fid, reason: 'Cierre situacional del rol' });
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

  const defaultPlannedOrder: PlannedSlot[] = [];
  pushUniqueSlot(defaultPlannedOrder, { itemId: playerMeta.coreItems[0], reason: 'Core #1 predeterminado del rol' });
  pushUniqueSlot(defaultPlannedOrder, { itemId: playerMeta.bootsItem, reason: 'Botas predeterminadas del rol' });
  for (const cid of playerMeta.coreItems.slice(1)) {
    pushUniqueSlot(defaultPlannedOrder, { itemId: cid, reason: 'Core estándar del campeón' });
  }
  const defaultDefId = playerMeta.damageType === 'AP' ? playerMeta.armorDefItem : playerMeta.mrDefItem;
  pushUniqueSlot(defaultPlannedOrder, { itemId: defaultDefId, reason: 'Defensa estándar' });
  for (const fid of archetypeFillPool) {
    if (defaultPlannedOrder.length >= 6) break;
    pushUniqueSlot(defaultPlannedOrder, { itemId: fid, reason: 'Opción estándar del rol' });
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
      ? `Adaptados en vivo (${pivotedItems.length} ajuste${pivotedItems.length > 1 ? 's' : ''}): ${pivotedItems.map((p) => p.name).join(' · ')}`
      : 'Sin cambios urgentes: sigue los Objetos Recomendados';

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

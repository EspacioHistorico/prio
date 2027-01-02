import { OVERLAY_LIVE_ALLOWED } from '../../../shared/overlayPolicy.js';
import type { AppSnapshot, OverlaySnapshot } from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import {
  buildInventoryMap,
  COMPLETED_BOOTS_IDS,
  ownsCompletedBoots,
  ownsOrUpgraded,
  quote,
} from './purchaseEngine.js';

/**
 * Construye el payload mínimo del Mini-Overlay (SPRINT_2_SPEC.md sección 7.3).
 * Nunca incluye amenazas, KDA ni ítems enemigos, temporizadores, winrates ni avisos de gank.
 */
export function buildOverlaySnapshot(
  snapshot: AppSnapshot,
  liveAllowed: boolean = OVERLAY_LIVE_ALLOWED
): OverlaySnapshot {
  const gp = snapshot.gameplan;
  const liveChampRef = snapshot.liveGame?.activePlayer.championName;
  const playerMeta = gp
    ? resolveChampion(gp.playerChampionKey || gp.playerChampion, { warn: false })
    : liveChampRef
      ? resolveChampion(liveChampRef, { warn: false })
      : null;

  const coreIds = playerMeta ? playerMeta.coreItems.slice(0, 3) : [];
  const bootsId = playerMeta?.bootsItem && playerMeta.bootsItem > 0 ? playerMeta.bootsItem : null;
  const situationalId = playerMeta
    ? snapshot.adaptiveBuild && snapshot.adaptiveBuild.enemyDamageSplit.ap > snapshot.adaptiveBuild.enemyDamageSplit.ad
      ? playerMeta.mrDefItem
      : playerMeta.armorDefItem
    : null;

  let plan: OverlaySnapshot['plan'] = null;
  if (gp && playerMeta) {
    plan = {
      championName: gp.playerChampion,
      championIconUrl: getChampionIconUrl(playerMeta.id),
      confirmedEnemy: gp.enemyLanerConfidence === 'confirmed' ? gp.enemyLaner : null,
      laneRule: gp.laneBriefing.playTip || gp.laneBriefing.tradeRule,
      coreItems: coreIds.map((id) => ({
        itemId: id,
        name: getItemById(id).name,
        iconUrl: getItemIconUrl(id),
      })),
      bootsItem: bootsId
        ? {
            itemId: bootsId,
            name: getItemById(bootsId).name,
            iconUrl: getItemIconUrl(bootsId),
          }
        : null,
      situationalItem: situationalId
        ? {
            itemId: situationalId,
            name: getItemById(situationalId).name,
            iconUrl: getItemIconUrl(situationalId),
          }
        : null,
      missionTitle: snapshot.activeMission?.title ?? null,
    };
  } else if (playerMeta) {
    plan = {
      championName: playerMeta.name,
      championIconUrl: getChampionIconUrl(playerMeta.id),
      confirmedEnemy: null,
      laneRule: 'Plan de build activo',
      coreItems: coreIds.map((id) => ({
        itemId: id,
        name: getItemById(id).name,
        iconUrl: getItemIconUrl(id),
      })),
      bootsItem: bootsId
        ? {
            itemId: bootsId,
            name: getItemById(bootsId).name,
            iconUrl: getItemIconUrl(bootsId),
          }
        : null,
      situationalItem: situationalId
        ? {
            itemId: situationalId,
            name: getItemById(situationalId).name,
            iconUrl: getItemIconUrl(situationalId),
          }
        : null,
      missionTitle: snapshot.activeMission?.title ?? null,
    };
  }

  const canShowLive = Boolean(liveAllowed && snapshot.config.overlay.liveBack && snapshot.adaptiveBuild);
  let liveBackData: OverlaySnapshot['liveBackData'] = null;

  if (canShowLive) {
    const nb = snapshot.adaptiveBuild!.nextBack;
    const inventory = buildInventoryMap(snapshot.liveGame?.activePlayer.items || []);
    const hasCompletedBoots = ownsCompletedBoots(inventory);
    const isOwnedItem = (itemId: number): boolean => {
      if (COMPLETED_BOOTS_IDS.has(itemId) && hasCompletedBoots) return true;
      return ownsOrUpgraded(itemId, inventory);
    };

    // Ruta de build estrictamente basada en el plan propio + inventario propio
    const rawTrackIds = [coreIds[0], bootsId, coreIds[1], coreIds[2], situationalId].filter(
      (id): id is number => typeof id === 'number' && id > 0
    );
    const dedupTrackIds = Array.from(new Set(rawTrackIds)).slice(0, 5);
    let markedNext = false;
    const buildTrack: NonNullable<OverlaySnapshot['liveBackData']>['buildTrack'] = dedupTrackIds.map(
      (itemId) => {
        const owned = isOwnedItem(itemId);
        let status: 'owned' | 'next' | 'planned' = 'planned';
        if (owned) {
          status = 'owned';
        } else if (!nb.buildComplete && !markedNext) {
          status = 'next';
          markedNext = true;
        }
        return {
          itemId,
          name: getItemById(itemId).name,
          iconUrl: getItemIconUrl(itemId),
          status,
        };
      }
    );

    const options: NonNullable<OverlaySnapshot['liveBackData']>['options'] = nb.options
      .slice(0, 2)
      .map((opt) => ({
        id: opt.id,
        label: opt.label,
        totalSpend: opt.totalSpend,
        buys: opt.buys.slice(0, 3).map((b) => ({
          itemId: b.itemId,
          name: b.name,
          payNow: b.payNow,
          cost: b.cost,
          discount: b.discount,
          iconUrl: b.iconUrl,
        })),
      }));

    const dedupeTrack = <T extends { itemId: number }>(items: T[]): T[] => {
      const seen = new Set<number>();
      const out: T[] = [];
      for (const it of items) {
        if (!it.itemId || it.itemId <= 0 || seen.has(it.itemId)) continue;
        seen.add(it.itemId);
        out.push(it);
        if (out.length >= 5) break;
      }
      return out;
    };

    const computeNextTargetForTrack = (
      track: { itemId: number; status: 'owned' | 'next' | 'planned' }[]
    ): NonNullable<OverlaySnapshot['liveBackData']>['nextTarget'] => {
      if (nb.buildComplete || !playerMeta) return null;
      const nextTrack = track.find((item) => item.status === 'next') ?? track.find((item) => item.status !== 'owned');
      const nextId = nextTrack?.itemId ?? playerMeta.coreItems[0];
      if (!nextId || nextId <= 0) return null;
      const nextInfo = getItemById(nextId);
      const candidateSet = new Set<number>(nextInfo.from || []);
      if (nextId === playerMeta.coreItems[0] && playerMeta.firstComponent > 0) {
        candidateSet.add(playerMeta.firstComponent);
      }
      candidateSet.add(nextId);

      const quotedCandidates: { itemId: number; name: string; payNow: number; cost: number; iconUrl: string }[] = [];
      for (const cid of candidateSet) {
        if (!cid || cid <= 0 || isOwnedItem(cid)) continue;
        const q = quote(cid, inventory, { discountAvailable: nb.discountAvailable });
        if (q.payNow <= 0) continue;
        const info = getItemById(cid);
        quotedCandidates.push({
          itemId: cid,
          name: info.name,
          payNow: q.payNow,
          cost: info.cost,
          iconUrl: getItemIconUrl(cid),
        });
      }

      const unaffordable = quotedCandidates
        .filter((c) => c.payNow > nb.currentGold)
        .sort((a, b) => a.payNow - b.payNow);

      return (
        unaffordable[0] ??
        quotedCandidates.find((c) => c.itemId === nextId) ??
        quotedCandidates.sort((a, b) => a.payNow - b.payNow)[0] ??
        null
      );
    };

    const ab = snapshot.adaptiveBuild!;
    const defaultTrack: NonNullable<OverlaySnapshot['liveBackData']>['defaultTrack'] = dedupeTrack(
      (ab.defaultItemOrder && ab.defaultItemOrder.length > 0 ? ab.defaultItemOrder : buildTrack).map((it) => ({
        itemId: it.itemId,
        name: it.name,
        iconUrl: it.iconUrl,
        status: it.status,
      }))
    );

    const adaptiveTrack: NonNullable<OverlaySnapshot['liveBackData']>['adaptiveTrack'] = dedupeTrack(
      ab.adaptiveItemOrder.map((it) => ({
        itemId: it.itemId,
        name: it.name,
        iconUrl: it.iconUrl,
        status: it.status,
        pivoted: Boolean(it.pivoted),
        tag: it.pivoted ? 'Pivote' : undefined,
      }))
    );
    const adaptiveTag = adaptiveTrack.some((it) => it.pivoted) ? 'Adaptada' : undefined;

    const defaultNextTarget = computeNextTargetForTrack(defaultTrack);
    const adaptiveNextTarget = computeNextTargetForTrack(adaptiveTrack);
    const nextTarget = options.length === 0 ? (adaptiveNextTarget ?? defaultNextTarget) : null;

    liveBackData = {
      currentGold: nb.currentGold,
      buildComplete: nb.buildComplete,
      discountAvailable: nb.discountAvailable,
      goldNeededForSpike: nb.goldNeededForSpike,
      spikeItemName: nb.spikeItemName,
      buildTrack,
      defaultTrack,
      adaptiveTrack,
      adaptiveTag,
      nextTarget,
      defaultNextTarget,
      adaptiveNextTarget,
      options,
    };
  }

  return {
    phase: snapshot.phase,
    enabled: Boolean(snapshot.config.overlay.enabled),
    liveBack: Boolean(snapshot.config.overlay.liveBack),
    stayVisible: Boolean(snapshot.config.overlay.stayVisible),
    hotkey: snapshot.config.overlay.hotkey,
    liveAllowed: Boolean(liveAllowed),
    opacity: snapshot.config.overlay.opacity,
    scale: snapshot.config.overlay.scale ?? 0.88,
    locked: Boolean(snapshot.config.overlay.locked),
    gameTimeSec: snapshot.liveGame?.gameTime ?? 0,
    plan,
    liveBackData,
  };
}

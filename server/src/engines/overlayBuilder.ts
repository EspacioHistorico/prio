import { OVERLAY_LIVE_ALLOWED } from '../../../shared/overlayPolicy.js';
import type { AppSnapshot, OverlaySnapshot } from '../../../shared/types.js';
import { getItemById, getItemIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';

/**
 * Construye el payload mínimo del Mini-Overlay (SPRINT_2_SPEC.md sección 7.3).
 * Nunca incluye amenazas, KDA ni ítems enemigos, temporizadores, winrates ni avisos de gank.
 */
export function buildOverlaySnapshot(
  snapshot: AppSnapshot,
  liveAllowed: boolean = OVERLAY_LIVE_ALLOWED
): OverlaySnapshot {
  const gp = snapshot.gameplan;
  let plan: OverlaySnapshot['plan'] = null;

  if (gp) {
    const playerMeta = resolveChampion(gp.playerChampionKey || gp.playerChampion, { warn: false });
    const coreIds = playerMeta ? playerMeta.coreItems.slice(0, 3) : [];
    const situationalId = playerMeta
      ? snapshot.adaptiveBuild && snapshot.adaptiveBuild.enemyDamageSplit.ap > snapshot.adaptiveBuild.enemyDamageSplit.ad
        ? playerMeta.mrDefItem
        : playerMeta.armorDefItem
      : null;

    plan = {
      championName: gp.playerChampion,
      confirmedEnemy: gp.enemyLanerConfidence === 'confirmed' ? gp.enemyLaner : null,
      laneRule: gp.laneBriefing.playTip || gp.laneBriefing.tradeRule,
      coreItems: coreIds.map((id) => ({
        itemId: id,
        name: getItemById(id).name,
        iconUrl: getItemIconUrl(id),
      })),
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
  const liveBackData: OverlaySnapshot['liveBackData'] = canShowLive
    ? {
        currentGold: snapshot.adaptiveBuild!.nextBack.currentGold,
        buildComplete: snapshot.adaptiveBuild!.nextBack.buildComplete,
        discountAvailable: snapshot.adaptiveBuild!.nextBack.discountAvailable,
        options: snapshot.adaptiveBuild!.nextBack.options.slice(0, 2).map((opt) => ({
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
        })),
      }
    : null;

  return {
    phase: snapshot.phase,
    enabled: Boolean(snapshot.config.overlay.enabled),
    liveBack: Boolean(snapshot.config.overlay.liveBack),
    liveAllowed: Boolean(liveAllowed),
    opacity: snapshot.config.overlay.opacity,
    gameTimeSec: snapshot.liveGame?.gameTime ?? 0,
    plan,
    liveBackData,
  };
}

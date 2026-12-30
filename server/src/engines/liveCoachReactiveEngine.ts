import {
  getChampionComboGuide,
  getChampionCounterplay,
} from '../../../shared/championCoaching.js';
import type {
  ChampionComboGuide,
  LiveCoachAlert,
  LiveGameState,
  Role,
  TabHudSnapshot,
} from '../../../shared/types.js';
import { normalizeName } from '../connectors/liveEvents.js';
import { getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';

export function countEnemyKillsOnPlayer(live: LiveGameState): Map<string, number> {
  const counts = new Map<string, number>();
  const kills = live.telemetry?.kills ?? [];
  if (kills.length === 0) return counts;

  const playerSummoner = normalizeName(live.activePlayer.summonerName);
  const playerChamp = normalizeName(live.activePlayer.championName);

  for (const k of kills) {
    if (k.by !== 'enemy' || !k.killerName) continue;
    const victimNorm = normalizeName(k.victimName);
    const isPlayerVictim =
      (playerSummoner && victimNorm === playerSummoner) ||
      (playerChamp && victimNorm === playerChamp);
    if (!isPlayerVictim) continue;

    const killerNorm = normalizeName(k.killerName);
    const enemy = live.enemies.find(
      (e) =>
        normalizeName(e.summonerName) === killerNorm ||
        normalizeName(e.championName) === killerNorm
    );
    const key = enemy?.championName || k.killerName;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return counts;
}

export interface ReactiveLiveCoachResult {
  alerts: LiveCoachAlert[];
  comboGuide: ChampionComboGuide;
  killerCounts: Map<string, number>;
  practiceCoach: TabHudSnapshot['practiceCoach'];
}

export function evaluateReactiveLiveCoach(
  live: LiveGameState,
  role: Role
): ReactiveLiveCoachResult {
  const playerMeta = resolveChampion(live.activePlayer.championName, { warn: false });
  const comboGuide = getChampionComboGuide(
    playerMeta?.id || live.activePlayer.championName,
    {
      name: playerMeta?.name || live.activePlayer.championName,
      archetype: playerMeta?.archetype,
      playTip: playerMeta?.playTip,
    }
  );

  const killerCounts = countEnemyKillsOnPlayer(live);
  const alerts: LiveCoachAlert[] = [];
  const isPractice = live.gameMode === 'PRACTICETOOL' || live.enemies.length < 3;

  // 1. Muertes repetidas contra el mismo campeón enemigo (máxima prioridad)
  const repeatedKillers = [...killerCounts.entries()]
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1]);

  for (const [killerChamp, count] of repeatedKillers) {
    const enemy = live.enemies.find((e) => e.championName === killerChamp);
    const eMeta = resolveChampion(killerChamp, { warn: false });
    const cp = getChampionCounterplay(eMeta?.id || killerChamp, {
      name: eMeta?.name || killerChamp,
      archetype: eMeta?.archetype,
      tags: eMeta?.tags,
      damageType: eMeta?.damageType,
      keyThreatSpell: eMeta?.keyThreatSpell,
      tradeTip: eMeta?.tradeTip,
    });
    alerts.push({
      id: `repeated-killer-${killerChamp}`,
      kind: 'repeated_killer',
      severity: 'urgent',
      title: `${eMeta?.name || killerChamp} te mató ${count} veces`,
      detail: cp.repeatedDeathAdvice,
      action: cp.punishWindow,
      championName: eMeta?.name || killerChamp,
      iconUrl: enemy?.iconUrl || getChampionIconUrl(eMeta?.id || killerChamp),
    });
  }

  // 2. Modo Práctica / combos en vivo por nivel
  let practiceCoach: TabHudSnapshot['practiceCoach'] = null;
  if (isPractice) {
    const lv = live.activePlayer.level;
    const stageLabel =
      lv <= 5 ? 'Combo Nivel 3' : lv <= 10 ? 'All-In Nivel 6' : 'Combo Teamfight';
    const activeCombo =
      lv <= 5
        ? comboGuide.comboLv3
        : lv <= 10
          ? comboGuide.comboLv6
          : comboGuide.comboTeamfight;

    practiceCoach = {
      championName: comboGuide.championName,
      level: lv,
      stageLabel,
      activeCombo,
      bronzeToPlatTip: comboGuide.bronzeToPlatTip,
    };

    alerts.push({
      id: 'practice-mode-coach',
      kind: 'practice_mode',
      severity: 'tip',
      title: `Práctica · ${stageLabel} (${comboGuide.championName})`,
      detail: activeCombo,
      action: comboGuide.bronzeToPlatTip,
      championName: comboGuide.championName,
      iconUrl: live.activePlayer.iconUrl || getChampionIconUrl(playerMeta?.id || live.activePlayer.championName),
    });
  }

  // 3. Muertes tempranas antes del minuto 10
  if (!isPractice && live.gameTime < 600 && live.activePlayer.deaths >= 2) {
    alerts.push({
      id: 'early-deaths',
      kind: 'early_deaths',
      severity: 'urgent',
      title: `${live.activePlayer.deaths} muertes tempranas antes del min 10`,
      detail: 'Caer pronto retrasa tu primer pico y entrega placas de torre al rival.',
      action: 'Prioriza XP segura cerca de tu torre, congela oleada y espera a tu jungla o primer ítem.',
    });
  }

  // 4. Pico de ítem completado por un rival por delante de ti
  if (!isPractice && live.enemies.length > 0) {
    const playerCompleted = live.activePlayer.items.filter((i) => i.cost >= 2500).length;
    const spikedEnemies = live.enemies
      .map((enemy) => {
        const completed = enemy.items.filter((i) => i.cost >= 2500);
        return { enemy, completed, score: completed.length * 10 + enemy.kills * 2 - enemy.deaths };
      })
      .filter(({ enemy, completed }) => completed.length >= 1 && (completed.length > playerCompleted || enemy.kills >= 4))
      .sort((a, b) => b.score - a.score);

    const topSpike = spikedEnemies[0];
    if (topSpike) {
      const { enemy, completed } = topSpike;
      const eMeta = resolveChampion(enemy.championName, { warn: false });
      const cp = getChampionCounterplay(eMeta?.id || enemy.championName, {
        name: eMeta?.name || enemy.championName,
        archetype: eMeta?.archetype,
        tags: eMeta?.tags,
        damageType: eMeta?.damageType,
        keyThreatSpell: eMeta?.keyThreatSpell,
        tradeTip: eMeta?.tradeTip,
      });
      const itemName = completed[completed.length - 1]?.name || 'ítem completo';
      alerts.push({
        id: `item-spike-${enemy.championName}`,
        kind: 'enemy_item_spike',
        severity: 'warn',
        title: `${eMeta?.name || enemy.championName} completó ${itemName}`,
        detail: cp.spikeItemHint,
        action: cp.howToAvoid,
        championName: eMeta?.name || enemy.championName,
        iconUrl: enemy.iconUrl || getChampionIconUrl(eMeta?.id || enemy.championName),
      });
    }
  }

  // 5. Ritmo de farmeo bajo (nunca para Support ni Jungla)
  if (
    !isPractice &&
    role !== 'UTILITY' &&
    role !== 'JUNGLE' &&
    live.gameTime >= 480 &&
    live.activePlayer.csPerMin < 5.5
  ) {
    alerts.push({
      id: 'cs-drop',
      kind: 'cs_drop',
      severity: 'warn',
      title: `Ritmo de farmeo bajo (${live.activePlayer.csPerMin} CS/min)`,
      detail: 'Cada 15 súbditos equivalen a una kill completa en oro y experiencia.',
      action: 'Atrapa oleadas laterales antes de rotar al centro y cuida el último golpe.',
    });
  }

  // 6. Pico de nivel 6–8 del jugador
  if (!isPractice && live.activePlayer.level >= 6 && live.activePlayer.level <= 8) {
    alerts.push({
      id: 'level6-spike',
      kind: 'level6_spike',
      severity: 'tip',
      title: `Pico de Nivel ${live.activePlayer.level} · Combo All-In`,
      detail: comboGuide.comboLv6,
      action: comboGuide.bronzeToPlatTip,
      championName: comboGuide.championName,
      iconUrl: live.activePlayer.iconUrl || getChampionIconUrl(playerMeta?.id || live.activePlayer.championName),
    });
  }

  const order: Record<LiveCoachAlert['severity'], number> = {
    urgent: 0,
    warn: 1,
    tip: 2,
  };
  alerts.sort((a, b) => order[a.severity] - order[b.severity]);

  return {
    alerts: alerts.slice(0, 4),
    comboGuide,
    killerCounts,
    practiceCoach,
  };
}

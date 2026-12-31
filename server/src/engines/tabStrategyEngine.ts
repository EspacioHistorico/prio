import { getChampionCounterplay } from '../../../shared/championCoaching.js';
import { OVERLAY_LIVE_ALLOWED } from '../../../shared/overlayPolicy.js';
import type {
  AppSnapshot,
  Role,
  TabEnemyCounter,
  TabHudMode,
  TabHudSnapshot,
} from '../../../shared/types.js';
import { mapPosition } from '../connectors/lcu.js';
import { getChampionIconUrl, getItemById } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import { evaluateReactiveLiveCoach } from './liveCoachReactiveEngine.js';
import { evaluateProStrategist } from './proStrategistEngine.js';
import { buildOverlaySnapshot } from './overlayBuilder.js';
import { computePowerDiff, selectWinCondition } from './winCondition.js';

function buildNeutralTabHudSnapshot(
  snapshot: AppSnapshot,
  liveAllowed: boolean,
  hudMode: TabHudMode
): TabHudSnapshot {
  return {
    phase: snapshot.phase,
    enabled: Boolean(snapshot.config.overlay.tabHudEnabled),
    mode: hudMode,
    liveAllowed: Boolean(liveAllowed),
    opacity: snapshot.config.overlay.opacity,
    tabHudScale: snapshot.config.overlay.tabHudScale ?? 1.05,
    gameTimeSec: snapshot.liveGame?.gameTime ?? 0,
    gameState: 'even',
    scoreSummary: {
      allyKills: 0,
      enemyKills: 0,
      allyDragons: 0,
      enemyDragons: 0,
      allyTowers: 0,
      enemyTowers: 0,
      allyBarons: 0,
      enemyBarons: 0,
      epicKnown: false,
    },
    brain: null,
    formation: null,
    comboGuide: null,
    liveAlerts: [],
    practiceCoach: null,
    macroPlan: {
      badge: hudMode === 'soloq' ? 'SOLO Q · EN ESPERA' : 'EN ESPERA',
      phaseLabel: 'Sin datos en vivo',
      headline: liveAllowed
        ? 'Entra a una partida para activar el análisis táctico al mantener Tab.'
        : 'Datos en vivo desactivados en esta compilación.',
      directives: [],
      enemyDamageSplit: { ad: 50, ap: 50, trueDmg: 0 },
    },
    allySynergy: {
      winConditionTitle: hudMode === 'soloq' ? 'Modo 1v9 en espera' : 'Sin datos aliados',
      pure1v9: false,
      carryHighlight: null,
      tips: [],
    },
    enemyCounters: {
      threats: [],
      exploitableEnemy: null,
      compAlerts: [],
    },
    personalBack: null,
  };
}

function buildEnemyCounterTip(
  tags: string[],
  archetype: string,
  damageType: 'AD' | 'AP' | 'MIXED',
  threatLevel: TabEnemyCounter['threatLevel'],
  kda: string,
  playerMeta: ReturnType<typeof resolveChampion>
): { tip: string; recommendedItem?: string } {
  const recItem = (id?: number): string | undefined => {
    if (!id || id <= 0) return undefined;
    const name = getItemById(id).name;
    return name && !name.startsWith('Item ') ? name : undefined;
  };

  if (tags.includes('heavyHeal')) {
    return {
      tip: 'Corta su curación antes de peleas largas y no alargues trades sin ventaja numérica.',
      recommendedItem: recItem(playerMeta?.antiHealComponent || playerMeta?.antiHealItem),
    };
  }
  if (archetype === 'assassin' || tags.includes('assassin')) {
    return {
      tip:
        threatLevel === 'EXTREMA' || threatLevel === 'ALTA'
          ? `Está fuerte (${kda}). Respeta la niebla de guerra, guarda tu CC para su entrada y no vayas solo por río.`
          : 'Controla visión en flancos y guarda tu defensa/CC cuando desaparezca del mapa.',
      recommendedItem:
        damageType === 'AP'
          ? recItem(playerMeta?.mrDefComponent || playerMeta?.mrDefItem)
          : recItem(playerMeta?.armorDefComponent || playerMeta?.armorDefItem),
    };
  }
  if (tags.includes('frontline') || archetype === 'tank') {
    return {
      tip: 'No gastes tu combo entero en él si sus carries están libres. Desgástalo de lejos o busca flanco.',
      recommendedItem: recItem(playerMeta?.penItem),
    };
  }
  if (tags.includes('heavyCC') || archetype === 'engage') {
    return {
      tip: 'Mantén distancia en pasillos estrechos y entra después de que gaste su iniciación principal.',
    };
  }
  if (tags.includes('poke')) {
    return {
      tip: 'No te quedes asediando sin engage: fuerza flancos rápidos o juega por oleadas laterales.',
    };
  }
  if (tags.includes('scaling')) {
    return {
      tip: 'Castiga sus objetivos tempranos y cierra antes de que complete 3+ ítems si puedes.',
    };
  }
  if (threatLevel === 'EXTREMA' || threatLevel === 'ALTA') {
    return {
      tip: `Es su amenaza principal (${kda}). Juega con tu equipo y enfoca tu defensa contra su daño ${damageType}.`,
      recommendedItem:
        damageType === 'AP'
          ? recItem(playerMeta?.mrDefItem)
          : recItem(playerMeta?.armorDefItem),
    };
  }
  return {
    tip: `Vigila su posicionamiento y prioriza daño ${damageType} en tus ítems situacionales.`,
  };
}

export function buildTabHudSnapshot(
  snapshot: AppSnapshot,
  liveAllowed: boolean = OVERLAY_LIVE_ALLOWED
): TabHudSnapshot {
  const hudMode: TabHudMode = snapshot.config.overlay.tabHudMode === 'team' ? 'team' : 'soloq';

  if (!liveAllowed || !snapshot.liveGame || !snapshot.adaptiveBuild) {
    return buildNeutralTabHudSnapshot(snapshot, liveAllowed, hudMode);
  }

  const live = snapshot.liveGame;
  const ab = snapshot.adaptiveBuild;
  const mins = Math.max(0, Math.floor(live.gameTime / 60));

  const allyKills = live.allies.reduce((s, p) => s + p.kills, 0);
  const enemyKills = live.enemies.reduce((s, p) => s + p.kills, 0);
  const obj = live.objectives ?? {
    allyDragons: 0,
    enemyDragons: 0,
    allyTowers: 0,
    enemyTowers: 0,
    allyBarons: 0,
    enemyBarons: 0,
  };

  const brain = liveAllowed ? (snapshot.tacticalBrain ?? null) : null;
  const powerDiff = computePowerDiff(live);

  const gameState: TabHudSnapshot['gameState'] = brain
    ? brain.gameState
    : powerDiff >= 8
      ? 'ahead'
      : powerDiff <= -8
        ? 'behind'
        : 'even';

  const stage = mins < 14 ? 'early' : mins < 25 ? 'mid' : 'late';
  const phaseLabel =
    stage === 'early'
      ? `Early · Min ${mins}`
      : stage === 'mid'
        ? `Mid · Min ${mins}`
        : `Late · Min ${mins}`;

  const allyMetas = live.allies
    .map((a) => ({ player: a, meta: resolveChampion(a.championName, { warn: false }) }))
    .filter(
      (
        x
      ): x is {
        player: typeof live.allies[number];
        meta: NonNullable<ReturnType<typeof resolveChampion>>;
      } => x.meta !== null
    );

  const hasFrontline = allyMetas.some((a) => a.meta.tags.includes('frontline'));
  const hasEngage = allyMetas.some((a) => a.meta.tags.includes('heavyCC'));
  const hasScaling = allyMetas.some((a) => a.meta.tags.includes('scaling'));
  const hasPick = allyMetas.some(
    (a) => a.meta.archetype === 'assassin' || a.meta.tags.includes('assassin')
  );

  const playerMeta = resolveChampion(live.activePlayer.championName, { warn: false });
  const playerLiveObj = live.allies.find((a) => a.isActivePlayer);
  const effectiveRole: Role =
    mapPosition(playerLiveObj?.position) ?? snapshot.config.primaryRole ?? 'MIDDLE';
  const reactive = evaluateReactiveLiveCoach(live, effectiveRole);

  let badge = 'PAREJO · BUSCAR VENTAJA';
  let headline = 'Tempo de oleadas y llegada temprana a visión de objetivos como prioridad.';
  let directives: string[] = [];

  if (hudMode === 'soloq') {
    if (gameState === 'ahead') {
      badge = 'SOLO Q · CERRAR 1V9';
      if (stage === 'early') {
        headline = 'Ventaja individual: placas, campamentos y preservación de la racha.';
        directives = [
          'Con recompensa acumulada, las peleas 1v2 sin información suelen regalar oro.',
          'Oleada empujada y presión en el lado débil del mapa ayudan a abrir la primera torre.',
        ];
      } else if (stage === 'mid') {
        headline = 'Presión lateral individual: forzar respuesta de dos rivales y rotar primero (4v3).';
        directives = [
          'Cada baja o retirada rival abre opción de torre o campamentos de oro seguro.',
          'Controlar visión de un solo lado permite jugar con ventaja sin depender del equipo.',
        ];
      } else {
        headline = 'Cierre sin arriesgar al carry: en late cada error cuesta la partida entera.';
        directives = [
          'La oleada con cañón hacia torre o Barón rinde más que perseguir bajas sin objetivo.',
          'Esperar a que el rival gaste su CC principal mejora mucho la entrada.',
        ];
      }
    } else if (gameState === 'behind') {
      badge = 'SOLO Q · REMONTAR SOLO';
      if (stage === 'early') {
        headline = 'Prioridad en XP, oro seguro y powerspikes propios ante peleas desfavorables.';
        directives = [
          'Ceder súbditos peligrosos preserva oleadas frente a una caída temprana.',
          'Un componente defensivo temprano reduce el riesgo de dive o ráfaga en línea.',
        ];
      } else if (stage === 'mid') {
        headline = 'Cambio de mapa: ante objetivos imposibles, dos oleadas y torre compensan.';
        directives = [
          'Las recompensas aisladas cuando el rival se separa valen más que forzar un 5v5 atrás.',
          'Farmear líneas laterales hasta mitad y defender torres alarga la partida.',
        ];
      } else {
        headline = 'En Solo Q late todo es remontable: juego paciente esperando el error rival.';
        directives = [
          'Evitar separarse o entrar sin información protege la base ante una baja tardía.',
          'Foco en el rival más vulnerable para convertir la pelea en Barón o inhibidor.',
        ];
      }
    } else {
      badge = 'SOLO Q · ABRIR BRECHA';
      if (stage === 'early') {
        headline = 'Ventaja propia: oleadas limpias, resets precisos e intercambios medidos.';
        directives = [
          'Reset con oro de componente clave prepara la vuelta con ventaja en línea.',
          'El rival más rezagado suele ofrecer mejores ventanas de rotación sin perder oleada.',
        ];
      } else if (stage === 'mid') {
        headline = 'En Solo Q rinde más la presión consistente y las peleas de alto porcentaje.';
        directives = [
          'Empujar línea lateral antes de aparecer en medio suma oro y experiencia extra.',
          'Llegar con tiempo a la zona de visión evita persecuciones largas hacia su jungla.',
        ];
      } else {
        headline = 'Disciplina en torno a objetivos: una jugada limpia decide la partida.';
        directives = [
          'Reset con tiempo antes de Barón o Dragón permite llegar con ítem completo y vida llena.',
          'Jugar cerca del mejor aliado o esperar su iniciación reduce el riesgo de abrir solo.',
        ];
      }
    }
  } else {
    // Modo Equipo / Flex
    if (gameState === 'ahead') {
      badge = 'VENTAJA · CERRAR PARTIDA';
      if (stage === 'early') {
        headline = 'Ventaja en placas, torres y control de río antes del escalado rival.';
        directives = [
          'Línea empujada antes de rotar y control de entrada en su jungla.',
          'Jugar cerca del aliado más fuerte protege recompensas frente a peleas 1v2.',
        ];
      } else if (stage === 'mid') {
        headline = 'Apertura del mapa en torres exteriores y visión profunda de objetivo.';
        directives = [
          hasFrontline || hasEngage
            ? 'Agrupar para Dragón o Barón aprovecha la línea frontal del equipo.'
            : 'Presión en dos líneas (1-3-1 o 4-1) para cazar rotaciones en su jungla.',
          'Reset 45 s antes del próximo objetivo permite pelear con ítems recién comprados.',
        ];
      } else {
        headline = 'Cierre con disciplina: una pelea limpia en Barón o Ancestral define.';
        directives = [
          'Los inhibidores rinden mejor con oleadas sincronizadas y flancos cubiertos.',
          'Cada baja rival abre ventana inmediata para torre o Barón.',
        ];
      }
    } else if (gameState === 'behind') {
      badge = 'DESVENTAJA · CÓMO REMONTAR';
      if (stage === 'early') {
        headline = 'Ritmo de contención: ceder súbditos peligrosos, defender placas y escalar.';
        directives = [
          'Farmear bajo torre y evitar inferioridad numérica frena el snowball rival.',
          'Inversión en defensa temprana o componente clave antes de intercambiar.',
        ];
      } else if (stage === 'mid') {
        headline = 'Alargar la partida y buscar recompensas aisladas fuera del 5v5 frontal.';
        directives = [
          'Líneas laterales hasta la mitad y limpieza rápida de oleadas para negar torres.',
          hasPick
            ? 'Emboscadas con visión defensiva en su jungla para bajar al rival más fuerte.'
            : 'Defensa compacta cerca de torres y cesión de objetivos menores imposibles.',
        ];
      } else {
        headline = 'En late una pelea ganada remonta la partida: paciencia y cero errores aislados.';
        directives = [
          'Esperar un error de posición o separación rival antes de iniciar.',
          hasScaling
            ? 'Protección al carry que escala para decidir peleas cerca de la base o Barón.'
            : 'Posicionamiento compacto alrededor del control de masas sobre el objetivo vulnerable.',
        ];
      }
    } else {
      badge = 'PAREJO · BUSCAR VENTAJA';
      if (stage === 'early') {
        headline = 'Partida equilibrada: la prioridad de oleada y el primer reset definen el río.';
        directives = [
          'Gestión de oleadas para acompañar al jungla en escaramuzas de río.',
          'Ventaja de reset para volver a línea con mejor componente.',
        ];
      } else if (stage === 'mid') {
        headline = 'Visión 45 s antes del siguiente Dragón o torre central para romper el empate.';
        directives = [
          hasFrontline && hasScaling
            ? 'Juego compacto 5v5: la línea frontal y el escalado favorecen peleas frontales.'
            : 'Buscar picks con ventaja numérica antes de comprometer el objetivo mayor.',
          'Oleadas laterales empujadas antes de agrupar obligan al rival a decidir.',
        ];
      } else {
        headline = 'Control del área de Barón y orden de iniciación deciden el cierre.';
        directives = [
          'Evitar mostrarse solo en el mapa cuando Barón o Dragón siguen vivos.',
          'Resets simultáneos con el equipo para llegar con ítems y maná completo.',
        ];
      }
    }
  }

  // Ally Analysis
  let pure1v9 = false;
  let winConditionTitle = 'Tempo y control de mapa';
  let carryHighlight: TabHudSnapshot['allySynergy']['carryHighlight'] = null;
  const tips: string[] = [];

  const winCond = selectWinCondition(live, hudMode);

  if (hudMode === 'soloq') {
    const { hasReliableAlly, bestOtherAlly, mePlayer } = winCond;

    if (hasReliableAlly && bestOtherAlly) {
      pure1v9 = false;
      winConditionTitle = 'Dúo de carry en Solo Q';
      const p = bestOtherAlly;
      carryHighlight = {
        championName: p.championName,
        iconUrl:
          p.iconUrl ||
          getChampionIconUrl(resolveChampion(p.championName, { warn: false })?.id || p.championName),
        kda: `${p.kills}/${p.deaths}/${p.assists}`,
        isPlayer: false,
        note: `Único socio fiable (${p.kills}/${p.deaths}): juega sus peleas e ignora jugadas suicidas del resto.`,
      };
    } else if (mePlayer) {
      pure1v9 = true;
      winConditionTitle = 'Modo 1v9 · Carry individual';
      carryHighlight = {
        championName: mePlayer.championName,
        iconUrl:
          mePlayer.iconUrl ||
          getChampionIconUrl(
            resolveChampion(mePlayer.championName, { warn: false })?.id || mePlayer.championName
          ),
        kda: `${mePlayer.kills}/${mePlayer.deaths}/${mePlayer.assists}`,
        isPlayer: true,
        note: 'Nadie en tu equipo va por delante: prioriza tu farm, no mueras por salvar atrapados y juega tus powerspikes.',
      };
    }

    const pArch = playerMeta?.archetype || '';
    const pTags = playerMeta?.tags || [];
    if (pArch === 'assassin' || pTags.includes('assassin') || pArch === 'bruiser') {
      tips.push('Presiona lateral cuando veas al menos 3 rivales en el mapa; sal si desaparecen.');
    } else if (pArch === 'marksman' || pArch === 'mage') {
      tips.push('Entra 2 segundos tarde en las peleas, cuando ya gastaron su CC principal.');
    } else if (pArch === 'enchanter') {
      tips.push('Pégate exclusivamente al aliado con más daño y deja morir errores ajenos.');
    } else if (pTags.includes('frontline') || pArch === 'tank') {
      tips.push('No inicies si tus carries no están en rango real de seguimiento.');
    }
    tips.push('Mutea pings o chat si distraen: tus decisiones de oro y mapa pesan más.');
    if (hasReliableAlly && bestOtherAlly) {
      tips.push(`Sincroniza tu reset y objetivos con ${bestOtherAlly.championName}.`);
    } else {
      tips.push('Busca 2 oleadas libres + campamento antes de cualquier pelea incierta.');
    }
  } else {
    const topAlly = winCond.topTeamAlly;
    carryHighlight = topAlly
      ? {
          championName: topAlly.championName,
          iconUrl:
            topAlly.iconUrl ||
            getChampionIconUrl(
              resolveChampion(topAlly.championName, { warn: false })?.id || topAlly.championName
            ),
          kda: `${topAlly.kills}/${topAlly.deaths}/${topAlly.assists}`,
          isPlayer: Boolean(topAlly.isActivePlayer),
          note: topAlly.isActivePlayer
            ? 'Eres la condición de victoria: protege tu posición y no regales tu recompensa.'
            : gameState === 'behind'
              ? `Es quien sostiene al equipo (${topAlly.kills}/${topAlly.deaths}): juega alrededor suyo.`
              : `Tu mejor aliado ahora (${topAlly.kills}/${topAlly.deaths}): coordina objetivos con él.`,
        }
      : null;

    winConditionTitle =
      hasFrontline && hasScaling
        ? 'Peleas 5v5 y escalado'
        : hasPick
          ? 'Cazas y presión lateral'
          : hasEngage
            ? 'Iniciación y objetivos'
            : 'Tempo y control de mapa';

    const frontlineChamp = allyMetas.find((a) => a.meta.tags.includes('frontline'))?.meta.name;
    const engageChamp = allyMetas.find((a) => a.meta.tags.includes('heavyCC'))?.meta.name;
    const enchanterChamp = allyMetas.find((a) => a.meta.archetype === 'enchanter')?.meta.name;
    const scalingChamp = allyMetas.find((a) => a.meta.tags.includes('scaling'))?.meta.name;

    if (frontlineChamp || engageChamp) {
      const partner = engageChamp || frontlineChamp;
      tips.push(`Sigue la iniciación de ${partner} antes de entrar tú al centro de la pelea.`);
    } else {
      tips.push('Sin línea frontal clara: evita peleas frontales 5v5 y busca ángulos o flancos.');
    }
    if (enchanterChamp) {
      tips.push(`Juega cerca de ${enchanterChamp} para recibir escudos/curación en peleas largas.`);
    }
    if (scalingChamp && tips.length < 3) {
      tips.push(`Dale espacio y peel a ${scalingChamp} para que pegue seguro desde atrás.`);
    }
    if (hasPick && tips.length < 3) {
      tips.push('Combina visión negada y ráfaga rápida para borrar a un carry antes del objetivo.');
    }
  }

  // Enemy Counters — mostrar los 5 enemigos completos con contrajugadas específicas por campeón
  const threats: TabEnemyCounter[] = ab.enemyThreats.slice(0, 5).map((t) => {
    const tMeta = resolveChampion(t.championName, { warn: false });
    const built = buildEnemyCounterTip(
      tMeta?.tags || [],
      tMeta?.archetype || '',
      t.damageType,
      t.threatLevel,
      t.kda,
      playerMeta
    );
    const cp = getChampionCounterplay(tMeta?.id || t.championName, {
      name: tMeta?.name || t.championName,
      archetype: tMeta?.archetype,
      tags: tMeta?.tags,
      damageType: t.damageType,
      keyThreatSpell: tMeta?.keyThreatSpell,
      tradeTip: tMeta?.tradeTip,
    });
    const enemyPlayer = live.enemies.find((e) => e.championName === t.championName);
    const killedPlayerCount = reactive.killerCounts.get(t.championName) ?? 0;
    const completedItemsCount = enemyPlayer
      ? enemyPlayer.items.filter((it) => it.cost >= 2500).length
      : 0;
    return {
      championName: t.championName,
      iconUrl: t.iconUrl,
      kda: t.kda,
      level: t.level,
      threatLevel: t.threatLevel,
      damageType: t.damageType,
      counterTip: killedPlayerCount >= 2 ? cp.repeatedDeathAdvice : cp.howToAvoid,
      recommendedItem: built.recommendedItem,
      signatureSpell: cp.signatureSpell,
      punishWindow: cp.punishWindow,
      killedPlayerCount,
      completedItemsCount,
    };
  });

  // Rival explotable (solo en modo Solo Q)
  let exploitableEnemy: TabHudSnapshot['enemyCounters']['exploitableEnemy'] = null;
  if (hudMode === 'soloq' && live.enemies.length >= 1) {
    const topExtremeName =
      ab.enemyThreats[0]?.threatLevel === 'EXTREMA' ? ab.enemyThreats[0].championName : null;
    const candidates = live.enemies
      .filter((e) => e.championName !== topExtremeName)
      .map((e) => ({
        player: e,
        score: e.kills * 2.0 + e.assists * 0.6 - e.deaths * 1.8 + e.level * 0.8 + e.creepScore * 0.01,
      }))
      .sort((a, b) => a.score - b.score);

    const weakest = candidates[0]?.player;
    if (weakest && (weakest.deaths >= 2 || live.enemies.length >= 2)) {
      const wKey = resolveChampion(weakest.championName, { warn: false })?.id || weakest.championName;
      exploitableEnemy = {
        championName: weakest.championName,
        iconUrl: weakest.iconUrl || getChampionIconUrl(wKey),
        kda: `${weakest.kills}/${weakest.deaths}/${weakest.assists}`,
        level: weakest.level,
        note: `Rival rezagado (${weakest.kills}/${weakest.deaths}): busca presión o ventaja numérica en su lado del mapa.`,
      };
    }
  }

  const compAlerts: string[] = [];
  if (ab.antiHealNeeded && ab.antiHealReason) {
    compAlerts.push(ab.antiHealReason);
  }
  if (ab.penetrationNeeded && ab.penetrationReason) {
    compAlerts.push(ab.penetrationReason);
  }
  if (ab.enemyDamageSplit.ad >= 65) {
    compAlerts.push(
      `Composición muy cargada a AD (${ab.enemyDamageSplit.ad}%): prioriza armadura situacional.`
    );
  } else if (ab.enemyDamageSplit.ap >= 65) {
    compAlerts.push(
      `Composición muy cargada a AP (${ab.enemyDamageSplit.ap}%): prioriza resistencia mágica.`
    );
  }

  // Personal back (reusa buildOverlaySnapshot con liveBack activo en memoria)
  const virtualSnapshot: AppSnapshot = {
    ...snapshot,
    config: {
      ...snapshot.config,
      overlay: {
        ...snapshot.config.overlay,
        liveBack: true,
      },
    },
  };
  const ovSnap = buildOverlaySnapshot(virtualSnapshot, liveAllowed);
  const topOpt = ovSnap.liveBackData?.options[0] ?? null;
  const personalBack: TabHudSnapshot['personalBack'] =
    ovSnap.plan && ovSnap.liveBackData
      ? {
          championName: ovSnap.plan.championName,
          championIconUrl: ovSnap.plan.championIconUrl,
          currentGold: ovSnap.liveBackData.currentGold,
          buildComplete: ovSnap.liveBackData.buildComplete,
          buildTrack: ovSnap.liveBackData.buildTrack,
          topOption: topOpt
            ? {
                label: topOpt.label,
                totalSpend: topOpt.totalSpend,
                buys: topOpt.buys.map((b) => ({
                  itemId: b.itemId,
                  name: b.name,
                  iconUrl: b.iconUrl,
                  discount: b.discount,
                })),
              }
            : null,
          nextTarget: ovSnap.liveBackData.nextTarget
            ? {
                itemId: ovSnap.liveBackData.nextTarget.itemId,
                name: ovSnap.liveBackData.nextTarget.name,
                payNow: ovSnap.liveBackData.nextTarget.payNow,
                iconUrl: ovSnap.liveBackData.nextTarget.iconUrl,
              }
            : null,
          mission: ab.activeMissionProgress
            ? {
                title: ab.activeMissionProgress.title,
                statusText: ab.activeMissionProgress.statusText,
                onTrack: ab.activeMissionProgress.onTrack,
              }
            : null,
        }
      : null;

  const strategist =
    snapshot.proStrategist ??
    evaluateProStrategist({ live, role: effectiveRole, mode: hudMode, brain });

  return {
    phase: snapshot.phase,
    enabled: Boolean(snapshot.config.overlay.tabHudEnabled),
    mode: hudMode,
    liveAllowed: Boolean(liveAllowed),
    opacity: snapshot.config.overlay.opacity,
    tabHudScale: snapshot.config.overlay.tabHudScale ?? 1.05,
    gameTimeSec: live.gameTime,
    gameState,
    scoreSummary: {
      allyKills,
      enemyKills,
      allyDragons: obj.allyDragons,
      enemyDragons: obj.enemyDragons,
      allyTowers: obj.allyTowers,
      enemyTowers: obj.enemyTowers,
      allyBarons: obj.allyBarons,
      enemyBarons: obj.enemyBarons,
      epicKnown: live.telemetry?.epicFeed === 'seen',
    },
    brain,
    formation: {
      code: strategist.formation.code,
      name: strategist.formation.name,
      roleDuty: strategist.currentPlaybook.roleDuty,
    },
    comboGuide: reactive.comboGuide,
    liveAlerts: reactive.alerts,
    epicTimers: snapshot.epicTimers ?? [],
    enemySpellTimers: snapshot.enemySpellTimers ?? [],
    practiceCoach: reactive.practiceCoach,
    macroPlan: {
      badge,
      phaseLabel,
      headline,
      directives: directives.slice(0, 2),
      enemyDamageSplit: ab.enemyDamageSplit,
    },
    allySynergy: {
      winConditionTitle,
      pure1v9,
      carryHighlight,
      tips: tips.slice(0, 3),
    },
    enemyCounters: {
      threats,
      exploitableEnemy,
      compAlerts: compAlerts.slice(0, 2),
    },
    personalBack,
  };
}

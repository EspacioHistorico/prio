import { OVERLAY_LIVE_ALLOWED } from '../../../shared/overlayPolicy.js';
import type {
  AppSnapshot,
  TabEnemyCounter,
  TabHudMode,
  TabHudSnapshot,
} from '../../../shared/types.js';
import { getChampionIconUrl, getItemById } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import { buildOverlaySnapshot } from './overlayBuilder.js';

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
    },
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
  const allyAvgCs =
    live.allies.length > 0
      ? live.allies.reduce((s, p) => s + p.creepScore, 0) / live.allies.length
      : 0;
  const enemyAvgCs =
    live.enemies.length > 0
      ? live.enemies.reduce((s, p) => s + p.creepScore, 0) / live.enemies.length
      : 0;
  const allyAvgLvl =
    live.allies.length > 0
      ? live.allies.reduce((s, p) => s + p.level, 0) / live.allies.length
      : 1;
  const enemyAvgLvl =
    live.enemies.length > 0
      ? live.enemies.reduce((s, p) => s + p.level, 0) / live.enemies.length
      : 1;

  const obj = live.objectives ?? {
    allyDragons: 0,
    enemyDragons: 0,
    allyTowers: 0,
    enemyTowers: 0,
    allyBarons: 0,
    enemyBarons: 0,
  };

  const powerDiff =
    (allyKills - enemyKills) * 3 +
    (obj.allyTowers - obj.enemyTowers) * 5 +
    (obj.allyDragons - obj.enemyDragons) * 4 +
    (obj.allyBarons - obj.enemyBarons) * 8 +
    (allyAvgCs - enemyAvgCs) * 0.12 +
    (allyAvgLvl - enemyAvgLvl) * 3;

  const gameState: TabHudSnapshot['gameState'] =
    powerDiff >= 8 ? 'ahead' : powerDiff <= -8 ? 'behind' : 'even';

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

  let badge = 'PAREJO · BUSCAR VENTAJA';
  let headline = 'Mantén tempo de oleadas y llega primero a visión de objetivos.';
  let directives: string[] = [];

  if (hudMode === 'soloq') {
    if (gameState === 'ahead') {
      badge = 'SOLO Q · CERRAR 1V9';
      if (stage === 'early') {
        headline = 'Asegura tu ventaja individual: placas, camps y cero muertes tontas.';
        directives = [
          'Si tienes recompensa (700–1000g), no regales peleas 1v2 ni persigas en la niebla.',
          'Empuja tu oleada y presiona el lado débil del mapa para abrir la primera torre.',
        ];
      } else if (stage === 'mid') {
        headline = 'Genera presión lateral tú solo: obliga a 2 rivales a responder y rota primero (4v3).';
        directives = [
          'Convierte cada baja o retirada rival en torre o campamentos enemigos de oro seguro.',
          'No dependas de calls de equipo: limpia visión de un lado y juega donde tengas ventaja clara.',
        ];
      } else {
        headline = 'Cierra sin arriesgar tu carry: cada error en late regala la partida entera.';
        directives = [
          'Acompaña la oleada con cañón hacia torre/Barón; evita perseguir kills sin objetivo detrás.',
          'Espera a ver su CC principal antes de comprometer tu Flash o tu posición.',
        ];
      }
    } else if (gameState === 'behind') {
      badge = 'SOLO Q · REMONTAR SOLO';
      if (stage === 'early') {
        headline = 'No sigas peleas perdidas de tus aliados: prioriza tu XP, oro seguro y powerspikes.';
        directives = [
          'Cede súbditos peligrosos en vez de morir; cada muerte te saca del juego 2 oleadas.',
          'Compra componente defensivo barato si te están haciendo dive o burst en línea.',
        ];
      } else if (stage === 'mid') {
        headline = 'Intercambia mapa: si pelean sin ti por un objetivo imposible, cobra 2 oleadas + torre.';
        directives = [
          'Ignora calls suicidas de aliados atrás; busca bounties aislados cuando el rival se separe.',
          'Farmea líneas laterales hasta la mitad y vuelve a defender torres para alargar la partida.',
        ];
      } else {
        headline = 'En Solo Q late todo es remontable: juega paciente y espera el error del rival.';
        directives = [
          'No te separes ni entres a arbustos sin visión; una sola baja tuya cierra la base.',
          'Enfoca tu daño en el rival más vulnerable y convierte la pelea en Barón o inhibidor.',
        ];
      }
    } else {
      badge = 'SOLO Q · ABRIR BRECHA';
      if (stage === 'early') {
        headline = 'Construye tu propia ventaja: oleadas limpias, backs precisos y cero ego trades.';
        directives = [
          'Vuelve a base con oro de componente clave y castiga al rival cuando se quede sin maná/vida.',
          'Castiga siempre al rival más rezagado o sin Destello cuando puedas rotar sin perder oleada.',
        ];
      } else if (stage === 'mid') {
        headline = 'En Solo Q gana quien mete presión consistente y elige solo peleas de alto porcentaje.';
        directives = [
          'Empuja línea lateral antes de aparecer en medio para garantizar oro y experiencia extra.',
          'Llega con tiempo a tu zona de visión y no sigas persecuciones largas hacia su jungla.',
        ];
      } else {
        headline = 'Una sola jugada limpia tuya decide el elo: disciplina total en torno a objetivos.';
        directives = [
          'Resetea con tiempo antes de Barón o Dragón para llegar siempre con ítem completo y vida llena.',
          'Juega alrededor de tu mejor aliado o espera su iniciación; evita abrir peleas solo.',
        ];
      }
    }
  } else {
    // Modo Equipo / Flex
    if (gameState === 'ahead') {
      badge = 'VENTAJA · CERRAR PARTIDA';
      if (stage === 'early') {
        headline = 'Convierte tu ventaja en placas, torres y control de río antes de que escalen.';
        directives = [
          'Empuja tu línea antes de rotar y niega visión en la entrada de su jungla.',
          'Juega alrededor del jugador más fuerte; no regales recompensas en peleas 1v2.',
        ];
      } else if (stage === 'mid') {
        headline = 'Abre el mapa en torno a torres exteriores y prepara visión profunda de objetivo.';
        directives = [
          hasFrontline || hasEngage
            ? 'Agrupa para forzar peleas por Dragón/Barón aprovechando tu línea frontal.'
            : 'Presiona 2 líneas a la vez (1-3-1 o 4-1) y caza rotaciones en la jungla rival.',
          'Resetea 45 s antes del próximo objetivo para pelear siempre con ítems recién comprados.',
        ];
      } else {
        headline = 'Cierra con disciplina: una buena pelea alrededor de Barón o Dragón Ancestral define.';
        directives = [
          'No fuerces inhibidores sin oleadas sincronizadas ni sin visión de sus flancos.',
          'Juega unido a tu carry y transforma cada baja rival en torre o Barón inmediato.',
        ];
      }
    } else if (gameState === 'behind') {
      badge = 'DESVENTAJA · CÓMO REMONTAR';
      if (stage === 'early') {
        headline = 'Frena el snowball: cede súbditos peligrosos, defiende placas y espera powerspikes.';
        directives = [
          'Evita peleas forzadas en desventaja numérica; farmea seguro bajo torre y pide ayuda solo en ganks claros.',
          'Invierte en defensa temprana o componente clave antes de volver a intercambiar.',
        ];
      } else if (stage === 'mid') {
        headline = 'Alarga la partida y busca cazar recompensas aisladas (bounties) fuera de sus 5v5.';
        directives = [
          'Empuja líneas laterales solo hasta la mitad y limpia oleadas rápido para negar torres.',
          hasPick
            ? 'Prepara emboscadas con visión defensiva en su jungla para bajar al rival más fuerte.'
            : 'Defiende en equipo cerca de tus torres y cede objetivos menores si no pueden disputarse.',
        ];
      } else {
        headline = 'En late una sola pelea ganada remonta todo: paciencia, visión y cero errores solo.';
        directives = [
          'Espera a que el rival cometa un error de posición o se separe antes de iniciar.',
          hasScaling
            ? 'Protege al carry que escala y deja que decida las peleas alrededor de tu base o Barón.'
            : 'Juega compacto en torno a tu control de masas y enfoca al objetivo más vulnerable.',
        ];
      }
    } else {
      badge = 'PAREJO · BUSCAR VENTAJA';
      if (stage === 'early') {
        headline = 'Partida equilibrada: la prioridad de oleada y el primer reset definen el río.';
        directives = [
          'Gestiona oleadas para acompañar a tu jungla en escaramuzas de río.',
          'Aprovecha tu ventaja de back para volver a línea con mejor componente.',
        ];
      } else if (stage === 'mid') {
        headline = 'Rompe el empate ganando visión 45 s antes del siguiente Dragón o torre central.';
        directives = [
          hasFrontline && hasScaling
            ? 'Juega compacto 5v5: tu frontline y escalado ganan peleas frontales.'
            : 'Busca picks con ventaja numérica antes de comprometer el objetivo mayor.',
          'Presiona oleadas laterales antes de agruparte para obligar al rival a decidir.',
        ];
      } else {
        headline = 'Todo se decide por quién controla el área de Barón y quién inicia primero.';
        directives = [
          'No muestres tu posición solo en el mapa cuando Barón o Dragón estén vivos.',
          'Coordina resets simultáneos con tu equipo para llegar con ítems y maná completo.',
        ];
      }
    }
  }

  // Ally Analysis
  let pure1v9 = false;
  let winConditionTitle = 'Tempo y control de mapa';
  let carryHighlight: TabHudSnapshot['allySynergy']['carryHighlight'] = null;
  const tips: string[] = [];

  if (hudMode === 'soloq') {
    const otherAllies = live.allies
      .filter((a) => !a.isActivePlayer)
      .map((p) => ({
        player: p,
        score: p.kills * 2.2 + p.assists * 0.8 - p.deaths * 1.6,
      }))
      .sort((a, b) => b.score - a.score);

    const bestOther = otherAllies[0];
    const hasReliableAlly = Boolean(
      bestOther &&
        bestOther.score >= 2.5 &&
        bestOther.player.kills + bestOther.player.assists > bestOther.player.deaths * 1.2
    );

    const mePlayer = live.allies.find((a) => a.isActivePlayer) || live.allies[0];

    if (hasReliableAlly && bestOther) {
      pure1v9 = false;
      winConditionTitle = 'Dúo de carry en Solo Q';
      const p = bestOther.player;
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
    if (hasReliableAlly && bestOther) {
      tips.push(`Sincroniza tu reset y objetivos con ${bestOther.player.championName}.`);
    } else {
      tips.push('Busca 2 oleadas libres + campamento antes de cualquier pelea incierta.');
    }
  } else {
    const scoredAllies = live.allies
      .map((p) => ({
        player: p,
        score:
          p.kills * 2.2 + p.assists * 0.9 - p.deaths * 1.4 + p.creepScore * 0.02 + p.level * 0.8,
      }))
      .sort((a, b) => b.score - a.score);

    const topAlly = scoredAllies[0]?.player ?? null;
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

  // Enemy Counters
  const threats: TabEnemyCounter[] = ab.enemyThreats.slice(0, 3).map((t) => {
    const tMeta = resolveChampion(t.championName, { warn: false });
    const built = buildEnemyCounterTip(
      tMeta?.tags || [],
      tMeta?.archetype || '',
      t.damageType,
      t.threatLevel,
      t.kda,
      playerMeta
    );
    return {
      championName: t.championName,
      iconUrl: t.iconUrl,
      kda: t.kda,
      level: t.level,
      threatLevel: t.threatLevel,
      damageType: t.damageType,
      counterTip: built.tip,
      recommendedItem: built.recommendedItem,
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
    },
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

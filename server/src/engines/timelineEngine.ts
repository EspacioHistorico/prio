import type {
  DataSource,
  DeathMarker,
  GoldLeakPoint,
  MatchSummary,
  MissionCard,
  QueueGroup,
  Role,
  TiltAnalysis,
  TimelineAutopsy,
  TurningPoint,
} from '../../../shared/types.js';
import { getChampionIconUrl } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';
import { analyzeMacro } from './macroAutopsyEngine.js';

export interface RiotMatchParticipant {
  puuid: string;
  championName: string;
  teamPosition?: string;
  win: boolean;
  kills: number;
  deaths: number;
  assists: number;
  totalMinionsKilled: number;
  neutralMinionsKilled: number;
  participantId: number;
  teamId: number;
  gameEndedInEarlySurrender?: boolean;
}

export interface RiotMatchDetail {
  metadata: { matchId: string };
  info: {
    gameDuration: number;
    gameCreation?: number;
    mapId?: number;
    queueId?: number;
    participants: RiotMatchParticipant[];
  };
}

export interface RiotTimelineEvent {
  type: string;
  timestamp: number;
  killerId?: number;
  killerTeamId?: number;
  victimId?: number;
  assistingParticipantIds?: number[];
  monsterType?: string;
  monsterSubType?: string;
  buildingType?: string;
  teamId?: number;
  laneType?: string;
  towerType?: string;
  position?: { x: number; y: number };
}

export interface RiotTimelineFrame {
  timestamp: number;
  participantFrames: Record<
    string,
    {
      participantId: number;
      totalGold: number;
      xp: number;
      minionsKilled: number;
      jungleMinionsKilled: number;
    }
  >;
  events: RiotTimelineEvent[];
}

export interface RiotTimelineData {
  info: {
    frames: RiotTimelineFrame[];
  };
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getTargetGoldCurvePerMin(targetElo: string): number {
  const lower = (targetElo || '').toLowerCase();
  if (lower.includes('master') || lower.includes('challenger')) return 445;
  if (lower.includes('diamante')) return 420;
  if (lower.includes('esmeralda')) return 395;
  if (lower.includes('platino')) return 375;
  if (lower.includes('oro')) return 355;
  return 340;
}

function labelObjective(ev: RiotTimelineEvent): string | null {
  switch (ev.monsterType) {
    case 'BARON_NASHOR':
      return 'Barón Nashor';
    case 'RIFTHERALD':
      return 'Heraldo de la Grieta';
    case 'HORDE':
      return 'Larvas del Vacío';
    case 'DRAGON': {
      const sub = (ev.monsterSubType || '').toUpperCase();
      if (sub.includes('ELDER')) return 'Dragón Ancestral';
      if (sub.includes('FIRE')) return 'Dragón Infernal';
      if (sub.includes('WATER')) return 'Dragón de los Océanos';
      if (sub.includes('EARTH')) return 'Dragón de las Montañas';
      if (sub.includes('AIR')) return 'Dragón de las Nubes';
      if (sub.includes('HEXTECH')) return 'Dragón Hextech';
      if (sub.includes('CHEMTECH')) return 'Dragón Quimtech';
      return 'Dragón';
    }
    default:
      return null;
  }
}

export function analyzeTiltPatternsFromSummaries(matches: MatchSummary[]): TiltAnalysis {
  // Solo SoloQ y Flex, excluyendo remakes
  const ranked = matches
    .filter(
      (m) =>
        (m.queueGroup === 'ranked_solo' || m.queueGroup === 'ranked_flex') &&
        m.result !== 'REMAKE'
    )
    .slice()
    .sort((a, b) => Date.parse(b.playedAt) - Date.parse(a.playedAt));

  if (ranked.length === 0) {
    return {
      status: 'optimal',
      recentStreak: 0,
      winrateAfterLoss: null,
      winrateOptimal: null,
      gamesAfterLoss: 0,
      gamesAfterWin: 0,
      lpGuardMessage: 'Sin partidas clasificatorias suficientes aún para analizar rachas.',
      insights: [],
    };
  }

  // Racha actual (se corta si pasan > 24 h entre dos partidas consecutivas)
  const MAX_GAP_MS = 24 * 60 * 60 * 1000;
  const firstWin = ranked[0].result === 'WIN';
  let streak = 1;
  for (let i = 1; i < ranked.length; i++) {
    const gap = Date.parse(ranked[i - 1].playedAt) - Date.parse(ranked[i].playedAt);
    if (gap > MAX_GAP_MS) break;
    const isWin = ranked[i].result === 'WIN';
    if (isWin === firstWin) streak += 1;
    else break;
  }
  const recentStreak = firstWin ? streak : -streak;

  // Winrate tras derrota vs tras victoria (orden cronológico)
  const chronological = [...ranked].reverse();
  let gamesAfterLoss = 0;
  let winsAfterLoss = 0;
  let gamesAfterWin = 0;
  let winsAfterWin = 0;

  for (let i = 1; i < chronological.length; i++) {
    const prev = chronological[i - 1].result === 'WIN';
    const curr = chronological[i].result === 'WIN';
    if (!prev) {
      gamesAfterLoss += 1;
      if (curr) winsAfterLoss += 1;
    } else {
      gamesAfterWin += 1;
      if (curr) winsAfterWin += 1;
    }
  }

  // Sin valores inventados: null si < 5 muestras
  const winrateAfterLoss =
    gamesAfterLoss >= 5 ? Math.round((winsAfterLoss / gamesAfterLoss) * 100) : null;
  const winrateOptimal =
    gamesAfterWin >= 5 ? Math.round((winsAfterWin / gamesAfterWin) * 100) : null;

  let status: TiltAnalysis['status'] = 'optimal';
  let lpGuardMessage = 'Buen ritmo en clasificatorias. Mantén foco en tu misión.';
  if (recentStreak <= -3 || (recentStreak <= -2 && winrateAfterLoss !== null && winrateAfterLoss < 38)) {
    status = 'tilt_risk';
    lpGuardMessage = `Descanso recomendado: ${Math.abs(recentStreak)} derrotas seguidas en las últimas 24 h.`;
  } else if (recentStreak === -2 || (winrateAfterLoss !== null && winrateAfterLoss < 40)) {
    status = 'caution';
    lpGuardMessage = 'Precaución: si encadenas otra derrota, considera pausar 20 minutos o ir a tu confort pick.';
  }

  const insights: string[] = [];
  if (winrateAfterLoss !== null && winrateOptimal !== null) {
    insights.push(
      `Tras una derrota ganas el ${winrateAfterLoss}% (${gamesAfterLoss} partidas) vs ${winrateOptimal}% tras victoria (${gamesAfterWin} partidas).`
    );
  } else if (gamesAfterLoss < 5) {
    insights.push('Aún faltan partidas tras derrota (mínimo 5) para calcular tu patrón real.');
  }

  if (recentStreak >= 3) {
    insights.push(`Racha activa de +${recentStreak} victorias en las últimas 24 h.`);
  } else if (recentStreak <= -2) {
    insights.push(`Racha activa de ${Math.abs(recentStreak)} derrotas en las últimas 24 h.`);
  }

  return {
    status,
    recentStreak,
    winrateAfterLoss,
    winrateOptimal,
    gamesAfterLoss,
    gamesAfterWin,
    lpGuardMessage,
    insights,
  };
}

export function analyzeTiltPatterns(
  recentMatches: RiotMatchDetail[],
  puuid: string
): TiltAnalysis {
  const summaries: MatchSummary[] = [];
  for (let i = 0; i < recentMatches.length; i++) {
    const m = recentMatches[i];
    const p = m.info.participants.find((part) => part.puuid === puuid);
    if (!p) continue;
    const isRm = Boolean(p.gameEndedInEarlySurrender) || (m.info.gameDuration || 0) < 300;
    const qId = m.info.queueId ?? 420;
    const qGroup: QueueGroup =
      qId === 420 ? 'ranked_solo' : qId === 440 ? 'ranked_flex' : qId === 450 ? 'aram' : 'normal';
    const createdMs = m.info.gameCreation ?? Date.now() - i * 35 * 60 * 1000;
    summaries.push({
      gameId: m.metadata.matchId.replace(/\D/g, '') || String(i),
      playedAt: new Date(createdMs).toISOString(),
      queueId: qId,
      queueGroup: qGroup,
      mapId: m.info.mapId ?? 11,
      championId: 0,
      championKey: p.championName,
      championName: p.championName,
      championIconUrl: '',
      role: (p.teamPosition as Role) || null,
      roleConfidence: 'high',
      result: isRm ? 'REMAKE' : p.win ? 'WIN' : 'LOSS',
      durationSec: m.info.gameDuration || 1800,
      kills: p.kills,
      deaths: p.deaths,
      assists: p.assists,
      cs: (p.totalMinionsKilled || 0) + (p.neutralMinionsKilled || 0),
      csPerMin: 0,
      visionScore: 0,
      physicalDamageToChampions: 0,
      magicDamageToChampions: 0,
      itemIds: [],
      source: 'riot_api',
    });
  }
  return analyzeTiltPatternsFromSummaries(summaries);
}

export function buildMissionFromAutopsy(params: {
  gameId: string;
  role: Role | null;
  deaths: DeathMarker[];
  csPerMin: number;
  targetElo: string;
}): MissionCard {
  const { gameId, role, deaths, csPerMin, targetElo } = params;
  const earlyDeaths = deaths.filter((d) => d.timestampSec < 360).length;
  const avoidableDeaths = deaths.filter((d) => d.avoidable).length;

  // Regla F2: Support (UTILITY) NUNCA recibe misión de CS
  if (role === 'UTILITY') {
    const targetDeaths = Math.max(3, deaths.length - 2);
    return {
      id: `surv-sup-${gameId}`,
      title: `Máximo ${targetDeaths} muertes en la partida`,
      target: targetDeaths,
      unit: 'muertes',
      why: `Como soporte, morir menos (${deaths.length} en esta partida) mantiene visión y peel clave.`,
      category: 'survival',
      sourceGameId: gameId,
    };
  }

  if (earlyDeaths >= 1) {
    return {
      id: `surv-early-${gameId}`,
      title: 'Sobrevive al early (0 muertes antes del min 6)',
      target: 0,
      unit: 'muertes tempranas',
      why: `Tuviste ${earlyDeaths} muerte(s) antes del minuto 6 que frenaron tu primer powerspike.`,
      category: 'survival',
      untilSec: 360,
      sourceGameId: gameId,
    };
  }

  // Regla F2: Jungla solo recibe CS si está bajo 5.0 (objetivo máx 6.0)
  if (role === 'JUNGLE') {
    if (csPerMin < 5.0) {
      const goal = Number(Math.min(6.0, csPerMin + 0.8).toFixed(1));
      return {
        id: `cs-jg-${gameId}`,
        title: `Sube tu farmeo de jungla a ${goal} CS/min`,
        target: goal,
        unit: 'CS/min',
        why: `Cerraste en ${csPerMin} CS/min; limpiar campamentos con ritmo evita quedarte atrás en nivel.`,
        category: 'cs',
        sourceGameId: gameId,
      };
    }
    const targetDeaths = Math.max(3, deaths.length - 1);
    return {
      id: `surv-jg-${gameId}`,
      title: `Máximo ${targetDeaths} muertes en la partida`,
      target: targetDeaths,
      unit: 'muertes',
      why: 'Como jungla, seguir vivo asegura Smite y presencia en cada objetivo.',
      category: 'survival',
      sourceGameId: gameId,
    };
  }

  if (csPerMin < 6.5) {
    const goal = Number(Math.min(7.5, Math.max(6.5, csPerMin + 1)).toFixed(1));
    return {
      id: `cs-target-${gameId}`,
      title: `Sube tu farmeo a ${goal} CS/min`,
      target: goal,
      unit: 'CS/min',
      why: `Cerraste en ${csPerMin} CS/min; cada +1 CS/min equivale a ~300g extra al minuto 15.`,
      category: 'cs',
      sourceGameId: gameId,
    };
  }

  if (avoidableDeaths >= 2) {
    return {
      id: `avoidable-${gameId}`,
      title: 'Máximo 3 muertes evitables',
      target: 3,
      unit: 'muertes',
      why: `Se detectaron ${avoidableDeaths} muertes antes del minuto 5.`,
      category: 'survival',
      sourceGameId: gameId,
    };
  }

  return {
    id: `tempo-${gameId}`,
    title: 'Mantén 7.0 CS/min constante',
    target: 7.0,
    unit: 'CS/min',
    why: `Buen ritmo general; sostener tu farmeo en mid-game ayuda a acercarte a ${targetElo}.`,
    category: 'cs',
    sourceGameId: gameId,
  };
}

export function analyzeTimeline(
  matchDetail: RiotMatchDetail,
  timelineData: RiotTimelineData,
  puuid: string,
  targetElo: string,
  recentMatches: RiotMatchDetail[] = [],
  source: DataSource = 'riot_api',
  options?: {
    queueGroup?: QueueGroup;
    playedAt?: string;
    tiltOverride?: TiltAnalysis;
  }
): TimelineAutopsy {
  const player =
    matchDetail.info.participants.find((p) => p.puuid === puuid) ||
    matchDetail.info.participants[0];
  const playerId = player.participantId;
  const participantById = new Map(matchDetail.info.participants.map((p) => [p.participantId, p]));
  const durationSec = matchDetail.info.gameDuration || 1800;
  const cs = (player.totalMinionsKilled || 0) + (player.neutralMinionsKilled || 0);
  const csPerMin = Number((cs / Math.max(1, durationSec / 60)).toFixed(1));
  const mapId = matchDetail.info.mapId ?? 11;
  const frames = timelineData?.info?.frames || [];
  const hasTimeline = mapId === 11 && frames.length > 0;
  const isRm = Boolean(player.gameEndedInEarlySurrender) || durationSec < 300;
  const playerRole = (['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].includes(
    (player.teamPosition || '').toUpperCase()
  )
    ? (player.teamPosition || '').toUpperCase()
    : null) as Role | null;

  const resolvedChamp = resolveChampion(player.championName, { warn: false });
  const championKey = resolvedChamp?.id || player.championName;
  const championName = resolvedChamp?.name || player.championName;

  // Buscar rival de línea real en el equipo contrario
  const laneOpponent = playerRole
    ? matchDetail.info.participants.find(
        (p) => p.teamId !== player.teamId && (p.teamPosition || '').toUpperCase() === playerRole
      ) || null
    : null;

  let referenceKind: TimelineAutopsy['referenceKind'] = 'none';
  let referenceChampion: string | null = null;
  const goldLeak: GoldLeakPoint[] = [];
  const deaths: DeathMarker[] = [];
  const candidateTurns: (TurningPoint & { magnitude: number })[] = [];

  if (hasTimeline) {
    const hasOpponentFrame =
      laneOpponent !== null &&
      frames.some((f) => Boolean(f.participantFrames?.[String(laneOpponent.participantId)]));

    if (hasOpponentFrame && laneOpponent) {
      referenceKind = 'lane_opponent';
      referenceChampion = resolveChampion(laneOpponent.championName, { warn: false })?.name || laneOpponent.championName;
    } else {
      referenceKind = 'estimate';
      referenceChampion = null;
    }

    const goldPerMinCurve = getTargetGoldCurvePerMin(targetElo);
    let prevDiff = 0;

    for (let i = 0; i < frames.length; i++) {
      const frame = frames[i];
      const minute = Math.round(frame.timestamp / 60000);
      const pFrame = frame.participantFrames?.[String(playerId)];
      if (pFrame && minute > 0) {
        const oppFrame =
          referenceKind === 'lane_opponent' && laneOpponent
            ? frame.participantFrames?.[String(laneOpponent.participantId)]
            : undefined;
        const referenceGold = oppFrame
          ? oppFrame.totalGold
          : Math.round(minute * goldPerMinCurve + 500);
        const diff = pFrame.totalGold - referenceGold;
        goldLeak.push({ minute, playerGold: pFrame.totalGold, referenceGold, diff });

        const swing = diff - prevDiff;
        if (Math.abs(swing) >= 750 && minute >= 4) {
          const refText =
            referenceKind === 'lane_opponent' && referenceChampion
              ? `tu rival (${referenceChampion})`
              : 'la referencia estimada';
          candidateTurns.push({
            timestampSec: Math.round(frame.timestamp / 1000),
            timeFormatted: formatTime(frame.timestamp / 1000),
            title: swing < 0 ? 'Caída fuerte de ventaja de oro' : 'Pico de ventaja de oro',
            impact: swing < 0 ? 'negative' : 'positive',
            goldSwing: swing,
            detail:
              swing < 0
                ? `Perdiste ${Math.abs(swing)}g frente a ${refText} en este minuto.`
                : `Sacaste +${swing}g frente a ${refText}. Buen tempo.`,
            magnitude: Math.abs(swing),
          });
        }
        prevDiff = diff;
      }

      for (const ev of frame.events || []) {
        const sec = Math.round(ev.timestamp / 1000);
        if (ev.type === 'CHAMPION_KILL' && ev.victimId === playerId) {
          const killer = ev.killerId ? participantById.get(ev.killerId) : undefined;
          const assistsCount = ev.assistingParticipantIds?.length || 0;
          const attackerCount = (killer ? 1 : 0) + assistsCount;

          let kind: DeathMarker['kind'];
          let reason: string;
          if (!killer) {
            kind = 'execution';
            reason = `Ejecutado (${formatTime(sec)}) sin campeón asesino.`;
          } else if (attackerCount === 1) {
            kind = 'solo_kill';
            reason = `Perdiste el 1v1 contra ${killer.championName}.`;
          } else if (attackerCount <= 3) {
            kind = 'gank';
            reason = `Muerte en gank/escaramuza (${attackerCount} rivales, ${killer.championName}).`;
          } else {
            kind = 'teamfight';
            reason = `Muerte en teamfight (${attackerCount} rivales).`;
          }

          // F2: avoidable es true SOLO antes del minuto 5
          const avoidable = sec < 300;
          deaths.push({
            x: ev.position?.x ?? 7400,
            y: ev.position?.y ?? 7400,
            timestampSec: sec,
            timeFormatted: formatTime(sec),
            kind,
            avoidable,
            killer: killer?.championName,
            reason,
          });
        }

        if (ev.type === 'ELITE_MONSTER_KILL') {
          const objName = labelObjective(ev);
          if (!objName) continue;
          const killer = ev.killerId ? participantById.get(ev.killerId) : undefined;
          const teamId = killer?.teamId ?? ev.killerTeamId;
          // F2: si no se conoce el equipo, OMITIR el evento (no asumir aliado)
          if (!teamId) continue;

          const isAlly = teamId === player.teamId;
          const magnitude =
            ev.monsterType === 'BARON_NASHOR'
              ? 1800
              : ev.monsterType === 'DRAGON'
                ? 1200
                : 900;

          candidateTurns.push({
            timestampSec: sec,
            timeFormatted: formatTime(sec),
            title: `${objName} ${isAlly ? 'asegurado' : 'cedido'}`,
            impact: isAlly ? 'positive' : 'negative',
            goldSwing: null, // No inventar oro para objetivos
            detail: isAlly
              ? 'Objetivo mayor a favor de tu equipo. Convierte la presión en torres.'
              : 'Objetivo mayor para el rival. Revisa tu posición 45s antes del spawn.',
            magnitude,
          });
        }
      }
    }
  }

  candidateTurns.sort((a, b) => b.magnitude - a.magnitude);
  const turningPoints: TurningPoint[] = [];
  for (const ct of candidateTurns) {
    if (turningPoints.some((tp) => Math.abs(tp.timestampSec - ct.timestampSec) < 120)) continue;
    turningPoints.push({
      timestampSec: ct.timestampSec,
      timeFormatted: ct.timeFormatted,
      title: ct.title,
      impact: ct.impact,
      goldSwing: ct.goldSwing,
      detail: ct.detail,
    });
    if (turningPoints.length >= 2) break;
  }

  const nextMission = buildMissionFromAutopsy({
    gameId: matchDetail.metadata.matchId,
    role: playerRole,
    deaths,
    csPerMin,
    targetElo,
  });

  const tiltAnalysis =
    options?.tiltOverride ??
    analyzeTiltPatterns(recentMatches.length > 0 ? recentMatches : [matchDetail], puuid);

  const qId = matchDetail.info.queueId ?? 420;
  const inferredQueue: QueueGroup =
    options?.queueGroup ??
    (qId === 420
      ? 'ranked_solo'
      : qId === 440
        ? 'ranked_flex'
        : qId === 450 || qId === 2400
          ? 'aram'
          : qId === 1700 || qId === 1710
            ? 'arena'
            : qId === 400 || qId === 430 || qId === 480 || qId === 490
              ? 'normal'
              : 'other');

  let macro: TimelineAutopsy['macro'] = null;
  if (hasTimeline && !isRm) {
    try {
      macro = analyzeMacro(matchDetail, timelineData, playerId);
    } catch (err) {
      console.warn('[Prio] macroAutopsyEngine error:', err);
      macro = null;
    }
  }

  return {
    matchId: matchDetail.metadata.matchId,
    championKey,
    championName,
    championIconUrl: getChampionIconUrl(championKey),
    queueGroup: inferredQueue,
    playedAt:
      options?.playedAt ||
      (matchDetail.info.gameCreation
        ? new Date(matchDetail.info.gameCreation).toISOString()
        : new Date().toISOString()),
    role: playerRole,
    result: isRm ? 'REMAKE' : player.win ? 'WIN' : 'LOSS',
    durationSec,
    kda: `${player.kills}/${player.deaths}/${player.assists}`,
    cs,
    csPerMin,
    targetElo,
    hasTimeline,
    referenceKind,
    referenceChampion,
    turningPoints,
    goldLeak,
    deaths,
    nextMission,
    tiltAnalysis,
    macro,
    source,
  };
}

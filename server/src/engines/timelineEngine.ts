import type {
  DeathMarker,
  GoldLeakPoint,
  MissionCard,
  TiltAnalysis,
  TimelineAutopsy,
  TurningPoint,
} from '../../../shared/types.js';
import { getChampionIconUrl } from '../ddragon.js';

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
}

export interface RiotMatchDetail {
  metadata: { matchId: string };
  info: {
    gameDuration: number;
    participants: RiotMatchParticipant[];
  };
}

export interface RiotTimelineEvent {
  type: string;
  timestamp: number;
  killerId?: number;
  victimId?: number;
  assistingParticipantIds?: number[];
  monsterType?: string;
  buildingType?: string;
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

export function analyzeTiltPatterns(
  recentMatches: RiotMatchDetail[],
  puuid: string
): TiltAnalysis {
  if (!recentMatches || recentMatches.length === 0) {
    return {
      status: 'optimal',
      recentStreak: 0,
      winrateAfterLoss: 50,
      winrateOptimal: 52,
      lpGuardMessage: 'Sin historial suficiente aún. Juega algunas partidas o activa el simulador.',
      insights: ['Conecta tu Riot API Key para detectar tus patrones de racha reales.'],
    };
  }

  // Ordenar asumiendo index 0 = más reciente
  const results = recentMatches
    .map((m) => m.info.participants.find((p) => p.puuid === puuid)?.win)
    .filter((w): w is boolean => typeof w === 'boolean');

  if (results.length === 0) {
    return {
      status: 'optimal',
      recentStreak: 0,
      winrateAfterLoss: 50,
      winrateOptimal: 50,
      lpGuardMessage: 'No se encontró tu PUUID en las partidas recientes.',
      insights: [],
    };
  }

  // Racha actual
  const first = results[0];
  let streak = 0;
  for (const r of results) {
    if (r === first) streak += 1;
    else break;
  }
  const recentStreak = first ? streak : -streak;

  // Winrate tras derrota vs tras victoria (recorriendo del pasado al presente)
  let afterLossGames = 0;
  let afterLossWins = 0;
  let afterWinGames = 0;
  let afterWinWins = 0;
  const chronological = [...results].reverse();
  for (let i = 1; i < chronological.length; i++) {
    const prev = chronological[i - 1];
    const curr = chronological[i];
    if (!prev) {
      afterLossGames += 1;
      if (curr) afterLossWins += 1;
    } else {
      afterWinGames += 1;
      if (curr) afterWinWins += 1;
    }
  }

  const winrateAfterLoss =
    afterLossGames > 0 ? Math.round((afterLossWins / afterLossGames) * 100) : 50;
  const winrateOptimal =
    afterWinGames > 0 ? Math.round((afterWinWins / afterWinGames) * 100) : 55;

  let status: TiltAnalysis['status'] = 'optimal';
  let lpGuardMessage = 'Mentalidad óptima para rankear. Sigue enfocado en tu 1 Misión.';
  if (recentStreak <= -3 || (recentStreak <= -2 && winrateAfterLoss < 38)) {
    status = 'tilt_risk';
    lpGuardMessage = `ALERTA LP GUARD: ${Math.abs(recentStreak)} derrotas seguidas. Descanso recomendado de 20 min antes de re-encolar.`;
  } else if (recentStreak === -2 || winrateAfterLoss < 40) {
    status = 'caution';
    lpGuardMessage = 'Precaución: tu winrate suele bajar tras encadenar derrotas. Juega solo tu confort pick.';
  }

  const insights: string[] = [];
  if (afterLossGames >= 2) {
    insights.push(
      `Tras una derrota ganas el ${winrateAfterLoss}% vs ${winrateOptimal}% cuando vienes de victoria.`
    );
  }
  if (recentStreak >= 3) {
    insights.push(`Estás en racha positiva (+${recentStreak}W). Aprovecha tu momento pero corta tras la primera derrota.`);
  } else if (recentStreak <= -2) {
    insights.push(`Racha actual de ${Math.abs(recentStreak)} derrotas. Evita experimentar campeones fuera de tu pool.`);
  }

  // Rendimiento por diversidad de campeones
  const champCounts = new Map<string, number>();
  for (const m of recentMatches) {
    const p = m.info.participants.find((part) => part.puuid === puuid);
    if (p) champCounts.set(p.championName, (champCounts.get(p.championName) || 0) + 1);
  }
  if (champCounts.size >= 6 && recentMatches.length <= 10) {
    insights.push(`Usaste ${champCounts.size} campeones distintos en tus últimas ${recentMatches.length} partidas. Reducir tu pool a 3 sube tu consistencia.`);
  }

  return {
    status,
    recentStreak,
    winrateAfterLoss,
    winrateOptimal,
    lpGuardMessage,
    insights,
  };
}

export function analyzeTimeline(
  matchDetail: RiotMatchDetail,
  timelineData: RiotTimelineData,
  puuid: string,
  targetElo: string,
  recentMatches: RiotMatchDetail[] = [],
  source: 'riot_api' | 'lcu_local' | 'simulator' = 'riot_api'
): TimelineAutopsy {
  const player = matchDetail.info.participants.find((p) => p.puuid === puuid) || matchDetail.info.participants[0];
  const playerId = player.participantId;
  const participantById = new Map(matchDetail.info.participants.map((p) => [p.participantId, p]));
  const durationSec = matchDetail.info.gameDuration || 1800;
  const cs = (player.totalMinionsKilled || 0) + (player.neutralMinionsKilled || 0);
  const csPerMin = Number((cs / Math.max(1, durationSec / 60)).toFixed(1));

  const goldPerMinCurve = getTargetGoldCurvePerMin(targetElo);
  const goldLeak: GoldLeakPoint[] = [];
  const deaths: DeathMarker[] = [];
  const candidateTurns: (TurningPoint & { magnitude: number })[] = [];

  let prevDiff = 0;
  for (let i = 0; i < timelineData.info.frames.length; i++) {
    const frame = timelineData.info.frames[i];
    const minute = Math.round(frame.timestamp / 60000);
    const pFrame = frame.participantFrames[String(playerId)];
    if (pFrame && minute > 0) {
      const targetGold = Math.round(minute * goldPerMinCurve + 500);
      const diff = pFrame.totalGold - targetGold;
      goldLeak.push({ minute, playerGold: pFrame.totalGold, targetEloGold: targetGold, diff });

      const swing = diff - prevDiff;
      if (Math.abs(swing) >= 750 && minute >= 4) {
        candidateTurns.push({
          timestampSec: Math.round(frame.timestamp / 1000),
          timeFormatted: formatTime(frame.timestamp / 1000),
          title: swing < 0 ? 'Caída fuerte de ventaja de oro' : 'Pico de ventaja de oro',
          impact: swing < 0 ? 'negative' : 'positive',
          goldSwing: swing,
          detail:
            swing < 0
              ? `Perdiste ${Math.abs(swing)}g respecto a la curva de ${targetElo} en este minuto. Revisa qué pelea o back fallaste.`
              : `Sacaste +${swing}g respecto a la curva objetivo. Buen tempo y cobro de recursos.`,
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
        const earlyDeath = sec < 300;
        const soloCatch = assistsCount === 0;
        const avoidable = earlyDeath || soloCatch;
        deaths.push({
          x: ev.position?.x ?? 7400,
          y: ev.position?.y ?? 7400,
          timestampSec: sec,
          timeFormatted: formatTime(sec),
          avoidable,
          killer: killer?.championName,
          reason: earlyDeath
            ? `Muerte temprana (${formatTime(sec)}) antes del minuto 5${killer ? ` vs ${killer.championName}` : ''}.`
            : soloCatch
              ? `Atrapado solo sin asistencias cerca${killer ? ` (${killer.championName})` : ''}.`
              : `Muerte en escaramuza/teamfight (${assistsCount + 1} rivales).`,
        });
      }

      if (ev.type === 'ELITE_MONSTER_KILL' && (ev.monsterType === 'BARON_NASHOR' || ev.monsterType === 'DRAGON')) {
        const killer = ev.killerId ? participantById.get(ev.killerId) : undefined;
        const isAlly = killer ? killer.teamId === player.teamId : true;
        candidateTurns.push({
          timestampSec: sec,
          timeFormatted: formatTime(sec),
          title: `${ev.monsterType === 'BARON_NASHOR' ? 'Barón Nashor' : 'Dragón'} ${isAlly ? 'asegurado' : 'cedido'}`,
          impact: isAlly ? 'positive' : 'negative',
          goldSwing: isAlly ? 1100 : -1100,
          detail: isAlly
            ? 'Objetivo mayor a favor de tu equipo. Convierte la presión en torres.'
            : 'Objetivo mayor para el rival. Revisa tu posición 45s antes del spawn.',
          magnitude: ev.monsterType === 'BARON_NASHOR' ? 1800 : 1200,
        });
      }
    }
  }

  // Seleccionar los 2 puntos de quiebre más determinantes (separados al menos 2 min)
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

  // Elegir 1 sola Misión accionable basada en el mayor defecto real
  const earlyDeaths = deaths.filter((d) => d.timestampSec < 360).length;
  const avoidableDeaths = deaths.filter((d) => d.avoidable).length;
  let nextMission: MissionCard;

  if (earlyDeaths >= 1) {
    nextMission = {
      id: `surv-early-${Date.now()}`,
      title: 'Sobrevive al early (0 muertes antes del min 6)',
      target: 0,
      unit: 'muertes tempranas',
      why: `Tuviste ${earlyDeaths} muerte(s) temprana(s) que frenaron tu primer powerspike.`,
      category: 'survival',
    };
  } else if (csPerMin < 6.5) {
    const goal = Number(Math.min(7.5, Math.max(6.5, csPerMin + 1)).toFixed(1));
    nextMission = {
      id: `cs-target-${Date.now()}`,
      title: `Sube tu farmeo a ${goal} CS/min`,
      target: goal,
      unit: 'CS/min',
      why: `Cerraste en ${csPerMin} CS/min; cada +1 CS/min equivale a ~300g extra al minuto 15.`,
      category: 'cs',
    };
  } else if (avoidableDeaths >= 2) {
    nextMission = {
      id: `avoidable-${Date.now()}`,
      title: 'Máximo 3 muertes evitables',
      target: 3,
      unit: 'muertes',
      why: `Se detectaron ${avoidableDeaths} muertes evitables (solo o fuera de posición).`,
      category: 'survival',
    };
  } else {
    nextMission = {
      id: `tempo-${Date.now()}`,
      title: 'Mantén 7.0 CS/min constante',
      target: 7.0,
      unit: 'CS/min',
      why: `Buen ritmo general; sostener tu farmeo en mid-game asegura ventaja contra ${targetElo}.`,
      category: 'cs',
    };
  }

  const tiltAnalysis = analyzeTiltPatterns(
    recentMatches.length > 0 ? recentMatches : [matchDetail],
    puuid
  );

  return {
    matchId: matchDetail.metadata.matchId,
    championName: player.championName,
    championIconUrl: getChampionIconUrl(player.championName),
    role: player.teamPosition || 'MIDDLE',
    result: player.win ? 'WIN' : 'LOSS',
    durationSec,
    kda: `${player.kills}/${player.deaths}/${player.assists}`,
    cs,
    csPerMin,
    targetElo,
    turningPoints,
    goldLeak,
    deaths,
    nextMission,
    tiltAnalysis,
    source,
  };
}

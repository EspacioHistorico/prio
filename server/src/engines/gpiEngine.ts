import type {
  GpiAxis,
  GpiProfile,
  MatchSummary,
  Role,
  TimelineAutopsy,
} from '../../../shared/types.js';

function clampScore(v: number): number {
  return Math.max(10, Math.min(100, Math.round(v)));
}

function tierFromOverall(score: number): string {
  if (score >= 88) return 'Retador';
  if (score >= 80) return 'Maestro';
  if (score >= 72) return 'Diamante';
  if (score >= 64) return 'Esmeralda';
  if (score >= 56) return 'Platino';
  if (score >= 48) return 'Oro';
  if (score >= 38) return 'Plata';
  return 'Bronce';
}

export function computeGpiProfile(matches: MatchSummary[], primaryRole: Role = 'MIDDLE'): GpiProfile {
  const valid = matches.filter((m) => m.result !== 'REMAKE');
  if (valid.length === 0) {
    const emptyAxes: GpiAxis[] = [
      { id: 'farming', label: 'Farmeo', score: 50, detail: 'Sin partidas registradas' },
      { id: 'vision', label: 'Visión', score: 50, detail: 'Sin partidas registradas' },
      { id: 'fighting', label: 'Peleas', score: 50, detail: 'Sin partidas registradas' },
      { id: 'objectives', label: 'Objetivos', score: 50, detail: 'Sin partidas registradas' },
      { id: 'survivability', label: 'Supervivencia', score: 50, detail: 'Sin partidas registradas' },
      { id: 'consistency', label: 'Consistencia', score: 50, detail: 'Sin partidas registradas' },
    ];
    return {
      overall: 50,
      tierLabel: 'Sin datos',
      axes: emptyAxes,
      strongest: '—',
      weakest: '—',
      sampleSize: 0,
    };
  }

  const n = valid.length;
  const avgCsMin = valid.reduce((s, m) => s + m.csPerMin, 0) / n;
  const avgVisionMin =
    valid.reduce((s, m) => s + m.visionScore / Math.max(1, m.durationSec / 60), 0) / n;
  const avgKda =
    valid.reduce((s, m) => s + (m.kills + m.assists) / Math.max(1, m.deaths), 0) / n;
  const avgDeaths = valid.reduce((s, m) => s + m.deaths, 0) / n;
  const winRate = valid.filter((m) => m.result === 'WIN').length / n;

  const isSupport = primaryRole === 'UTILITY';
  const farmScore = isSupport
    ? clampScore(45 + avgCsMin * 16)
    : clampScore((avgCsMin / 8.0) * 100);
  const visionScore = clampScore(isSupport ? (avgVisionMin / 2.0) * 100 : (avgVisionMin / 1.1) * 100);
  const fightingScore = clampScore(30 + avgKda * 16);
  const objectivesScore = clampScore(30 + winRate * 62);
  const survivalScore = clampScore(100 - avgDeaths * 9.5);

  const kdaList = valid.map((m) => (m.kills + m.assists) / Math.max(1, m.deaths));
  const variance = kdaList.reduce((s, x) => s + Math.pow(x - avgKda, 2), 0) / n;
  const stdDev = Math.sqrt(variance);
  const consistencyScore = clampScore(92 - stdDev * 16);

  const axes: GpiAxis[] = [
    { id: 'farming', label: 'Farmeo', score: farmScore, detail: `${avgCsMin.toFixed(1)} CS/min` },
    { id: 'vision', label: 'Visión', score: visionScore, detail: `${avgVisionMin.toFixed(2)} vis/min` },
    { id: 'fighting', label: 'Peleas', score: fightingScore, detail: `${avgKda.toFixed(2)} KDA` },
    { id: 'objectives', label: 'Objetivos', score: objectivesScore, detail: `${Math.round(winRate * 100)}% WR` },
    { id: 'survivability', label: 'Supervivencia', score: survivalScore, detail: `${avgDeaths.toFixed(1)} muertes` },
    { id: 'consistency', label: 'Consistencia', score: consistencyScore, detail: `±${stdDev.toFixed(1)} KDA` },
  ];

  const sorted = [...axes].sort((a, b) => b.score - a.score);
  const overall = Math.round(axes.reduce((s, a) => s + a.score, 0) / axes.length);

  return {
    overall,
    tierLabel: tierFromOverall(overall),
    axes,
    strongest: sorted[0].label,
    weakest: sorted[sorted.length - 1].label,
    sampleSize: n,
  };
}

export function computeSingleMatchGpi(autopsy: TimelineAutopsy): GpiProfile {
  const mins = Math.max(1, autopsy.durationSec / 60);
  const [kills, deaths, assists] = (autopsy.kda || '0/0/0').split('/').map((x) => Number(x) || 0);
  const csPerMin = autopsy.csPerMin || 0;
  const kda = (kills + assists) / Math.max(1, deaths);
  const isSupp = autopsy.role === 'UTILITY';

  const axes: GpiAxis[] = [
    {
      id: 'farming',
      label: 'Farmeo',
      score: isSupp ? 72 : clampScore((csPerMin / 8.0) * 100),
      detail: `${csPerMin.toFixed(1)} CS/min`,
    },
    {
      id: 'vision',
      label: 'Visión',
      score: clampScore(isSupp ? 78 : 62),
      detail: 'Estimado de partida',
    },
    {
      id: 'fighting',
      label: 'Peleas',
      score: clampScore(32 + kda * 15),
      detail: `${kills}/${deaths}/${assists}`,
    },
    {
      id: 'objectives',
      label: 'Objetivos',
      score: clampScore(autopsy.result === 'WIN' ? 80 : 48),
      detail: `${mins.toFixed(0)} min · ${autopsy.result === 'WIN' ? 'Victoria' : 'Derrota'}`,
    },
    {
      id: 'survivability',
      label: 'Supervivencia',
      score: clampScore(100 - deaths * 10),
      detail: `${deaths} muertes`,
    },
    {
      id: 'consistency',
      label: 'Consistencia',
      score: clampScore(autopsy.macro?.verdicts?.objectives === 'solid' ? 82 : 58),
      detail: 'Lectura macro',
    },
  ];
  const sorted = [...axes].sort((a, b) => b.score - a.score);
  const overall = Math.round(axes.reduce((s, a) => s + a.score, 0) / axes.length);
  return {
    overall,
    tierLabel: tierFromOverall(overall),
    axes,
    strongest: sorted[0].label,
    weakest: sorted[sorted.length - 1].label,
    sampleSize: 1,
  };
}

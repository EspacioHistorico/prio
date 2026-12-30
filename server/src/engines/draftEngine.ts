import type {
  ChampSelectState,
  CompAnalysis,
  DraftAnalysisResult,
  DraftRecommendation,
  Role,
  UserConfig,
} from '../../../shared/types.js';
import { getChampionIconUrl } from '../ddragon.js';
import { getAllCuratedChampions, getChampionMeta, type ChampionMeta } from './championMeta.js';

function analyzeTeamComp(allyNames: string[]): CompAnalysis {
  let adScore = 0;
  let apScore = 0;
  let frontlineCount = 0;
  let ccScore = 0;
  let scalingScore = 0;

  for (const name of allyNames) {
    if (!name) continue;
    const meta = getChampionMeta(name);
    if (meta.damageType === 'AD') adScore += 1;
    else if (meta.damageType === 'AP') apScore += 1;
    else {
      adScore += 0.5;
      apScore += 0.5;
    }
    if (meta.tags.includes('frontline')) frontlineCount += 1;
    if (meta.tags.includes('heavyCC')) ccScore += 25;
    else if (meta.archetype === 'engage' || meta.archetype === 'mage') ccScore += 10;
    if (meta.tags.includes('scaling')) scalingScore += 25;
    else if (meta.tags.includes('earlyDominant')) scalingScore += 10;
    else scalingScore += 15;
  }

  const totalDmg = Math.max(1, adScore + apScore);
  const adPct = Math.round((adScore / totalDmg) * 100);
  const apPct = 100 - adPct;
  const frontlineScore = Math.min(100, frontlineCount * 40);
  const finalCC = Math.min(100, ccScore);
  const finalScaling = Math.min(100, scalingScore);

  const warnings: string[] = [];
  if (allyNames.length >= 2) {
    if (adPct >= 75) {
      warnings.push(`Composición ${adPct}% AD: el rival puede apilar armadura con gran valor. Prioriza daño mágico (AP).`);
    } else if (apPct >= 75) {
      warnings.push(`Composición ${apPct}% AP: el rival puede comprar Resistencia Mágica barata. Prioriza daño físico (AD).`);
    }
    if (frontlineScore < 40 && allyNames.length >= 3) {
      warnings.push('Sin frontline clara: busca CC confiable o peleas cortas sin extender teamfights.');
    }
    if (finalCC < 35 && allyNames.length >= 3) {
      warnings.push('Bajo control de masas (CC): será difícil frenar asesinos o divers enemigos.');
    }
  }

  return {
    adPct,
    apPct,
    frontlineScore,
    ccScore: finalCC,
    scalingScore: finalScaling,
    warnings,
  };
}

function scoreCandidate(
  candidate: ChampionMeta,
  inUserPool: boolean,
  playerRole: Role,
  comp: CompAnalysis,
  enemies: ChampionMeta[]
): { score: number; teamNeedFilled: string; rationale: string; winConditionTag: string } {
  let score = 58;
  const reasons: string[] = [];
  let teamNeedFilled = 'Sinergia equilibrada';
  let winConditionTag = 'Control de línea';

  if (inUserPool) {
    score += 18;
  }

  if (candidate.roles.includes(playerRole)) {
    score += 10;
  } else {
    score -= 12;
  }

  // Balance de daño faltante
  if (comp.adPct >= 75 && candidate.damageType === 'AP') {
    score += 16;
    teamNeedFilled = 'Aporta daño AP necesario';
    reasons.push(`balancea tu equipo (${comp.adPct}% AD) con daño mágico`);
  } else if (comp.apPct >= 75 && candidate.damageType === 'AD') {
    score += 16;
    teamNeedFilled = 'Aporta daño AD necesario';
    reasons.push(`balancea tu equipo (${comp.apPct}% AP) con daño físico`);
  }

  // Frontline / CC
  if (comp.frontlineScore < 40 && candidate.tags.includes('frontline')) {
    score += 10;
    teamNeedFilled = 'Cubre falta de Frontline';
    reasons.push('da aguante frontal en peleas de objetivos');
  }
  if (comp.ccScore < 45 && candidate.tags.includes('heavyCC')) {
    score += 9;
    if (teamNeedFilled === 'Sinergia equilibrada') teamNeedFilled = 'Aporta CC clave';
    reasons.push('suma CC confiable para asegurar picks');
  }

  // Respuestas contra amenazas enemigas
  const enemyHasDive = enemies.some((e) => e.tags.includes('dive') || e.tags.includes('assassin'));
  const enemyHasHeal = enemies.some((e) => e.tags.includes('heavyHeal'));
  const enemyHasTank = enemies.some((e) => e.tags.includes('frontline'));

  if (enemyHasDive && candidate.tags.includes('heavyCC')) {
    score += 8;
    reasons.push('frena saltos de asesinos/divers enemigos');
    winConditionTag = 'Anti-Dive + Peel';
  }
  if (enemyHasTank && (candidate.tags.includes('antiTank') || candidate.tags.includes('scaling'))) {
    score += 6;
    winConditionTag = 'Escalado vs Tanques';
  }
  if (enemyHasHeal && candidate.tags.includes('poke')) {
    score += 5;
    reasons.push('aplica Cortacuras fácil desde distancia');
  }
  if (candidate.tags.includes('earlyDominant') && !enemyHasDive) {
    winConditionTag = 'Prio Early + Roam';
  } else if (candidate.tags.includes('scaling') && winConditionTag === 'Control de línea') {
    winConditionTag = 'Escalado Mid/Late';
  }

  const finalScore = Math.max(40, Math.min(99, Math.round(score)));
  const poolLabel = inUserPool ? 'De tu pool.' : 'Sugerencia extra.';
  const rationale =
    reasons.length > 0
      ? `${poolLabel} ${reasons[0].charAt(0).toUpperCase() + reasons[0].slice(1)}${reasons[1] ? ` y ${reasons[1]}` : ''}.`
      : `${poolLabel} Pick sólido en ${playerRole} con buen encaje en tu composición.`;

  return { score: finalScore, teamNeedFilled, rationale, winConditionTag };
}

export function analyzeDraft(
  champSelect: ChampSelectState,
  config: UserConfig
): DraftAnalysisResult {
  const playerRole = champSelect.playerRole || config.primaryRole || 'MIDDLE';
  const allyNames = champSelect.allies
    .filter((a) => !a.isPlayer && a.championName)
    .map((a) => a.championName);
  const enemyNames = champSelect.enemies
    .filter((e) => e.championName)
    .map((e) => e.championName);
  const unavailable = new Set(
    [...allyNames, ...enemyNames, ...champSelect.bans]
      .filter(Boolean)
      .map((n) => n.toLowerCase())
  );

  const compAnalysis = analyzeTeamComp(allyNames);
  const enemyMetas = enemyNames.map((n) => getChampionMeta(n));

  const seen = new Set<string>();
  const candidates: { meta: ChampionMeta; inUserPool: boolean }[] = [];

  for (const name of config.championPool) {
    const meta = getChampionMeta(name, playerRole);
    const key = meta.id.toLowerCase();
    if (seen.has(key) || unavailable.has(key) || unavailable.has(meta.name.toLowerCase())) continue;
    seen.add(key);
    candidates.push({ meta, inUserPool: true });
  }

  // Si hay menos de 3 picks viables en el pool del usuario, completar con meta curada del rol
  if (candidates.length < 3) {
    for (const meta of getAllCuratedChampions()) {
      const key = meta.id.toLowerCase();
      if (!meta.roles.includes(playerRole)) continue;
      if (seen.has(key) || unavailable.has(key) || unavailable.has(meta.name.toLowerCase())) continue;
      seen.add(key);
      candidates.push({ meta, inUserPool: false });
      if (candidates.length >= 6) break;
    }
  }

  const recommendations: DraftRecommendation[] = candidates
    .map(({ meta, inUserPool }) => {
      const scored = scoreCandidate(meta, inUserPool, playerRole, compAnalysis, enemyMetas);
      return {
        champId: meta.key,
        champName: meta.name,
        score: scored.score,
        inUserPool,
        laneFit: meta.roles.includes(playerRole) ? `${playerRole} principal` : `${meta.roles[0]} flex`,
        teamNeedFilled: scored.teamNeedFilled,
        rationale: scored.rationale,
        winConditionTag: scored.winConditionTag,
        runePage: {
          ...meta.defaultRunes,
          name: `Prio - ${meta.name}`,
        },
        iconUrl: getChampionIconUrl(meta.id),
      };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  const summary =
    recommendations.length > 0
      ? `Prioridad #1: ${recommendations[0].champName} (${recommendations[0].score}/100) — ${recommendations[0].teamNeedFilled}.`
      : 'Esperando selecciones en Champ Select para calcular tu mejor pick.';

  return { compAnalysis, recommendations, summary };
}

import type {
  ChampionPersonalStats,
  ChampSelectState,
  CompAnalysis,
  DraftAnalysisResult,
  DraftRecommendation,
  Role,
  UserConfig,
} from '../../../shared/types.js';
import { getChampionIconUrl, getChampionSplashUrl } from '../ddragon.js';
import {
  getChampionsForRole,
  resolveChampion,
  selectChampionVariant,
  type ChampionMeta,
} from './championMeta.js';

export function computePersonalBonus(stats: ChampionPersonalStats | null): number {
  if (!stats || stats.games < 5) return 0;
  const raw = Math.round((stats.adjustedWinrate - 0.5) * 40);
  return Math.max(-6, Math.min(6, raw));
}

function analyzeTeamComp(allyMetas: ChampionMeta[]): CompAnalysis {
  let adScore = 0;
  let apScore = 0;
  let frontlineCount = 0;
  let ccScore = 0;
  let scalingScore = 0;

  for (const meta of allyMetas) {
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
  if (allyMetas.length >= 2) {
    if (adPct >= 75) {
      warnings.push(`Composición ${adPct}% AD: el rival puede apilar armadura con gran valor. Prioriza daño mágico (AP).`);
    } else if (apPct >= 75) {
      warnings.push(`Composición ${apPct}% AP: el rival puede comprar Resistencia Mágica barata. Prioriza daño físico (AD).`);
    }
    if (frontlineScore < 40 && allyMetas.length >= 3) {
      warnings.push('Sin frontline clara: busca CC confiable o peleas cortas sin extender teamfights.');
    }
    if (finalCC < 35 && allyMetas.length >= 3) {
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
  playedInRole: boolean,
  playerRole: Role,
  comp: CompAnalysis,
  enemies: ChampionMeta[],
  personalBonus: number,
  personal: ChampionPersonalStats | null,
  zenMode: boolean
): { score: number; teamNeedFilled: string; rationale: string; winConditionTag: string } {
  let score = 58;
  const reasons: string[] = [];
  let teamNeedFilled = 'Sinergia equilibrada';
  let winConditionTag = 'Control de línea';

  if (inUserPool) {
    score += 18;
  } else if (playedInRole) {
    score += 10;
  }

  if (candidate.roles.includes(playerRole)) {
    score += 10;
  } else {
    score -= 12;
  }

  if (comp.adPct >= 75 && candidate.damageType === 'AP') {
    score += 16;
    teamNeedFilled = 'Aporta daño AP necesario';
    reasons.push(`balancea tu equipo (${comp.adPct}% AD) con daño mágico`);
  } else if (comp.apPct >= 75 && candidate.damageType === 'AD') {
    score += 16;
    teamNeedFilled = 'Aporta daño AD necesario';
    reasons.push(`balancea tu equipo (${comp.apPct}% AP) con daño físico`);
  }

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

  // Bono personal acotado a ±6 (el historial desempata, no manda sobre la composición)
  score += personalBonus;

  const finalScore = Math.max(40, Math.min(99, Math.round(score)));
  const poolLabel = inUserPool ? 'De tu pool.' : 'Sugerencia extra.';
  let personalNote = '';
  if (personal && personal.games >= 5) {
    const isNegativeRecord = personal.losses > personal.wins;
    if (!(zenMode && isNegativeRecord)) {
      personalNote = ` Tu récord: ${personal.wins}–${personal.losses}.`;
    }
  }

  const rationale =
    reasons.length > 0
      ? `${poolLabel} ${reasons[0].charAt(0).toUpperCase() + reasons[0].slice(1)}${reasons[1] ? ` y ${reasons[1]}` : ''}.${personalNote}`
      : `${poolLabel} Encaja bien en ${playerRole} con tu composición.${personalNote}`;

  return { score: finalScore, teamNeedFilled, rationale, winConditionTag };
}

export function analyzeDraft(
  champSelect: ChampSelectState,
  config: UserConfig,
  stats: ChampionPersonalStats[] = [],
  manualVariants?: Record<number, string>
): DraftAnalysisResult {
  const playerRole = champSelect.playerRole || config.primaryRole || 'MIDDLE';

  // Indexar stats prefiriendo las del rol actual sobre las generales (role === null)
  const roleStatsById = new Map<number, ChampionPersonalStats>();
  const anyStatsById = new Map<number, ChampionPersonalStats>();
  for (const s of stats) {
    if (s.role === playerRole) {
      roleStatsById.set(s.championId, s);
    } else if (s.role === null) {
      anyStatsById.set(s.championId, s);
    } else if (!anyStatsById.has(s.championId)) {
      anyStatsById.set(s.championId, s);
    }
  }

  const getPersonalStat = (champId: number): ChampionPersonalStats | null =>
    roleStatsById.get(champId) || anyStatsById.get(champId) || null;

  const allyMetas = champSelect.allies
    .filter((a) => !a.isPlayer && (a.championId || a.championName))
    .map((a) => resolveChampion(a.championId || a.championName, { warn: false }))
    .filter((m): m is ChampionMeta => m !== null);

  const enemyMetas = champSelect.enemies
    .filter((e) => e.championId || e.championName)
    .map((e) => resolveChampion(e.championId || e.championName, { warn: false }))
    .filter((m): m is ChampionMeta => m !== null);

  const unavailableIds = new Set<number>();
  const unavailableKeys = new Set<string>();
  const markUnavailable = (m: ChampionMeta | null) => {
    if (!m) return;
    if (m.key > 0) unavailableIds.add(m.key);
    unavailableKeys.add(m.id.toLowerCase());
  };

  for (const m of allyMetas) markUnavailable(m);
  for (const m of enemyMetas) markUnavailable(m);
  for (const ban of champSelect.bans) {
    markUnavailable(resolveChampion(ban, { warn: false }));
  }

  const compAnalysis = analyzeTeamComp(allyMetas);

  const seenKeys = new Set<string>();
  const candidates: { meta: ChampionMeta; inUserPool: boolean; playedInRole: boolean }[] = [];

  const isUnavailable = (m: ChampionMeta): boolean =>
    (m.key > 0 && unavailableIds.has(m.key)) || unavailableKeys.has(m.id.toLowerCase());

  const addCandidate = (
    meta: ChampionMeta | null,
    inUserPool: boolean,
    playedInRole = false
  ) => {
    if (!meta) return;
    const key = meta.id.toLowerCase();
    if (seenKeys.has(key) || isUnavailable(meta)) return;
    seenKeys.add(key);
    candidates.push({ meta, inUserPool, playedInRole });
  };

  // 1º Pool configurado por el usuario que SÍ corresponde al rol actual
  for (const ref of config.championPool) {
    const meta = resolveChampion(ref, { warn: false });
    if (meta && meta.roles.includes(playerRole)) {
      addCandidate(meta, true, false);
    }
  }

  // 2º Campeones realmente jugados por el usuario en este rol (ordenados por partidas)
  const playedList = stats
    .filter((s) => s.role === playerRole && s.games > 0)
    .slice()
    .sort((a, b) => b.games - a.games);
  for (const s of playedList) {
    addCandidate(resolveChampion(s.championId || s.championKey, { warn: false }), false, true);
    if (candidates.length >= 12) break;
  }

  // 3º Rellenar hasta 12 disponibles con campeones reales del rol (curados primero, luego base)
  if (candidates.length < 12) {
    for (const meta of getChampionsForRole(playerRole)) {
      addCandidate(meta, false, false);
      if (candidates.length >= 12) break;
    }
  }

  // 4º Respaldo extremo si no se completan 3 (ej. muchos bans en un rol)
  if (candidates.length < 3) {
    for (const ref of config.championPool) {
      addCandidate(resolveChampion(ref, { warn: false }), true, false);
      if (candidates.length >= 3) break;
    }
  }

  const buildRecommendation = (
    rawMeta: ChampionMeta,
    inUserPool: boolean,
    playedInRole = false
  ): DraftRecommendation => {
    const roleStat = roleStatsById.get(rawMeta.key) || null;
    const personal = getPersonalStat(rawMeta.key);
    const personalBonus = computePersonalBonus(personal);

    const { meta, variantId } = selectChampionVariant(rawMeta, playerRole, {
      manualVariantId: manualVariants?.[rawMeta.key],
      gamesInRole: roleStat?.games,
      magicShare: roleStat?.magicShare,
    });

    const scored = scoreCandidate(
      meta,
      inUserPool,
      playedInRole,
      playerRole,
      compAnalysis,
      enemyMetas,
      personalBonus,
      personal,
      config.zenMode
    );

    const variants = (rawMeta.variants || []).map((v) => ({
      id: v.id,
      label: v.label,
      runePage: {
        ...v.runes,
        name: `Prio - ${rawMeta.name} (${v.label})`,
      },
    }));
    const activeVariant = variantId ? variants.find((v) => v.id === variantId) : undefined;
    const runePage = activeVariant
      ? activeVariant.runePage
      : {
          ...meta.defaultRunes,
          name: `Prio - ${rawMeta.name}`,
        };

    return {
      champId: rawMeta.key,
      champName: rawMeta.name,
      championKey: rawMeta.id,
      splashUrl: getChampionSplashUrl(rawMeta.id),
      coverage: rawMeta.coverage || 'curated',
      score: scored.score,
      inUserPool,
      laneFit: meta.roles.includes(playerRole) ? `${playerRole} principal` : `${meta.roles[0]} flex`,
      teamNeedFilled: scored.teamNeedFilled,
      rationale: scored.rationale,
      winConditionTag: scored.winConditionTag,
      runePage,
      iconUrl: getChampionIconUrl(rawMeta.id),
      personal,
      personalBonus,
      variantId,
      variants,
      damageType: meta.damageType,
      tags: [...meta.tags],
    };
  };

  const allScoredEntries = candidates
    .map(({ meta, inUserPool, playedInRole }) => ({
      rec: buildRecommendation(meta, inUserPool, playedInRole),
      inUserPool,
      playedInRole,
    }))
    .sort((a, b) => b.rec.score - a.rec.score);

  const recommendations: DraftRecommendation[] = [...allScoredEntries]
    .sort(
      (a, b) =>
        Number(b.inUserPool) - Number(a.inUserPool) ||
        Number(b.playedInRole) - Number(a.playedInRole) ||
        b.rec.score - a.rec.score
    )
    .slice(0, 3)
    .map((x) => x.rec);

  const availableForRole: DraftRecommendation[] = allScoredEntries
    .slice(0, 12)
    .map((x) => x.rec);

  let lockedPick: DraftRecommendation | null = null;
  if (champSelect.playerLock?.locked && champSelect.playerLock.championId > 0) {
    const lockedMeta = resolveChampion(champSelect.playerLock.championId, { warn: false });
    if (lockedMeta) {
      const inPool = config.championPool.some((ref) => {
        const resolvedPool = resolveChampion(ref, { warn: false });
        return resolvedPool?.key === lockedMeta.key;
      });
      lockedPick = buildRecommendation(lockedMeta, inPool, false);
    }
  }

  const summary = lockedPick
    ? `Campeón fijado: ${lockedPick.champName} (encaje ${lockedPick.score}/100) — listo para preparar runas.`
    : recommendations.length > 0
      ? `Sugerencia #1: ${recommendations[0].champName} (encaje ${recommendations[0].score}/100) — ${recommendations[0].teamNeedFilled}.`
      : 'Esperando selecciones en Champ Select para sugerir tu mejor pick.';

  return { compAnalysis, recommendations, availableForRole, lockedPick, summary };
}

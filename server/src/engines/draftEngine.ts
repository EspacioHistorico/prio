import type {
  ChampionPersonalStats,
  ChampSelectState,
  CompAnalysis,
  DraftAnalysisResult,
  DraftBoard,
  DraftBoardChamp,
  DraftBuildPreview,
  DraftBuildPreviewItem,
  DraftRecommendation,
  MatchupCounterSummary,
  RecommendedSpellPair,
  Role,
  RunePagePayload,
  UserConfig,
} from '../../../shared/types.js';
import {
  getChampionIconUrl,
  getChampionSplashUrl,
  getItemById,
  getItemIconUrl,
  getPatchVersion,
} from '../ddragon.js';
import {
  getChampionsForRole,
  resolveChampion,
  selectChampionVariant,
  type ChampionMeta,
} from './championMeta.js';
import { computeDraftWinProbability } from './draftWinProbEngine.js';
import { sanitizeMetaForActivePatch } from './metaValidator.js';
import { applyRoleBuildProfile } from './roleBuildAdapter.js';
import {
  buildChampionBuildCatalog,
  findBuildOptionInCatalog,
  serializeBuildOption,
} from './proBuildsEngine.js';
import { getCachedLcuRecommendedRunes } from '../services/liveRuneSyncService.js';
import {
  getBestCountersForEnemy,
  getMatchupCounterInfo,
  getRecommendedBans,
} from './matchupCounters.js';
import {
  chooseMatchupSpellPair,
  getSpellIconUrl,
  getSpellInfo,
  resolveSpells,
} from './spellsEngine.js';

export function detectEnemyLanerMeta(
  champSelect: ChampSelectState,
  playerRole: Role,
  manualEnemyChampionId?: number | null
): { meta: ChampionMeta | null; manual: boolean } {
  if (typeof manualEnemyChampionId === 'number' && manualEnemyChampionId > 0) {
    const manualMeta = resolveChampion(manualEnemyChampionId, { warn: false });
    if (manualMeta) return { meta: manualMeta, manual: true };
  }

  const enemySlotByRole = champSelect.enemies.find(
    (e) => e.role === playerRole && (e.championId || e.championName)
  );
  if (enemySlotByRole) {
    const meta = resolveChampion(enemySlotByRole.championId || enemySlotByRole.championName, { warn: false });
    if (meta) return { meta, manual: false };
  }

  const enemyMetas = champSelect.enemies
    .filter((e) => e.championId || e.championName)
    .map((e) => resolveChampion(e.championId || e.championName, { warn: false }))
    .filter((m): m is ChampionMeta => m !== null);

  const candidatesByRole = enemyMetas.filter((m) => m.roles.includes(playerRole));
  if (candidatesByRole.length === 1) {
    return { meta: candidatesByRole[0], manual: false };
  }
  if (candidatesByRole.length > 1) {
    const primaryMatches = candidatesByRole.filter((m) => m.roles[0] === playerRole);
    return { meta: primaryMatches[0] || candidatesByRole[0], manual: false };
  }
  return { meta: null, manual: false };
}

export function adaptRunePageForMatchup(
  basePage: RunePagePayload,
  championName: string,
  enemyMeta: ChampionMeta | null
): RunePagePayload {
  if (!enemyMeta) return basePage;
  const perkIds = [...basePage.selectedPerkIds];
  let reason = basePage.reason;
  const tags = enemyMeta.tags || [];

  if (tags.includes('heavyCC')) {
    if (perkIds.length >= 9) perkIds[8] = 5013; // Fila 3 (Defensa): Tenacidad y resistencia a ralentizaciones
    reason = `Adaptado vs ${enemyMeta.name}: Tenacidad contra control de masas.`;
  } else if (enemyMeta.archetype === 'assassin' || tags.includes('assassin') || tags.includes('earlyDominant') || tags.includes('dive')) {
    if (perkIds.length >= 9) perkIds[8] = 5001; // HP scaling/survivability
    reason = `Adaptado vs ${enemyMeta.name}: aguante frente a su burst temprano.`;
  } else if (tags.includes('heavyHeal')) {
    reason = `Adaptado vs ${enemyMeta.name}: daño corto + priorizar cortacuras temprano.`;
  } else {
    reason = `Adaptado vs ${enemyMeta.name} (${basePage.keystoneName}).`;
  }

  let subStyleId = basePage.subStyleId;
  if (
    basePage.primaryStyleId !== 8400 &&
    basePage.subStyleId !== 8400 &&
    (enemyMeta.archetype === 'assassin' ||
      enemyMeta.archetype === 'engage' ||
      tags.includes('assassin') ||
      tags.includes('dive')) &&
    perkIds.length >= 6
  ) {
    subStyleId = 8400; // Valor secundaria: Coraza Ósea + Crecimiento Excesivo
    perkIds[4] = 8473;
    perkIds[5] = 8451;
    reason = `Adaptado vs ${enemyMeta.name}: rama Valor (Coraza Ósea) para sobrevivir su combo.`;
  }

  return {
    ...basePage,
    subStyleId,
    name: `Prio - ${championName} vs ${enemyMeta.name}`,
    selectedPerkIds: perkIds,
    reason,
  };
}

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
  manualVariants?: Record<number, string>,
  manualEnemyChampionId?: number | null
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
  for (const banId of [
    ...(champSelect.myTeamBanIds || []),
    ...(champSelect.theirTeamBanIds || []),
  ]) {
    markUnavailable(resolveChampion(banId, { warn: false }));
  }

  const compAnalysis = analyzeTeamComp(allyMetas);
  const enemyCompAnalysis = analyzeTeamComp(enemyMetas);

  // Detectar rival de línea (manual → posición asignada → rol primario en Ranked)
  const detectedInfo = detectEnemyLanerMeta(champSelect, playerRole, manualEnemyChampionId);
  const detectedEnemyMeta = detectedInfo.meta;
  const enemyLanerManual = detectedInfo.manual;

  const detectedEnemyLaner = detectedEnemyMeta
    ? {
        champId: detectedEnemyMeta.key,
        champName: detectedEnemyMeta.name,
        championKey: detectedEnemyMeta.id,
        iconUrl: getChampionIconUrl(detectedEnemyMeta.id),
      }
    : null;

  const toPreviewItem = (id: number): DraftBuildPreviewItem => {
    const info = getItemById(id);
    return {
      itemId: id,
      name: info.name,
      iconUrl: getItemIconUrl(id),
    };
  };

  const buildItemPreview = (
    meta: ChampionMeta,
    extraCounterIds: number[],
    customStarterIds?: number[]
  ): DraftBuildPreview => {
    const starterIds =
      customStarterIds && customStarterIds.length > 0
        ? customStarterIds
        : [meta.archetype === 'tank' ? 1054 : meta.damageType === 'AP' ? 1056 : 1055, 2003];
    const starters: DraftBuildPreviewItem[] = starterIds.map(toPreviewItem);
    const core = meta.coreItems.slice(0, 4).map(toPreviewItem);
    const boots = meta.bootsItem ? toPreviewItem(meta.bootsItem) : null;
    const sitIds = Array.from(
      new Set([
        ...extraCounterIds,
        meta.armorDefItem,
        meta.mrDefItem,
        meta.antiHealItem,
      ])
    ).filter((id) => id > 0 && !meta.coreItems.includes(id));
    return {
      starters,
      core,
      boots,
      situational: sitIds.slice(0, 4).map(toPreviewItem),
      metaPatch: getPatchVersion(),
    };
  };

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

  // 0º Counterpicks directos contra el rival de línea detectado (disponibles)
  if (detectedEnemyMeta) {
    for (const c of getBestCountersForEnemy(detectedEnemyMeta.name, playerRole).slice(0, 3)) {
      const cMeta = resolveChampion(c.champion, { warn: false });
      const inPool = cMeta
        ? config.championPool.some((ref) => resolveChampion(ref, { warn: false })?.key === cMeta.key)
        : false;
      addCandidate(cMeta, inPool, false);
    }
  }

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

    const selected = selectChampionVariant(rawMeta, playerRole, {
      manualVariantId: manualVariants?.[rawMeta.key],
      gamesInRole: roleStat?.games,
      magicShare: roleStat?.magicShare,
    });
    const roleProfile = applyRoleBuildProfile(
      sanitizeMetaForActivePatch(selected.meta).meta,
      playerRole,
      detectedEnemyMeta
    );
    const meta = sanitizeMetaForActivePatch(roleProfile.meta).meta;
    const variantId = selected.variantId;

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

    let counterVs: MatchupCounterSummary | undefined;
    let finalScore = scored.score;
    let finalRationale = scored.rationale;
    let finalWinTag = scored.winConditionTag;
    let extraCounterIds: number[] = [];

    if (detectedEnemyMeta) {
      const cInfo = getMatchupCounterInfo(rawMeta.name, detectedEnemyMeta.name);
      if (cInfo?.isCounter) {
        finalScore = Math.min(99, finalScore + 18);
        extraCounterIds = cInfo.counterItemIds;
        finalWinTag = `Counter vs ${detectedEnemyMeta.name}`;
        finalRationale = `Counter directo vs ${detectedEnemyMeta.name}: ${cInfo.reason}`;
        counterVs = {
          enemyName: detectedEnemyMeta.name,
          reason: cInfo.reason,
          counterItems: cInfo.counterItemIds.map(toPreviewItem),
        };
      }
    }

    const variants: DraftRecommendation['variants'] = (rawMeta.variants || []).map((v) => ({
      id: v.id,
      label: v.label,
      playstyle: v.playstyle,
      bootsItem: v.bootsItem ? toPreviewItem(v.bootsItem) : null,
      corePreview: v.coreItems.slice(0, 3).map(toPreviewItem),
      runePage: {
        ...v.runes,
        name: `Prio - ${rawMeta.name} (${v.label})`,
      },
    }));

    const livePatch = getPatchVersion();
    const riotLivePages = rawMeta.key > 0 ? getCachedLcuRecommendedRunes(rawMeta.key, playerRole, livePatch) : [];
    const buildCatalogRaw = buildChampionBuildCatalog({
      rawMeta,
      activeMeta: meta,
      role: playerRole,
      enemyMeta: detectedEnemyMeta,
      riotLivePages,
      patch: livePatch,
    });
    const manualChosen = manualVariants?.[rawMeta.key];
    const selectedCatalogOpt = findBuildOptionInCatalog(buildCatalogRaw, manualChosen);
    const activeBuildId = selectedCatalogOpt?.id ?? buildCatalogRaw[0]?.id;
    const effectiveMeta = selectedCatalogOpt ? selectedCatalogOpt.metaPatch : meta;

    const liveRiotPage = riotLivePages.find(
      (p) => p.selectedPerkIds[0] !== meta.defaultRunes.selectedPerkIds[0]
    );
    let effectiveVariantId = variantId;
    if (liveRiotPage) {
      variants.push({
        id: 'riot_live',
        label: `Riot En Vivo (${livePatch})`,
        playstyle: 'Recomendación oficial del cliente',
        bootsItem: meta.bootsItem ? toPreviewItem(meta.bootsItem) : null,
        corePreview: meta.coreItems.slice(0, 3).map(toPreviewItem),
        isLiveRiot: true,
        runePage: liveRiotPage,
      });
    }
    if (manualChosen === 'riot_live' && liveRiotPage) {
      effectiveVariantId = 'riot_live';
    }
    const activeVariant = effectiveVariantId ? variants.find((v) => v.id === effectiveVariantId) : undefined;
    const isManualNonDefault = Boolean(manualChosen && effectiveVariantId);
    const rawRunePage = selectedCatalogOpt
      ? {
          ...selectedCatalogOpt.runePage,
          name: manualChosen ? selectedCatalogOpt.runePage.name : `Prio - ${rawMeta.name}`,
        }
      : activeVariant
        ? {
            ...activeVariant.runePage,
            name: isManualNonDefault ? activeVariant.runePage.name : `Prio - ${rawMeta.name}`,
          }
        : {
            ...effectiveMeta.defaultRunes,
            name: `Prio - ${rawMeta.name}`,
          };
    const runePage = adaptRunePageForMatchup(rawRunePage, rawMeta.name, detectedEnemyMeta);

    const spellChoice = selectedCatalogOpt?.recommendedSpellPair
      ? {
          pair: selectedCatalogOpt.recommendedSpellPair,
          reason: `Hechizos de ${selectedCatalogOpt.proTag || selectedCatalogOpt.label}.`,
        }
      : chooseMatchupSpellPair({
          championId: rawMeta.key,
          role: playerRole,
          config,
          enemyMeta: detectedEnemyMeta,
          playerMeta: effectiveMeta,
        });
    const effectiveFlashKey = config.flashKey === 'D' || config.flashKey === 'F' ? config.flashKey : 'F';
    const resolvedSpell = resolveSpells({
      desiredPair: spellChoice.pair,
      flashKey: effectiveFlashKey,
      currentSpells: champSelect.playerSpells,
      role: playerRole,
    });
    let recommendedSpells: RecommendedSpellPair | null = null;
    if (resolvedSpell.ok) {
      const dMeta = getSpellInfo(resolvedSpell.spell1Id);
      const fMeta = getSpellInfo(resolvedSpell.spell2Id);
      if (dMeta && fMeta) {
        recommendedSpells = {
          d: { id: dMeta.id, name: dMeta.name, iconUrl: getSpellIconUrl(dMeta.id), key: 'D' },
          f: { id: fMeta.id, name: fMeta.name, iconUrl: getSpellIconUrl(fMeta.id), key: 'F' },
          reason: spellChoice.reason,
        };
      }
    }

    return {
      champId: rawMeta.key,
      champName: rawMeta.name,
      championKey: rawMeta.id,
      splashUrl: getChampionSplashUrl(rawMeta.id),
      coverage: rawMeta.coverage || 'curated',
      score: finalScore,
      inUserPool,
      laneFit: meta.roles.includes(playerRole) ? `${playerRole} principal` : `${meta.roles[0]} flex`,
      teamNeedFilled: counterVs ? `Counter vs ${detectedEnemyMeta?.name}` : scored.teamNeedFilled,
      rationale: finalRationale,
      winConditionTag: finalWinTag,
      runePage,
      recommendedSpells,
      iconUrl: getChampionIconUrl(rawMeta.id),
      personal,
      personalBonus,
      variantId: effectiveVariantId,
      activeBuildId,
      buildCatalog: buildCatalogRaw.map(serializeBuildOption),
      variants,
      damageType: effectiveMeta.damageType,
      tags: [...effectiveMeta.tags],
      counterVs,
      buildPreview: buildItemPreview(effectiveMeta, extraCounterIds, roleProfile.starterIds),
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
        Number(Boolean(b.rec.counterVs)) - Number(Boolean(a.rec.counterVs)) ||
        b.rec.score - a.rec.score
    )
    .slice(0, 3)
    .map((x) => x.rec);

  const availableForRole: DraftRecommendation[] = [...allScoredEntries]
    .sort(
      (a, b) =>
        Number(Boolean(b.rec.counterVs)) - Number(Boolean(a.rec.counterVs)) ||
        b.rec.score - a.rec.score
    )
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

  let hoveredPick: DraftRecommendation | null = null;
  if (!lockedPick && champSelect.hoveredChampionId && champSelect.hoveredChampionId > 0) {
    const hoveredMeta = resolveChampion(champSelect.hoveredChampionId, { warn: false });
    if (hoveredMeta) {
      const inPool = config.championPool.some((ref) => {
        const resolvedPool = resolveChampion(ref, { warn: false });
        return resolvedPool?.key === hoveredMeta.key;
      });
      hoveredPick = buildRecommendation(hoveredMeta, inPool, false);
    }
  }

  const poolInRoleNames = config.championPool
    .map((ref) => resolveChampion(ref, { warn: false }))
    .filter((m): m is ChampionMeta => Boolean(m && m.roles.includes(playerRole)))
    .map((m) => m.name);

  const focusChampions = [
    ...(hoveredPick ? [hoveredPick.champName] : []),
    ...poolInRoleNames,
  ];
  const recommendedBans = getRecommendedBans({
    role: playerRole,
    focusChampions,
    unavailableNames: [
      ...champSelect.bans,
      ...enemyMetas.map((m) => m.name),
    ],
    allyNames: allyMetas.map((m) => m.name),
  });

  const toBoardChamp = (
    ref: number | string,
    extra?: { role?: Role | null; isPlayer?: boolean }
  ): DraftBoardChamp | null => {
    const m = resolveChampion(ref, { warn: false });
    if (!m) return null;
    return {
      champId: m.key,
      champName: m.name,
      championKey: m.id,
      iconUrl: getChampionIconUrl(m.id),
      ...(extra || {}),
    };
  };
  const compact = (list: (DraftBoardChamp | null)[]): DraftBoardChamp[] =>
    list.filter((c): c is DraftBoardChamp => c !== null);
  const draftBoard: DraftBoard = {
    myBans: compact((champSelect.myTeamBanIds || []).map((id) => toBoardChamp(id))),
    theirBans: compact((champSelect.theirTeamBanIds || []).map((id) => toBoardChamp(id))),
    allyPicks: compact(
      champSelect.allies
        .filter((a) => a.championId > 0)
        .map((a) => toBoardChamp(a.championId, { role: a.role, isPlayer: a.isPlayer }))
    ),
    enemyPicks: compact(
      champSelect.enemies
        .filter((e) => e.championId > 0)
        .map((e) => toBoardChamp(e.championId, { role: e.role }))
    ),
  };

  const summary = lockedPick
    ? `Campeón fijado: ${lockedPick.champName} (encaje ${lockedPick.score}/100) — listo para preparar runas.`
    : recommendations.length > 0
      ? `Sugerencia #1: ${recommendations[0].champName} (encaje ${recommendations[0].score}/100) — ${recommendations[0].teamNeedFilled}.`
      : 'Esperando selecciones en Champ Select para sugerir tu mejor pick.';

  const hasCounter = Boolean(
    detectedEnemyMeta &&
      (lockedPick?.counterVs || recommendations.some((r) => Boolean(r.counterVs)))
  );
  const winProbability = computeDraftWinProbability({
    allyMetas: lockedPick
      ? [...allyMetas, resolveChampion(lockedPick.champId, { warn: false })].filter((m): m is ChampionMeta => m !== null)
      : allyMetas,
    enemyMetas,
    allyComp: compAnalysis,
    enemyComp: enemyCompAnalysis,
    detectedCounterBonus: hasCounter ? 1.8 : 0,
  });

  return {
    compAnalysis,
    enemyCompAnalysis,
    winProbability,
    draftBoard,
    detectedEnemyLaner,
    enemyLanerManual,
    recommendedBans,
    hoveredPick,
    recommendations,
    availableForRole,
    lockedPick,
    summary,
  };
}

export function buildSingleChampionDraftView(params: {
  championRef: string | number;
  role?: Role | null;
  config: UserConfig;
  enemyRef?: string | number | null;
  selectedBuildId?: string | null;
}): {
  recommendation: DraftRecommendation;
  role: Role;
  enemyLaner: { champId: number; champName: string; championKey: string; iconUrl: string } | null;
} | null {
  const rawMeta = resolveChampion(params.championRef, { warn: false });
  if (!rawMeta) return null;
  const role: Role =
    params.role && ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].includes(params.role)
      ? params.role
      : rawMeta.roles[0] || params.config.primaryRole || 'MIDDLE';
  const enemyMeta = params.enemyRef ? resolveChampion(params.enemyRef, { warn: false }) : null;

  const cs: ChampSelectState = {
    phase: 'PLANNING',
    subPhase: 'PICK',
    playerRole: role,
    sessionKey: `explorer-${rawMeta.key}-${role}`,
    playerSpells: null,
    playerLock: { championId: rawMeta.key, locked: true },
    bans: [],
    allies: [{ championId: rawMeta.key, championName: rawMeta.name, role, isPlayer: true }],
    enemies: enemyMeta ? [{ championId: enemyMeta.key, championName: enemyMeta.name, role }] : [],
  };
  const manualVariants: Record<number, string> = {};
  if (params.selectedBuildId) {
    manualVariants[rawMeta.key] = params.selectedBuildId;
  }
  const analysis = analyzeDraft(cs, params.config, [], manualVariants, enemyMeta?.key ?? null);
  const rec = analysis.lockedPick;
  if (!rec) return null;

  return {
    recommendation: rec,
    role,
    enemyLaner: analysis.detectedEnemyLaner ?? null,
  };
}

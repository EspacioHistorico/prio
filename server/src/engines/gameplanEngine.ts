import type {
  ChampionPersonalStats,
  ChampSelectState,
  Gameplan30s,
  GameplanAlert,
  LiveGameState,
  Role,
  ScoutPlayerCard,
  ScoutTacticalTag,
  UserConfig,
} from '../../../shared/types.js';
import { mapPosition } from '../connectors/lcu.js';
import { getChampionIconUrl, getItemById, getPatchVersion } from '../ddragon.js';
import { resolveChampion, selectChampionVariant, type ChampionMeta } from './championMeta.js';
import { computeCompIdentity, computeCompMatchup } from './compIdentityEngine.js';

export interface GameplanOptions {
  liveGame?: LiveGameState | null;
  manualVariants?: Record<number, string>;
  personalStats?: ChampionPersonalStats[];
}

function resolveEnemyByRole(
  role: Role,
  champSelect: ChampSelectState,
  liveGame?: LiveGameState | null
): { meta: ChampionMeta | null; confidence: 'confirmed' | 'likely' | null } {
  // 1) Con :2999 activo, position manda y se confirma
  if (liveGame) {
    const liveEnemy = liveGame.enemies.find((e) => mapPosition(e.position) === role);
    if (liveEnemy) {
      const meta = resolveChampion(liveEnemy.championName, { warn: false });
      if (meta) return { meta, confidence: 'confirmed' };
    }
  }

  // 2) Posición enemiga informada en Champ Select
  const slotByRole = champSelect.enemies.find(
    (e) => e.role === role && (e.championId || e.championName)
  );
  if (slotByRole) {
    const meta = resolveChampion(slotByRole.championId || slotByRole.championName, { warn: false });
    if (meta) return { meta, confidence: 'confirmed' };
  }

  // 3) Sin posición: solo dar rival probable si EXACTAMENTE un enemigo tiene ese rol
  const unpositionedCandidates: ChampionMeta[] = [];
  for (const e of champSelect.enemies) {
    if (e.role) continue;
    if (!e.championId && !e.championName) continue;
    const meta = resolveChampion(e.championId || e.championName, { warn: false });
    if (meta && meta.roles.includes(role)) {
      unpositionedCandidates.push(meta);
    }
  }
  if (unpositionedCandidates.length === 1) {
    return { meta: unpositionedCandidates[0], confidence: 'likely' };
  }

  return { meta: null, confidence: null };
}

export function generateGameplan30s(
  champSelect: ChampSelectState,
  config: UserConfig,
  options?: GameplanOptions
): Gameplan30s | null {
  const playerSlot = champSelect.allies.find((a) => a.isPlayer) || null;
  const playerRef = playerSlot?.championId || playerSlot?.championName || null;
  if (!playerRef) return null;

  const effectiveRole: Role =
    mapPosition(playerSlot?.role ?? undefined) ??
    mapPosition(champSelect.playerRole) ??
    config.primaryRole;

  const rawPlayerMeta = resolveChampion(playerRef);
  if (!rawPlayerMeta) return null;

  const roleStat = options?.personalStats?.find(
    (s) => s.championId === rawPlayerMeta.key && s.role === effectiveRole
  );
  const { meta: playerMeta } = selectChampionVariant(rawPlayerMeta, effectiveRole, {
    manualVariantId: options?.manualVariants?.[rawPlayerMeta.key],
    gamesInRole: roleStat?.games,
    magicShare: roleStat?.magicShare,
  });

  const { meta: enemyMeta, confidence: enemyLanerConfidence } = resolveEnemyByRole(
    effectiveRole,
    champSelect,
    options?.liveGame
  );

  const allyMetas = champSelect.allies
    .map((a) => resolveChampion(a.championId || a.championName, { warn: false }))
    .filter((m): m is NonNullable<typeof m> => m !== null);
  const enemyMetas = champSelect.enemies
    .map((e) => resolveChampion(e.championId || e.championName, { warn: false }))
    .filter((m): m is NonNullable<typeof m> => m !== null);

  const alerts: GameplanAlert[] = [];

  // 1. Detección de curación enemiga
  const healers = enemyMetas.filter((m) => m.tags.includes('heavyHeal'));
  const antiHealCompName = playerMeta
    ? getItemById(playerMeta.antiHealComponent).name
    : 'Cortacuras';
  if (healers.length >= 2) {
    alerts.push({
      severity: 'high',
      title: `Cortacuras Obligatorio (${healers.length} fuentes)`,
      detail: `${healers.map((h) => h.name).join(', ')} tienen alta curación. Compra ${antiHealCompName} temprano.`,
    });
  } else if (healers.length === 1) {
    alerts.push({
      severity: 'info',
      title: `Vigilancia de curación: ${healers[0].name}`,
      detail: `Si ${healers[0].name} se pone por delante, prioriza ${antiHealCompName} como componente temprano.`,
    });
  }

  // 2. Perfil de daño enemigo
  const enemyAP = enemyMetas.filter((m) => m.damageType === 'AP').length;
  const enemyAD = enemyMetas.filter((m) => m.damageType === 'AD').length;
  const totalE = Math.max(1, enemyMetas.length);
  if (enemyMetas.length >= 3 && enemyAP / totalE >= 0.7) {
    alerts.push({
      severity: 'high',
      title: `Equipo enemigo mayormente AP (${Math.round((enemyAP / totalE) * 100)}%)`,
      detail: 'Botas de Mercurio / Resistencia Mágica temprano tienen un valor altísimo en esta partida.',
    });
  } else if (enemyMetas.length >= 3 && enemyAD / totalE >= 0.7) {
    alerts.push({
      severity: 'high',
      title: `Equipo enemigo mayormente AD (${Math.round((enemyAD / totalE) * 100)}%)`,
      detail: 'Punteras de Acero Revestidas o armadura temprana reducen muchísimo su amenaza total.',
    });
  }

  // 3. CC enemigo / Jungla ganker temprano
  const heavyCCEnemies = enemyMetas.filter((m) => m.tags.includes('heavyCC'));
  if (heavyCCEnemies.length >= 3) {
    alerts.push({
      severity: 'medium',
      title: `Alto CC enemigo (${heavyCCEnemies.length} campeones)`,
      detail: 'Respeta zonas sin visión y evalúa Tenacidad / defensivo para no caer encadenado.',
    });
  }

  const { meta: jgMeta, confidence: jgConfidence } = resolveEnemyByRole(
    'JUNGLE',
    champSelect,
    options?.liveGame
  );
  if (jgMeta && (jgMeta.tags.includes('earlyDominant') || jgMeta.tags.includes('ganker'))) {
    alerts.push({
      severity: 'medium',
      title:
        jgConfidence === 'likely'
          ? `Gank temprano (probable): ${jgMeta.name}`
          : `Gank temprano: ${jgMeta.name}`,
      detail: `${jgMeta.name} busca impacto entre el minuto 3:00 y 4:00. Coloca ward defensivo antes de pushear.`,
    });
  }

  // Win condition 5v5
  const allyScaling = allyMetas.filter((m) => m.tags.includes('scaling')).length;
  const enemyScaling = enemyMetas.filter((m) => m.tags.includes('scaling')).length;
  const allyEarly = allyMetas.filter((m) => m.tags.includes('earlyDominant')).length;
  const enemyDive = enemyMetas.filter((m) => m.tags.includes('dive') || m.tags.includes('assassin')).length;

  let headline = 'Pelea ordenada por objetivos';
  let allyStyle = 'Mid-Game / Pick';
  let enemyStyle = enemyDive >= 2 ? 'Dive / Asesinos' : 'Teamfight estándar';
  let detail =
    'Asegura visión en río 45s antes de cada Dragón o Heraldo. Juega a tus powerspikes de nivel 6 y primer ítem.';

  if (allyScaling > enemyScaling) {
    headline = 'Sobrevive al early y escala';
    allyStyle = 'Scaling 5v5';
    detail =
      'Tu composición gana claramente pasados los 25 minutos. Evita pelear escaramuzas forzadas sin ventaja numérica.';
  } else if (allyEarly >= 2 && enemyScaling >= 2) {
    headline = 'Acelera el ritmo y cierra temprano';
    allyStyle = 'Snowball / Early Prio';
    detail =
      'El rival te supera en late game. Fuerza prioridad de línea, rota al jungla y cobra placas + Dragones rápido.';
  } else if (enemyDive >= 2) {
    headline = 'Protege al backline (Anti-Dive)';
    allyStyle = 'Peel & Counter-engage';
    detail =
      'No inicies a lo loco; guarda tu CC para castigar al primer asesino o diver enemigo que salte sobre tus carries.';
  }

  // Modo Zen: oculta winrates negativos o rachas malas de aliados
  const zenFilteredAllies = champSelect.allies.map((ally) => {
    const resolved = resolveChampion(ally.championId || ally.championName, { warn: false });
    const displayName = resolved?.name || ally.championName || 'Por elegir';
    const iconUrl = resolved ? getChampionIconUrl(resolved.id) : '';
    const wr = ally.recentWinrate;
    const streak = ally.streak ?? 0;
    const isNegative = (typeof wr === 'number' && wr < 49) || streak <= -2;

    if (config.zenMode && isNegative && !ally.isPlayer) {
      return {
        championName: displayName,
        role: String(ally.role || ''),
        iconUrl,
        tag: 'Modo Zen',
        statText: 'Dato filtrado para cuidar tu mental',
        hiddenByZen: true,
      };
    }

    let tag = ally.isPlayer ? 'Tú' : 'Estable';
    if (!ally.isPlayer && typeof wr === 'number' && wr >= 55) tag = 'Buen momento';
    else if (!ally.isPlayer && streak <= -2) tag = 'Racha fría';

    const statText =
      typeof wr === 'number'
        ? `${wr}% WR${ally.recentGames ? ` (${ally.recentGames}g)` : ''}${streak >= 2 ? ` · +${streak}W` : streak <= -2 ? ` · ${streak}L` : ''}`
        : 'Sin historial reciente';

    return {
      championName: displayName,
      role: String(ally.role || ''),
      iconUrl,
      tag,
      statText,
      hiddenByZen: false,
    };
  });

  const playerGeneralStat =
    options?.personalStats?.find((s) => s.championId === rawPlayerMeta.key && s.role === effectiveRole) ||
    options?.personalStats?.find((s) => s.championId === rawPlayerMeta.key) ||
    null;

  const scoutingAllies: ScoutPlayerCard[] = champSelect.allies.map((ally) => {
    const resolved = resolveChampion(ally.championId || ally.championName, { warn: false });
    const displayName = resolved?.name || ally.championName || 'Por elegir';
    const iconUrl = resolved ? getChampionIconUrl(resolved.id) : '';
    const wr = ally.recentWinrate;
    const streak = ally.streak ?? 0;
    const isNegative = (typeof wr === 'number' && wr < 49) || streak <= -2;

    if (ally.isPlayer) {
      const pStatText = playerGeneralStat
        ? `${playerGeneralStat.winrate !== null ? `${Math.round(playerGeneralStat.winrate * 100)}% WR · ` : ''}${playerGeneralStat.kda.toFixed(1)} KDA · ${playerGeneralStat.csPerMin} CS/m (${playerGeneralStat.games}p)`
        : 'Sin historial suficiente con este campeón';
      return {
        championName: displayName,
        championKey: resolved?.id || playerMeta.id,
        iconUrl,
        summonerName: ally.summonerName || config.summonerName || 'Tú',
        role: String(ally.role || effectiveRole),
        isPlayer: true,
        damageType: resolved?.damageType || playerMeta.damageType,
        powerspike: resolved?.powerspike || playerMeta.powerspike,
        tag: 'TÚ',
        statText: pStatText,
        tip: playerMeta.playTip,
        hiddenByZen: false,
      };
    }

    if (config.zenMode && isNegative) {
      return {
        championName: displayName,
        championKey: resolved?.id || '',
        iconUrl,
        summonerName: ally.summonerName,
        role: String(ally.role || ''),
        damageType: resolved?.damageType || 'MIXED',
        powerspike: resolved?.powerspike || 'Escala con nivel 6 y primer ítem',
        tag: 'Modo Zen',
        statText: 'Dato filtrado para cuidar tu mental',
        tip: resolved?.playTip,
        hiddenByZen: true,
      };
    }

    const tag =
      typeof wr === 'number' && wr >= 55
        ? 'Buen momento'
        : streak <= -2
          ? 'Racha fría'
          : 'Estable';
    const statText =
      typeof wr === 'number'
        ? `${wr}% WR${ally.recentGames ? ` (${ally.recentGames}p)` : ''}${streak >= 2 ? ` · +${streak}V` : streak <= -2 ? ` · ${streak}D` : ''}`
        : 'Sin historial reciente';
    const allyTags: ScoutTacticalTag[] = [];
    if (typeof wr === 'number' && wr >= 58) allyTags.push({ label: 'Buen WR', tone: 'good' });
    if (streak >= 3) allyTags.push({ label: `Racha +${streak}`, tone: 'good' });
    if (resolved?.tags.includes('earlyDominant')) allyTags.push({ label: 'Presión Early', tone: 'info' });
    if (resolved?.tags.includes('scaling')) allyTags.push({ label: 'Escala Fuerte', tone: 'info' });
    return {
      championName: displayName,
      championKey: resolved?.id || '',
      iconUrl,
      summonerName: ally.summonerName,
      role: String(ally.role || ''),
      damageType: resolved?.damageType || 'MIXED',
      powerspike: resolved?.powerspike || 'Nivel 6 y primer ítem',
      tag,
      statText,
      tip: resolved?.playTip,
      hiddenByZen: false,
      tacticalTags: allyTags.slice(0, 3),
    };
  });

  const scoutingEnemies: ScoutPlayerCard[] = champSelect.enemies.map((enemy) => {
    const resolved = resolveChampion(enemy.championId || enemy.championName, { warn: false });
    const displayName = resolved?.name || enemy.championName || 'Por elegir';
    const isLaneOpponent = Boolean(enemyMeta && resolved && resolved.key === enemyMeta.key);
    const threatLevel: 'ALTA' | 'MEDIA' | 'BAJA' =
      isLaneOpponent ||
      (resolved && (resolved.tags.includes('assassin') || resolved.tags.includes('earlyDominant') || resolved.tags.includes('heavyHeal')))
        ? 'ALTA'
        : resolved && (resolved.tags.includes('heavyCC') || resolved.tags.includes('scaling'))
          ? 'MEDIA'
          : 'BAJA';
    const wr = enemy.recentWinrate;
    const enemyTags: ScoutTacticalTag[] = [];
    if (isLaneOpponent) enemyTags.push({ label: 'Rival Directo', tone: 'warn' });
    if (typeof wr === 'number' && (enemy.recentGames ?? 0) >= 3 && wr <= 44) {
      enemyTags.push({ label: 'Explotable', tone: 'good' });
    } else if (typeof wr === 'number' && wr >= 58) {
      enemyTags.push({ label: 'Peligro WR', tone: 'warn' });
    }
    if (resolved?.tags.includes('earlyDominant')) enemyTags.push({ label: 'Presión Early', tone: 'warn' });
    if (resolved?.tags.includes('heavyHeal')) enemyTags.push({ label: 'Curación', tone: 'info' });
    if (resolved?.tags.includes('scaling')) enemyTags.push({ label: 'Escala Fuerte', tone: 'info' });
    const statText =
      typeof wr === 'number'
        ? `${wr}% WR${enemy.recentGames ? ` (${enemy.recentGames}p)` : ''}`
        : 'Rival en Grieta';
    return {
      championName: displayName,
      championKey: resolved?.id || '',
      iconUrl: resolved ? getChampionIconUrl(resolved.id) : '',
      summonerName: enemy.summonerName,
      role: String(enemy.role || ''),
      isLaneOpponent,
      damageType: resolved?.damageType || 'MIXED',
      powerspike: resolved?.powerspike || 'Nivel 6 y primer ítem',
      keyThreat: resolved?.keyThreatSpell,
      threatLevel,
      tag: isLaneOpponent ? 'TU RIVAL' : threatLevel === 'ALTA' ? 'AMENAZA' : 'RIVAL',
      statText,
      tip: resolved?.tradeTip,
      hiddenByZen: false,
      tacticalTags: enemyTags.slice(0, 3),
    };
  });

  const liveAllyIds = options?.liveGame?.allies.map((p) => p.championName) ?? [];
  const liveEnemyIds = options?.liveGame?.enemies.map((p) => p.championName) ?? [];
  const liveTeleports = options?.liveGame?.allies.filter((p) => p.teleport === 'spell').length;
  const allyCompIds =
    liveAllyIds.length >= 3 ? liveAllyIds : allyMetas.map((m) => m.id);
  const enemyCompIds =
    liveEnemyIds.length >= 3 ? liveEnemyIds : enemyMetas.map((m) => m.id);

  const allyIdentity = computeCompIdentity(allyCompIds, { teleports: liveTeleports });
  const enemyIdentity = computeCompIdentity(enemyCompIds);
  const compIdentity =
    allyIdentity.resolvedChampions >= 3 && enemyIdentity.resolvedChampions >= 3
      ? computeCompMatchup(allyIdentity, enemyIdentity)
      : null;

  return {
    patch: getPatchVersion(),
    playerChampion: playerMeta.name,
    playerChampionKey: playerMeta.id,
    playerIconUrl: getChampionIconUrl(playerMeta.id),
    enemyLaner: enemyMeta?.name ?? null,
    enemyLanerConfidence,
    enemyChampionKey: enemyMeta?.id ?? null,
    enemyIconUrl: enemyMeta ? getChampionIconUrl(enemyMeta.id) : null,
    laneBriefing: {
      powerspike: playerMeta?.powerspike || 'Nivel 6 y primer ítem completo',
      enemyPowerspike: enemyMeta?.powerspike || 'Rival aún no confirmado',
      keyThreat: enemyMeta?.keyThreatSpell || 'Respeta habilidades clave del rival',
      playTip:
        playerMeta?.playTip ||
        'Juega alrededor de tus powerspikes y coordina tu posición con tu equipo.',
      tradeRule:
        enemyMeta?.tradeTip ||
        'Cuando se confirme tu rival de línea, Prio mostrará cómo intercambiar contra él.',
    },
    teamWinCondition: {
      headline,
      allyStyle,
      enemyStyle,
      detail,
    },
    criticalAlerts: alerts.slice(0, 4),
    zenFilteredAllies,
    scoutingBoard: {
      allies: scoutingAllies,
      enemies: scoutingEnemies,
    },
    compIdentity,
    zenModeActive: config.zenMode,
  };
}

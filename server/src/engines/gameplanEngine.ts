import type {
  ChampSelectState,
  Gameplan30s,
  GameplanAlert,
  UserConfig,
} from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getPatchVersion } from '../ddragon.js';
import { resolveChampion } from './championMeta.js';

export function generateGameplan30s(
  champSelect: ChampSelectState,
  config: UserConfig
): Gameplan30s {
  const playerSlot = champSelect.allies.find((a) => a.isPlayer) || champSelect.allies[0];
  const playerRef = playerSlot?.championId || playerSlot?.championName || config.championPool[0];
  const playerRole = (playerSlot?.role || champSelect.playerRole || config.primaryRole) as string;

  const enemyLanerSlot =
    champSelect.enemies.find((e) => e.role === playerRole && (e.championId || e.championName)) ||
    null;

  const playerMeta = resolveChampion(playerRef);
  const enemyMeta = enemyLanerSlot
    ? resolveChampion(enemyLanerSlot.championId || enemyLanerSlot.championName)
    : null;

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

  const enemyJg = champSelect.enemies.find((e) => e.role === 'JUNGLE');
  if (enemyJg) {
    const jgMeta = resolveChampion(enemyJg.championId || enemyJg.championName, { warn: false });
    if (jgMeta && (jgMeta.tags.includes('earlyDominant') || jgMeta.tags.includes('ganker'))) {
      alerts.push({
        severity: 'medium',
        title: `Gank temprano: ${jgMeta.name}`,
        detail: `${jgMeta.name} busca impacto entre el minuto 3:00 y 4:00. Coloca ward defensivo antes de pushear.`,
      });
    }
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

  return {
    patch: getPatchVersion(),
    playerChampion: playerMeta?.name || playerSlot?.championName || 'Tu campeón',
    playerChampionKey: playerMeta?.id || '',
    playerIconUrl: playerMeta ? getChampionIconUrl(playerMeta.id) : '',
    enemyLaner: enemyMeta?.name ?? null,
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
    zenModeActive: config.zenMode,
  };
}

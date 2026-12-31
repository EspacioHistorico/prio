import {
  AlertTriangle,
  ArrowRight,
  Award,
  BarChart3,
  Flame,
  RefreshCw,
  Shield,
  Sparkles,
  Target,
  TrendingUp,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  AppMode,
  ChampionPersonalStats,
  LpHistoryPoint,
  MatchSummary,
  MissionCard,
  PlayerProfile,
  Role,
} from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { GpiHexagonCard } from './GpiHexagonCard';
import { PrioritySlab } from './PrioritySlab';
import type { GpiProfile } from '../../../shared/types';

function computeClientGpi(matches: MatchSummary[], primaryRole: Role): GpiProfile {
  const valid = matches.filter((m) => m.result !== 'REMAKE');
  const clamp = (v: number) => Math.max(10, Math.min(100, Math.round(v)));
  const tierFor = (s: number) =>
    s >= 88 ? 'Retador' : s >= 80 ? 'Maestro' : s >= 72 ? 'Diamante' : s >= 64 ? 'Esmeralda' : s >= 56 ? 'Platino' : s >= 48 ? 'Oro' : s >= 38 ? 'Plata' : 'Bronce';
  if (valid.length === 0) {
    return {
      overall: 50,
      tierLabel: 'Sin datos',
      axes: [
        { id: 'farming', label: 'Farmeo', score: 50, detail: 'Sin datos' },
        { id: 'vision', label: 'Visión', score: 50, detail: 'Sin datos' },
        { id: 'fighting', label: 'Peleas', score: 50, detail: 'Sin datos' },
        { id: 'objectives', label: 'Objetivos', score: 50, detail: 'Sin datos' },
        { id: 'survivability', label: 'Supervivencia', score: 50, detail: 'Sin datos' },
        { id: 'consistency', label: 'Consistencia', score: 50, detail: 'Sin datos' },
      ],
      strongest: '—',
      weakest: '—',
      sampleSize: 0,
    };
  }
  const n = valid.length;
  const avgCs = valid.reduce((s, m) => s + m.csPerMin, 0) / n;
  const avgVis = valid.reduce((s, m) => s + m.visionScore / Math.max(1, m.durationSec / 60), 0) / n;
  const avgKda = valid.reduce((s, m) => s + (m.kills + m.assists) / Math.max(1, m.deaths), 0) / n;
  const avgDeaths = valid.reduce((s, m) => s + m.deaths, 0) / n;
  const wr = valid.filter((m) => m.result === 'WIN').length / n;
  const isSupp = primaryRole === 'UTILITY';
  const kdaList = valid.map((m) => (m.kills + m.assists) / Math.max(1, m.deaths));
  const stdDev = Math.sqrt(kdaList.reduce((s, x) => s + (x - avgKda) ** 2, 0) / n);
  const axes: GpiProfile['axes'] = [
    { id: 'farming', label: 'Farmeo', score: isSupp ? clamp(45 + avgCs * 16) : clamp((avgCs / 8) * 100), detail: `${avgCs.toFixed(1)} CS/min` },
    { id: 'vision', label: 'Visión', score: clamp(isSupp ? (avgVis / 2) * 100 : (avgVis / 1.1) * 100), detail: `${avgVis.toFixed(2)} vis/min` },
    { id: 'fighting', label: 'Peleas', score: clamp(30 + avgKda * 16), detail: `${avgKda.toFixed(2)} KDA` },
    { id: 'objectives', label: 'Objetivos', score: clamp(30 + wr * 62), detail: `${Math.round(wr * 100)}% WR` },
    { id: 'survivability', label: 'Supervivencia', score: clamp(100 - avgDeaths * 9.5), detail: `${avgDeaths.toFixed(1)} muertes` },
    { id: 'consistency', label: 'Consistencia', score: clamp(92 - stdDev * 16), detail: `±${stdDev.toFixed(1)} KDA` },
  ];
  const sorted = [...axes].sort((a, b) => b.score - a.score);
  const overall = Math.round(axes.reduce((s, a) => s + a.score, 0) / axes.length);
  return { overall, tierLabel: tierFor(overall), axes, strongest: sorted[0].label, weakest: sorted[sorted.length - 1].label, sampleSize: n };
}

interface ProfileViewProps {
  mode: AppMode;
  profile: PlayerProfile | null;
  patchVersion: string;
  primaryRole: Role;
  zenMode: boolean;
  lcuConnected: boolean;
  activeMission: MissionCard | null;
  matches: MatchSummary[];
  totalStored: number;
  stats: ChampionPersonalStats[];
  loading: boolean;
  syncing: boolean;
  error: string | null;
  queueFilter: string;
  championFilter: number | null;
  onQueueFilterChange: (q: string) => void;
  onChampionFilterChange: (id: number | null) => void;
  onOpenMatchAutopsy: (gameId: string) => void;
  onSync: () => void;
  onRetry: () => void;
  onSwitchToDemo: () => void;
  onNavigateTab?: (tab: 'draft' | 'tierlist') => void;
  onOpenSettings?: () => void;
}

type ProfileSubTab = 'overview' | 'pool' | 'lab' | 'lp';

const QUEUE_LABELS: Record<string, string> = {
  ranked_solo: 'SoloQ',
  ranked_flex: 'Flex',
  normal: 'Normal',
  aram: 'ARAM',
  arena: 'Arena',
  other: 'Otro',
};

const ROLE_LABELS: Record<Role, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

const COMPLEMENTARY_PICKS: Record<Role, { ap: string; ad: string; frontline: string }> = {
  TOP: { ap: 'Mordekaiser', ad: 'Renekton', frontline: 'Ornn' },
  JUNGLE: { ap: 'Amumu', ad: 'Viego', frontline: 'Sejuani' },
  MIDDLE: { ap: 'Ahri', ad: 'Yone', frontline: 'Galio' },
  BOTTOM: { ap: 'Kai\'Sa', ad: 'Jinx', frontline: 'Sivir' },
  UTILITY: { ap: 'Lux', ad: 'Pyke', frontline: 'Nautilus' },
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function formatRelativeDate(iso: string): string {
  const diffMs = Date.now() - Date.parse(iso);
  const diffMin = Math.max(0, Math.floor(diffMs / 60000));
  if (diffMin < 60) return `hace ${diffMin} min`;
  const diffH = Math.floor(diffMin / 60);
  if (diffH < 24) return `hace ${diffH} h`;
  const diffD = Math.floor(diffH / 24);
  return `hace ${diffD} d`;
}

function formatShortDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit' });
  } catch {
    return '';
  }
}

function formatAbsoluteDate(iso: string | null): string {
  if (!iso) return 'última sesión';
  try {
    return new Date(iso).toLocaleString('es-ES', {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'última sesión';
  }
}

function scoreToRankLabel(score: number): string {
  const tiers = [
    { name: 'Hierro', base: 0 },
    { name: 'Bronce', base: 400 },
    { name: 'Plata', base: 800 },
    { name: 'Oro', base: 1200 },
    { name: 'Platino', base: 1600 },
    { name: 'Esmeralda', base: 2000 },
    { name: 'Diamante', base: 2400 },
    { name: 'Maestro', base: 2800 },
  ];
  let tier = tiers[0];
  for (const t of tiers) {
    if (score >= t.base) tier = t;
  }
  const rem = Math.max(0, score - tier.base);
  if (tier.name === 'Maestro') return `Maestro ${rem} LP`;
  const divs = ['IV', 'III', 'II', 'I'];
  const divIdx = Math.min(3, Math.floor(rem / 100));
  const lp = rem % 100;
  return `${tier.name} ${divs[divIdx]} · ${lp} LP`;
}

function rankedToScore(tier: string, division: string | null, lp: number): number {
  const k = (tier || '').toLowerCase();
  let base = 1200;
  if (k.includes('hierro') || k.includes('iron')) base = 0;
  else if (k.includes('bronce') || k.includes('bronze')) base = 400;
  else if (k.includes('plata') || k.includes('silver')) base = 800;
  else if (k.includes('oro') || k.includes('gold')) base = 1200;
  else if (k.includes('platino') || k.includes('platinum')) base = 1600;
  else if (k.includes('esmeralda') || k.includes('emerald')) base = 2000;
  else if (k.includes('diamante') || k.includes('diamond')) base = 2400;
  else if (k.includes('gran') || k.includes('grandmaster')) base = 2900;
  else if (k.includes('retador') || k.includes('challenger')) base = 3000;
  else if (k.includes('maestro') || k.includes('master')) base = 2800;
  const div = (division || '').toUpperCase();
  const offset = div === 'I' ? 300 : div === 'II' ? 200 : div === 'III' ? 100 : 0;
  return base + offset + Math.max(0, lp || 0);
}

function computeMatchBadges(m: MatchSummary): { label: string; tone: 'gold' | 'cyan' | 'emerald' }[] {
  const badges: { label: string; tone: 'gold' | 'cyan' | 'emerald' }[] = [];
  const kdaRatio = (m.kills + m.assists) / Math.max(1, m.deaths);
  const totalDmg = m.physicalDamageToChampions + m.magicDamageToChampions;
  const visionPerMin = m.visionScore / Math.max(1, m.durationSec / 60);

  if (m.result === 'WIN' && kdaRatio >= 4.0) {
    badges.push({ label: 'Carreador', tone: 'gold' });
  } else if (m.deaths <= 2 && m.kills + m.assists >= 5) {
    badges.push({ label: 'Inmortal', tone: 'cyan' });
  }
  if (m.role !== 'UTILITY' && m.csPerMin >= 7.0) {
    badges.push({ label: 'Farm Pro', tone: 'cyan' });
  }
  if (visionPerMin >= 1.1 || m.visionScore >= 28) {
    badges.push({ label: 'Ojo de Halcón', tone: 'emerald' });
  }
  if (totalDmg >= 24000) {
    badges.push({ label: 'Daño Top', tone: 'gold' });
  }
  if (m.role === 'UTILITY' && m.assists >= 12) {
    badges.push({ label: 'Soporte Real', tone: 'emerald' });
  }
  return badges.slice(0, 3);
}

function damageTag(m: MatchSummary): { label: string; colorClass: string } {
  const total = m.physicalDamageToChampions + m.magicDamageToChampions;
  if (total <= 0) return { label: 'Mixto', colorClass: 'text-[#8BA0B8]' };
  const apShare = m.magicDamageToChampions / total;
  if (apShare >= 0.65) return { label: 'AP', colorClass: 'text-[#38BDF8]' };
  if (apShare <= 0.35) return { label: 'AD', colorClass: 'text-[#F97316]' };
  return { label: 'Híbrido', colorClass: 'text-[#E9B949]' };
}

function wrColorClass(wrPct: number): string {
  if (wrPct >= 56) return 'text-[#34D399]';
  if (wrPct >= 50) return 'text-[#22D3EE]';
  if (wrPct >= 45) return 'text-[#E9B949]';
  return 'text-[#FB7185]';
}

export function ProfileView({
  mode,
  profile,
  patchVersion,
  primaryRole,
  zenMode,
  lcuConnected,
  activeMission,
  matches,
  totalStored,
  stats,
  loading,
  syncing,
  error,
  queueFilter,
  championFilter,
  onQueueFilterChange,
  onChampionFilterChange,
  onOpenMatchAutopsy,
  onSync,
  onRetry,
  onSwitchToDemo,
  onNavigateTab,
  onOpenSettings,
}: ProfileViewProps) {
  const [subTab, setSubTab] = useState<ProfileSubTab>('overview');
  const [poolRoleFilter, setPoolRoleFilter] = useState<'ALL' | Role>('ALL');
  const [hoveredLpIdx, setHoveredLpIdx] = useState<number | null>(null);

  // Construir serie de LP real o estimada honestamente desde partidas guardadas
  const lpSeries = useMemo(() => {
    const real = profile?.lpHistory || [];
    if (real.length >= 2) {
      return { points: real, isEstimated: false };
    }
    const solo = profile?.solo;
    const soloMatches = matches.filter(
      (m) => m.queueGroup === 'ranked_solo' && m.result !== 'REMAKE'
    );
    if (!solo || soloMatches.length === 0) {
      return { points: real, isEstimated: false };
    }
    // Reconstruir tendencia hacia atrás (+20 / -18 LP aprox por partida)
    const currentScore = rankedToScore(solo.tier, solo.division, solo.lp);
    const ordered = [...soloMatches].reverse();
    let rolling = currentScore;
    const reversed: LpHistoryPoint[] = [];
    for (let i = soloMatches.length - 1; i >= 0; i -= 1) {
      const m = soloMatches[i];
      reversed.push({
        recordedAt: m.playedAt,
        tier: solo.tier,
        division: solo.division,
        lp: solo.lp,
        score: rolling,
        wins: solo.wins,
        losses: solo.losses,
      });
      rolling += m.result === 'WIN' ? -20 : 18;
    }
    reversed.reverse();
    // Asegurar que orden cronológico sea consistente
    if (ordered.length > 0 && reversed.length > 1) {
      const firstScore = currentScore - soloMatches.reduce((acc, m) => acc + (m.result === 'WIN' ? 20 : -18), 0);
      let s = Math.max(0, firstScore);
      const pts: LpHistoryPoint[] = [];
      for (const m of ordered) {
        s = Math.max(0, s + (m.result === 'WIN' ? 20 : -18));
        const label = scoreToRankLabel(s);
        const [tierPart, lpPart] = label.split(' · ');
        const tierTokens = tierPart.split(' ');
        pts.push({
          recordedAt: m.playedAt,
          tier: tierTokens[0] || solo.tier,
          division: tierTokens[1] || null,
          lp: Number((lpPart || '0').replace(/\D/g, '')) || 0,
          score: s,
          wins: solo.wins,
          losses: solo.losses,
        });
      }
      return { points: pts, isEstimated: true };
    }
    return { points: reversed, isEstimated: true };
  }, [profile, matches]);

  const peakPoint = useMemo(() => {
    if (lpSeries.points.length === 0) return null;
    return lpSeries.points.reduce((best, p) => (p.score > best.score ? p : best), lpSeries.points[0]);
  }, [lpSeries.points]);

  // Hub de bienvenida comercial cuando LoL está cerrado y aún no hay partidas guardadas
  if (mode === 'live' && !lcuConnected && !profile && matches.length === 0 && !loading) {
    return (
      <div className="sss-fade-in space-y-5">
        <PrioritySlab label="Prio listo · Conexión automática">
          <div className="space-y-2">
            <h2 className="font-display text-[40px] font-bold leading-none text-[#F0F6FC] sm:text-[48px]">
              Listo para tu próxima partida.
            </h2>
            <p className="max-w-2xl text-[15px] text-[#94ADC7]">
              Abre League of Legends y Prio conectará tu perfil, rango, runas, hechizos, tienda y overlays automáticamente. Mientras tanto puedes explorar:
            </p>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <button
              type="button"
              onClick={() => onNavigateTab?.('draft')}
              className="hex-panel-interactive flex flex-col justify-between gap-2 rounded-[4px] p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
                  100% Gratis
                </span>
                <ArrowRight className="h-4 w-4 text-[#22D3EE]" />
              </div>
              <div>
                <p className="text-[15px] font-bold text-[#F0F6FC]">173 Builds Pro &amp; OTP</p>
                <p className="mt-0.5 text-[12px] text-[#94ADC7]">
                  Explora runas, ítems y matchups de todos los campeones.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab?.('tierlist')}
              className="hex-panel-interactive flex flex-col justify-between gap-2 rounded-[4px] p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
                  Tiempo Real
                </span>
                <ArrowRight className="h-4 w-4 text-[#E9B949]" />
              </div>
              <div>
                <p className="text-[15px] font-bold text-[#F0F6FC]">Tier List Challenger en Vivo</p>
                <p className="mt-0.5 text-[12px] text-[#94ADC7]">
                  Winrate real de KR, EUW, NA, LAS y BR en el parche {patchVersion}.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => onOpenSettings?.()}
              className="hex-panel-interactive flex flex-col justify-between gap-2 rounded-[4px] p-4 text-left"
            >
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#34D399]">
                  Personaliza
                </span>
                <ArrowRight className="h-4 w-4 text-[#34D399]" />
              </div>
              <div>
                <p className="text-[15px] font-bold text-[#F0F6FC]">Hechizos, Overlays y QR</p>
                <p className="mt-0.5 text-[12px] text-[#94ADC7]">
                  Ajusta tu tecla Destello, panel Tab y segunda pantalla Android.
                </p>
              </div>
            </button>
          </div>
        </PrioritySlab>

        <p className="text-center text-[12px] text-[#8BA0B8]">
          ¿Quieres ver una simulación sin abrir LoL?{' '}
          <button
            type="button"
            onClick={onSwitchToDemo}
            className="font-semibold text-[#22D3EE] hover:underline"
          >
            Abrir simulador
          </button>
        </p>
      </div>
    );
  }

  const solo = profile?.solo;
  const flex = profile?.flex;
  const soloWr =
    solo && solo.wins + solo.losses > 0
      ? Math.round((solo.wins / (solo.wins + solo.losses)) * 100)
      : null;
  const missionTargetGameId = activeMission?.sourceGameId || matches[0]?.gameId || null;

  // Resumen de sesión (últimas 10 partidas visibles sin remake)
  const validMatches = matches.filter((m) => m.result !== 'REMAKE');
  const recentSample = validMatches.slice(0, 10);
  const recentWins = recentSample.filter((m) => m.result === 'WIN').length;
  const recentLosses = recentSample.length - recentWins;
  const recentWr = recentSample.length > 0 ? Math.round((recentWins / recentSample.length) * 100) : null;
  const recentAvgKda =
    recentSample.length > 0
      ? (
          recentSample.reduce((s, m) => s + m.kills + m.assists, 0) /
          Math.max(1, recentSample.reduce((s, m) => s + m.deaths, 0))
        ).toFixed(2)
      : null;

  // Pool filtrado por rol
  const roleStats =
    poolRoleFilter === 'ALL'
      ? stats
      : stats.filter((s) => s.role === poolRoleFilter || s.role === null);

  // Diagnóstico Pool Lab
  const labData = (() => {
    const totalGames = validMatches.length;
    const totalWins = validMatches.filter((m) => m.result === 'WIN').length;
    const wr = totalGames > 0 ? Math.round((totalWins / totalGames) * 100) : 0;
    const uniqueChamps = stats.length;
    const core = [...stats]
      .filter((s) => s.games >= 1)
      .sort((a, b) => b.adjustedWinrate - a.adjustedWinrate || b.games - a.games)
      .slice(0, 4);
    const struggling = stats.filter(
      (s) => s.games >= 3 && s.winrate !== null && s.winrate < 0.45
    );
    const totalPhys = validMatches.reduce((s, m) => s + m.physicalDamageToChampions, 0);
    const totalMag = validMatches.reduce((s, m) => s + m.magicDamageToChampions, 0);
    const dmgSum = Math.max(1, totalPhys + totalMag);
    const adPct = Math.round((totalPhys / dmgSum) * 100);
    const apPct = 100 - adPct;

    const onRoleMatches = validMatches.filter((m) => m.role === primaryRole);
    const offRoleMatches = validMatches.filter((m) => m.role && m.role !== primaryRole);
    const offRolePct =
      totalGames > 0 ? Math.round((offRoleMatches.length / totalGames) * 100) : 0;
    const onRoleWr =
      onRoleMatches.length > 0
        ? Math.round(
            (onRoleMatches.filter((m) => m.result === 'WIN').length / onRoleMatches.length) * 100
          )
        : null;
    const offRoleWr =
      offRoleMatches.length > 0
        ? Math.round(
            (offRoleMatches.filter((m) => m.result === 'WIN').length / offRoleMatches.length) * 100
          )
        : null;

    const avgDeaths =
      totalGames > 0
        ? validMatches.reduce((s, m) => s + m.deaths, 0) / totalGames
        : 0;
    const avgCsMin =
      totalGames > 0
        ? validMatches.reduce((s, m) => s + m.csPerMin, 0) / totalGames
        : 0;

    let archetype = 'Pool Equilibrado';
    let archetypeSub = 'Combinación sana entre variedad y maestría.';
    if (uniqueChamps <= 2) {
      archetype = 'Especialista OTP';
      archetypeSub = 'Máxima profundidad mecánica; vigila tener 1 pick de respaldo ante bans.';
    } else if (uniqueChamps <= 4) {
      archetype = 'Pool Compacto Ideal';
      archetypeSub = 'Tamaño óptimo para escalar en Solo Q con consistencia.';
    } else if (offRolePct >= 30) {
      archetype = 'Flex Multi-Rol';
      archetypeSub = 'Juegas muchos roles distintos; concentrarte en 1–2 roles subirá tu WR.';
    } else {
      archetype = 'Híbrido Amplio';
      archetypeSub = `Repartes tus partidas entre ${uniqueChamps} campeones. Enfócate en tu Top 3.`;
    }

    const coreNames = new Set(core.map((c) => c.championName.toLowerCase()));
    const picks = COMPLEMENTARY_PICKS[primaryRole];
    const suggestedPick =
      apPct < 30 && !coreNames.has(picks.ap.toLowerCase())
        ? { name: picks.ap, reason: 'Aporta daño AP para equilibrar tu pool.' }
        : adPct < 30 && !coreNames.has(picks.ad.toLowerCase())
          ? { name: picks.ad, reason: 'Aporta daño AD sostenido cuando tu equipo va lleno de AP.' }
          : { name: picks.frontline, reason: 'Te da iniciación y frontline fiable para peleas 5v5.' };

    return {
      totalGames,
      wr,
      uniqueChamps,
      core,
      struggling,
      adPct,
      apPct,
      offRolePct,
      onRoleWr,
      offRoleWr,
      avgDeaths,
      avgCsMin,
      archetype,
      archetypeSub,
      suggestedPick,
    };
  })();

  // Helper para renderizar sparkline SVG pequeña
  const renderMiniSparkline = () => {
    const pts = lpSeries.points;
    if (pts.length < 2) {
      return (
        <p className="py-4 text-[12px] text-[#8BA0B8]">
          Juega otra partida clasificatoria para trazar tu curva real de LP.
        </p>
      );
    }
    const w = 280;
    const h = 68;
    const minS = Math.min(...pts.map((p) => p.score)) - 25;
    const maxS = Math.max(...pts.map((p) => p.score)) + 25;
    const span = Math.max(1, maxS - minS);
    const coords = pts.map((p, i) => ({
      x: (i / (pts.length - 1)) * w,
      y: h - 8 - ((p.score - minS) / span) * (h - 16),
    }));
    const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
    const areaD = `${lineD} L ${w} ${h} L 0 ${h} Z`;
    const last = coords[coords.length - 1];
    return (
      <svg viewBox={`0 0 ${w} ${h}`} className="h-[68px] w-full overflow-visible">
        <defs>
          <linearGradient id="miniLpGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path d={areaD} fill="url(#miniLpGrad)" />
        <path d={lineD} fill="none" stroke="#22D3EE" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx={last.x} cy={last.y} r="3.5" fill="#E9B949" stroke="#06090F" strokeWidth="1.5" />
      </svg>
    );
  };

  // Gráfico LP a pantalla completa
  const renderFullLpChart = () => {
    const pts = lpSeries.points;
    if (pts.length < 2) {
      return (
        <div className="hex-panel rounded-[2px] p-8 text-center">
          <TrendingUp className="mx-auto mb-3 h-8 w-8 text-[#22D3EE]" />
          <p className="text-[16px] font-semibold text-[#F0F6FC]">
            Aún no hay suficientes puntos de LP
          </p>
          <p className="mt-1 text-[14px] text-[#8BA0B8]">
            Prio guardará automáticamente tu LP exacto cada vez que cambie tras tus partidas clasificatorias.
          </p>
        </div>
      );
    }
    const w = 960;
    const h = 290;
    const padL = 78;
    const padR = 24;
    const padT = 24;
    const padB = 34;
    const rawMin = Math.min(...pts.map((p) => p.score));
    const rawMax = Math.max(...pts.map((p) => p.score));
    const minS = Math.floor((rawMin - 60) / 100) * 100;
    const maxS = Math.ceil((rawMax + 60) / 100) * 100;
    const span = Math.max(200, maxS - minS);

    const xOf = (i: number) => padL + (i / (pts.length - 1)) * (w - padL - padR);
    const yOf = (s: number) => h - padB - ((s - minS) / span) * (h - padT - padB);

    const lineD = pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xOf(i).toFixed(1)} ${yOf(p.score).toFixed(1)}`)
      .join(' ');
    const areaD = `${lineD} L ${xOf(pts.length - 1).toFixed(1)} ${(h - padB).toFixed(1)} L ${xOf(0).toFixed(1)} ${(h - padB).toFixed(1)} Z`;

    const refLines = [
      { label: 'Bronce', score: 400 },
      { label: 'Plata', score: 800 },
      { label: 'Oro', score: 1200 },
      { label: 'Platino', score: 1600 },
      { label: 'Esmeralda', score: 2000 },
      { label: 'Diamante', score: 2400 },
      { label: 'Maestro', score: 2800 },
    ].filter((t) => t.score >= minS && t.score <= maxS);

    const hovered = hoveredLpIdx !== null ? pts[hoveredLpIdx] : null;

    return (
      <div className="hex-panel rounded-[2px] p-4 sm:p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rotate-45 bg-[#22D3EE]" />
            <h3 className="text-[15px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
              Evolución de LP · Ranked Solo
            </h3>
          </div>
          {hovered ? (
            <p className="text-[13px] font-semibold text-[#E9B949] tabular-nums">
              {formatShortDate(hovered.recordedAt)} · {hovered.tier}
              {hovered.division ? ` ${hovered.division}` : ''} · {hovered.lp} LP ({hovered.wins}V–{hovered.losses}D)
            </p>
          ) : (
            <p className="text-[12px] text-[#8BA0B8]">
              Pasa el cursor por cualquier punto para ver el detalle
            </p>
          )}
        </div>

        <div className="w-full overflow-x-auto">
          <svg viewBox={`0 0 ${w} ${h}`} className="min-w-[600px] w-full">
            <defs>
              <linearGradient id="fullLpArea" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.28" />
                <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
              </linearGradient>
              <linearGradient id="fullLpStroke" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#38BDF8" />
                <stop offset="55%" stopColor="#22D3EE" />
                <stop offset="100%" stopColor="#E9B949" />
              </linearGradient>
            </defs>

            {refLines.map((rl) => {
              const y = yOf(rl.score);
              return (
                <g key={rl.label}>
                  <line
                    x1={padL}
                    y1={y}
                    x2={w - padR}
                    y2={y}
                    stroke="#1B2A3E"
                    strokeDasharray="4 4"
                  />
                  <text
                    x={padL - 10}
                    y={y + 4}
                    textAnchor="end"
                    fontSize="12"
                    fill="#8BA0B8"
                  >
                    {rl.label}
                  </text>
                </g>
              );
            })}

            <path d={areaD} fill="url(#fullLpArea)" />
            <path
              d={lineD}
              fill="none"
              stroke="url(#fullLpStroke)"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />

            {pts.map((p, i) => {
              const cx = xOf(i);
              const cy = yOf(p.score);
              const isActive = hoveredLpIdx === i;
              const isPeak = peakPoint === p;
              const showLabel =
                i === 0 || i === pts.length - 1 || i % Math.max(1, Math.floor(pts.length / 6)) === 0;
              return (
                <g key={`${p.recordedAt}-${i}`}>
                  {showLabel && (
                    <text
                      x={cx}
                      y={h - 10}
                      textAnchor="middle"
                      fontSize="11"
                      fill="#8BA0B8"
                    >
                      {formatShortDate(p.recordedAt)}
                    </text>
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isActive ? 6.5 : isPeak ? 5 : 3.5}
                    fill={isPeak ? '#34D399' : isActive ? '#E9B949' : '#22D3EE'}
                    stroke="#06090F"
                    strokeWidth="2"
                    className="cursor-pointer transition-all"
                    onMouseEnter={() => setHoveredLpIdx(i)}
                    onMouseLeave={() => setHoveredLpIdx(null)}
                  />
                </g>
              );
            })}
          </svg>
        </div>

        {lpSeries.isEstimated && (
          <p className="mt-3 border-l-2 border-[#E9B949] pl-3 text-[12px] text-[#94ADC7]">
            Tendencia estimada desde tus partidas guardadas. Prio registrará tu LP exacto automáticamente después de cada partida clasificatoria.
          </p>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Cabecera Hero con Splash */}
      <ChampionSplash
        championKey={profile?.splashChampionKey || stats[0]?.championKey}
        heightClass="h-[195px] sm:h-[225px]"
      >
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <div className="mb-1 flex flex-wrap items-center gap-2">
              {profile?.level && (
                <span className="rounded-[2px] border border-[#22D3EE]/50 bg-[#0A1320]/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#22D3EE] tabular-nums">
                  Nivel {profile.level}
                </span>
              )}
              <span className="rounded-[2px] border border-[#E9B949]/40 bg-[#0A1320]/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                0% Anuncios
              </span>
            </div>
            <h2 className="font-display text-[46px] font-bold leading-none text-[#F0F6FC] sm:text-[56px]">
              {profile?.riotId || 'Perfil de jugador'}
            </h2>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[14px] text-[#F0F6FC] tabular-nums">
              {solo ? (
                <>
                  <span className="font-bold text-[#E9B949]">
                    {solo.tier}
                    {solo.division ? ` ${solo.division}` : ''} · {solo.lp} LP
                  </span>
                  <span className="text-[#94ADC7]">
                    {solo.wins}V – {solo.losses}D{soloWr !== null ? ` (${soloWr}% WR)` : ''}
                  </span>
                </>
              ) : (
                <span className="text-[#94ADC7]">Sin clasificar en SoloQ</span>
              )}
              {mode === 'live' && !lcuConnected && profile && (
                <span className="text-[12px] text-[#8BA0B8]">
                  · Datos del {formatAbsoluteDate(profile.lastSyncAt)}
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing || (mode === 'live' && !lcuConnected)}
            className="hex-btn-ghost inline-flex min-h-[38px] items-center gap-2 rounded-[3px] px-4 text-[13px] font-semibold disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </ChampionSplash>

      {/* Sub-navegación estilo Blitz-Killer (4 pestañas) */}
      <div
        className="flex flex-wrap items-center gap-1 border-b border-[#1B2A3E]"
        role="tablist"
        aria-label="Secciones del perfil"
      >
        {([
          { id: 'overview', label: 'Resumen', icon: BarChart3 },
          { id: 'pool', label: 'Champion Pool', icon: Shield },
          { id: 'lab', label: 'Pool Lab', icon: Sparkles },
          { id: 'lp', label: 'Historial LP', icon: TrendingUp },
        ] as const).map(({ id, label, icon: Icon }) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setSubTab(id)}
              className={`relative inline-flex min-h-[42px] items-center gap-2 px-4 text-[13px] font-bold uppercase tracking-[0.06em] transition ${
                active
                  ? 'text-[#22D3EE]'
                  : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {label}
              {active && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-[#22D3EE] shadow-[0_0_10px_rgba(34,211,238,0.8)]"
                />
              )}
            </button>
          );
        })}
      </div>

      {/* Error */}
      {error && (
        <div className="hex-panel flex flex-wrap items-center justify-between gap-3 rounded-[2px] border-l-2 border-l-[#FB7185] px-4 py-3 text-[14px] text-[#F0F6FC]">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="hex-btn-ghost min-h-[34px] rounded-[3px] px-3 text-[13px] font-semibold"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* === SUB-TAB 1: RESUMEN === */}
      {subTab === 'overview' && (
        <div className="space-y-5">
          {/* Hexágono GPI 6 ejes (estilo Porofessor / Mobalytics) */}
          <GpiHexagonCard profile={computeClientGpi(matches, primaryRole)} />

          {/* La Losa (única) */}
          <PrioritySlab label="Tu misión activa">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <h3 className="font-display text-[34px] font-bold leading-none text-[#F0F6FC] sm:text-[40px]">
                  {activeMission?.title || 'Juega una partida para fijar tu primera misión'}
                </h3>
                {activeMission?.why && (
                  <p className="mt-2 text-[14px] text-[#94ADC7]">{activeMission.why}</p>
                )}
              </div>
              {missionTargetGameId && (
                <button
                  type="button"
                  onClick={() => onOpenMatchAutopsy(missionTargetGameId)}
                  className="hex-btn-primary min-h-[40px] shrink-0 rounded-[2px] px-5 text-[14px]"
                >
                  Ver por qué
                </button>
              )}
            </div>
          </PrioritySlab>

          <div className="grid gap-5 lg:grid-cols-12">
            {/* Rail Izquierdo: Ranked + Mini LP + Rendimiento Campeones */}
            <aside className="space-y-4 lg:col-span-4">
              {/* Ranked Solo Card */}
              <section className="hex-panel rounded-[2px] p-4" aria-label="Rango clasificatoria">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
                    Ranked Solo
                  </span>
                  {soloWr !== null && (
                    <span className={`text-[12px] font-bold tabular-nums ${wrColorClass(soloWr)}`}>
                      {soloWr}% WR
                    </span>
                  )}
                </div>

                {solo ? (
                  <>
                    <div className="mt-2 flex items-baseline justify-between gap-2">
                      <p className="font-display text-[32px] font-bold leading-none text-[#E9B949]">
                        {solo.tier}
                        {solo.division ? ` ${solo.division}` : ''}
                      </p>
                      <span className="text-[16px] font-bold text-[#F0F6FC] tabular-nums">
                        {solo.lp} LP
                      </span>
                    </div>
                    <div className="mt-2.5 h-2 w-full overflow-hidden rounded-[1px] bg-[#06090F] ring-1 ring-[#1B2A3E]">
                      <div
                        className="h-full bg-gradient-to-r from-[#22D3EE] to-[#E9B949] transition-all"
                        style={{ width: `${Math.min(100, Math.max(4, solo.lp))}%` }}
                      />
                    </div>
                    <p className="mt-2 text-[13px] text-[#8BA0B8] tabular-nums">
                      {solo.wins}V – {solo.losses}D · {solo.wins + solo.losses} partidas
                    </p>
                  </>
                ) : (
                  <p className="mt-2 text-[14px] text-[#8BA0B8]">Sin clasificar todavía</p>
                )}

                {flex && (
                  <div className="mt-3 flex items-center justify-between border-t border-[#1B2A3E] pt-2.5 text-[12px] tabular-nums">
                    <span className="font-semibold text-[#8BA0B8]">Ranked Flex</span>
                    <span className="font-semibold text-[#F0F6FC]">
                      {flex.tier}
                      {flex.division ? ` ${flex.division}` : ''} · {flex.lp} LP
                    </span>
                  </div>
                )}
              </section>

              {/* Mini LP Sparkline Card */}
              <section className="hex-panel rounded-[2px] p-4" aria-label="Resumen de LP">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#E9B949]">
                    Historial LP
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('lp')}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#22D3EE] hover:underline"
                  >
                    Ver completo <ArrowRight className="h-3 w-3" />
                  </button>
                </div>
                {peakPoint && (
                  <p className="mb-2 text-[12px] text-[#8BA0B8] tabular-nums">
                    Pico:{' '}
                    <span className="font-bold text-[#34D399]">
                      {scoreToRankLabel(peakPoint.score)}
                    </span>
                  </p>
                )}
                {renderMiniSparkline()}
              </section>

              {/* Rendimiento por campeón (Top 6) */}
              <section className="hex-panel rounded-[2px] p-4" aria-label="Rendimiento por campeón">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#F0F6FC]">
                    Rendimiento Campeones
                  </span>
                  <button
                    type="button"
                    onClick={() => setSubTab('pool')}
                    className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#22D3EE] hover:underline"
                  >
                    Ver todos <ArrowRight className="h-3 w-3" />
                  </button>
                </div>

                {loading && stats.length === 0 ? (
                  <div className="space-y-2">
                    {[0, 1, 2, 3].map((i) => (
                      <div key={i} className="h-11 bg-[#101927]" />
                    ))}
                  </div>
                ) : stats.length === 0 ? (
                  <p className="text-[13px] text-[#8BA0B8]">Aún no hay partidas en esta cola.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {stats.slice(0, 6).map((s) => {
                      const selected = championFilter === s.championId;
                      const wrPct = s.winrate !== null ? Math.round(s.winrate * 100) : null;
                      return (
                        <li key={s.championId}>
                          <button
                            type="button"
                            onClick={() =>
                              onChampionFilterChange(selected ? null : s.championId)
                            }
                            aria-pressed={selected}
                            className={`flex w-full items-center justify-between gap-2.5 rounded-[2px] border px-2 py-2 text-left transition ${
                              selected
                                ? 'border-[#22D3EE]/70 bg-[#22D3EE]/10'
                                : 'border-transparent hover:border-[#1B2A3E] hover:bg-[#101927]/70'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <img
                                src={s.championIconUrl}
                                alt={s.championName}
                                className="h-9 w-9 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                              />
                              <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold text-[#F0F6FC]">
                                  {s.championName}
                                </p>
                                <p className="text-[11px] text-[#8BA0B8] tabular-nums">
                                  {s.kda.toFixed(1)} KDA · {s.csPerMin} CS/m
                                </p>
                              </div>
                            </div>
                            <div className="shrink-0 text-right tabular-nums">
                              {wrPct !== null ? (
                                <p className={`text-[13px] font-bold ${wrColorClass(wrPct)}`}>
                                  {wrPct}% WR
                                </p>
                              ) : (
                                <p className="text-[12px] text-[#8BA0B8]">{s.games}p</p>
                              )}
                              <p className="text-[11px] text-[#8BA0B8]">
                                {s.wins}V–{s.losses}D
                              </p>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            </aside>

            {/* Columna Derecha: Filtros + Sesión + Tarjetas de Partidas estilo Hextech */}
            <section className="space-y-3 lg:col-span-8" aria-label="Partidas recientes">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-2">
                  <h3 className="text-[16px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
                    Historial de Partidas
                  </h3>
                  {championFilter !== null && (
                    <button
                      type="button"
                      onClick={() => onChampionFilterChange(null)}
                      className="text-[12px] font-semibold text-[#22D3EE] underline underline-offset-4"
                    >
                      Quitar filtro
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="sr-only" htmlFor="queue-filter">
                    Filtrar por cola
                  </label>
                  <select
                    id="queue-filter"
                    value={queueFilter}
                    onChange={(e) => onQueueFilterChange(e.target.value)}
                    className="min-h-[34px] rounded-[2px] border border-[#1E3048] bg-[#0B121E] px-2.5 text-[12px] font-semibold text-[#F0F6FC]"
                  >
                    <option value="all">Todas las colas</option>
                    <option value="ranked_solo">SoloQ</option>
                    <option value="ranked_flex">Flex</option>
                    <option value="normal">Normal</option>
                    <option value="aram">ARAM</option>
                  </select>

                  <label className="sr-only" htmlFor="champ-filter">
                    Filtrar por campeón
                  </label>
                  <select
                    id="champ-filter"
                    value={championFilter ?? ''}
                    onChange={(e) =>
                      onChampionFilterChange(e.target.value ? Number(e.target.value) : null)
                    }
                    className="min-h-[34px] rounded-[2px] border border-[#1E3048] bg-[#0B121E] px-2.5 text-[12px] font-semibold text-[#F0F6FC]"
                  >
                    <option value="">Todos los campeones</option>
                    {stats.map((s) => (
                      <option key={s.championId} value={s.championId}>
                        {s.championName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Franja de resumen de sesión */}
              {recentSample.length > 0 && (
                <div className="hex-panel flex flex-wrap items-center justify-between gap-3 rounded-[2px] px-4 py-2.5 text-[13px] tabular-nums">
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                      Últimas {recentSample.length}
                    </span>
                    <span className="font-bold text-[#F0F6FC]">
                      {recentWins}V {recentLosses}D
                    </span>
                    {recentWr !== null && (
                      <span className={`font-bold ${wrColorClass(recentWr)}`}>
                        ({recentWr}%)
                      </span>
                    )}
                    {recentAvgKda && (
                      <span className="text-[#94ADC7]">{recentAvgKda} KDA</span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {stats.slice(0, 5).map((s) => (
                      <div key={s.championId} className="relative" title={`${s.championName}: ${s.wins}V ${s.losses}D`}>
                        <img
                          src={s.championIconUrl}
                          alt={s.championName}
                          className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] object-cover"
                        />
                        <span className="absolute -bottom-1 left-0 right-0 bg-[#06090F]/90 text-center text-[9px] font-bold leading-tight text-[#F0F6FC]">
                          {s.wins}V{s.losses}D
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Tarjetas ricas de partida (clic → Autopsia completa) */}
              {loading && matches.length === 0 ? (
                <div className="space-y-2.5">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-[88px] w-full bg-[#0D1624]" />
                  ))}
                </div>
              ) : matches.length === 0 ? (
                <div className="hex-panel rounded-[2px] p-6 text-[14px] text-[#8BA0B8]">
                  No hay partidas que coincidan con este filtro.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {matches.map((m) => {
                    const isWin = m.result === 'WIN';
                    const isLoss = m.result === 'LOSS';
                    const kdaRatio = ((m.kills + m.assists) / Math.max(1, m.deaths)).toFixed(1);
                    const dmg = damageTag(m);
                    const badges = computeMatchBadges(m);
                    const items = m.itemIds.filter((id) => id > 0).slice(0, 6);

                    return (
                      <button
                        key={m.gameId}
                        type="button"
                        onClick={() => onOpenMatchAutopsy(m.gameId)}
                        className={`group relative flex w-full flex-wrap items-center justify-between gap-3 overflow-hidden rounded-[2px] border border-l-[3px] px-3.5 py-3 text-left transition ${
                          isWin
                            ? 'border-[#1E3A3E] border-l-[#34D399] bg-gradient-to-r from-[#0B2324]/90 via-[#0B1522]/92 to-[#09111D]/95 hover:border-[#34D399]/60'
                            : isLoss
                              ? 'border-[#3B1E2B] border-l-[#FB7185] bg-gradient-to-r from-[#241019]/90 via-[#0F1320]/92 to-[#09111D]/95 hover:border-[#FB7185]/60'
                              : 'border-[#1B2A3E] border-l-[#8BA0B8] bg-[#0B121E]/90 hover:border-[#22D3EE]/50'
                        }`}
                      >
                        {/* Izquierda: Campeón + Resultado + KDA */}
                        <div className="flex min-w-[230px] flex-1 items-center gap-3">
                          <img
                            src={m.championIconUrl}
                            alt={m.championName}
                            className={`h-12 w-12 shrink-0 rounded-[3px] border object-cover ${
                              isWin ? 'border-[#34D399]/50' : isLoss ? 'border-[#FB7185]/50' : 'border-[#1B2A3E]'
                            }`}
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px]">
                              <span
                                className={`font-bold uppercase tracking-[0.04em] ${
                                  isWin ? 'text-[#34D399]' : isLoss ? 'text-[#FB7185]' : 'text-[#8BA0B8]'
                                }`}
                              >
                                {isWin ? 'Victoria' : isLoss ? 'Derrota' : 'Remake'}
                              </span>
                              <span className="text-[#8BA0B8]">·</span>
                              <span className="text-[#94ADC7]">
                                {QUEUE_LABELS[m.queueGroup] || m.queueGroup}
                              </span>
                              <span className="text-[#8BA0B8]">·</span>
                              <span className="tabular-nums text-[#8BA0B8]">
                                {formatDuration(m.durationSec)}
                              </span>
                              <span className="hidden text-[#8BA0B8] sm:inline">
                                · {formatRelativeDate(m.playedAt)}
                              </span>
                            </div>

                            <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 tabular-nums">
                              <span className="text-[15px] font-bold text-[#F0F6FC]">
                                {m.championName}
                              </span>
                              <span className="text-[14px] font-bold text-[#E9B949]">
                                {kdaRatio} KDA
                              </span>
                              <span className="text-[13px] text-[#94ADC7]">
                                {m.kills}/{m.deaths}/{m.assists}
                              </span>
                              <span className="text-[12px] text-[#8BA0B8]">
                                {m.csPerMin} CS/m ({m.cs})
                              </span>
                              <span className={`text-[11px] font-bold uppercase ${dmg.colorClass}`}>
                                {dmg.label}
                              </span>
                            </div>

                            {/* Badges de rendimiento */}
                            {badges.length > 0 && (
                              <div className="mt-1.5 flex flex-wrap gap-1.5">
                                {badges.map((b) => (
                                  <span
                                    key={b.label}
                                    className={`inline-flex items-center gap-1 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.04em] ${
                                      b.tone === 'gold'
                                        ? 'border-[#E9B949]/50 bg-[#E9B949]/15 text-[#E9B949]'
                                        : b.tone === 'cyan'
                                          ? 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]'
                                          : 'border-[#34D399]/50 bg-[#34D399]/12 text-[#34D399]'
                                    }`}
                                  >
                                    <Award className="h-2.5 w-2.5" />
                                    {b.label}
                                  </span>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Derecha: Ítems reales + acceso Autopsia */}
                        <div className="flex shrink-0 items-center gap-3">
                          {items.length > 0 && (
                            <div className="flex items-center gap-1">
                              {items.map((itemId, idx) => (
                                <img
                                  key={`${m.gameId}-it-${idx}-${itemId}`}
                                  src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/item/${itemId}.png`}
                                  alt=""
                                  aria-hidden="true"
                                  className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] bg-[#06090F] object-cover"
                                />
                              ))}
                            </div>
                          )}
                          <span className="hidden text-[11px] font-bold uppercase tracking-[0.06em] text-[#22D3EE] opacity-0 transition group-hover:opacity-100 sm:inline">
                            Autopsia →
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {totalStored > 0 && (
                <p className="pt-1 text-[12px] text-[#8BA0B8] tabular-nums">
                  {totalStored < 20 && mode === 'live'
                    ? `Tienes ${totalStored} partidas guardadas. Prio irá sumando cada nueva partida automáticamente.`
                    : `Mostrando ${matches.length} de ${totalStored} partidas guardadas.`}
                </p>
              )}
            </section>
          </div>
        </div>
      )}

      {/* === SUB-TAB 2: CHAMPION POOL (Visual Grid) === */}
      {subTab === 'pool' && (
        <section className="space-y-4" aria-label="Champion Pool visual">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {(['ALL', 'TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'] as const).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setPoolRoleFilter(r)}
                  className={`min-h-[34px] rounded-[2px] border px-3 text-[12px] font-bold uppercase tracking-[0.05em] transition ${
                    poolRoleFilter === r
                      ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                      : 'border-[#1B2A3E] bg-[#0B121E] text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  {r === 'ALL' ? 'Todos' : ROLE_LABELS[r]}
                </button>
              ))}
            </div>
            <span className="text-[12px] text-[#8BA0B8] tabular-nums">
              {roleStats.length} campeones registrados · Clic para filtrar partidas
            </span>
          </div>

          {roleStats.length === 0 ? (
            <div className="hex-panel rounded-[2px] p-6 text-[14px] text-[#8BA0B8]">
              No hay campeones registrados para este rol todavía.
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
              {roleStats.map((s) => {
                const wrPct = s.winrate !== null ? Math.round(s.winrate * 100) : null;
                const badge =
                  s.games >= 3 && wrPct !== null && wrPct >= 55
                    ? { label: 'CORE', cls: 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#22D3EE]' }
                    : s.games >= 3 && wrPct !== null && wrPct < 45
                      ? { label: 'EN RIESGO', cls: 'border-[#FB7185]/60 bg-[#FB7185]/15 text-[#FB7185]' }
                      : { label: 'ACTIVO', cls: 'border-[#E9B949]/45 bg-[#E9B949]/10 text-[#E9B949]' };
                return (
                  <button
                    key={`${s.championId}-${s.role ?? 'all'}`}
                    type="button"
                    onClick={() => {
                      onChampionFilterChange(s.championId);
                      setSubTab('overview');
                    }}
                    className="hex-panel-interactive flex flex-col items-center rounded-[2px] p-3.5 text-center"
                  >
                    <img
                      src={s.championIconUrl}
                      alt={s.championName}
                      className="h-14 w-14 rounded-[3px] border border-[#1B2A3E] object-cover"
                    />
                    <p className="mt-2 truncate text-[14px] font-bold text-[#F0F6FC] w-full">
                      {s.championName}
                    </p>
                    <p className={`mt-0.5 text-[15px] font-bold tabular-nums ${wrPct !== null ? wrColorClass(wrPct) : 'text-[#8BA0B8]'}`}>
                      {wrPct !== null ? `${wrPct}% WR` : `${s.games}p`}
                    </p>
                    <p className="text-[11px] text-[#8BA0B8] tabular-nums">
                      {s.wins}V – {s.losses}D
                    </p>
                    <p className="mt-1 text-[11px] text-[#94ADC7] tabular-nums">
                      {s.kda.toFixed(1)} KDA · {s.csPerMin} CS/m
                    </p>
                    <span className={`mt-2 rounded-[2px] border px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* === SUB-TAB 3: POOL LAB (Diagnóstico inteligente) === */}
      {subTab === 'lab' && (
        <section className="space-y-5" aria-label="Pool Lab">
          <PrioritySlab label={`Pool Lab · ${ROLE_LABELS[primaryRole]} · Análisis de tus partidas`}>
            <div className="grid gap-5 lg:grid-cols-12 lg:items-center">
              <div className="lg:col-span-6">
                <h3 className="font-display text-[42px] font-bold leading-none text-[#F0F6FC] sm:text-[48px]">
                  {labData.archetype}
                </h3>
                <p className="mt-2 text-[14px] text-[#94ADC7]">{labData.archetypeSub}</p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:col-span-6 tabular-nums">
                <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F]/70 p-3">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8BA0B8]">Partidas</p>
                  <p className="font-display text-[28px] font-bold text-[#F0F6FC]">{labData.totalGames}</p>
                </div>
                <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F]/70 p-3">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8BA0B8]">Win Rate</p>
                  <p className={`font-display text-[28px] font-bold ${wrColorClass(labData.wr)}`}>
                    {labData.wr}%
                  </p>
                </div>
                <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F]/70 p-3">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8BA0B8]">Pool</p>
                  <p className="font-display text-[28px] font-bold text-[#22D3EE]">
                    {labData.uniqueChamps} <span className="text-[15px] text-[#8BA0B8]">/ 3–4</span>
                  </p>
                </div>
                <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F]/70 p-3">
                  <p className="text-[11px] uppercase tracking-[0.08em] text-[#8BA0B8]">AD / AP</p>
                  <p className="font-display text-[24px] font-bold">
                    <span className="text-[#F97316]">{labData.adPct}%</span>
                    <span className="mx-1 text-[#8BA0B8]">/</span>
                    <span className="text-[#38BDF8]">{labData.apPct}%</span>
                  </p>
                </div>
              </div>
            </div>
          </PrioritySlab>

          {/* Campeones clave del Lab */}
          {labData.core.length > 0 && (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {labData.core.map((c) => {
                const wrPct = c.winrate !== null ? Math.round(c.winrate * 100) : null;
                return (
                  <div key={c.championId} className="hex-panel flex items-center gap-3 rounded-[2px] p-3">
                    <img
                      src={c.championIconUrl}
                      alt={c.championName}
                      className="h-12 w-12 shrink-0 rounded-[2px] border border-[#22D3EE]/50 object-cover"
                    />
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
                        Core
                      </span>
                      <p className="truncate text-[15px] font-bold text-[#F0F6FC]">{c.championName}</p>
                      <p className="text-[12px] text-[#8BA0B8] tabular-nums">
                        {wrPct !== null ? `${wrPct}% WR · ` : ''}
                        {c.games} partidas
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* 6 Tarjetas de diagnóstico */}
          <div className="grid gap-3 md:grid-cols-2">
            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#FB7185] p-4">
              <div className="flex items-center gap-2 text-[#FB7185]">
                <AlertTriangle className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  {zenMode ? 'Campeones en práctica' : 'En riesgo'}
                </h4>
              </div>
              <p className="mt-2 text-[14px] text-[#F0F6FC]">
                {labData.struggling.length > 0
                  ? labData.struggling
                      .slice(0, 3)
                      .map((c) => `${c.championName} (${c.games} partidas)`)
                      .join(' · ')
                  : 'No hay campeones en mala racha con 3+ partidas.'}
              </p>
              <p className="mt-1 text-[12px] text-[#8BA0B8]">
                {zenMode
                  ? 'Afina estos campeones en Normal antes de llevarlos a Solo Q.'
                  : 'Concentra tus clasificatorias en tus campeones Core para frenar fugas de LP.'}
              </p>
            </div>

            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#E9B949] p-4">
              <div className="flex items-center gap-2 text-[#E9B949]">
                <Target className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  Fuera de rol (Off-Role)
                </h4>
              </div>
              <p className="mt-2 text-[14px] text-[#F0F6FC] tabular-nums">
                {labData.offRolePct}% de tus partidas guardadas fueron fuera de {ROLE_LABELS[primaryRole]}.
              </p>
              <p className="mt-1 text-[12px] text-[#8BA0B8] tabular-nums">
                {labData.onRoleWr !== null ? `WR en rol principal: ${labData.onRoleWr}%` : 'Aún sin muestra en tu rol'}
                {labData.offRoleWr !== null ? ` · Fuera de rol: ${labData.offRoleWr}%` : ''}
              </p>
            </div>

            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#22D3EE] p-4">
              <div className="flex items-center gap-2 text-[#22D3EE]">
                <Shield className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  Tamaño del pool
                </h4>
              </div>
              <p className="mt-2 text-[14px] text-[#F0F6FC] tabular-nums">
                Usas {labData.uniqueChamps} campeones (ideal para Solo Q: 3 a 4).
              </p>
              <p className="mt-1 text-[12px] text-[#8BA0B8]">
                {labData.uniqueChamps > 4
                  ? 'Reducir a tus 3–4 mejores acelera la consistencia y la lectura de matchups.'
                  : 'Buen foco. Mantén este núcleo estable durante toda la temporada.'}
              </p>
            </div>

            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#38BDF8] p-4">
              <div className="flex items-center gap-2 text-[#38BDF8]">
                <Flame className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  Balance AD / AP
                </h4>
              </div>
              <div className="mt-2 flex h-2.5 overflow-hidden rounded-[1px] bg-[#06090F]">
                <div className="bg-[#F97316]" style={{ width: `${labData.adPct}%` }} />
                <div className="bg-[#38BDF8]" style={{ width: `${labData.apPct}%` }} />
              </div>
              <p className="mt-2 text-[12px] text-[#94ADC7] tabular-nums">
                {labData.adPct}% daño físico · {labData.apPct}% daño mágico.{' '}
                {labData.adPct > 80 || labData.apPct > 80
                  ? 'Considera añadir un pick del tipo contrario.'
                  : 'Excelente flexibilidad contra composiciones rivales.'}
              </p>
            </div>

            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#34D399] p-4">
              <div className="flex items-center gap-2 text-[#34D399]">
                <Sparkles className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  Qué añadir
                </h4>
              </div>
              <p className="mt-2 text-[15px] font-bold text-[#F0F6FC]">
                Prueba {labData.suggestedPick.name}
              </p>
              <p className="mt-1 text-[12px] text-[#8BA0B8]">
                {labData.suggestedPick.reason}
              </p>
            </div>

            <div className="hex-panel rounded-[2px] border-l-2 border-l-[#E9B949] p-4">
              <div className="flex items-center gap-2 text-[#E9B949]">
                <TrendingUp className="h-4 w-4" />
                <h4 className="text-[13px] font-bold uppercase tracking-[0.08em]">
                  Disciplina de partida
                </h4>
              </div>
              <p className="mt-2 text-[14px] text-[#F0F6FC] tabular-nums">
                Media actual: {labData.avgDeaths.toFixed(1)} muertes · {labData.avgCsMin.toFixed(1)} CS/min
              </p>
              <p className="mt-1 text-[12px] text-[#8BA0B8]">
                {labData.avgDeaths >= 5.5
                  ? 'Objetivo: bajar de 4 muertes por partida antes de forzar peleas de objetivo.'
                  : 'Buena supervivencia. Prioriza convertir cada ventaja en torre o Barón.'}
              </p>
            </div>
          </div>
        </section>
      )}

      {/* === SUB-TAB 4: HISTORIAL LP === */}
      {subTab === 'lp' && (
        <section className="space-y-4" aria-label="Historial de LP">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 tabular-nums">
            <div className="hex-panel rounded-[2px] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8BA0B8]">
                Pico registrado
              </p>
              <p className="mt-1 font-display text-[28px] font-bold text-[#34D399]">
                {peakPoint ? scoreToRankLabel(peakPoint.score) : '–'}
              </p>
            </div>
            <div className="hex-panel rounded-[2px] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8BA0B8]">
                Rango actual
              </p>
              <p className="mt-1 font-display text-[28px] font-bold text-[#E9B949]">
                {solo ? `${solo.tier}${solo.division ? ` ${solo.division}` : ''} · ${solo.lp} LP` : 'Sin clasificar'}
              </p>
            </div>
            <div className="hex-panel rounded-[2px] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8BA0B8]">
                Variación neta
              </p>
              {(() => {
                const delta =
                  lpSeries.points.length >= 2
                    ? lpSeries.points[lpSeries.points.length - 1].score - lpSeries.points[0].score
                    : 0;
                return (
                  <p
                    className={`mt-1 font-display text-[28px] font-bold ${
                      delta > 0 ? 'text-[#34D399]' : delta < 0 ? 'text-[#FB7185]' : 'text-[#F0F6FC]'
                    }`}
                  >
                    {delta > 0 ? `+${delta}` : delta} LP
                  </p>
                );
              })()}
            </div>
            <div className="hex-panel rounded-[2px] p-4">
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#8BA0B8]">
                Puntos guardados
              </p>
              <p className="mt-1 font-display text-[28px] font-bold text-[#22D3EE]">
                {lpSeries.points.length}
              </p>
            </div>
          </div>

          {renderFullLpChart()}
        </section>
      )}
    </div>
  );
}

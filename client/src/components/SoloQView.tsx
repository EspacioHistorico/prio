import type {
  AppMode,
  ChampionPersonalStats,
  MatchSummary,
  Role,
  TabHudMode,
} from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';

interface SoloQViewProps {
  matches: MatchSummary[];
  stats: ChampionPersonalStats[];
  primaryRole: Role;
  zenMode: boolean;
  tabHudEnabled: boolean;
  tabHudMode: TabHudMode;
  tabHudScale: number;
  onToggleTabHud: () => void;
  onChangeTabHudMode: (mode: TabHudMode) => void;
  onChangeTabHudScale: (scale: number) => void;
  onOpenMatchAutopsy: (gameId: string) => void;
  mode: AppMode;
}

const ROLE_LABELS: Record<Role, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

const ROLE_SOLOQ_GUIDE: Record<Role, { lane: string; close: string; comeback: string }> = {
  TOP: {
    lane: 'Controla el primer oleaje y tradea solo cuando tengas ventaja de nivel o cooldowns.',
    close: 'Empuja lateral opuesto al objetivo mayor: atrae a 2 rivales y rota o tira torre.',
    comeback: 'Prioriza XP bajo torre, farmea laterales seguras y evita bajar a peleas perdidas.',
  },
  JUNGLE: {
    lane: 'Juega alrededor de la línea con ventaja real (no fuerces ganks en líneas 0/3).',
    close: 'Quita campamentos enemigos tras cada baja y prepara objetivos 45 s antes con visión.',
    comeback: 'Busca bounties aislados en flancos y defiende el lado del mapa donde aún haya torres.',
  },
  MIDDLE: {
    lane: 'Gana prioridad de oleada antes de rotar al río para no perder XP ni placas.',
    close: 'Borra la oleada de mid rápido y crea superioridad numérica en laterales o Dragón.',
    comeback: 'Limpia oleadas para alargar la partida, protege tu recompensa y castiga errores solos.',
  },
  BOTTOM: {
    lane: 'Supervivencia primero: tu CS y XP garantizan escalado incluso con support pasivo.',
    close: 'Pégate a la línea frontal/torre y transforma cada pelea ganada en objetivo directo.',
    comeback: 'No vayas solo a laterales sin visión; entra tarde a peleas cuando gasten su CC.',
  },
  UTILITY: {
    lane: 'Protege visión en el río y acompaña backs seguros para dominar la línea sin morir.',
    close: 'Controla visión profunda 1 minuto antes de Barón/Dragón y habilita picks rápidos.',
    comeback: 'Identifica al único aliado capaz de hacer carry y juega exclusivamente para protegerlo.',
  },
};

export function SoloQView({
  matches,
  stats,
  primaryRole,
  zenMode,
  tabHudEnabled,
  tabHudMode,
  tabHudScale,
  onToggleTabHud,
  onChangeTabHudMode,
  onChangeTabHudScale,
  onOpenMatchAutopsy,
  mode,
}: SoloQViewProps) {
  const soloMatches = matches.filter((m) => m.queueGroup === 'ranked_solo');
  const usingRankedSolo = soloMatches.length >= 3;
  const sample = (usingRankedSolo ? soloMatches : matches).filter((m) => m.result !== 'REMAKE');

  const wins = sample.filter((m) => m.result === 'WIN').length;
  const winratePct = sample.length > 0 ? Math.round((wins / sample.length) * 100) : null;

  // Racha reciente (positiva = victorias, negativa = derrotas)
  let streak = 0;
  if (sample.length > 0) {
    const firstResult = sample[0].result;
    for (const m of sample) {
      if (m.result !== firstResult) break;
      streak += firstResult === 'WIN' ? 1 : -1;
    }
  }

  const lpGuardHeadline =
    sample.length === 0
      ? 'Juega o sincroniza partidas para tu diagnóstico Solo Q'
      : streak <= -2
        ? `Racha de ${Math.abs(streak)} derrotas · Pausa de 15 min recomendada`
        : streak >= 3
          ? `Racha de ${streak} victorias · Buen momentum para seguir`
          : winratePct !== null && winratePct >= 55
            ? `${winratePct}% WR reciente · En ritmo de subida`
            : 'Sesión estable · Enfócate en 1 sola mejora por partida';

  const avgDeaths =
    sample.length > 0 ? sample.reduce((s, m) => s + m.deaths, 0) / sample.length : null;
  const avgCsMin =
    sample.length > 0 ? sample.reduce((s, m) => s + m.csPerMin, 0) / sample.length : null;
  const avgVision =
    sample.length > 0 ? sample.reduce((s, m) => s + m.visionScore, 0) / sample.length : null;

  const leakDiagnosis = (() => {
    if (sample.length === 0 || avgDeaths === null || avgCsMin === null || avgVision === null) {
      return {
        title: 'Sin datos suficientes',
        detail: 'Sincroniza tu historial desde Perfil para detectar tu principal fuga de LP.',
      };
    }
    if (avgDeaths >= 5.5) {
      return {
        title: `Supervivencia (${avgDeaths.toFixed(1)} muertes/partida)`,
        detail:
          'Bajar de 4 muertes en Solo Q protege tus powerspikes y evita regalar oro al carry rival.',
      };
    }
    if (primaryRole !== 'UTILITY' && avgCsMin < 6.0) {
      return {
        title: `Farm en mid-game (${avgCsMin.toFixed(1)} CS/min)`,
        detail:
          'Asegura oleadas laterales antes de rotar: +1.5 CS/min equivale a medio ítem extra cada partida.',
      };
    }
    if (avgVision < 14) {
      return {
        title: `Control de visión (${avgVision.toFixed(0)} puntos/partida)`,
        detail:
          'Un Centinela de Control en río antes de cada objetivo evita cazas tontas en Solo Q.',
      };
    }
    return {
      title: 'Consistencia de cierre',
      detail:
        'Tus métricas base son sólidas. Enfócate en convertir cada ventaja en torre, Barón o inhibidor.',
    };
  })();

  const rankedStats = [...stats]
    .filter((s) => s.games >= 1)
    .sort((a, b) => b.adjustedWinrate - a.adjustedWinrate || b.games - a.games);

  const climbPool = rankedStats.slice(0, 3);
  const coldChamps = !zenMode
    ? stats.filter((s) => s.games >= 3 && s.winrate !== null && s.winrate < 0.45)
    : [];

  const guide = ROLE_SOLOQ_GUIDE[primaryRole] || ROLE_SOLOQ_GUIDE.MIDDLE;

  return (
    <div className="space-y-6">
      {/* La Losa principal: Estado Solo Q + Switch de modo del Tab HUD */}
      <PrioritySlab label={usingRankedSolo ? 'Solo Q · Clasificatoria' : 'Solo Q · Guía 1v9'}>
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="min-w-0">
            <h2 className="font-display text-[36px] font-bold leading-none text-[#101314] sm:text-[42px]">
              {lpGuardHeadline}
            </h2>
            <p className="mt-2 text-[14px] text-[#4A5658]">
              {sample.length > 0
                ? `${usingRankedSolo ? 'Clasificatoria Solo' : `Basado en tus últimas ${sample.length} partidas`} · ${wins}V–${sample.length - wins}D${winratePct !== null ? ` (${winratePct}%)` : ''}`
                : mode === 'simulator'
                  ? 'Modo Demo activo. Conecta LoL para analizar tu Solo Q real.'
                  : 'Abre LoL o sincroniza tu cuenta para ver tus estadísticas de Solo Q.'}
            </p>
          </div>

          <div className="flex flex-col items-start gap-2.5 sm:items-end">
            <div
              className="inline-flex overflow-hidden rounded-[4px] border border-[#101314]/30"
              role="group"
              aria-label="Modo del panel Tab"
            >
              {([
                ['soloq', 'Solo Q (1v9)'],
                ['team', 'Equipo / Flex'],
              ] as [TabHudMode, string][]).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={tabHudMode === m}
                  onClick={() => onChangeTabHudMode(m)}
                  className={`min-h-[34px] px-3 text-[13px] font-bold transition ${
                    tabHudMode === m
                      ? 'bg-[#101314] text-[#E9EEEC]'
                      : 'bg-transparent text-[#101314] hover:bg-[#101314]/10'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-2 text-[13px] font-semibold text-[#101314]">
              <input
                type="checkbox"
                checked={tabHudEnabled}
                onChange={onToggleTabHud}
                className="h-4 w-4 accent-[#101314]"
              />
              Panel táctico al mantener Tab
            </label>
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-[#4A5658]">
              <span className="font-semibold">Tamaño Tab:</span>
              {([
                [0.85, '85%'],
                [1.0, '100%'],
                [1.15, '115%'],
                [1.25, '125%'],
              ] as [number, string][]).map(([val, label]) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChangeTabHudScale(val)}
                  className={`rounded-[3px] border px-1.5 py-0.5 text-[11px] font-bold transition ${
                    Math.abs(tabHudScale - val) < 0.03
                      ? 'border-[#101314] bg-[#101314] text-[#E9EEEC]'
                      : 'border-[#101314]/30 text-[#101314] hover:bg-[#101314]/10'
                  }`}
                >
                  {label}
                </button>
              ))}
              {typeof window !== 'undefined' && window.prioDesktop?.previewTabHud && (
                <button
                  type="button"
                  onClick={() => void window.prioDesktop?.previewTabHud?.()}
                  className="ml-1 rounded-[3px] border border-[#101314]/40 bg-transparent px-2 py-0.5 text-[11px] font-bold text-[#101314] hover:bg-[#101314] hover:text-[#E9EEEC]"
                >
                  Probar 5 s
                </button>
              )}
            </div>
          </div>
        </div>
      </PrioritySlab>

      {/* Pool óptimo para subir */}
      <section aria-label="Tu pool óptimo para subir">
        <div className="mb-3 flex items-baseline justify-between border-b border-[#2C3437] pb-2">
          <h3 className="text-[18px] font-semibold text-[#E9EEEC]">
            Tu pool óptimo para subir (Top 3)
          </h3>
          <span className="text-[13px] text-[#9BA8A8]">
            Prioriza campeones estables para escalar en Solo Q
          </span>
        </div>

        {climbPool.length > 0 ? (
          <div className="grid gap-3 md:grid-cols-3">
            {climbPool.map((ch) => (
              <div
                key={`${ch.championId}-${ch.role ?? 'all'}`}
                className="flex items-center gap-3 border border-[#2C3437] bg-[#181D1F] p-3.5"
              >
                <img
                  src={ch.championIconUrl}
                  alt={ch.championName}
                  className="h-12 w-12 shrink-0 rounded-[4px] border border-[#2C3437] object-cover"
                />
                <div className="min-w-0">
                  <div className="flex items-baseline gap-2">
                    <p className="truncate text-[16px] font-bold text-[#E9EEEC]">
                      {ch.championName}
                    </p>
                    {ch.winrate !== null && (
                      <span className="text-[13px] font-bold text-[#58BD90] tabular-nums">
                        {Math.round(ch.winrate * 100)}%
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] text-[#9BA8A8] tabular-nums">
                    {ch.wins}–{ch.losses} · {ch.kda.toFixed(1)} KDA · {ch.csPerMin.toFixed(1)} CS/m
                  </p>
                  <p className="text-[12px] text-[#9BA8A8]">
                    {ch.sample === 'ok' ? 'Muestra sólida' : 'Muestra corta'}
                  </p>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <p className="border border-[#2C3437] bg-[#181D1F] p-4 text-[14px] text-[#9BA8A8]">
            Aún no hay campeones registrados para armar tu pool recomendado.
          </p>
        )}

        {coldChamps.length > 0 && (
          <div className="mt-3 border-l-2 border-[#E9B949] bg-[#181D1F] px-4 py-2.5 text-[13px] text-[#E9EEEC]">
            <strong>Evita forzar en ranked:</strong>{' '}
            {coldChamps
              .slice(0, 3)
              .map(
                (c) =>
                  `${c.championName} (${Math.round((c.winrate ?? 0) * 100)}% en ${c.games} partidas)`
              )
              .join(' · ')}
            . Practícalos en normal antes de llevarlos a Solo Q.
          </div>
        )}
      </section>

      {/* Fuga principal de LP + Plan Solo Q por rol */}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="border border-[#2C3437] bg-[#181D1F] p-4">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[#E9B949]">
            Tu mayor fuga de LP
          </p>
          <h3 className="mt-1 font-display text-[28px] font-bold leading-tight text-[#E9EEEC]">
            {leakDiagnosis.title}
          </h3>
          <p className="mt-2 text-[14px] text-[#C9D2D1]">{leakDiagnosis.detail}</p>

          {sample.length > 0 && (
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-[#2C3437] pt-3 text-center tabular-nums">
              <div>
                <p className="text-[18px] font-bold text-[#E9EEEC]">
                  {avgDeaths?.toFixed(1) ?? '–'}
                </p>
                <p className="text-[12px] text-[#9BA8A8]">Muertes / partida</p>
              </div>
              <div>
                <p className="text-[18px] font-bold text-[#E9EEEC]">
                  {avgCsMin?.toFixed(1) ?? '–'}
                </p>
                <p className="text-[12px] text-[#9BA8A8]">CS / min</p>
              </div>
              <div>
                <p className="text-[18px] font-bold text-[#E9EEEC]">
                  {avgVision?.toFixed(0) ?? '–'}
                </p>
                <p className="text-[12px] text-[#9BA8A8]">Visión media</p>
              </div>
            </div>
          )}

          {sample[0] && (
            <button
              type="button"
              onClick={() => onOpenMatchAutopsy(sample[0].gameId)}
              className="mt-4 min-h-[36px] rounded-[4px] border border-[#2C3437] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
            >
              Revisar última partida en Autopsia
            </button>
          )}
        </section>

        <section className="border border-[#2C3437] bg-[#181D1F] p-4">
          <p className="text-[12px] font-bold uppercase tracking-wider text-[#58BD90]">
            Plan 1v9 · Rol {ROLE_LABELS[primaryRole]}
          </p>
          <h3 className="mt-1 font-display text-[28px] font-bold leading-tight text-[#E9EEEC]">
            Reglas de oro para remontar solo
          </h3>
          <ul className="mt-3 space-y-2.5 text-[14px]">
            <li className="border-l-2 border-[#E9EEEC] pl-3 text-[#E9EEEC]">
              <strong className="block text-[12px] uppercase tracking-wider text-[#9BA8A8]">
                Fase de líneas
              </strong>
              {guide.lane}
            </li>
            <li className="border-l-2 border-[#58BD90] pl-3 text-[#E9EEEC]">
              <strong className="block text-[12px] uppercase tracking-wider text-[#58BD90]">
                Cómo cerrar solo
              </strong>
              {guide.close}
            </li>
            <li className="border-l-2 border-[#F0646A] pl-3 text-[#E9EEEC]">
              <strong className="block text-[12px] uppercase tracking-wider text-[#F0646A]">
                Cómo remontar 1v9
              </strong>
              {guide.comeback}
            </li>
          </ul>
        </section>
      </div>
    </div>
  );
}

import { RefreshCw } from 'lucide-react';
import type {
  AppMode,
  ChampionPersonalStats,
  MatchSummary,
  MissionCard,
  PlayerProfile,
} from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';

interface ProfileViewProps {
  mode: AppMode;
  profile: PlayerProfile | null;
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
}

const QUEUE_LABELS: Record<string, string> = {
  ranked_solo: 'SoloQ',
  ranked_flex: 'Flex',
  normal: 'Normal',
  aram: 'ARAM',
  arena: 'Arena',
  other: 'Otro',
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

export function ProfileView({
  mode,
  profile,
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
}: ProfileViewProps) {
  // Estado: LoL cerrado y sin datos guardados
  if (mode === 'live' && !lcuConnected && !profile && matches.length === 0 && !loading) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="Estado">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="font-display text-[36px] font-bold leading-none sm:text-[40px]">
                Abre LoL para leer tus partidas.
              </h2>
              <p className="mt-2 text-[15px] text-[#4A5658]">
                Cuando inicies el cliente de League of Legends, Prio leerá tu perfil, tu rango y tus partidas automáticamente.
              </p>
            </div>
            <button
              type="button"
              onClick={onSwitchToDemo}
              className="min-h-[40px] rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437]"
            >
              Ver demo
            </button>
          </div>
        </PrioritySlab>
      </div>
    );
  }

  const solo = profile?.solo;
  const missionTargetGameId = activeMission?.sourceGameId || matches[0]?.gameId || null;

  return (
    <div className="space-y-6">
      {/* Cabecera con Splash del campeón más jugado */}
      <ChampionSplash championKey={profile?.splashChampionKey || stats[0]?.championKey}>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <h2 className="font-display text-[48px] font-bold leading-none text-[#E9EEEC] sm:text-[56px]">
              {profile?.riotId || 'Perfil de jugador'}
            </h2>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[15px] text-[#E9EEEC] tabular-nums">
              {solo ? (
                <>
                  <span className="font-semibold">
                    {solo.tier}
                    {solo.division ? ` ${solo.division}` : ''} · {solo.lp} LP
                  </span>
                  <span className="text-[#9BA8A8]">
                    {solo.wins} V – {solo.losses} D en SoloQ
                  </span>
                </>
              ) : (
                <span className="text-[#9BA8A8]">Sin clasificar en SoloQ</span>
              )}
              {mode === 'live' && !lcuConnected && profile && (
                <span className="text-[13px] text-[#9BA8A8]">
                  LoL está cerrado. Datos del {formatAbsoluteDate(profile.lastSyncAt)}.
                </span>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onSync}
            disabled={syncing || (mode === 'live' && !lcuConnected)}
            className="inline-flex min-h-[38px] items-center gap-2 rounded-[4px] border border-[#2C3437] bg-[#101314]/90 px-3.5 text-[13px] font-semibold text-[#E9EEEC] transition hover:border-[#9BA8A8] disabled:opacity-50"
          >
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} />
            {syncing ? 'Actualizando...' : 'Actualizar'}
          </button>
        </div>
      </ChampionSplash>

      {/* La Losa (única) */}
      <PrioritySlab label="Tu misión">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display text-[36px] font-bold leading-none text-[#101314] sm:text-[40px]">
              {activeMission?.title || 'Juega una partida para fijar tu primera misión'}
            </h3>
            {activeMission?.why && (
              <p className="mt-2 text-[15px] text-[#4A5658]">{activeMission.why}</p>
            )}
          </div>
          {missionTargetGameId && (
            <button
              type="button"
              onClick={() => onOpenMatchAutopsy(missionTargetGameId)}
              className="min-h-[40px] shrink-0 rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437]"
            >
              Ver por qué
            </button>
          )}
        </div>
      </PrioritySlab>

      {/* Error */}
      {error && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-l-2 border-[#F0646A] bg-[#181D1F] px-4 py-3 text-[14px] text-[#E9EEEC]">
          <span>{error}</span>
          <button
            type="button"
            onClick={onRetry}
            className="min-h-[36px] rounded-[4px] border border-[#2C3437] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
          >
            Reintentar
          </button>
        </div>
      )}

      {/* Dos columnas limpias: Tus campeones | Partidas */}
      <div className="grid gap-10 lg:grid-cols-12">
        {/* Columna izquierda: Tus campeones */}
        <section className="lg:col-span-5" aria-label="Tus campeones">
          <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#2C3437] pb-2">
            <h3 className="text-[18px] font-semibold text-[#E9EEEC]">Tus campeones</h3>
            {championFilter !== null && (
              <button
                type="button"
                onClick={() => onChampionFilterChange(null)}
                className="min-h-[36px] px-2 text-[13px] text-[#9BA8A8] underline underline-offset-4 hover:text-[#E9EEEC]"
              >
                Quitar filtro
              </button>
            )}
          </div>

          {loading && stats.length === 0 ? (
            <div className="space-y-3" aria-label="Cargando campeones">
              {[0, 1, 2, 3].map((i) => (
                <div key={i} className="h-[56px] w-full bg-[#181D1F]" />
              ))}
            </div>
          ) : stats.length === 0 ? (
            <p className="py-4 text-[15px] text-[#9BA8A8]">
              Aún no hay partidas en esta cola.
            </p>
          ) : (
            <ul className="divide-y divide-[#2C3437]">
              {stats.slice(0, 10).map((s) => {
                const selected = championFilter === s.championId;
                return (
                  <li key={s.championId}>
                    <button
                      type="button"
                      onClick={() =>
                        onChampionFilterChange(selected ? null : s.championId)
                      }
                      aria-pressed={selected}
                      className={`flex min-h-[56px] w-full items-center justify-between gap-3 px-2 py-2.5 text-left transition ${
                        selected ? 'bg-[#181D1F]' : 'hover:bg-[#181D1F]/70'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={s.championIconUrl}
                          alt={s.championName}
                          className="h-9 w-9 shrink-0 rounded-[4px] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#E9EEEC]">
                            {s.championName}
                          </p>
                          <p className="text-[13px] text-[#9BA8A8] tabular-nums">
                            KDA {s.kda.toFixed(1)} · {s.csPerMin} CS/min
                          </p>
                        </div>
                      </div>

                      <div className="shrink-0 text-right tabular-nums">
                        <p className="text-[15px] font-semibold text-[#E9EEEC]">
                          {s.wins}–{s.losses}
                          {s.games >= 5 && s.winrate !== null
                            ? ` (${Math.round(s.winrate * 100)}%)`
                            : ''}
                        </p>
                        <p className="text-[13px] text-[#9BA8A8]">
                          {s.games} {s.games === 1 ? 'partida' : 'partidas'}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {/* Columna derecha: Partidas clicables */}
        <section className="lg:col-span-7" aria-label="Partidas">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 border-b border-[#2C3437] pb-2">
            <h3 className="text-[18px] font-semibold text-[#E9EEEC]">Partidas</h3>

            <div className="flex flex-wrap items-center gap-2">
              <label className="sr-only" htmlFor="queue-filter">
                Filtrar por cola
              </label>
              <select
                id="queue-filter"
                value={queueFilter}
                onChange={(e) => onQueueFilterChange(e.target.value)}
                className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#181D1F] px-2.5 text-[13px] font-medium text-[#E9EEEC]"
              >
                <option value="all">Todas</option>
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
                className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#181D1F] px-2.5 text-[13px] font-medium text-[#E9EEEC]"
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

          {loading && matches.length === 0 ? (
            <div className="space-y-2" aria-label="Cargando partidas">
              {[0, 1, 2, 3, 4].map((i) => (
                <div key={i} className="h-[56px] w-full bg-[#181D1F]" />
              ))}
            </div>
          ) : matches.length === 0 ? (
            <p className="py-4 text-[15px] text-[#9BA8A8]">
              No hay partidas que coincidan con este filtro.
            </p>
          ) : (
            <ul className="divide-y divide-[#2C3437]">
              {matches.map((m) => {
                const badge = m.result === 'WIN' ? 'V' : m.result === 'LOSS' ? 'D' : 'R';
                const badgeColor =
                  m.result === 'WIN'
                    ? 'text-[#58BD90]'
                    : m.result === 'LOSS'
                      ? 'text-[#F0646A]'
                      : 'text-[#9BA8A8]';
                return (
                  <li key={m.gameId}>
                    <button
                      type="button"
                      onClick={() => onOpenMatchAutopsy(m.gameId)}
                      className="flex min-h-[56px] w-full flex-wrap items-center justify-between gap-3 px-2 py-2.5 text-left transition hover:bg-[#181D1F]"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <span className={`w-5 text-center text-[15px] font-bold ${badgeColor}`}>
                          {badge}
                        </span>
                        <img
                          src={m.championIconUrl}
                          alt={m.championName}
                          className="h-9 w-9 shrink-0 rounded-[4px] object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-[#E9EEEC]">
                            {m.championName}
                          </p>
                          <p className="text-[13px] text-[#9BA8A8]">
                            {QUEUE_LABELS[m.queueGroup] || m.queueGroup} · {formatDuration(m.durationSec)}
                          </p>
                        </div>
                      </div>

                      <div className="flex shrink-0 items-center gap-5 tabular-nums">
                        <span className="text-[15px] font-semibold text-[#E9EEEC]">
                          {m.kills}/{m.deaths}/{m.assists}
                        </span>
                        <span className="hidden text-[14px] text-[#9BA8A8] sm:inline">
                          {m.csPerMin} CS/min
                        </span>
                        <span className="text-[13px] text-[#9BA8A8]">
                          {formatRelativeDate(m.playedAt)}
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {totalStored > 0 && totalStored < 20 && mode === 'live' && (
            <p className="mt-4 text-[13px] text-[#9BA8A8]">
              Tienes {totalStored} partidas guardadas. LoL solo entrega las más recientes; Prio irá sumando las nuevas.
            </p>
          )}
          {totalStored >= 20 && (
            <p className="mt-4 text-[13px] text-[#9BA8A8] tabular-nums">
              Mostrando {matches.length} de {totalStored} guardadas
            </p>
          )}
        </section>
      </div>
    </div>
  );
}

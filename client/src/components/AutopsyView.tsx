import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useState } from 'react';
import type { DeathMarker, TimelineAutopsy } from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';

interface AutopsyViewProps {
  autopsy: TimelineAutopsy | null;
  patchVersion: string;
  loading?: boolean;
  error?: string | null;
  riotApiConfigured: boolean;
  lcuConnected: boolean;
  busy: boolean;
  activeMissionGameId?: string;
  canPrev?: boolean;
  canNext?: boolean;
  onPrev?: () => void;
  onNext?: () => void;
  onUseMission: (gameId: string) => void;
  onAnalyzeLatest: () => void;
  onRetry?: () => void;
  onOpenSettings: () => void;
}

const DEATH_KIND_LABEL: Record<DeathMarker['kind'], string> = {
  execution: 'Ejecución',
  solo_kill: '1v1',
  gank: 'Gank',
  teamfight: 'Teamfight',
};

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function AutopsyView({
  autopsy,
  patchVersion,
  loading,
  error,
  riotApiConfigured,
  lcuConnected,
  busy,
  activeMissionGameId,
  canPrev,
  canNext,
  onPrev,
  onNext,
  onUseMission,
  onAnalyzeLatest,
  onRetry,
  onOpenSettings,
}: AutopsyViewProps) {
  const [selectedDeathIdx, setSelectedDeathIdx] = useState<number | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  if (loading) {
    return (
      <div className="space-y-6" aria-label="Cargando Autopsia">
        <div className="h-[220px] w-full bg-[#181D1F]" />
        <div className="h-[110px] w-full bg-[#E9EEEC]/20" />
        <div className="h-[220px] w-full bg-[#181D1F]" />
      </div>
    );
  }

  if (error) {
    return (
      <PrioritySlab label="No se pudo abrir la partida">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-[#4A5658]">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="min-h-[38px] rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC]"
            >
              Reintentar
            </button>
          )}
        </div>
      </PrioritySlab>
    );
  }

  if (!autopsy) {
    const canFetch = riotApiConfigured || lcuConnected;
    return (
      <PrioritySlab label="Autopsia">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-[36px] font-bold leading-none sm:text-[40px]">
              Elige una partida en Perfil
            </h2>
            <p className="mt-2 text-[15px] text-[#4A5658]">
              O actualiza para abrir la Autopsia de tu partida más reciente.
            </p>
          </div>
          <button
            type="button"
            onClick={canFetch ? onAnalyzeLatest : onOpenSettings}
            disabled={busy}
            className="min-h-[40px] rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC] disabled:opacity-50"
          >
            {canFetch ? 'Abrir última partida' : 'Configurar Riot API Key'}
          </button>
        </div>
      </PrioritySlab>
    );
  }

  const resultLabel =
    autopsy.result === 'WIN' ? 'V' : autopsy.result === 'LOSS' ? 'D' : 'R';
  const resultWord =
    autopsy.result === 'WIN' ? 'Victoria' : autopsy.result === 'LOSS' ? 'Derrota' : 'Remake';
  const resultColor =
    autopsy.result === 'WIN'
      ? 'text-[#58BD90]'
      : autopsy.result === 'LOSS'
        ? 'text-[#F0646A]'
        : 'text-[#9BA8A8]';

  const cleanGameId = autopsy.matchId.replace(/\D/g, '') || autopsy.matchId;
  const isCurrentMission = activeMissionGameId === cleanGameId;

  const refLabel =
    autopsy.referenceKind === 'lane_opponent' && autopsy.referenceChampion
      ? `Rival (${autopsy.referenceChampion})`
      : 'Referencia estimada';

  // Gráfico SVG a todo ancho
  const width = 920;
  const height = 220;
  const padL = 44;
  const padR = 20;
  const padT = 20;
  const padB = 30;
  const points = autopsy.goldLeak;
  const maxMin = Math.max(1, points[points.length - 1]?.minute || Math.ceil(autopsy.durationSec / 60));
  const maxGold = Math.max(1000, ...points.map((p) => Math.max(p.playerGold, p.referenceGold)));

  const xByMin = (min: number) =>
    padL + (Math.min(maxMin, Math.max(0, min)) / maxMin) * (width - padL - padR);
  const yByGold = (val: number) =>
    height - padB - (val / maxGold) * (height - padT - padB);

  const playerPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xByMin(p.minute).toFixed(1)} ${yByGold(p.playerGold).toFixed(1)}`)
    .join(' ');
  const refPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xByMin(p.minute).toFixed(1)} ${yByGold(p.referenceGold).toFixed(1)}`)
    .join(' ');

  const mapUrl = `https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/map/map11.png`;
  const activeDeath =
    selectedDeathIdx !== null ? autopsy.deaths[selectedDeathIdx] || null : null;
  const tilt = autopsy.tiltAnalysis;

  return (
    <div className="space-y-6">
      {/* Cabecera con Splash + Anterior / Siguiente */}
      <ChampionSplash championKey={autopsy.championKey} heightClass="h-[200px] sm:h-[240px]">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[13px] text-[#9BA8A8] tabular-nums">
              <span className={`font-bold ${resultColor}`}>
                {resultLabel} · {resultWord}
              </span>{' '}
              · {formatDuration(autopsy.durationSec)}
              {autopsy.source === 'simulator' && ' · Demo'}
            </p>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#E9EEEC] sm:text-[54px]">
              {autopsy.championName}
              <span className="ml-3 text-[#9BA8A8] tabular-nums">{autopsy.kda}</span>
            </h2>
            <p className="mt-1 text-[14px] text-[#9BA8A8] tabular-nums">
              {autopsy.cs} CS ({autopsy.csPerMin}/min)
              {autopsy.role ? ` · ${autopsy.role}` : ''}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {onPrev && (
              <button
                type="button"
                onClick={onPrev}
                disabled={!canPrev}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[4px] border border-[#2C3437] bg-[#101314]/90 px-3 text-[13px] font-semibold text-[#E9EEEC] disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
                Anterior
              </button>
            )}
            {onNext && (
              <button
                type="button"
                onClick={onNext}
                disabled={!canNext}
                className="inline-flex min-h-[36px] items-center gap-1 rounded-[4px] border border-[#2C3437] bg-[#101314]/90 px-3 text-[13px] font-semibold text-[#E9EEEC] disabled:opacity-40"
              >
                Siguiente
                <ChevronRight className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </ChampionSplash>

      {/* La Losa (única): Misión sugerida */}
      <PrioritySlab label="Misión sugerida">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h3 className="font-display text-[36px] font-bold leading-none text-[#101314] sm:text-[40px]">
              {autopsy.nextMission.title}
            </h3>
            <p className="mt-2 text-[15px] text-[#4A5658]">{autopsy.nextMission.why}</p>
          </div>
          <button
            type="button"
            onClick={() => onUseMission(cleanGameId)}
            disabled={busy || isCurrentMission}
            className="min-h-[40px] shrink-0 rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437] disabled:opacity-50"
          >
            {isCurrentMission ? 'Misión activa' : 'Usar como mi misión'}
          </button>
        </div>
      </PrioritySlab>

      {/* LP Guard breve */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C3437] pb-4 text-[14px]">
        <p className="text-[#E9EEEC]">
          <span
            className={`mr-2 font-semibold ${
              tilt.status === 'tilt_risk'
                ? 'text-[#F0646A]'
                : tilt.status === 'caution'
                  ? 'text-[#E9B949]'
                  : 'text-[#58BD90]'
            }`}
          >
            LP Guard:
          </span>
          {tilt.lpGuardMessage}
        </p>
        <span className="text-[13px] text-[#9BA8A8] tabular-nums">
          {tilt.winrateAfterLoss !== null
            ? `Tras derrota: ${tilt.winrateAfterLoss}% (${tilt.gamesAfterLoss} p.)`
            : 'Aún faltan partidas'}
          {tilt.winrateOptimal !== null
            ? ` · Tras victoria: ${tilt.winrateOptimal}% (${tilt.gamesAfterWin} p.)`
            : ''}
        </span>
      </div>

      {/* Sin timeline */}
      {!autopsy.hasTimeline || points.length === 0 ? (
        <section className="border-t border-[#2C3437] pt-4">
          <h3 className="text-[18px] font-semibold text-[#E9EEEC]">
            Minuto a minuto
          </h3>
          <p className="mt-2 text-[15px] text-[#9BA8A8]">
            LoL no guardó el minuto a minuto de esta partida.
          </p>
        </section>
      ) : (
        <>
          {/* Gráfico de oro a todo ancho con muertes y turning points */}
          <section aria-label="Oro en el tiempo">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[18px] font-semibold text-[#E9EEEC]">
                Oro contra {refLabel}
              </h3>
              <div className="flex flex-wrap items-center gap-4 text-[13px] tabular-nums">
                <span className="text-[#E9B949]">— Tú</span>
                <span className="text-[#9BA8A8]">- - {refLabel}</span>
                <span className="text-[#F0646A]">● Muerte</span>
              </div>
            </div>

            <div className="w-full overflow-hidden bg-[#181D1F] p-3">
              <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
                {[0.25, 0.5, 0.75, 1].map((f) => {
                  const y = yByGold(maxGold * f);
                  return (
                    <g key={f}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={width - padR}
                        y2={y}
                        stroke="#2C3437"
                        strokeDasharray="3 3"
                      />
                      <text x={6} y={y + 4} fontSize="13" fill="#9BA8A8">
                        {Math.round((maxGold * f) / 1000)}k
                      </text>
                    </g>
                  );
                })}

                {[0, 0.25, 0.5, 0.75, 1].map((f) => {
                  const m = Math.round(maxMin * f);
                  return (
                    <text
                      key={f}
                      x={xByMin(m)}
                      y={height - 6}
                      fontSize="13"
                      fill="#9BA8A8"
                      textAnchor="middle"
                    >
                      {m}m
                    </text>
                  );
                })}

                <path
                  d={refPath}
                  fill="none"
                  stroke="#9BA8A8"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <path d={playerPath} fill="none" stroke="#E9B949" strokeWidth="2.5" />

                {/* Puntos de quiebre sobre la línea de tiempo */}
                {autopsy.turningPoints.map((tp, idx) => {
                  const x = xByMin(tp.timestampSec / 60);
                  return (
                    <line
                      key={`tp-${idx}`}
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={height - padB}
                      stroke={tp.impact === 'positive' ? '#58BD90' : '#F0646A'}
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                  );
                })}

                {/* Marcadores de muerte sincronizados con el mapa */}
                {autopsy.deaths.map((d, idx) => {
                  const cx = xByMin(d.timestampSec / 60);
                  const cy = height - padB;
                  const active = selectedDeathIdx === idx;
                  return (
                    <g
                      key={`death-chart-${idx}`}
                      tabIndex={0}
                      role="button"
                      aria-label={`Muerte ${d.timeFormatted}: ${d.reason}`}
                      onMouseEnter={() => setSelectedDeathIdx(idx)}
                      onFocus={() => setSelectedDeathIdx(idx)}
                      onClick={() => setSelectedDeathIdx(idx)}
                      className="cursor-pointer"
                    >
                      <circle
                        cx={cx}
                        cy={cy}
                        r={active ? 7 : 5}
                        fill="#F0646A"
                        stroke="#101314"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Puntos de quiebre + Mapa map11.png */}
          <div className="grid gap-10 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-7" aria-label="Puntos de quiebre">
              <h3 className="border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
                Puntos de quiebre
              </h3>
              {autopsy.turningPoints.length === 0 ? (
                <p className="text-[15px] text-[#9BA8A8]">No hubo cambios bruscos registrados.</p>
              ) : (
                <ul className="divide-y divide-[#2C3437]">
                  {autopsy.turningPoints.map((tp, idx) => (
                    <li key={idx} className="py-3">
                      <div className="flex items-baseline justify-between gap-3 tabular-nums">
                        <span className="text-[15px] font-semibold text-[#E9EEEC]">
                          {tp.timeFormatted} · {tp.title}
                        </span>
                        {tp.goldSwing !== null && (
                          <span
                            className={`text-[14px] font-semibold ${
                              tp.goldSwing >= 0 ? 'text-[#58BD90]' : 'text-[#F0646A]'
                            }`}
                          >
                            {tp.goldSwing > 0 ? '+' : ''}
                            {tp.goldSwing} oro
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[14px] text-[#9BA8A8]">{tp.detail}</p>
                    </li>
                  ))}
                </ul>
              )}

              {autopsy.deaths.length > 0 && (
                <div>
                  <h4 className="mb-2 mt-6 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
                    Muertes ({autopsy.deaths.length})
                  </h4>
                  <ul className="divide-y divide-[#2C3437]">
                    {autopsy.deaths.map((d, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedDeathIdx(idx)}
                          onFocus={() => setSelectedDeathIdx(idx)}
                          onClick={() => setSelectedDeathIdx(idx)}
                          className={`flex min-h-[42px] w-full items-center justify-between gap-3 px-2 py-2 text-left text-[14px] transition ${
                            selectedDeathIdx === idx ? 'bg-[#181D1F]' : 'hover:bg-[#181D1F]/70'
                          }`}
                        >
                          <span className="tabular-nums text-[#E9EEEC]">
                            <strong>{d.timeFormatted}</strong> · {d.reason}
                          </span>
                          <span className="shrink-0 text-[13px] text-[#9BA8A8]">
                            {DEATH_KIND_LABEL[d.kind]}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </section>

            <section className="lg:col-span-5" aria-label="Mapa de muertes">
              <h3 className="mb-3 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
                Mapa de la Grieta
              </h3>
              <div className="relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden bg-[#181D1F]">
                {!mapFailed && (
                  <img
                    src={mapUrl}
                    alt="Mapa de la Grieta del Invocador"
                    onError={() => setMapFailed(true)}
                    className="h-full w-full object-cover opacity-70"
                  />
                )}
                <svg
                  viewBox="0 0 100 100"
                  className="absolute inset-0 h-full w-full"
                  aria-label="Posición de muertes"
                >
                  {mapFailed && (
                    <>
                      <path d="M 10 90 L 10 10 L 90 10" fill="none" stroke="#2C3437" strokeWidth="2.5" />
                      <path d="M 10 90 L 90 90 L 90 10" fill="none" stroke="#2C3437" strokeWidth="2.5" />
                      <path d="M 10 90 L 90 10" fill="none" stroke="#2C3437" strokeWidth="2.5" />
                    </>
                  )}
                  {autopsy.deaths.map((d, idx) => {
                    const cx = (d.x / 14870) * 100;
                    const cy = 100 - (d.y / 14870) * 100;
                    const active = selectedDeathIdx === idx;
                    return (
                      <circle
                        key={`death-map-${idx}`}
                        cx={cx}
                        cy={cy}
                        r={active ? 5 : 3.4}
                        fill={active ? '#E9EEEC' : '#F0646A'}
                        stroke="#101314"
                        strokeWidth="1.2"
                        tabIndex={0}
                        role="button"
                        aria-label={`Muerte ${d.timeFormatted}`}
                        onMouseEnter={() => setSelectedDeathIdx(idx)}
                        onFocus={() => setSelectedDeathIdx(idx)}
                        onClick={() => setSelectedDeathIdx(idx)}
                        className="cursor-pointer"
                      />
                    );
                  })}
                </svg>
              </div>
              <p className="mt-3 text-[13px] text-[#9BA8A8]">
                {activeDeath
                  ? `${activeDeath.timeFormatted} · ${activeDeath.reason}`
                  : 'Pasa el cursor o usa Tab sobre una muerte para ubicarla en el mapa.'}
              </p>
            </section>
          </div>
        </>
      )}
    </div>
  );
}

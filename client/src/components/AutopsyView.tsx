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
        <div className="h-[220px] w-full bg-[#0D1624]" />
        <div className="h-[110px] w-full bg-[#101927]" />
        <div className="h-[220px] w-full bg-[#0D1624]" />
      </div>
    );
  }

  if (error) {
    return (
      <PrioritySlab label="No se pudo abrir la partida">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <p className="text-[15px] text-[#94ADC7]">{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="hex-btn-primary min-h-[38px] rounded-[2px] px-4 text-[14px]"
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
            <h2 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[42px]">
              Elige una partida en Perfil
            </h2>
            <p className="mt-2 text-[15px] text-[#94ADC7]">
              O actualiza para abrir la Autopsia de tu partida más reciente.
            </p>
          </div>
          <button
            type="button"
            onClick={canFetch ? onAnalyzeLatest : onOpenSettings}
            disabled={busy}
            className="hex-btn-primary min-h-[40px] rounded-[2px] px-5 text-[14px] disabled:opacity-50"
          >
            {canFetch ? 'Abrir última partida' : 'Abre LoL para leer tu partida'}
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
      ? 'text-[#34D399]'
      : autopsy.result === 'LOSS'
        ? 'text-[#FB7185]'
        : 'text-[#8BA0B8]';

  const cleanGameId = autopsy.matchId.replace(/\D/g, '') || autopsy.matchId;
  const isCurrentMission = activeMissionGameId === cleanGameId;

  const refLabel =
    autopsy.referenceKind === 'lane_opponent' && autopsy.referenceChampion
      ? `Rival (${autopsy.referenceChampion})`
      : 'Referencia estimada';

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
  const playerArea =
    points.length > 1
      ? `${playerPath} L ${xByMin(points[points.length - 1].minute).toFixed(1)} ${(height - padB).toFixed(1)} L ${xByMin(points[0].minute).toFixed(1)} ${(height - padB).toFixed(1)} Z`
      : '';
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
            <p className="text-[13px] text-[#94ADC7] tabular-nums">
              <span className={`font-bold uppercase ${resultColor}`}>
                {resultLabel} · {resultWord}
              </span>{' '}
              · {formatDuration(autopsy.durationSec)}
              {autopsy.source === 'simulator' && ' · Demo'}
            </p>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#F0F6FC] sm:text-[54px]">
              {autopsy.championName}
              <span className="ml-3 text-[#E9B949] tabular-nums">{autopsy.kda}</span>
            </h2>
            <p className="mt-1 text-[14px] text-[#94ADC7] tabular-nums">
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
                className="hex-btn-ghost inline-flex min-h-[36px] items-center gap-1 rounded-[2px] px-3 text-[13px] font-semibold disabled:opacity-40"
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
                className="hex-btn-ghost inline-flex min-h-[36px] items-center gap-1 rounded-[2px] px-3 text-[13px] font-semibold disabled:opacity-40"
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
            <h3 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[42px]">
              {autopsy.nextMission.title}
            </h3>
            <p className="mt-2 text-[14px] text-[#94ADC7]">{autopsy.nextMission.why}</p>
          </div>
          <button
            type="button"
            onClick={() => onUseMission(cleanGameId)}
            disabled={busy || isCurrentMission}
            className="hex-btn-primary min-h-[40px] shrink-0 rounded-[2px] px-5 text-[14px] disabled:opacity-50"
          >
            {isCurrentMission ? 'Misión activa' : 'Usar como mi misión'}
          </button>
        </div>
      </PrioritySlab>

      {/* LP Guard */}
      <div className="hex-panel flex flex-wrap items-center justify-between gap-4 rounded-[2px] border-l-2 border-l-[#E9B949] px-4 py-3 text-[14px]">
        <p className="text-[#F0F6FC]">
          <span
            className={`mr-2 font-bold uppercase tracking-[0.06em] ${
              tilt.status === 'tilt_risk'
                ? 'text-[#FB7185]'
                : tilt.status === 'caution'
                  ? 'text-[#E9B949]'
                  : 'text-[#34D399]'
            }`}
          >
            LP Guard:
          </span>
          {tilt.lpGuardMessage}
        </p>
        <span className="text-[12px] text-[#94ADC7] tabular-nums">
          {tilt.winrateAfterLoss !== null
            ? `Tras derrota: ${tilt.winrateAfterLoss}% (${tilt.gamesAfterLoss} p.)`
            : 'Aún faltan partidas'}
          {tilt.winrateOptimal !== null
            ? ` · Tras victoria: ${tilt.winrateOptimal}% (${tilt.gamesAfterWin} p.)`
            : ''}
        </span>
      </div>

      {!autopsy.hasTimeline || points.length === 0 ? (
        <section className="hex-panel rounded-[2px] p-5">
          <h3 className="text-[16px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
            Minuto a minuto
          </h3>
          <p className="mt-2 text-[14px] text-[#8BA0B8]">
            LoL no guardó el minuto a minuto de esta partida.
          </p>
        </section>
      ) : (
        <>
          {/* Gráfico de oro a todo ancho */}
          <section aria-label="Oro en el tiempo">
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[16px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
                Oro contra {refLabel}
              </h3>
              <div className="flex flex-wrap items-center gap-4 text-[12px] font-semibold tabular-nums">
                <span className="text-[#22D3EE]">— Tú</span>
                <span className="text-[#E9B949]">- - {refLabel}</span>
                <span className="text-[#FB7185]">● Muerte</span>
              </div>
            </div>

            <div className="hex-panel w-full overflow-hidden rounded-[2px] p-3">
              <svg viewBox={`0 0 ${width} ${height}`} className="w-full">
                <defs>
                  <linearGradient id="autopsyCyanGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.26" />
                    <stop offset="100%" stopColor="#22D3EE" stopOpacity="0" />
                  </linearGradient>
                </defs>

                {[0.25, 0.5, 0.75, 1].map((f) => {
                  const y = yByGold(maxGold * f);
                  return (
                    <g key={f}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={width - padR}
                        y2={y}
                        stroke="#1B2A3E"
                        strokeDasharray="3 3"
                      />
                      <text x={6} y={y + 4} fontSize="12" fill="#8BA0B8">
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
                      fontSize="12"
                      fill="#8BA0B8"
                      textAnchor="middle"
                    >
                      {m}m
                    </text>
                  );
                })}

                {playerArea && <path d={playerArea} fill="url(#autopsyCyanGrad)" />}
                <path
                  d={refPath}
                  fill="none"
                  stroke="#E9B949"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <path d={playerPath} fill="none" stroke="#22D3EE" strokeWidth="2.8" />

                {autopsy.turningPoints.map((tp, idx) => {
                  const x = xByMin(tp.timestampSec / 60);
                  return (
                    <line
                      key={`tp-${idx}`}
                      x1={x}
                      y1={padT}
                      x2={x}
                      y2={height - padB}
                      stroke={tp.impact === 'positive' ? '#34D399' : '#FB7185'}
                      strokeWidth="1.5"
                      strokeDasharray="3 3"
                    />
                  );
                })}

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
                        fill={active ? '#F0F6FC' : '#FB7185'}
                        stroke="#06090F"
                        strokeWidth="2"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Puntos de quiebre + Mapa map11.png */}
          <div className="grid gap-6 lg:grid-cols-12">
            <section className="space-y-4 lg:col-span-7" aria-label="Puntos de quiebre">
              <h3 className="border-b border-[#1B2A3E] pb-2 text-[15px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                Puntos de quiebre
              </h3>
              {autopsy.turningPoints.length === 0 ? (
                <p className="text-[14px] text-[#8BA0B8]">No hubo cambios bruscos registrados.</p>
              ) : (
                <ul className="space-y-2.5">
                  {autopsy.turningPoints.map((tp, idx) => (
                    <li
                      key={idx}
                      className={`hex-panel rounded-[2px] border-l-2 p-3.5 ${
                        tp.impact === 'positive' ? 'border-l-[#34D399]' : 'border-l-[#FB7185]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-3 tabular-nums">
                        <span className="text-[15px] font-bold text-[#F0F6FC]">
                          {tp.timeFormatted} · {tp.title}
                        </span>
                        {tp.goldSwing !== null && (
                          <span
                            className={`text-[13px] font-bold ${
                              tp.goldSwing >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                            }`}
                          >
                            {tp.goldSwing > 0 ? '+' : ''}
                            {tp.goldSwing} oro
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[13px] text-[#94ADC7]">{tp.detail}</p>
                    </li>
                  ))}
                </ul>
              )}

              {autopsy.deaths.length > 0 && (
                <div>
                  <h4 className="mb-2 mt-5 border-b border-[#1B2A3E] pb-2 text-[15px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                    Muertes ({autopsy.deaths.length})
                  </h4>
                  <ul className="space-y-1.5">
                    {autopsy.deaths.map((d, idx) => (
                      <li key={idx}>
                        <button
                          type="button"
                          onMouseEnter={() => setSelectedDeathIdx(idx)}
                          onFocus={() => setSelectedDeathIdx(idx)}
                          onClick={() => setSelectedDeathIdx(idx)}
                          className={`hex-panel flex min-h-[42px] w-full items-center justify-between gap-3 rounded-[2px] px-3 py-2 text-left text-[13px] transition ${
                            selectedDeathIdx === idx
                              ? 'border-[#22D3EE]/70 bg-[#22D3EE]/10'
                              : 'hover:border-[#1E3048]'
                          }`}
                        >
                          <span className="tabular-nums text-[#F0F6FC]">
                            <strong className="text-[#FB7185]">{d.timeFormatted}</strong> · {d.reason}
                          </span>
                          <span className="shrink-0 text-[12px] text-[#94ADC7]">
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
              <h3 className="mb-3 border-b border-[#1B2A3E] pb-2 text-[15px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                Mapa de la Grieta
              </h3>
              <div className="hex-panel relative mx-auto aspect-square w-full max-w-[300px] overflow-hidden rounded-[2px] p-1">
                <div className="relative h-full w-full overflow-hidden">
                  {!mapFailed && (
                    <img
                      src={mapUrl}
                      alt="Mapa de la Grieta del Invocador"
                      onError={() => setMapFailed(true)}
                      className="h-full w-full object-cover opacity-75"
                    />
                  )}
                  <svg
                    viewBox="0 0 100 100"
                    className="absolute inset-0 h-full w-full"
                    aria-label="Posición de muertes"
                  >
                    {mapFailed && (
                      <>
                        <path d="M 10 90 L 10 10 L 90 10" fill="none" stroke="#1B2A3E" strokeWidth="2.5" />
                        <path d="M 10 90 L 90 90 L 90 10" fill="none" stroke="#1B2A3E" strokeWidth="2.5" />
                        <path d="M 10 90 L 90 10" fill="none" stroke="#1B2A3E" strokeWidth="2.5" />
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
                          r={active ? 5.2 : 3.6}
                          fill={active ? '#22D3EE' : '#FB7185'}
                          stroke="#06090F"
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
              </div>
              <p className="mt-3 text-[13px] text-[#94ADC7]">
                {activeDeath
                  ? `${activeDeath.timeFormatted} · ${activeDeath.reason}`
                  : 'Pasa el cursor o usa Tab sobre una muerte para ubicarla en el mapa.'}
              </p>
            </section>
          </div>

          {/* Autopsia macro (Sprint 3) */}
          {autopsy.macro && (() => {
            const macro = autopsy.macro;
            const verdictMeta = (v: typeof macro.verdicts.objectives) => {
              if (v === 'solid') return { label: '✓ Sólido', cls: 'border-[#34D399]/50 bg-[#34D399]/12 text-[#34D399]' };
              if (v === 'review') return { label: '▲ Para revisar', cls: 'border-[#E9B949]/50 bg-[#E9B949]/12 text-[#E9B949]' };
              if (v === 'critical') return { label: '✕ Crítico', cls: 'border-[#FB7185]/50 bg-[#FB7185]/12 text-[#FB7185]' };
              return { label: '— Sin datos', cls: 'border-[#1E3048] bg-[#0B121E] text-[#8BA0B8]' };
            };
            const verdicts: { label: string; value: typeof macro.verdicts.objectives }[] = [
              { label: 'Objetivos', value: macro.verdicts.objectives },
              { label: 'Ventajas', value: macro.verdicts.leads },
              { label: 'Intercambios', value: macro.verdicts.trades },
            ];
            const diffPts = macro.teamGoldDiff;
            const mw = 920;
            const mh = 120;
            const mpL = 44;
            const mpR = 16;
            const mpT = 14;
            const mpB = 22;
            const mMaxMin = Math.max(1, diffPts[diffPts.length - 1]?.minute || 1);
            const mMaxAbs = Math.max(1000, ...diffPts.map((p) => Math.abs(p.diff)));
            const mx = (m: number) => mpL + (m / mMaxMin) * (mw - mpL - mpR);
            const my = (d: number) => mpT + ((mMaxAbs - d) / (2 * mMaxAbs)) * (mh - mpT - mpB);
            const mPath = diffPts
              .map((p, i) => `${i === 0 ? 'M' : 'L'} ${mx(p.minute).toFixed(1)} ${my(p.diff).toFixed(1)}`)
              .join(' ');
            const zeroY = my(0);
            const formatSwing = (g: number) => {
              const sign = g > 0 ? '+' : '';
              return Math.abs(g) >= 1000 ? `${sign}${(g / 1000).toFixed(1)}k` : `${sign}${g}`;
            };

            return (
              <section className="space-y-4 pt-2" aria-label="Autopsia macro">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B2A3E] pb-2">
                  <h3 className="text-[16px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                    Autopsia macro
                  </h3>
                  <span className="text-[12px] text-[#8BA0B8]">
                    Decisiones de equipo y ventanas de objetivo
                  </span>
                </div>

                {/* 3 veredictos cualitativos */}
                <div className="grid gap-3 sm:grid-cols-3">
                  {verdicts.map((v) => {
                    const meta = verdictMeta(v.value);
                    return (
                      <div
                        key={v.label}
                        className="hex-panel flex items-center justify-between rounded-[2px] px-4 py-3"
                      >
                        <span className="text-[13px] font-bold uppercase tracking-[0.06em] text-[#94ADC7]">
                          {v.label}
                        </span>
                        <span className={`rounded-[2px] border px-2 py-0.5 text-[12px] font-bold ${meta.cls}`}>
                          {meta.label}
                        </span>
                      </div>
                    );
                  })}
                </div>

                {/* Takeaway */}
                <p className="hex-panel rounded-[2px] border-l-2 border-l-[#22D3EE] px-4 py-3 text-[14px] text-[#F0F6FC]">
                  {macro.takeaway}
                </p>

                {/* Curva compacta de diferencia de oro de equipo */}
                {diffPts.length > 1 && (
                  <div className="hex-panel overflow-hidden rounded-[2px] p-3">
                    <div className="mb-1 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
                      <span>Diferencia de oro de equipo</span>
                      <span className="tabular-nums">
                        <span className="text-[#34D399]">▲ Ventaja</span>
                        <span className="mx-2">·</span>
                        <span className="text-[#FB7185]">▼ Desventaja</span>
                      </span>
                    </div>
                    <svg viewBox={`0 0 ${mw} ${mh}`} className="w-full">
                      <line x1={mpL} y1={zeroY} x2={mw - mpR} y2={zeroY} stroke="#1E3048" strokeDasharray="4 3" />
                      <text x={6} y={zeroY + 4} fontSize="11" fill="#8BA0B8">0</text>
                      <text x={6} y={mpT + 4} fontSize="11" fill="#34D399">+{Math.round(mMaxAbs / 1000)}k</text>
                      <text x={6} y={mh - mpB} fontSize="11" fill="#FB7185">-{Math.round(mMaxAbs / 1000)}k</text>
                      <path d={mPath} fill="none" stroke="#22D3EE" strokeWidth="2.4" />
                    </svg>
                  </div>
                )}

                {/* Hallazgos cronológicos */}
                {macro.findings.length > 0 && (
                  <ul className="space-y-2">
                    {macro.findings.map((f, idx) => (
                      <li
                        key={`${f.kind}-${f.timestampSec}-${idx}`}
                        className={`hex-panel rounded-[2px] border-l-2 p-3.5 ${
                          f.impact === 'positive' ? 'border-l-[#34D399]' : 'border-l-[#FB7185]'
                        }`}
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-2 tabular-nums">
                          <span className="text-[14.5px] font-bold text-[#F0F6FC]">
                            <span className={f.impact === 'positive' ? 'text-[#34D399]' : 'text-[#FB7185]'}>
                              {f.timeFormatted}
                            </span>{' '}
                            · {f.title}
                          </span>
                          {f.goldSwing !== null && (
                            <span
                              className={`text-[12.5px] font-bold ${
                                f.goldSwing >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                              }`}
                            >
                              {formatSwing(f.goldSwing)} oro de equipo
                            </span>
                          )}
                        </div>
                        <p className="mt-1 text-[13px] text-[#94ADC7]">{f.detail}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })()}
        </>
      )}
    </div>
  );
}

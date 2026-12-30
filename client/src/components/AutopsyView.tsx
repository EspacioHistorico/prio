import { Activity, AlertOctagon, Check, Copy, RefreshCw, ShieldAlert, Target, TrendingDown } from 'lucide-react';
import { useState } from 'react';
import type { DeathMarker, TimelineAutopsy } from '../../../shared/types';

interface AutopsyViewProps {
  autopsy: TimelineAutopsy | null;
  riotApiConfigured: boolean;
  lcuConnected: boolean;
  summonerDisplay?: string;
  busy: boolean;
  onAnalyzeLatest: () => void;
  onOpenSettings: () => void;
}

export function AutopsyView({
  autopsy,
  riotApiConfigured,
  lcuConnected,
  summonerDisplay,
  busy,
  onAnalyzeLatest,
  onOpenSettings,
}: AutopsyViewProps) {
  const [copiedTime, setCopiedTime] = useState<string | null>(null);
  const [hoveredDeath, setHoveredDeath] = useState<DeathMarker | null>(null);

  const handleCopy = (time: string) => {
    void navigator.clipboard?.writeText(time);
    setCopiedTime(time);
    setTimeout(() => setCopiedTime(null), 1600);
  };

  if (!autopsy) {
    const canFetchReal = riotApiConfigured || lcuConnected;
    return (
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-8 text-center">
        <Activity className="mx-auto mb-3 h-10 w-10 text-[#0AC8B9]/70" />
        <h2 className="text-lg font-bold text-white">
          {lcuConnected && summonerDisplay
            ? `Conectado a ${summonerDisplay}`
            : 'Sin autopsia real cargada aún'}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
          {lcuConnected
            ? 'Pulsa el botón para analizar tu última partida real directamente desde tu cliente de League of Legends.'
            : 'Abre League of Legends o conecta tu Riot API Key para analizar tus partidas reales.'}
        </p>
        <button
          onClick={canFetchReal ? onAnalyzeLatest : onOpenSettings}
          disabled={busy}
          className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#C8AA6E] px-4 py-2 text-xs font-bold text-[#090D16] disabled:opacity-50"
        >
          {canFetchReal
            ? riotApiConfigured
              ? 'Analizar mi última partida real'
              : 'Cargar mi última partida (LoL)'
            : 'Configurar Riot API Key'}
        </button>
      </div>
    );
  }

  // Cálculo del gráfico SVG de Gold Leak
  const width = 520;
  const height = 180;
  const pad = 28;
  const points = autopsy.goldLeak;
  const maxGold = Math.max(
    1,
    ...points.map((p) => Math.max(p.playerGold, p.referenceGold))
  );
  const toX = (i: number) =>
    pad + (i / Math.max(1, points.length - 1)) * (width - pad * 2);
  const toY = (val: number) =>
    height - pad - (val / maxGold) * (height - pad * 2);

  const playerPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.playerGold).toFixed(1)}`)
    .join(' ');
  const targetPath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.referenceGold).toFixed(1)}`)
    .join(' ');
  const refLabel =
    autopsy.referenceKind === 'lane_opponent' && autopsy.referenceChampion
      ? `Rival (${autopsy.referenceChampion})`
      : 'Referencia estimada';

  const tilt = autopsy.tiltAnalysis;

  return (
    <div className="space-y-5">
      {/* Cabecera de la partida */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1F2937] bg-[#111827] p-4">
        <div className="flex items-center gap-3">
          <img
            src={autopsy.championIconUrl}
            alt={autopsy.championName}
            className="h-12 w-12 rounded-xl border border-[#1F2937] object-cover"
          />
          <div>
            <div className="flex items-center gap-2">
              <span
                className={`rounded px-2 py-0.5 text-[10px] font-black ${
                  autopsy.result === 'WIN'
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-red-500/20 text-red-300'
                }`}
              >
                {autopsy.result === 'WIN' ? 'VICTORIA' : 'DERROTA'}
              </span>
              <h2 className="text-base font-bold text-white">
                {autopsy.championName} · {autopsy.kda}
              </h2>
              <span className="text-xs text-[#0AC8B9] tabular-nums">
                {autopsy.cs} CS ({autopsy.csPerMin}/m)
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              {autopsy.matchId} · Comparado vs Elo objetivo <strong className="text-[#C8AA6E]">{autopsy.targetElo}</strong>
              {autopsy.source === 'simulator' && ' · (Demo Simulada)'}
              {autopsy.source === 'lcu_local' && ' · (Tu Cuenta LoL · En vivo)'}
              {autopsy.source === 'riot_api' && ' · (Riot API Oficial)'}
            </p>
          </div>
        </div>

        <button
          onClick={riotApiConfigured || lcuConnected ? onAnalyzeLatest : onOpenSettings}
          disabled={busy}
          className="inline-flex items-center gap-2 rounded-lg border border-[#C8AA6E]/50 bg-[#C8AA6E]/15 px-3.5 py-2 text-xs font-bold text-[#C8AA6E] transition hover:bg-[#C8AA6E]/25 disabled:opacity-50"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
          {riotApiConfigured
            ? 'Analizar mi última partida real'
            : lcuConnected
              ? 'Actualizar mi última partida (LoL)'
              : 'Conectar Riot API Key'}
        </button>
      </div>

      {/* LP Guard / Detector de Tilt */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-xl border p-4 ${
          tilt.status === 'tilt_risk'
            ? 'border-red-500/50 bg-red-500/10'
            : tilt.status === 'caution'
              ? 'border-amber-500/40 bg-amber-500/10'
              : 'border-emerald-500/30 bg-emerald-500/5'
        }`}
      >
        <div className="flex items-start gap-3">
          <ShieldAlert
            className={`mt-0.5 h-6 w-6 shrink-0 ${
              tilt.status === 'tilt_risk'
                ? 'text-red-400'
                : tilt.status === 'caution'
                  ? 'text-amber-400'
                  : 'text-emerald-400'
            }`}
          />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-white">
              LP Guard · Detector de Tilt
            </p>
            <p className="mt-0.5 text-sm font-semibold text-slate-100">{tilt.lpGuardMessage}</p>
            {tilt.insights.length > 0 && (
              <p className="mt-1 text-xs text-slate-300">{tilt.insights[0]}</p>
            )}
          </div>
        </div>
        <div className="flex gap-4 text-center tabular-nums">
          <div>
            <div className="text-[10px] uppercase text-slate-400">WR tras derrota</div>
            <div className="text-lg font-black text-red-300">
              {tilt.winrateAfterLoss !== null ? `${tilt.winrateAfterLoss}%` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase text-slate-400">WR en óptimo</div>
            <div className="text-lg font-black text-emerald-300">
              {tilt.winrateOptimal !== null ? `${tilt.winrateOptimal}%` : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* 1 Misión destacada + 2 Turning Points */}
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[#0AC8B9]/50 bg-gradient-to-br from-[#0AC8B9]/10 to-[#111827] p-5">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0AC8B9]">
            <Target className="h-4 w-4" /> Tu Única Misión (Próxima Partida)
          </div>
          <h3 className="mt-2 text-lg font-black text-white">{autopsy.nextMission.title}</h3>
          <p className="mt-2 text-xs leading-relaxed text-slate-300">{autopsy.nextMission.why}</p>
          <div className="mt-3 inline-flex rounded-full border border-[#0AC8B9]/40 bg-[#090D16]/70 px-3 py-1 text-[11px] font-semibold text-[#0AC8B9]">
            Prio la rastreará automáticamente en vivo
          </div>
        </div>

        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-5 lg:col-span-2">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8AA6E]">
            <AlertOctagon className="h-4 w-4" /> Los 2 Puntos de Quiebre (Turning Points)
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {autopsy.turningPoints.map((tp, idx) => (
              <div
                key={`${tp.timestampSec}-${idx}`}
                className="flex flex-col justify-between rounded-xl border border-[#1F2937] bg-[#090D16]/70 p-3.5"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <button
                      onClick={() => handleCopy(tp.timeFormatted)}
                      className="inline-flex items-center gap-1 rounded bg-[#C8AA6E]/20 px-2 py-0.5 text-xs font-extrabold text-[#C8AA6E] tabular-nums hover:bg-[#C8AA6E]/30"
                      title="Copiar minuto para buscarlo en la repetición de LoL"
                    >
                      {copiedTime === tp.timeFormatted ? (
                        <Check className="h-3 w-3" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      {tp.timeFormatted}
                    </button>
                    {tp.goldSwing !== null && (
                      <span
                        className={`text-xs font-bold tabular-nums ${
                          tp.goldSwing < 0 ? 'text-red-400' : 'text-emerald-400'
                        }`}
                      >
                        {tp.goldSwing > 0 ? '+' : ''}
                        {tp.goldSwing}g
                      </span>
                    )}
                  </div>
                  <h4 className="mt-2 text-sm font-bold text-white">{tp.title}</h4>
                  <p className="mt-1 text-xs leading-relaxed text-slate-400">{tp.detail}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Gráfico de Fuga de Oro + Mapa de Muertes */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Curva Gold Leak */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 lg:col-span-2">
          <div className="mb-2 flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-slate-300">
              <TrendingDown className="h-4 w-4 text-red-400" /> Fuga de Oro (Tú vs {refLabel})
            </h3>
            <div className="flex items-center gap-3 text-[10px]">
              <span className="flex items-center gap-1 text-[#0AC8B9]">
                <span className="inline-block h-2 w-2 rounded-full bg-[#0AC8B9]" /> Tú
              </span>
              <span className="flex items-center gap-1 text-[#C8AA6E]">
                <span className="inline-block h-2 w-2 rounded-full bg-[#C8AA6E]" /> {refLabel}
              </span>
            </div>
          </div>

          {!autopsy.hasTimeline || points.length === 0 ? (
            <div className="flex h-[180px] items-center justify-center rounded-lg border border-[#1F2937] bg-[#090D16]/60 text-xs text-slate-400">
              LoL no guardó el minuto a minuto de esta partida.
            </div>
          ) : (
            <svg viewBox={`0 0 ${width} ${height}`} className="w-full overflow-visible">
              {[0.25, 0.5, 0.75, 1].map((f) => {
                const y = height - pad - f * (height - pad * 2);
                return (
                  <g key={f}>
                    <line x1={pad} y1={y} x2={width - pad} y2={y} stroke="#1F2937" strokeDasharray="3 3" />
                    <text x={2} y={y + 3} fontSize="9" fill="#64748B">
                      {Math.round((maxGold * f) / 1000)}k
                    </text>
                </g>
              );
            })}
            <path d={targetPath} fill="none" stroke="#C8AA6E" strokeWidth="2" strokeDasharray="5 4" />
            <path d={playerPath} fill="none" stroke="#0AC8B9" strokeWidth="2.5" />
          </svg>
          )}
        </div>

        {/* Mapa SVG de muertes en la Grieta */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-300">
            Mapa de Muertes ({autopsy.deaths.length})
          </h3>
          <div className="relative mx-auto aspect-square max-w-[240px] overflow-hidden rounded-lg border border-[#1F2937] bg-[#0B141A]">
            <svg viewBox="0 0 100 100" className="h-full w-full">
              {/* Líneas estilizadas de la Grieta */}
              <path d="M 10 90 L 10 10 L 90 10" fill="none" stroke="#1E293B" strokeWidth="3" />
              <path d="M 10 90 L 90 90 L 90 10" fill="none" stroke="#1E293B" strokeWidth="3" />
              <path d="M 10 90 L 90 10" fill="none" stroke="#1E293B" strokeWidth="3" />
              <path d="M 15 15 L 85 85" fill="none" stroke="#0AC8B9" strokeOpacity="0.18" strokeWidth="6" />
              <rect x="6" y="84" width="10" height="10" rx="2" fill="#0AC8B9" fillOpacity="0.3" />
              <rect x="84" y="6" width="10" height="10" rx="2" fill="#EF4444" fillOpacity="0.3" />

              {autopsy.deaths.map((d, idx) => {
                const cx = (d.x / 14870) * 100;
                const cy = 100 - (d.y / 14870) * 100;
                return (
                  <g
                    key={idx}
                    onMouseEnter={() => setHoveredDeath(d)}
                    onMouseLeave={() => setHoveredDeath(null)}
                    className="cursor-pointer"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={4.2}
                      fill={d.avoidable ? '#EF4444' : '#F59E0B'}
                      fillOpacity="0.9"
                      stroke="#090D16"
                      strokeWidth="1.2"
                    />
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="mt-2 min-h-[38px] rounded-lg border border-[#1F2937] bg-[#090D16]/70 p-2 text-[11px] text-slate-300">
            {hoveredDeath ? (
              <>
                <span className="font-bold text-red-300">{hoveredDeath.timeFormatted}</span>{' '}
                {hoveredDeath.reason}
              </>
            ) : (
              <span className="text-slate-500">
                Pasa el mouse sobre un punto (rojo = evitable, ámbar = teamfight).
              </span>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

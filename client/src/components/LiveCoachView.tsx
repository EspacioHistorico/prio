import { AlertTriangle, Coins, Flame, Plus, Radio, RotateCcw, ShieldAlert, Target } from 'lucide-react';
import type { AdaptiveBuildAdvice, AppMode, LiveGameState } from '../../../shared/types';

interface LiveCoachViewProps {
  liveGame: LiveGameState | null;
  adaptiveBuild: AdaptiveBuildAdvice | null;
  mode: AppMode;
  onAdjustGold: (payload: { delta?: number; gold?: number }) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LiveCoachView({
  liveGame,
  adaptiveBuild,
  mode,
  onAdjustGold,
}: LiveCoachViewProps) {
  if (!liveGame || !adaptiveBuild) {
    return (
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-8 text-center">
        <Radio className="mx-auto mb-3 h-10 w-10 text-slate-600" />
        <h2 className="text-lg font-bold text-white">Esperando partida en vivo (Puerto 2999)</h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
          Entra a una partida real o a la <strong className="text-white">Herramienta de Práctica</strong> en LoL para ver tu Calculadora de Próximo Back en tiempo real.
        </p>
      </div>
    );
  }

  const { nextBack, enemyThreats, enemyDamageSplit, antiHealNeeded, antiHealReason, penetrationNeeded, penetrationReason, adaptiveItemOrder, activeMissionProgress } = adaptiveBuild;

  return (
    <div className="space-y-5">
      {/* Barra de estado en partida */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#1F2937] bg-[#111827] px-4 py-3">
        <div className="flex items-center gap-3">
          {liveGame.activePlayer.iconUrl && (
            <img
              src={liveGame.activePlayer.iconUrl}
              alt={liveGame.activePlayer.championName}
              className="h-10 w-10 rounded-lg border border-[#0AC8B9]/60 object-cover"
            />
          )}
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-white">{liveGame.activePlayer.championName}</span>
              <span className="rounded bg-[#090D16] px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 tabular-nums">
                Nv {liveGame.activePlayer.level}
              </span>
              <span className="text-xs text-slate-400 tabular-nums">
                {liveGame.activePlayer.kills}/{liveGame.activePlayer.deaths}/{liveGame.activePlayer.assists}
              </span>
              <span className="text-xs text-[#0AC8B9] tabular-nums">
                {liveGame.activePlayer.cs} CS ({liveGame.activePlayer.csPerMin}/m)
              </span>
            </div>
            <p className="text-[11px] text-slate-500 tabular-nums">
              Minuto {formatClock(liveGame.gameTime)} · {mode === 'simulator' ? 'Escenario Interactivo' : 'Riot Live Client Data :2999'}
            </p>
          </div>
        </div>

        {/* Controles rápidos de oro SOLO en simulador */}
        {mode === 'simulator' && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold text-[#C8AA6E]">Probar Próximo Back:</span>
            <button
              onClick={() => onAdjustGold({ delta: 300 })}
              className="inline-flex items-center gap-1 rounded-md border border-[#C8AA6E]/40 bg-[#C8AA6E]/10 px-2.5 py-1 text-xs font-semibold text-[#C8AA6E] transition hover:bg-[#C8AA6E]/20"
            >
              <Plus className="h-3 w-3" /> 300g
            </button>
            <button
              onClick={() => onAdjustGold({ delta: 800 })}
              className="inline-flex items-center gap-1 rounded-md border border-[#C8AA6E]/40 bg-[#C8AA6E]/10 px-2.5 py-1 text-xs font-semibold text-[#C8AA6E] transition hover:bg-[#C8AA6E]/20"
            >
              <Plus className="h-3 w-3" /> 800g
            </button>
            <button
              onClick={() => onAdjustGold({ gold: 1350 })}
              className="inline-flex items-center gap-1 rounded-md border border-[#1F2937] bg-[#090D16] px-2.5 py-1 text-xs font-semibold text-slate-300 transition hover:text-white"
            >
              <RotateCcw className="h-3 w-3" /> 1350g
            </button>
          </div>
        )}
      </div>

      {/* HERO: PRÓXIMO BACK */}
      <div className="rounded-2xl border border-[#C8AA6E]/50 bg-gradient-to-br from-[#161D2D] via-[#111827] to-[#0E1624] p-5 shadow-xl shadow-black/30">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-[#C8AA6E]">
              <Coins className="h-4 w-4" />
              Calculadora de Próximo Back
            </span>
            <h2 className="mt-1 text-2xl font-black text-white tabular-nums">
              Tienes <span className="text-[#C8AA6E]">{nextBack.currentGold.toLocaleString()}g</span> en bolsillo
            </h2>
            <p className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {nextBack.goldNeededForSpike > 0
                ? `Te faltan ${nextBack.goldNeededForSpike}g para completar ${nextBack.spikeItemName}.`
                : `¡Ya te alcanza para completar ${nextBack.spikeItemName}!`}
            </p>
          </div>

          <div className="rounded-xl border border-[#1F2937] bg-[#090D16]/70 px-4 py-2.5 text-right tabular-nums">
            <div className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
              Gasto sugerido / Sobra
            </div>
            <div className="text-base font-extrabold text-white">
              <span className="text-[#0AC8B9]">{nextBack.totalSpend}g</span>{' '}
              <span className="text-slate-600">/</span>{' '}
              <span className="text-slate-300">{nextBack.remainingGold}g</span>
            </div>
          </div>
        </div>

        {nextBack.urgentPivot && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-100">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
            <div>
              <strong className="font-bold text-red-300">Pivote urgente detectado: </strong>
              {nextBack.urgentPivot}
            </div>
          </div>
        )}

        {/* Ítems a comprar AHORA MISMO */}
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {nextBack.recommendedBuys.length === 0 ? (
            <div className="col-span-full rounded-xl border border-[#1F2937] bg-[#090D16]/60 p-4 text-xs text-slate-400">
              Aún tienes poco oro para un componente óptimo. Quédate en línea por una oleada más si es seguro.
            </div>
          ) : (
            nextBack.recommendedBuys.map((buy) => (
              <div
                key={buy.itemId}
                className={`flex items-center gap-3 rounded-xl border p-3 ${
                  buy.urgent
                    ? 'border-[#C8AA6E]/60 bg-[#C8AA6E]/10'
                    : 'border-[#1F2937] bg-[#090D16]/70'
                }`}
              >
                <img
                  src={buy.iconUrl}
                  alt={buy.name}
                  className="h-12 w-12 rounded-lg border border-[#1F2937] bg-[#090D16] object-cover"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-white">{buy.name}</p>
                    <span className="shrink-0 text-xs font-bold text-[#C8AA6E] tabular-nums">
                      {buy.cost}g
                    </span>
                  </div>
                  <p className="mt-0.5 text-[11px] leading-snug text-slate-300">{buy.reason}</p>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* Grid inferior: Radar de amenazas + Orden Adaptativo + Misión */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Radar de Amenazas */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4 lg:col-span-2">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
              <Flame className="h-4 w-4" /> Radar de Amenazas Enemigas
            </h3>
            <div className="flex items-center gap-3 text-[11px] font-bold tabular-nums">
              <span className="text-amber-400">AD {enemyDamageSplit.ad}%</span>
              <span className="text-sky-400">AP {enemyDamageSplit.ap}%</span>
            </div>
          </div>

          <div className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-[#090D16]">
            <div className="bg-amber-500 transition-all" style={{ width: `${enemyDamageSplit.ad}%` }} />
            <div className="bg-sky-400 transition-all" style={{ width: `${enemyDamageSplit.ap}%` }} />
          </div>

          {(antiHealNeeded || penetrationNeeded) && (
            <div className="mb-3 grid gap-2 sm:grid-cols-2">
              {antiHealNeeded && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2.5 text-[11px] text-amber-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span><strong>Cortacuras necesario:</strong> {antiHealReason}</span>
                </div>
              )}
              {penetrationNeeded && (
                <div className="flex items-start gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 p-2.5 text-[11px] text-sky-100">
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-400" />
                  <span><strong>Penetración:</strong> {penetrationReason}</span>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2">
            {enemyThreats.map((t) => (
              <div
                key={t.championName}
                className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 ${
                  t.threatLevel === 'EXTREMA'
                    ? 'border-red-500/40 bg-red-500/10'
                    : 'border-[#1F2937] bg-[#090D16]/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <img
                    src={t.iconUrl}
                    alt={t.championName}
                    className="h-9 w-9 rounded-md border border-[#1F2937] object-cover"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-white">{t.championName}</span>
                      <span className="text-[11px] text-slate-400 tabular-nums">{t.kda}</span>
                      <span
                        className={`rounded px-1.5 py-0.5 text-[9px] font-extrabold ${
                          t.threatLevel === 'EXTREMA'
                            ? 'bg-red-500 text-white'
                            : t.threatLevel === 'ALTA'
                              ? 'bg-amber-500/20 text-amber-300'
                              : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {t.threatLevel}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{t.reason}</p>
                  </div>
                </div>

                <div className="flex items-center gap-1">
                  {t.keyItems.map((it, idx) => (
                    <img
                      key={`${it.itemId}-${idx}`}
                      src={it.iconUrl}
                      alt={it.name}
                      title={it.name}
                      className="h-7 w-7 rounded border border-[#1F2937] bg-[#090D16] object-cover"
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Columna derecha: Misión Activa + Orden Adaptativo */}
        <div className="space-y-4">
          {/* Progreso de 1 Misión */}
          <div
            className={`rounded-xl border p-4 ${
              activeMissionProgress.onTrack
                ? 'border-emerald-500/40 bg-emerald-500/5'
                : 'border-amber-500/40 bg-amber-500/5'
            }`}
          >
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0AC8B9]">
              <Target className="h-4 w-4" /> Tu 1 Misión en Vivo
            </div>
            <p className="mt-1.5 text-sm font-bold text-white">{activeMissionProgress.title}</p>
            <div className="mt-2 flex items-baseline justify-between tabular-nums">
              <span className={`text-2xl font-black ${activeMissionProgress.onTrack ? 'text-emerald-400' : 'text-amber-400'}`}>
                {activeMissionProgress.current}
                <span className="ml-1 text-xs font-medium text-slate-400">
                  / {activeMissionProgress.target} {activeMissionProgress.unit}
                </span>
              </span>
              <span className="text-[11px] font-semibold text-slate-300">
                {activeMissionProgress.statusText}
              </span>
            </div>
          </div>

          {/* Orden adaptativo de 6 ítems */}
          <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
            <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#C8AA6E]">
              Ruta Adaptativa de Ítems
            </h3>
            <div className="space-y-2">
              {adaptiveItemOrder.map((slot) => (
                <div
                  key={slot.slot}
                  className={`flex items-center gap-2.5 rounded-lg border px-2.5 py-2 ${
                    slot.status === 'owned'
                      ? 'border-emerald-500/30 bg-emerald-500/5 opacity-80'
                      : slot.status === 'next'
                        ? 'border-[#0AC8B9]/60 bg-[#0AC8B9]/10'
                        : 'border-[#1F2937] bg-[#090D16]/60'
                  }`}
                >
                  <img
                    src={slot.iconUrl}
                    alt={slot.name}
                    className="h-8 w-8 rounded border border-[#1F2937] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-bold text-white">{slot.name}</p>
                      {slot.pivoted && (
                        <span className="rounded bg-[#C8AA6E]/20 px-1 py-0.5 text-[9px] font-bold text-[#C8AA6E]">
                          PIVOTE
                        </span>
                      )}
                    </div>
                    <p className="truncate text-[10px] text-slate-400">{slot.reason}</p>
                  </div>
                  <span className="text-[10px] font-bold uppercase text-slate-400">
                    {slot.status === 'owned' ? '✓' : slot.status === 'next' ? 'SIG' : `${slot.cost}g`}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

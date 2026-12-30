import { AlertTriangle, Crosshair, ShieldCheck, Swords, Trophy } from 'lucide-react';
import type { Gameplan30s } from '../../../shared/types';

interface GameplanViewProps {
  gameplan: Gameplan30s | null;
}

export function GameplanView({ gameplan }: GameplanViewProps) {
  if (!gameplan) {
    return (
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-8 text-center">
        <Crosshair className="mx-auto mb-3 h-10 w-10 text-slate-600" />
        <h2 className="text-lg font-bold text-white">Gameplan de 30 Segundos en espera</h2>
        <p className="mt-1 text-sm text-slate-400">
          Aparecerá automáticamente al confirmarse los 10 campeones de la partida.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Matchup Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#1F2937] bg-gradient-to-r from-[#111827] via-[#131D30] to-[#111827] p-5">
        <div className="flex items-center gap-4">
          <img
            src={gameplan.playerIconUrl}
            alt={gameplan.playerChampion}
            className="h-14 w-14 rounded-xl border-2 border-[#0AC8B9] object-cover"
          />
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#0AC8B9]">
              Tu Gameplan de 30 Segundos
            </span>
            <h2 className="text-xl font-black text-white">
              {gameplan.playerChampion}
              {gameplan.enemyLaner && (
                <>
                  {' '}
                  <span className="text-slate-500">vs</span> {gameplan.enemyLaner}
                </>
              )}
            </h2>
          </div>
          {gameplan.enemyIconUrl && gameplan.enemyLaner && (
            <img
              src={gameplan.enemyIconUrl}
              alt={gameplan.enemyLaner}
              className="h-14 w-14 rounded-xl border-2 border-red-500/70 object-cover"
            />
          )}
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
            gameplan.zenModeActive
              ? 'border-[#0AC8B9]/40 bg-[#0AC8B9]/10 text-[#0AC8B9]'
              : 'border-[#1F2937] bg-[#090D16] text-slate-400'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          Modo Zen {gameplan.zenModeActive ? 'Activo (Sin Tilt)' : 'Desactivado'}
        </span>
      </div>

      {/* 3 Tarjetas de Alto Impacto */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* 1. Tu Línea Min 1-10 */}
        <div className="rounded-xl border border-[#0AC8B9]/30 bg-[#111827] p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0AC8B9]">
            <Swords className="h-4 w-4" />
            1. Tu Línea (Min 1–10)
          </div>
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-500">Tu Powerspike</p>
              <p className="font-semibold text-white">{gameplan.laneBriefing.powerspike}</p>
            </div>
            <div>
              <p className="text-[11px] font-semibold uppercase text-slate-500">Habilidad Rival a Respetar</p>
              <p className="font-semibold text-red-300">{gameplan.laneBriefing.keyThreat}</p>
            </div>
            <div className="rounded-lg border border-[#1F2937] bg-[#090D16]/70 p-3 text-xs leading-relaxed text-slate-300">
              <strong className="text-[#0AC8B9]">Cómo jugarlo:</strong> {gameplan.laneBriefing.playTip}
            </div>
            <div className="rounded-lg border border-[#1F2937] bg-[#090D16]/70 p-3 text-xs leading-relaxed text-slate-300">
              <strong className="text-[#C8AA6E]">Cómo enfrentarlo:</strong> {gameplan.laneBriefing.tradeRule}
            </div>
          </div>
        </div>

        {/* 2. Win Condition 5v5 */}
        <div className="rounded-xl border border-[#C8AA6E]/30 bg-[#111827] p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#C8AA6E]">
            <Trophy className="h-4 w-4" />
            2. Condición de Victoria 5v5
          </div>
          <h3 className="text-lg font-extrabold text-white">{gameplan.teamWinCondition.headline}</h3>
          <div className="mt-2 flex flex-wrap gap-2 text-[11px]">
            <span className="rounded bg-[#0AC8B9]/15 px-2 py-0.5 font-semibold text-[#0AC8B9]">
              Tú: {gameplan.teamWinCondition.allyStyle}
            </span>
            <span className="rounded bg-red-500/15 px-2 py-0.5 font-semibold text-red-300">
              Rival: {gameplan.teamWinCondition.enemyStyle}
            </span>
          </div>
          <p className="mt-3 text-xs leading-relaxed text-slate-300">
            {gameplan.teamWinCondition.detail}
          </p>
        </div>

        {/* 3. Alertas Críticas */}
        <div className="rounded-xl border border-red-500/20 bg-[#111827] p-5">
          <div className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            <AlertTriangle className="h-4 w-4" />
            3. Alertas Críticas
          </div>
          <div className="space-y-2.5">
            {gameplan.criticalAlerts.length === 0 ? (
              <p className="text-xs text-slate-400">Sin amenazas extremas detectadas en la composición rival.</p>
            ) : (
              gameplan.criticalAlerts.map((alert, idx) => (
                <div
                  key={idx}
                  className={`rounded-lg border p-2.5 text-xs ${
                    alert.severity === 'high'
                      ? 'border-red-500/40 bg-red-500/10 text-red-100'
                      : alert.severity === 'medium'
                        ? 'border-amber-500/35 bg-amber-500/10 text-amber-100'
                        : 'border-[#1F2937] bg-[#090D16]/70 text-slate-200'
                  }`}
                >
                  <p className="font-bold">{alert.title}</p>
                  <p className="mt-0.5 opacity-90">{alert.detail}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Scouting Anti-Tilt del equipo */}
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400">
            Tu Equipo ({gameplan.zenModeActive ? 'Filtrado por Modo Zen' : 'Vista completa'})
          </h3>
        </div>
        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {gameplan.zenFilteredAllies.map((a, idx) => (
            <div
              key={`${a.championName}-${idx}`}
              className={`flex items-center gap-2.5 rounded-lg border p-2.5 ${
                a.hiddenByZen
                  ? 'border-[#0AC8B9]/30 bg-[#0AC8B9]/5'
                  : 'border-[#1F2937] bg-[#090D16]/60'
              }`}
            >
              <img
                src={a.iconUrl}
                alt={a.championName}
                className="h-9 w-9 rounded-md border border-[#1F2937] object-cover"
              />
              <div className="min-w-0">
                <p className="truncate text-xs font-bold text-white">{a.championName}</p>
                <p className={`truncate text-[10px] font-medium ${a.hiddenByZen ? 'text-[#0AC8B9]' : 'text-slate-400'}`}>
                  {a.statText}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

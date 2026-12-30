import { Radio, Settings, ShieldCheck, Sparkles, Wifi, WifiOff } from 'lucide-react';
import type { AppMode, ConnectionStatus } from '../../../shared/types';

interface StatusBarProps {
  connection: ConnectionStatus;
  mode: AppMode;
  zenMode: boolean;
  wsConnected: boolean;
  onToggleMode: (mode: AppMode) => void;
  onToggleZen: () => void;
  onOpenSettings: () => void;
}

export function StatusBar({
  connection,
  mode,
  zenMode,
  wsConnected,
  onToggleMode,
  onToggleZen,
  onOpenSettings,
}: StatusBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#1F2937] bg-[#090D16]/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#C8AA6E]/40 bg-gradient-to-br from-[#C8AA6E]/20 to-[#0AC8B9]/20 shadow-sm shadow-[#0AC8B9]/10">
            <span className="text-lg font-black tracking-tighter text-[#C8AA6E]">P</span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base font-extrabold tracking-tight text-white">PRIO</h1>
              <span className="rounded border border-[#1F2937] bg-[#111827] px-1.5 py-0.5 text-[10px] font-semibold text-[#C8AA6E] tabular-nums">
                Parche {connection.patchVersion}
              </span>
            </div>
            <p className="text-[11px] text-slate-400">
              100% APIs oficiales · Cero bloatware
            </p>
          </div>
        </div>

        {/* Estado de conexiones */}
        <div className="flex flex-wrap items-center gap-2 text-[11px]">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              connection.lcuConnected
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-[#1F2937] bg-[#111827] text-slate-400'
            }`}
            title="Cliente de League of Legends (LCU API)"
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                connection.lcuConnected ? 'bg-emerald-400' : 'bg-slate-500'
              }`}
            />
            {connection.lcuConnected
              ? connection.summonerDisplay
                ? `LCU · ${connection.summonerDisplay}`
                : 'LCU Conectado'
              : 'LCU Cerrado'}
          </span>

          {connection.lcuConnected && connection.rankedSummary && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[#C8AA6E]/35 bg-[#C8AA6E]/10 px-2.5 py-1 font-semibold text-[#C8AA6E]">
              {connection.rankedSummary}
            </span>
          )}

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              connection.liveClientConnected
                ? 'border-[#0AC8B9]/40 bg-[#0AC8B9]/10 text-[#0AC8B9]'
                : 'border-[#1F2937] bg-[#111827] text-slate-400'
            }`}
            title="Partida en vivo (Live Client Data API :2999)"
          >
            <Radio className="h-3 w-3" />
            En Vivo :2999 {connection.liveClientConnected ? 'Activo' : 'Espera'}
          </span>

          <span
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 font-medium ${
              connection.riotApiConfigured
                ? 'border-[#C8AA6E]/30 bg-[#C8AA6E]/10 text-[#C8AA6E]'
                : 'border-[#1F2937] bg-[#111827] text-slate-400'
            }`}
          >
            Riot API {connection.riotApiConfigured ? 'OK' : 'Opcional'}
          </span>

          <span className="hidden items-center gap-1 text-slate-500 sm:inline-flex">
            {wsConnected ? <Wifi className="h-3.5 w-3.5 text-emerald-400" /> : <WifiOff className="h-3.5 w-3.5 text-red-400" />}
          </span>
        </div>

        {/* Controles rápidos */}
        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-[#1F2937] bg-[#111827] p-0.5">
            <button
              onClick={() => onToggleMode('live')}
              className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                mode === 'live'
                  ? 'bg-[#0AC8B9] text-[#090D16] shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              LIVE LoL
            </button>
            <button
              onClick={() => onToggleMode('simulator')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-semibold transition ${
                mode === 'simulator'
                  ? 'bg-[#C8AA6E] text-[#090D16] shadow'
                  : 'text-slate-400 hover:text-white'
              }`}
            >
              <Sparkles className="h-3 w-3" />
              Simulador
            </button>
          </div>

          <button
            onClick={onToggleZen}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
              zenMode
                ? 'border-[#0AC8B9]/50 bg-[#0AC8B9]/15 text-[#0AC8B9]'
                : 'border-[#1F2937] bg-[#111827] text-slate-400 hover:text-white'
            }`}
            title="Oculta winrates negativos y rachas malas de aliados para cuidar tu mental"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Modo Zen {zenMode ? 'ON' : 'OFF'}
          </button>

          <button
            onClick={onOpenSettings}
            className="inline-flex items-center justify-center rounded-lg border border-[#1F2937] bg-[#111827] p-1.5 text-slate-300 transition hover:border-[#C8AA6E]/50 hover:text-white"
            aria-label="Abrir ajustes"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>
    </header>
  );
}

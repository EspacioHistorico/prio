import { Crown, Pin, Search, Settings, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { AppMode, ConnectionStatus } from '../../../shared/types';

interface StatusBarProps {
  connection: ConnectionStatus;
  mode: AppMode;
  zenMode: boolean;
  wsConnected: boolean;
  seasonalEffects?: boolean;
  licenseTier?: 'free' | 'plus' | 'founder';
  onToggleMode: (mode: AppMode) => void;
  onToggleZen: () => void;
  onOpenSettings: () => void;
  onOpenCommandPalette?: () => void;
  onOpenPlus?: () => void;
}

function PrioEmblem() {
  return (
    <svg
      width="30"
      height="30"
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className="shrink-0 drop-shadow-[0_0_8px_rgba(34,211,238,0.45)]"
    >
      <polygon
        points="16,2 28,9 28,23 16,30 4,23 4,9"
        fill="#080E18"
        stroke="#E9B949"
        strokeWidth="1.75"
      />
      <polygon
        points="16,4.8 25.5,10.3 25.5,21.7 16,27.2 6.5,21.7 6.5,10.3"
        fill="none"
        stroke="#22D3EE"
        strokeOpacity="0.35"
        strokeWidth="0.9"
      />
      <path
        d="M11.5 23V9.5H17.6C20.2 9.5 21.8 11 21.8 13.4C21.8 15.8 20.2 17.3 17.6 17.3H14.5V23H11.5ZM14.5 14.8H17.2C18.3 14.8 18.9 14.3 18.9 13.4C18.9 12.5 18.3 12 17.2 12H14.5V14.8Z"
        fill="#F0F6FC"
      />
      <polygon points="16.5,19 22,19 19.5,23 16.5,23" fill="#22D3EE" />
    </svg>
  );
}

export function StatusBar({
  connection,
  mode,
  zenMode,
  wsConnected,
  seasonalEffects = true,
  licenseTier = 'free',
  onToggleMode,
  onToggleZen,
  onOpenSettings,
  onOpenCommandPalette,
  onOpenPlus,
}: StatusBarProps) {
  const [pinned, setPinned] = useState(false);
  const [nyClock, setNyClock] = useState<string | null>(null);
  const canPin = typeof window !== 'undefined' && Boolean(window.prioDesktop?.setMainPinned);

  useEffect(() => {
    if (!seasonalEffects) {
      setNyClock(null);
      return;
    }
    const updateClock = () => {
      const now = new Date();
      if (now.getMonth() === 11 && now.getDate() === 31) {
        const nextYear = new Date(now.getFullYear() + 1, 0, 1, 0, 0, 0);
        const diffSec = Math.max(0, Math.floor((nextYear.getTime() - now.getTime()) / 1000));
        const h = Math.floor(diffSec / 3600);
        const m = Math.floor((diffSec % 3600) / 60);
        const s = diffSec % 60;
        setNyClock(
          `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
        );
      } else {
        setNyClock(null);
      }
    };
    updateClock();
    const id = setInterval(updateClock, 1000);
    return () => clearInterval(id);
  }, [seasonalEffects]);

  useEffect(() => {
    if (!canPin) return;
    void window.prioDesktop?.getMainPinned?.().then((val) => {
      if (typeof val === 'boolean') setPinned(val);
    }).catch(() => {});
  }, [canPin]);

  return (
    <header className="sticky top-0 z-30 border-b border-white/[0.08] bg-[#050912]/72 backdrop-blur-2xl shadow-[0_8px_32px_-12px_rgba(0,0,0,0.85)]">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Marca Hextech */}
        <div className="flex items-center gap-2.5">
          <PrioEmblem />
          <div className="flex items-baseline gap-2.5">
            <span className="font-display text-[28px] font-bold leading-none tracking-[0.04em] text-[#F0F6FC]">
              PRIO
            </span>
            <span className="rounded-[2px] border border-white/[0.12] bg-white/[0.04] px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[#94ADC7] tabular-nums">
              Parche {connection.patchVersion}
            </span>
            {nyClock && (
              <span
                className="hidden rounded-[2px] border border-[#E9B949]/50 bg-[#E9B949]/12 px-2 py-0.5 text-[11px] font-bold text-[#FDE68A] tabular-nums xl:inline-block"
                title="Cuenta regresiva Año Nuevo"
              >
                {nyClock}
              </span>
            )}
          </div>
        </div>

        {/* Buscador Global SSS (Ctrl+K) */}
        {onOpenCommandPalette && (
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="inline-flex min-w-[40px] items-center justify-between gap-2.5 rounded-[4px] border border-white/[0.12] bg-[#070E1A]/75 px-2.5 py-1.5 text-[12px] text-[#8BA0B8] backdrop-blur-md transition hover:border-[#22D3EE]/50 hover:text-[#F0F6FC] sm:min-w-[200px] sm:px-3"
            aria-label="Buscar campeones o secciones (Ctrl+K)"
            title="Buscar 173 campeones o secciones (Ctrl+K)"
          >
            <span className="inline-flex items-center gap-2 truncate">
              <Search className="h-3.5 w-3.5 shrink-0 text-[#22D3EE]" />
              <span className="hidden sm:inline">Buscar 173 campeones...</span>
            </span>
            <kbd className="hidden rounded-[2px] border border-white/[0.14] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-bold text-[#CBD5E1] sm:inline">
              Ctrl K
            </kbd>
          </button>
        )}

        {/* Telemetría de conexión */}
        <div className="flex flex-wrap items-center gap-2 text-[13px] text-[#8BA0B8]">
          <span className="inline-flex items-center gap-2 rounded-[2px] border border-[#1B2A3E] bg-[#0B121E]/90 px-2.5 py-1">
            <span
              className={`h-2 w-2 rounded-full ${
                !connection.lcuConnected
                  ? 'bg-[#4B5F77]'
                  : connection.lcuTransport === 'rest'
                    ? 'bg-[#E9B949]'
                    : 'hex-pulse bg-[#34D399]'
              }`}
            />
            <span className={connection.lcuConnected ? 'font-medium text-[#F0F6FC]' : 'text-[#8BA0B8]'}>
              {!connection.lcuConnected
                ? 'LoL cerrado'
                : connection.lcuTransport === 'rest'
                  ? connection.summonerDisplay
                    ? `${connection.summonerDisplay} · Conexión lenta`
                    : 'Conexión lenta'
                  : connection.summonerDisplay
                    ? `${connection.summonerDisplay} · En vivo`
                    : 'En vivo'}
            </span>
          </span>

          {connection.liveClientConnected && (
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#34D399]/40 bg-[#34D399]/10 px-2.5 py-1 text-[12px] font-semibold text-[#34D399]">
              <span className="hex-pulse h-2 w-2 rounded-full bg-[#34D399]" />
              Partida en curso
            </span>
          )}

          {!wsConnected && (
            <span className="rounded-[2px] border border-[#FB7185]/40 bg-[#FB7185]/10 px-2 py-1 text-[12px] font-semibold text-[#FB7185]">
              Reconectando
            </span>
          )}
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-[3px] border border-[#1E3048] bg-[#0A111C] p-0.5"
            role="group"
            aria-label="Modo de datos"
          >
            <button
              type="button"
              onClick={() => onToggleMode('live')}
              className={`min-h-[34px] rounded-[2px] px-3 text-[13px] font-bold transition ${
                mode === 'live'
                  ? 'bg-gradient-to-r from-[#22D3EE] to-[#0EA5E9] text-[#050910] shadow-[0_0_12px_-2px_rgba(34,211,238,0.55)]'
                  : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
              }`}
            >
              En vivo
            </button>
            <button
              type="button"
              onClick={() => onToggleMode('simulator')}
              className={`min-h-[34px] rounded-[2px] px-3 text-[13px] font-bold transition ${
                mode === 'simulator'
                  ? 'bg-gradient-to-r from-[#E9B949] to-[#F59E0B] text-[#06090F] shadow-[0_0_12px_-2px_rgba(233,185,73,0.45)]'
                  : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
              }`}
            >
              Demo
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleZen}
            aria-pressed={zenMode}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[3px] border px-3 text-[13px] font-semibold transition ${
              zenMode
                ? 'border-[#22D3EE]/60 bg-[#22D3EE]/10 text-[#22D3EE] shadow-[0_0_12px_-4px_rgba(34,211,238,0.4)]'
                : 'border-[#1E3048] bg-[#0B121E] text-[#8BA0B8] hover:border-[#22D3EE]/40 hover:text-[#F0F6FC]'
            }`}
            title="Oculta récords negativos para cuidar tu mental"
          >
            <ShieldCheck className="h-4 w-4" />
            Modo Zen {zenMode ? 'ON' : 'OFF'}
          </button>

          {canPin && (
            <button
              type="button"
              onClick={() =>
                void window.prioDesktop
                  ?.setMainPinned?.(!pinned)
                  .then((next) => setPinned(Boolean(next)))
              }
              aria-pressed={pinned}
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[3px] border px-2.5 text-[13px] font-semibold transition ${
                pinned
                  ? 'border-[#E9B949]/80 bg-[#E9B949]/15 text-[#E9B949] shadow-[0_0_12px_-4px_rgba(233,185,73,0.5)]'
                  : 'border-[#1E3048] bg-[#0B121E] text-[#8BA0B8] hover:border-[#E9B949]/45 hover:text-[#F0F6FC]'
              }`}
              title="Mantener Prio encima del cliente de LoL"
            >
              <Pin className="h-3.5 w-3.5" />
              Encima
            </button>
          )}

          {onOpenPlus && (
            <button
              type="button"
              onClick={onOpenPlus}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[3px] border border-[#E9B949]/60 bg-[#E9B949]/12 px-2.5 text-[12px] font-bold text-[#E9B949] transition hover:bg-[#E9B949]/22"
              title="Prio+ y Temas Vivos"
            >
              <Crown className="h-3.5 w-3.5" />
              {licenseTier === 'founder' ? 'Fundador' : licenseTier === 'plus' ? 'Prio+' : 'Prio+'}
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[3px] border border-[#1E3048] bg-[#0B121E] text-[#8BA0B8] transition hover:border-[#22D3EE]/60 hover:text-[#22D3EE]"
            aria-label="Abrir ajustes"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Franja fija en modo Demo */}
      {mode === 'simulator' && (
        <div className="border-t border-[#E9B949]/30 bg-gradient-to-r from-[#0B111B]/90 via-[#1C180E]/90 to-[#0B111B]/90 px-4 py-1.5 text-center text-[12px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
          Modo Demo activo · Estos datos son simulados
        </div>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none h-[1px] w-full bg-gradient-to-r from-transparent via-[#22D3EE]/35 to-transparent"
      />
    </header>
  );
}

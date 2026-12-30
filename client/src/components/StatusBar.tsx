import { Pin, Settings, ShieldCheck } from 'lucide-react';
import { useEffect, useState } from 'react';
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
  const [pinned, setPinned] = useState(false);
  const canPin = typeof window !== 'undefined' && Boolean(window.prioDesktop?.setMainPinned);

  useEffect(() => {
    if (!canPin) return;
    void window.prioDesktop?.getMainPinned?.().then((val) => {
      if (typeof val === 'boolean') setPinned(val);
    }).catch(() => {});
  }, [canPin]);

  return (
    <header className="sticky top-0 z-30 border-b border-[#2C3437] bg-[#101314]">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-2.5 sm:px-6">
        {/* Marca */}
        <div className="flex items-center gap-3">
          <span className="font-display text-[28px] font-bold leading-none tracking-tight text-[#E9EEEC]">
            Prio
          </span>
          <span className="text-[13px] text-[#9BA8A8] tabular-nums">
            Parche {connection.patchVersion}
          </span>
        </div>

        {/* Estado técnico compacto */}
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#9BA8A8]">
          <span className="inline-flex items-center gap-1.5">
            <span
              className={`h-2 w-2 rounded-full ${
                !connection.lcuConnected
                  ? 'bg-[#4A5658]'
                  : connection.lcuTransport === 'rest'
                    ? 'bg-[#E9B949]'
                    : 'bg-[#58BD90]'
              }`}
            />
            <span className={connection.lcuConnected ? 'text-[#E9EEEC]' : 'text-[#9BA8A8]'}>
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
            <span className="inline-flex items-center gap-1.5 text-[#58BD90]">
              <span className="h-2 w-2 rounded-full bg-[#58BD90]" />
              Partida en curso
            </span>
          )}

          {!wsConnected && (
            <span className="text-[#F0646A]">Reconectando</span>
          )}
        </div>

        {/* Controles */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="flex rounded-[4px] border border-[#2C3437] bg-[#181D1F] p-0.5"
            role="group"
            aria-label="Modo de datos"
          >
            <button
              type="button"
              onClick={() => onToggleMode('live')}
              className={`min-h-[34px] rounded-[3px] px-3 text-[13px] font-semibold transition ${
                mode === 'live'
                  ? 'bg-[#E9EEEC] text-[#101314]'
                  : 'text-[#9BA8A8] hover:text-[#E9EEEC]'
              }`}
            >
              En vivo
            </button>
            <button
              type="button"
              onClick={() => onToggleMode('simulator')}
              className={`min-h-[34px] rounded-[3px] px-3 text-[13px] font-semibold transition ${
                mode === 'simulator'
                  ? 'bg-[#E9EEEC] text-[#101314]'
                  : 'text-[#9BA8A8] hover:text-[#E9EEEC]'
              }`}
            >
              Demo
            </button>
          </div>

          <button
            type="button"
            onClick={onToggleZen}
            aria-pressed={zenMode}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border px-3 text-[13px] font-semibold transition ${
              zenMode
                ? 'border-[#E9EEEC] bg-[#181D1F] text-[#E9EEEC]'
                : 'border-[#2C3437] bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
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
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border px-2.5 text-[13px] font-semibold transition ${
                pinned
                  ? 'border-[#E9B949] bg-[#E9B949]/15 text-[#E9B949]'
                  : 'border-[#2C3437] bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
              }`}
              title="Mantener Prio encima del cliente de LoL"
            >
              <Pin className="h-3.5 w-3.5" />
              Encima
            </button>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[4px] border border-[#2C3437] bg-[#101314] text-[#9BA8A8] transition hover:border-[#9BA8A8] hover:text-[#E9EEEC]"
            aria-label="Abrir ajustes"
          >
            <Settings className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Franja fija en modo Demo */}
      {mode === 'simulator' && (
        <div className="border-t border-[#2C3437] bg-[#181D1F] px-4 py-1.5 text-center text-[13px] font-medium text-[#E9EEEC]">
          Demo: estos datos no son tuyos
        </div>
      )}
    </header>
  );
}

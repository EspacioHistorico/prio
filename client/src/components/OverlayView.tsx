import { Lock } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { OverlaySnapshot } from '../../../shared/types';

export function OverlayView() {
  const isPositioning = new URLSearchParams(window.location.search).get('positioning') === '1';
  const [data, setData] = useState<OverlaySnapshot | null>(null);
  const lastRenderAtRef = useRef<number>(0);
  const pendingRef = useRef<OverlaySnapshot | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef<boolean>(false);

  useEffect(() => {
    const applyThrottled = (next: OverlaySnapshot) => {
      const now = Date.now();
      const elapsed = now - lastRenderAtRef.current;
      if (lastRenderAtRef.current === 0 || elapsed >= 2000) {
        lastRenderAtRef.current = now;
        setData(next);
        return;
      }
      pendingRef.current = next;
      if (!throttleTimerRef.current) {
        throttleTimerRef.current = setTimeout(() => {
          throttleTimerRef.current = null;
          if (pendingRef.current) {
            lastRenderAtRef.current = Date.now();
            setData(pendingRef.current);
            pendingRef.current = null;
          }
        }, 2000 - elapsed);
      }
    };

    void fetch('/api/overlay/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: OverlaySnapshot | null) => {
        if (json) applyThrottled(json);
      })
      .catch(() => {});

    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws?view=overlay`);
      ws.onmessage = (ev) => {
        try {
          const next = JSON.parse(ev.data) as OverlaySnapshot;
          if (!cancelled) applyThrottled(next);
        } catch {
          // Ignorar
        }
      };
      ws.onclose = () => {
        if (!cancelled) retry = setTimeout(connect, 2000);
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
      if (draggingRef.current) {
        draggingRef.current = false;
        void window.prioDesktop?.endOverlayDrag?.();
      }
      void window.prioDesktop?.setOverlayHover?.(false);
      ws?.close();
    };
  }, []);

  const opacity = data?.opacity ?? 0.92;
  const scale = Math.max(0.7, Math.min(1.25, data?.scale ?? 0.88));
  const scaledW = Math.round(276 * scale);
  const scaledH = Math.round(126 * scale);
  const isLocked = Boolean(data?.locked);
  const showLive = Boolean(data?.liveAllowed && data?.liveBack && data?.liveBackData);
  const plan = data?.plan;
  const live = data?.liveBackData;
  const hotkeyLabel = data?.hotkey || 'Alt+P';
  const nextTrackItem = live?.buildTrack.find((item) => item.status === 'next') ?? null;

  const missingForTarget =
    live && live.nextTarget ? Math.max(0, live.nextTarget.payNow - live.currentGold) : 0;
  const progressPct =
    live && live.nextTarget && live.nextTarget.payNow > 0
      ? Math.max(0, Math.min(100, Math.round((live.currentGold / live.nextTarget.payNow) * 100)))
      : 0;

  const level1Items = [
    ...(plan?.coreItems || []),
    ...(plan?.bootsItem ? [plan.bootsItem] : []),
    ...(plan?.situationalItem ? [plan.situationalItem] : []),
  ].slice(0, 5);

  return (
    <div style={{ width: scaledW, height: scaledH, overflow: 'hidden' }}>
      <div
        className={`h-[126px] w-[276px] overflow-hidden rounded-none transition-opacity duration-150 motion-reduce:transition-none ${
          isPositioning
            ? 'overlay-drag cursor-move border-2 border-dashed border-[#E9EEEC]'
            : 'border border-[#2C3437]'
        }`}
        style={{
          opacity,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Top Strip (28px): agarrable con el ratón directamente en partida */}
        <div
          onMouseEnter={() => {
            if (!isPositioning && !isLocked) {
              void window.prioDesktop?.setOverlayHover?.(true);
            }
          }}
          onMouseLeave={() => {
            if (!isPositioning && !draggingRef.current) {
              void window.prioDesktop?.setOverlayHover?.(false);
            }
          }}
          onPointerDown={(e) => {
            if (isPositioning || isLocked || e.button !== 0) return;
            e.preventDefault();
            draggingRef.current = true;
            e.currentTarget.setPointerCapture(e.pointerId);
            void window.prioDesktop?.beginOverlayDrag?.();
          }}
          onPointerUp={(e) => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            if (e.currentTarget.hasPointerCapture(e.pointerId)) {
              e.currentTarget.releasePointerCapture(e.pointerId);
            }
            void window.prioDesktop?.endOverlayDrag?.();
          }}
          onPointerCancel={() => {
            if (!draggingRef.current) return;
            draggingRef.current = false;
            void window.prioDesktop?.endOverlayDrag?.();
          }}
          title={!isPositioning && !isLocked ? 'Arrastra desde aquí para mover el panel' : undefined}
          className={`flex h-[28px] select-none items-center justify-between gap-1.5 bg-[#E9EEEC] px-2 text-[#101314] ${
            !isPositioning && !isLocked ? 'cursor-grab active:cursor-grabbing' : ''
          }`}
        >
          {isPositioning ? (
            <>
              <span className="font-display text-[17px] font-bold leading-none">
                Arrastra donde quieras
              </span>
              <button
                type="button"
                onClick={() => void window.prioDesktop?.stopOverlayPositioning()}
                className="overlay-no-drag flex h-[20px] items-center bg-[#101314] px-2 text-[11px] font-semibold text-[#E9EEEC]"
              >
                Guardar
              </button>
            </>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-1">
                {!isLocked && (
                  <span
                    aria-hidden="true"
                    className="mr-0.5 text-[11px] font-bold leading-none tracking-tighter text-[#4A5658]"
                  >
                    ⋮⋮
                  </span>
                )}
                {plan?.championIconUrl && (
                  <img
                    src={plan.championIconUrl}
                    alt={plan.championName}
                    draggable={false}
                    className="h-[18px] w-[18px] shrink-0 rounded-none border border-[#101314]/25 object-cover"
                  />
                )}
                {showLive && live ? (
                  <span className="truncate font-display text-[17px] font-bold leading-none text-[#101314] tabular-nums">
                    {live.currentGold.toLocaleString('es-ES')} oro
                  </span>
                ) : (
                  <span className="truncate font-display text-[17px] font-bold leading-none text-[#101314]">
                    {plan
                      ? `${plan.championName}${plan.confirmedEnemy ? ` vs ${plan.confirmedEnemy}` : ''}`
                      : 'Prio'}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {showLive && live && (
                  <span className="bg-[#101314] px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none text-[#E9B949] tabular-nums">
                    {live.buildComplete
                      ? '6/6'
                      : live.options.length > 0
                        ? 'Back listo'
                        : live.nextTarget
                          ? `-${missingForTarget}g`
                          : 'Línea'}
                  </span>
                )}
                <span className="text-[10px] font-semibold leading-none text-[#4A5658]">
                  {hotkeyLabel}
                </span>
                {!isLocked && (
                  <button
                    type="button"
                    title="Bloquear posición"
                    aria-label="Bloquear posición"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => void window.prioDesktop?.setOverlayLocked?.(true)}
                    className="flex h-[16px] w-[16px] items-center justify-center rounded-[2px] text-[#4A5658] hover:bg-[#101314]/15 hover:text-[#101314]"
                  >
                    <Lock className="h-2.5 w-2.5" />
                  </button>
                )}
              </div>
            </>
          )}
        </div>

        {/* Build Path Strip (40px): siempre click-through */}
        <div className="pointer-events-none flex h-[40px] items-center justify-between gap-2 border-b border-[#2C3437]/90 bg-[#101314]/[0.94] px-2.5 text-[#E9EEEC]">
          <div className="flex shrink-0 items-center gap-0.5">
            {showLive && live && live.buildTrack.length > 0
              ? live.buildTrack.slice(0, 5).map((item, idx) => (
                  <div key={item.itemId} className="flex items-center gap-0.5">
                    {idx > 0 && <span className="text-[10px] font-bold text-[#4A5658]">›</span>}
                    <div
                      title={item.name}
                      className={`relative h-[28px] w-[28px] shrink-0 overflow-hidden bg-[#181D1F] ${
                        item.status === 'next'
                          ? 'ring-2 ring-[#E9B949]'
                          : 'border border-[#2C3437]'
                      }`}
                    >
                      <img
                        src={item.iconUrl}
                        alt={item.name}
                        draggable={false}
                        className={`h-full w-full object-cover ${
                          item.status === 'owned' ? 'opacity-45' : ''
                        }`}
                      />
                      {item.status === 'owned' && (
                        <span className="absolute bottom-0 right-0 flex h-[12px] w-[12px] items-center justify-center bg-[#101314] text-[9px] font-bold leading-none text-[#58BD90]">
                          ✓
                        </span>
                      )}
                    </div>
                  </div>
                ))
              : level1Items.map((it, idx) => (
                  <div key={it.itemId} className="flex items-center gap-0.5">
                    {idx > 0 && <span className="text-[10px] font-bold text-[#4A5658]">›</span>}
                    <img
                      src={it.iconUrl}
                      alt={it.name}
                      title={it.name}
                      draggable={false}
                      className="h-[28px] w-[28px] rounded-none border border-[#2C3437] bg-[#181D1F] object-cover"
                    />
                  </div>
                ))}
          </div>

          <span className="min-w-0 truncate text-right text-[11px] font-semibold text-[#E9B949]">
            {showLive && live
              ? live.buildComplete
                ? 'Completa'
                : nextTrackItem
                  ? nextTrackItem.name
                  : 'Build'
              : 'Build'}
          </span>
        </div>

        {/* Buy / Progress Strip (58px): siempre click-through */}
        <div className="pointer-events-none flex h-[58px] flex-col justify-center bg-[#101314]/[0.93] px-2.5 py-1.5 text-[#E9EEEC]">
          {showLive && live ? (
            live.options.length > 0 ? (
              <div className="space-y-1">
                {live.options.slice(0, 2).map((opt) => {
                  const totalDiscount = opt.buys.reduce((sum, b) => sum + (b.discount || 0), 0);
                  return (
                    <div
                      key={opt.id}
                      className={`flex items-center justify-between gap-1.5 ${
                        live.options.length === 1 ? 'h-[28px]' : 'h-[21px]'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-1.5">
                        <div className="flex shrink-0 items-center gap-0.5">
                          {opt.buys.map((b, i) => (
                            <img
                              key={`${opt.id}-${b.itemId}-${i}`}
                              src={b.iconUrl}
                              alt={b.name}
                              title={b.name}
                              draggable={false}
                              className="h-[20px] w-[20px] border border-[#2C3437] bg-[#181D1F] object-cover"
                            />
                          ))}
                        </div>
                        <span className="truncate text-[12px] font-semibold leading-none text-[#E9EEEC]">
                          {opt.buys.map((b) => b.name).join(' + ')}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 tabular-nums leading-none">
                        {totalDiscount > 0 && (
                          <span className="text-[10px] font-semibold text-[#58BD90]">
                            -{totalDiscount}g
                          </span>
                        )}
                        <span className="text-[12px] font-bold text-[#E9B949]">
                          {opt.totalSpend.toLocaleString('es-ES')}g
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : live.buildComplete ? (
              <p className="text-center text-[12px] font-medium text-[#9BA8A8]">
                Build completa (6/6)
              </p>
            ) : live.nextTarget ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={live.nextTarget.iconUrl}
                      alt={live.nextTarget.name}
                      draggable={false}
                      className="h-[24px] w-[24px] shrink-0 border border-[#E9B949]/60 bg-[#181D1F] object-cover"
                    />
                    <span className="truncate text-[12px] font-semibold leading-tight text-[#E9EEEC]">
                      {live.nextTarget.name}
                    </span>
                  </div>
                  <div className="shrink-0 text-right tabular-nums leading-tight">
                    <p className="text-[12px] font-bold text-[#E9B949]">
                      {live.nextTarget.payNow.toLocaleString('es-ES')}g
                    </p>
                    <p className="text-[10px] text-[#9BA8A8]">
                      faltan {missingForTarget.toLocaleString('es-ES')}g
                    </p>
                  </div>
                </div>
                <div className="mt-1.5 h-[3px] w-full overflow-hidden bg-[#2C3437]">
                  <div
                    className="h-full bg-[#E9B949] transition-all duration-150 motion-reduce:transition-none"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="truncate text-[12px] text-[#9BA8A8]">Sigue farmeando.</p>
            )
          ) : (
            <div className="flex flex-col justify-center gap-1">
              <p className="truncate text-[12px] font-medium text-[#E9EEEC]">
                {plan?.laneRule || 'Plan de línea en espera'}
              </p>
              <p className="truncate text-[11px] text-[#9BA8A8]">
                {plan?.missionTitle || 'Sin misión activa'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

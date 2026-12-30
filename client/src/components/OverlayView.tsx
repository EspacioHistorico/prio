import { useEffect, useRef, useState } from 'react';
import type { OverlaySnapshot } from '../../../shared/types';

export function OverlayView() {
  const isPositioning = new URLSearchParams(window.location.search).get('positioning') === '1';
  const [data, setData] = useState<OverlaySnapshot | null>(null);
  const lastRenderAtRef = useRef<number>(0);
  const pendingRef = useRef<OverlaySnapshot | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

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
      ws?.close();
    };
  }, []);

  const opacity = data?.opacity ?? 0.92;
  const scale = Math.max(0.7, Math.min(1.25, data?.scale ?? 0.88));
  const scaledW = Math.round(276 * scale);
  const scaledH = Math.round(126 * scale);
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
        {/* Top Strip (28px) */}
        <div className="flex h-[28px] items-center justify-between gap-1.5 bg-[#E9EEEC] px-2.5 text-[#101314]">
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
            <div className="flex min-w-0 items-center gap-1.5">
              {plan?.championIconUrl && (
                <img
                  src={plan.championIconUrl}
                  alt={plan.championName}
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
            </div>
          </>
        )}
      </div>

      {/* Build Path Strip (40px) */}
      <div className="flex h-[40px] items-center justify-between gap-2 border-b border-[#2C3437]/90 bg-[#101314]/[0.94] px-2.5 text-[#E9EEEC]">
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

      {/* Buy / Progress Strip (58px) */}
      <div className="flex h-[58px] flex-col justify-center bg-[#101314]/[0.93] px-2.5 py-1.5 text-[#E9EEEC]">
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

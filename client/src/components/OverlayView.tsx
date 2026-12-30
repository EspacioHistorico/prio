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
      // Sección 7.4: el contenido cambia como máximo una vez cada 2 s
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
  const showLive = Boolean(data?.liveAllowed && data?.liveBack && data?.liveBackData);
  const plan = data?.plan;

  return (
    <div
      className={`h-[148px] w-[320px] overflow-hidden rounded-none transition-opacity duration-150 motion-reduce:transition-none ${
        isPositioning ? 'overlay-drag cursor-move border border-[#E9EEEC]/60' : ''
      }`}
      style={{ opacity }}
    >
      {/* Una sola Losa clara #E9EEEC de hasta 56 px de alto */}
      <div className="flex h-[56px] flex-col justify-center bg-[#E9EEEC] px-3 text-[#101314]">
        {isPositioning ? (
          <div className="flex items-center justify-between gap-2">
            <span className="font-display text-[22px] font-bold leading-none">
              Colocar overlay
            </span>
            <button
              type="button"
              onClick={() => void window.prioDesktop?.stopOverlayPositioning()}
              className="overlay-no-drag min-h-[28px] bg-[#101314] px-2.5 text-[13px] font-semibold text-[#E9EEEC]"
            >
              Guardar
            </button>
          </div>
        ) : showLive && data?.liveBackData ? (
          <div className="flex items-baseline justify-between gap-2 tabular-nums">
            <span className="font-display text-[22px] font-bold leading-none text-[#101314]">
              {data.liveBackData.currentGold.toLocaleString('es-ES')} oro
            </span>
            <span className="truncate text-[13px] font-semibold text-[#4A5658]">
              {data.liveBackData.buildComplete
                ? 'Build completa'
                : data.liveBackData.options[0]
                  ? `${data.liveBackData.options[0].totalSpend} oro`
                  : 'Sigue farmeando'}
            </span>
          </div>
        ) : (
          <>
            <p className="truncate font-display text-[22px] font-bold leading-none text-[#101314]">
              {plan
                ? `${plan.championName}${plan.confirmedEnemy ? ` vs ${plan.confirmedEnemy}` : ''}`
                : 'Prio'}
            </p>
            <p className="mt-0.5 truncate text-[13px] leading-tight text-[#4A5658]">
              {plan?.laneRule || 'Plan de línea en espera'}
            </p>
          </>
        )}
      </div>

      {/* Telemetría debajo sobre #101314 al 82 % */}
      <div className="flex h-[92px] flex-col justify-between bg-[#101314]/[0.82] px-3 py-2 text-[#E9EEEC]">
        {showLive && data?.liveBackData ? (
          <div className="space-y-1">
            {data.liveBackData.options.length > 0 ? (
              data.liveBackData.options.map((opt) => (
                <div
                  key={opt.id}
                  className="flex items-center justify-between gap-2 text-[13px] tabular-nums"
                >
                  <span className="truncate font-medium text-[#E9EEEC]">
                    {opt.buys.map((b) => b.name).join(' + ')}
                  </span>
                  <span className="shrink-0 font-semibold text-[#E9B949]">
                    {opt.totalSpend}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-[13px] text-[#9BA8A8]">
                {data.liveBackData.buildComplete
                  ? 'Tus 6 espacios están completos.'
                  : 'Sin compras sugeridas ahora.'}
              </p>
            )}
          </div>
        ) : (
          <>
            <div className="flex items-center gap-1.5">
              {(plan?.coreItems || []).map((it) => (
                <img
                  key={it.itemId}
                  src={it.iconUrl}
                  alt={it.name}
                  className="h-8 w-8 rounded-none bg-[#181D1F] object-cover"
                />
              ))}
              {plan?.situationalItem && (
                <div className="ml-1 border-l border-[#2C3437] pl-2">
                  <img
                    src={plan.situationalItem.iconUrl}
                    alt={plan.situationalItem.name}
                    className="h-8 w-8 rounded-none bg-[#181D1F] object-cover"
                  />
                </div>
              )}
            </div>
            <p className="truncate text-[13px] text-[#E9EEEC]">
              {plan?.missionTitle || 'Sin misión activa'}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

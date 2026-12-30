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

  return (
    <div
      className={`h-[228px] w-[360px] overflow-hidden rounded-none border border-[#2C3437] transition-opacity duration-150 motion-reduce:transition-none ${
        isPositioning ? 'overlay-drag cursor-move border-[#E9EEEC]/70' : ''
      }`}
      style={{ opacity }}
    >
      {/* Header Losa clara #E9EEEC */}
      <div className="flex h-[46px] items-center justify-between gap-2 bg-[#E9EEEC] px-3 text-[#101314]">
        {isPositioning ? (
          <>
            <span className="font-display text-[22px] font-bold leading-none">
              Colocar overlay
            </span>
            <button
              type="button"
              onClick={() => void window.prioDesktop?.stopOverlayPositioning()}
              className="overlay-no-drag min-h-[28px] bg-[#101314] px-2.5 text-[12px] font-semibold text-[#E9EEEC]"
            >
              Guardar
            </button>
          </>
        ) : (
          <>
            <div className="flex min-w-0 items-center gap-2">
              {plan?.championIconUrl && (
                <img
                  src={plan.championIconUrl}
                  alt={plan.championName}
                  className="h-7 w-7 shrink-0 rounded-none border border-[#101314]/25 object-cover"
                />
              )}
              {showLive && live ? (
                <div className="flex min-w-0 items-baseline gap-2 tabular-nums">
                  <span className="font-display text-[22px] font-bold leading-none text-[#101314]">
                    {live.currentGold.toLocaleString('es-ES')} oro
                  </span>
                  {plan?.championName && (
                    <span className="truncate text-[11px] font-semibold text-[#4A5658]">
                      {plan.championName}
                    </span>
                  )}
                </div>
              ) : (
                <span className="truncate font-display text-[22px] font-bold leading-none text-[#101314]">
                  {plan
                    ? `${plan.championName}${plan.confirmedEnemy ? ` vs ${plan.confirmedEnemy}` : ''}`
                    : 'Prio'}
                </span>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              {showLive && live && (
                <span className="bg-[#101314] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#E9B949] tabular-nums">
                  {live.buildComplete
                    ? 'Build completa'
                    : live.options.length > 0
                      ? 'Back listo'
                      : live.nextTarget
                        ? `Faltan ${missingForTarget}g`
                        : 'En línea'}
                </span>
              )}
              <span className="border border-[#101314]/25 px-1 py-0.5 text-[10px] font-semibold text-[#4A5658]">
                {hotkeyLabel}
              </span>
            </div>
          </>
        )}
      </div>

      {/* Ruta de build con iconos reales */}
      <div className="flex h-[64px] flex-col justify-between border-b border-[#2C3437] bg-[#101314]/[0.90] px-3 py-1.5 text-[#E9EEEC]">
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <span className="font-semibold uppercase tracking-wider text-[#9BA8A8]">Tu build</span>
          <span className="truncate font-semibold text-[#E9B949]">
            {showLive && live
              ? live.buildComplete
                ? 'Completa'
                : nextTrackItem
                  ? `Siguiente: ${nextTrackItem.name}`
                  : 'En progreso'
              : 'Núcleo + Botas'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {showLive && live && live.buildTrack.length > 0 ? (
            live.buildTrack.map((item, idx) => (
              <div key={item.itemId} className="flex items-center gap-1">
                {idx > 0 && <span className="text-[11px] font-bold text-[#4A5658]">›</span>}
                <div
                  title={item.name}
                  className={`relative h-[34px] w-[34px] shrink-0 overflow-hidden bg-[#181D1F] ${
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
                    <span className="absolute bottom-0 right-0 flex h-[14px] w-[14px] items-center justify-center bg-[#101314] text-[10px] font-bold leading-none text-[#58BD90]">
                      ✓
                    </span>
                  )}
                </div>
              </div>
            ))
          ) : (
            <>
              {(plan?.coreItems || []).map((it, idx) => (
                <div key={it.itemId} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-[11px] font-bold text-[#4A5658]">›</span>}
                  <img
                    src={it.iconUrl}
                    alt={it.name}
                    title={it.name}
                    className="h-[34px] w-[34px] rounded-none border border-[#2C3437] bg-[#181D1F] object-cover"
                  />
                </div>
              ))}
              {plan?.bootsItem && (
                <div className="flex items-center gap-1">
                  <span className="text-[11px] font-bold text-[#4A5658]">›</span>
                  <img
                    src={plan.bootsItem.iconUrl}
                    alt={plan.bootsItem.name}
                    title={plan.bootsItem.name}
                    className="h-[34px] w-[34px] rounded-none border border-[#2C3437] bg-[#181D1F] object-cover"
                  />
                </div>
              )}
              {plan?.situationalItem && (
                <div className="ml-1 border-l border-[#2C3437] pl-2">
                  <img
                    src={plan.situationalItem.iconUrl}
                    alt={plan.situationalItem.name}
                    title={plan.situationalItem.name}
                    className="h-[34px] w-[34px] rounded-none border border-[#2C3437] bg-[#181D1F] object-cover"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Cuerpo principal: opciones de próximo back o próxima compra */}
      <div className="flex h-[118px] flex-col justify-center bg-[#101314]/[0.86] px-3 py-2 text-[#E9EEEC]">
        {showLive && live ? (
          live.options.length > 0 ? (
            <div className="space-y-1.5">
              {live.options.map((opt) => {
                const totalDiscount = opt.buys.reduce((sum, b) => sum + (b.discount || 0), 0);
                return (
                  <div
                    key={opt.id}
                    className="flex items-center justify-between gap-2 border border-[#2C3437]/80 bg-[#181D1F]/80 px-2 py-1.5"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <div className="flex shrink-0 items-center gap-0.5">
                        {opt.buys.map((b, i) => (
                          <div key={`${opt.id}-${b.itemId}-${i}`} className="flex items-center gap-0.5">
                            {i > 0 && <span className="text-[10px] font-bold text-[#9BA8A8]">+</span>}
                            <img
                              src={b.iconUrl}
                              alt={b.name}
                              title={b.name}
                              className="h-[30px] w-[30px] border border-[#2C3437] bg-[#101314] object-cover"
                            />
                          </div>
                        ))}
                      </div>
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[11px] text-[#9BA8A8]">{opt.label}</p>
                        <p className="truncate text-[13px] font-semibold text-[#E9EEEC]">
                          {opt.buys.map((b) => b.name).join(' + ')}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-col items-end tabular-nums leading-tight">
                      <span className="text-[14px] font-bold text-[#E9B949]">
                        {opt.totalSpend.toLocaleString('es-ES')}g
                      </span>
                      {totalDiscount > 0 && (
                        <span className="text-[10px] font-semibold text-[#58BD90]">
                          -{totalDiscount}g
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : live.buildComplete ? (
            <p className="text-center text-[13px] font-medium text-[#9BA8A8]">
              Tus 6 espacios están completos.
            </p>
          ) : live.nextTarget ? (
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <img
                    src={live.nextTarget.iconUrl}
                    alt={live.nextTarget.name}
                    className="h-[34px] w-[34px] shrink-0 border border-[#E9B949]/60 bg-[#181D1F] object-cover"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-[#9BA8A8]">
                      Próxima compra
                    </p>
                    <p className="truncate text-[13px] font-semibold text-[#E9EEEC]">
                      {live.nextTarget.name}
                    </p>
                  </div>
                </div>
                <div className="shrink-0 text-right tabular-nums leading-tight">
                  <p className="text-[14px] font-bold text-[#E9B949]">
                    {live.nextTarget.payNow.toLocaleString('es-ES')}g
                  </p>
                  <p className="text-[11px] text-[#9BA8A8]">
                    Faltan {missingForTarget.toLocaleString('es-ES')}g
                  </p>
                </div>
              </div>
              <div className="h-[3px] w-full overflow-hidden bg-[#2C3437]">
                <div
                  className="h-full bg-[#E9B949] transition-all duration-150 motion-reduce:transition-none"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          ) : (
            <p className="text-[13px] text-[#9BA8A8]">Sigue farmeando para tu próximo back.</p>
          )
        ) : (
          <div className="flex h-full flex-col justify-between py-1">
            <p className="line-clamp-2 text-[13px] leading-snug text-[#E9EEEC]">
              {plan?.laneRule || 'Plan de línea en espera'}
            </p>
            <p className="truncate border-t border-[#2C3437] pt-1.5 text-[12px] text-[#9BA8A8]">
              {plan?.missionTitle || 'Sin misión activa'}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

import { Lock, Unlock } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { OverlaySnapshot } from '../../../shared/types';

export function OverlayView() {
  const isPositioning = new URLSearchParams(window.location.search).get('positioning') === '1';
  const [data, setData] = useState<OverlaySnapshot | null>(null);
  const [buildTab, setBuildTab] = useState<'default' | 'adaptive'>('adaptive');
  const [isDragging, setIsDragging] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [tabHeld, setTabHeld] = useState(false);
  const lastRenderAtRef = useRef<number>(0);
  const pendingRef = useRef<OverlaySnapshot | null>(null);
  const throttleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef<boolean>(false);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const finishDrag = useCallback(() => {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setIsDragging(false);
    void window.prioDesktop?.endOverlayDrag?.();
    setJustSaved(true);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => {
      savedTimerRef.current = null;
      setJustSaved(false);
    }, 1500);
  }, []);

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

    const unsubTab = window.prioDesktop?.onOverlayTabHeld?.((held) => {
      setTabHeld(held);
    });
    const onWindowPointerUp = () => finishDrag();
    const onWindowPointerCancel = () => finishDrag();
    const onWindowBlur = () => finishDrag();
    const onWindowPointerMove = (e: PointerEvent) => {
      if (draggingRef.current && e.buttons === 0) {
        finishDrag();
      }
    };
    window.addEventListener('pointerup', onWindowPointerUp);
    window.addEventListener('pointercancel', onWindowPointerCancel);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('pointermove', onWindowPointerMove);

    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      if (throttleTimerRef.current) clearTimeout(throttleTimerRef.current);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      window.removeEventListener('pointerup', onWindowPointerUp);
      window.removeEventListener('pointercancel', onWindowPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointermove', onWindowPointerMove);
      unsubTab?.();
      if (draggingRef.current) {
        draggingRef.current = false;
        void window.prioDesktop?.endOverlayDrag?.();
      }
      void window.prioDesktop?.setOverlayHover?.(false);
      ws?.close();
    };
  }, [finishDrag]);

  const opacity = data?.opacity ?? 0.92;
  const scale = Math.max(0.7, Math.min(1.25, data?.scale ?? 0.88));
  const scaledW = Math.round(316 * scale);
  const scaledH = Math.round(126 * scale);
  const isLocked = Boolean(data?.locked);
  const canDrag = !isPositioning && (!isLocked || tabHeld);
  const showLive = Boolean(data?.liveAllowed && data?.liveBack && data?.liveBackData);
  const plan = data?.plan;
  const live = data?.liveBackData;
  const hotkeyLabel = data?.hotkey || 'Alt+P';
  const rawActiveTrack =
    showLive && live
      ? buildTab === 'default'
        ? live.defaultTrack && live.defaultTrack.length > 0
          ? live.defaultTrack
          : live.buildTrack
        : live.adaptiveTrack && live.adaptiveTrack.length > 0
          ? live.adaptiveTrack
          : live.buildTrack
      : [];
  const activeTrack = rawActiveTrack.filter(
    (item, idx, arr) => item.itemId > 0 && arr.findIndex((x) => x.itemId === item.itemId) === idx
  ).slice(0, 5);
  const nextTrackItem = activeTrack.find((item) => item.status === 'next') ?? null;
  const activeNextTarget = live
    ? buildTab === 'default'
      ? live.defaultNextTarget ?? live.nextTarget
      : live.adaptiveNextTarget ?? live.nextTarget
    : null;

  const missingForTarget =
    live && activeNextTarget ? Math.max(0, activeNextTarget.payNow - live.currentGold) : 0;
  const progressPct =
    live && activeNextTarget && activeNextTarget.payNow > 0
      ? Math.max(0, Math.min(100, Math.round((live.currentGold / activeNextTarget.payNow) * 100)))
      : 0;

  const level1Items = [
    ...(plan?.coreItems || []),
    ...(plan?.bootsItem ? [plan.bootsItem] : []),
    ...(plan?.situationalItem ? [plan.situationalItem] : []),
  ]
    .filter((item, idx, arr) => item.itemId > 0 && arr.findIndex((x) => x.itemId === item.itemId) === idx)
    .slice(0, 5);

  return (
    <div style={{ width: scaledW, height: scaledH, overflow: 'hidden' }}>
      <div
        onPointerDown={(e) => {
          if (!canDrag || e.button !== 0) return;
          e.preventDefault();
          draggingRef.current = true;
          setIsDragging(true);
          e.currentTarget.setPointerCapture(e.pointerId);
          void window.prioDesktop?.beginOverlayDrag?.();
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
          finishDrag();
        }}
        onPointerCancel={() => finishDrag()}
        title={
          canDrag
            ? isLocked && tabHeld
              ? 'Arrastra para reubicar (Tab activo)'
              : 'Arrastra la mini-pantalla a donde quieras'
            : undefined
        }
        className={`relative h-[126px] w-[316px] select-none overflow-hidden rounded-[2px] bg-[#070C14]/[0.95] transition-opacity duration-150 motion-reduce:transition-none ${
          isPositioning
            ? 'overlay-drag cursor-move border-2 border-dashed border-[#22D3EE]'
            : isDragging
              ? 'cursor-grabbing border-2 border-[#22D3EE] shadow-[0_0_24px_rgba(34,211,238,0.45)]'
              : canDrag && isLocked && tabHeld
                ? 'cursor-grab border border-dashed border-[#22D3EE]/85 shadow-[0_8px_24px_rgba(0,0,0,0.75)]'
                : canDrag
                  ? 'cursor-grab border border-[#22D3EE]/50 shadow-[0_8px_24px_rgba(0,0,0,0.75)] active:cursor-grabbing'
                  : 'border border-[#22D3EE]/50 shadow-[0_8px_24px_rgba(0,0,0,0.75)]'
        }`}
        style={{
          opacity,
          transform: `scale(${scale})`,
          transformOrigin: 'top left',
        }}
      >
        {/* Línea energética superior cian → oro */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-[2px] bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]"
        />

        {/* Top Strip (28px) */}
        <div
          className="flex h-[28px] select-none items-center justify-between gap-1.5 border-b border-[#1B2A3E] bg-[#0B1422] px-2 pt-[2px] text-[#F0F6FC]"
        >
          {isPositioning ? (
            <>
              <span className="font-display text-[17px] font-bold leading-none text-[#22D3EE]">
                Arrastra donde quieras
              </span>
              <button
                type="button"
                onClick={() => void window.prioDesktop?.stopOverlayPositioning()}
                className="overlay-no-drag flex h-[20px] items-center rounded-[2px] bg-[#22D3EE] px-2 text-[11px] font-bold text-[#050910]"
              >
                Guardar
              </button>
            </>
          ) : (
            <>
              <div className="flex min-w-0 items-center gap-1">
                {canDrag && (
                  <span
                    aria-hidden="true"
                    className="mr-0.5 text-[11px] font-bold leading-none tracking-tighter text-[#22D3EE]/80"
                  >
                    ⋮⋮
                  </span>
                )}
                {plan?.championIconUrl && (
                  <img
                    src={plan.championIconUrl}
                    alt={plan.championName}
                    draggable={false}
                    className="h-[18px] w-[18px] shrink-0 rounded-[2px] border border-[#22D3EE]/50 object-cover"
                  />
                )}
                {showLive && live ? (
                  <span className="truncate font-display text-[18px] font-bold leading-none text-[#E9B949] tabular-nums">
                    {live.currentGold.toLocaleString('es-ES')} oro
                  </span>
                ) : (
                  <span className="truncate font-display text-[17px] font-bold leading-none text-[#F0F6FC]">
                    {plan
                      ? `${plan.championName}${plan.confirmedEnemy ? ` vs ${plan.confirmedEnemy}` : ''}`
                      : 'PRIO'}
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-1">
                {showLive && live && (
                  <div
                    className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]"
                    onPointerDown={(e) => e.stopPropagation()}
                    role="tablist"
                    aria-label="Tipo de objetos"
                  >
                    {([
                      ['default', 'Estándar', 'Objetos recomendados fijos para tu campeón y rol'],
                      ['adaptive', 'En vivo', 'Objetos adaptativos en vivo según el equipo rival'],
                    ] as const).map(([tabId, label, tip]) => (
                      <button
                        key={tabId}
                        type="button"
                        role="tab"
                        title={tip}
                        aria-selected={buildTab === tabId}
                        onClick={() => setBuildTab(tabId)}
                        className={`flex h-[16px] items-center gap-1 whitespace-nowrap px-1.5 text-[9px] font-bold uppercase leading-none ${
                          buildTab === tabId
                            ? 'bg-[#22D3EE] text-[#050910]'
                            : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {label}
                        {tabId === 'adaptive' && live.adaptiveTag && (
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              buildTab === 'adaptive' ? 'bg-[#050910]' : 'bg-[#E9B949]'
                            }`}
                          />
                        )}
                      </button>
                    ))}
                  </div>
                )}
                {showLive && live && (
                  <span
                    className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tabular-nums ${
                      live.buildComplete || live.options.length > 0
                        ? 'bg-[#34D399] text-[#050910]'
                        : 'border border-[#E9B949]/50 bg-[#06090F] text-[#E9B949]'
                    }`}
                  >
                    {live.buildComplete
                      ? '6/6'
                      : live.options.length > 0
                        ? 'Back'
                        : activeNextTarget
                          ? `-${missingForTarget}g`
                          : 'Línea'}
                  </span>
                )}
                {isDragging ? (
                  <span className="rounded-[2px] bg-[#22D3EE] px-1.5 py-0.5 text-[9.5px] font-bold uppercase leading-none text-[#050910]">
                    Moviendo...
                  </span>
                ) : justSaved ? (
                  <span className="rounded-[2px] bg-[#34D399] px-1.5 py-0.5 text-[9.5px] font-bold uppercase leading-none text-[#050910]">
                    ✓ Guardado
                  </span>
                ) : (
                  <span className="text-[10px] font-semibold leading-none text-[#8BA0B8]">
                    {hotkeyLabel}
                  </span>
                )}
                {!isLocked ? (
                  <button
                    type="button"
                    title="Bloquear posición"
                    aria-label="Bloquear posición"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => void window.prioDesktop?.setOverlayLocked?.(true)}
                    className="flex h-[16px] w-[16px] items-center justify-center rounded-[2px] text-[#8BA0B8] hover:bg-[#22D3EE]/20 hover:text-[#22D3EE]"
                  >
                    <Lock className="h-2.5 w-2.5" />
                  </button>
                ) : tabHeld ? (
                  <button
                    type="button"
                    title="Desbloquear posición"
                    aria-label="Desbloquear posición"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => void window.prioDesktop?.setOverlayLocked?.(false)}
                    className="flex h-[16px] w-[16px] items-center justify-center rounded-[2px] text-[#22D3EE] hover:bg-[#22D3EE]/20"
                  >
                    <Unlock className="h-2.5 w-2.5" />
                  </button>
                ) : null}
              </div>
            </>
          )}
        </div>

        {/* Build Path Strip (40px): arrastrable cuando está desbloqueado */}
        <div className="flex h-[40px] items-center justify-between gap-2 overflow-hidden border-b border-[#1B2A3E] bg-[#070C14]/[0.95] px-2.5 text-[#F0F6FC]">
          <div className="flex shrink-0 items-center gap-0.5 overflow-hidden">
            {showLive && live && activeTrack.length > 0
              ? activeTrack.slice(0, 5).map((item, idx) => (
                  <div key={`${buildTab}-${idx}-${item.itemId}`} className="flex items-center gap-0.5">
                    {idx > 0 && <span className="text-[10px] font-bold text-[#22D3EE]/60">›</span>}
                    <div
                      title={item.name}
                      className={`relative h-[28px] w-[28px] shrink-0 overflow-hidden rounded-[2px] bg-[#0B111B] ${
                        item.status === 'next'
                          ? 'ring-2 ring-[#E9B949]'
                          : 'pivoted' in item && item.pivoted
                            ? 'ring-1 ring-[#FB7185]'
                            : 'border border-[#1B2A3E]'
                      }`}
                    >
                      <img
                        src={item.iconUrl}
                        alt={item.name}
                        draggable={false}
                        className={`h-full w-full object-cover ${
                          item.status === 'owned' ? 'opacity-40' : ''
                        }`}
                      />
                      {item.status === 'owned' && (
                        <span className="absolute bottom-0 right-0 flex h-[12px] w-[12px] items-center justify-center bg-[#06090F] text-[9px] font-bold leading-none text-[#34D399]">
                          ✓
                        </span>
                      )}
                      {item.status !== 'owned' && Boolean('pivoted' in item && item.pivoted) && (
                        <span
                          aria-hidden="true"
                          className="absolute right-0.5 top-0.5 h-1.5 w-1.5 rounded-full bg-[#E9B949]"
                        />
                      )}
                    </div>
                  </div>
                ))
              : level1Items.map((it, idx) => (
                  <div key={it.itemId} className="flex items-center gap-0.5">
                    {idx > 0 && <span className="text-[10px] font-bold text-[#22D3EE]/60">›</span>}
                    <img
                      src={it.iconUrl}
                      alt={it.name}
                      title={it.name}
                      draggable={false}
                      className="h-[28px] w-[28px] rounded-[2px] border border-[#1B2A3E] bg-[#0B111B] object-cover"
                    />
                  </div>
                ))}
          </div>

          <span className="min-w-0 truncate text-right text-[11px] font-bold text-[#22D3EE]">
            {showLive && live
              ? live.buildComplete
                ? 'Completa'
                : nextTrackItem
                  ? nextTrackItem.name
                  : 'Build'
              : 'Build'}
          </span>
        </div>

        {/* Buy / Progress Strip (58px): arrastrable cuando está desbloqueado */}
        <div className="flex h-[58px] flex-col justify-center bg-[#070C14]/[0.94] px-2.5 py-1.5 text-[#F0F6FC]">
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
                              className="h-[20px] w-[20px] rounded-[2px] border border-[#1B2A3E] bg-[#0B111B] object-cover"
                            />
                          ))}
                        </div>
                        <span className="truncate text-[12px] font-semibold leading-none text-[#F0F6FC]">
                          {opt.buys.map((b) => b.name).join(' + ')}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-1 tabular-nums leading-none">
                        {totalDiscount > 0 && (
                          <span className="text-[10px] font-bold text-[#34D399]">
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
              <p className="text-center text-[12px] font-bold text-[#34D399]">
                Build completa (6/6)
              </p>
            ) : activeNextTarget ? (
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={activeNextTarget.iconUrl}
                      alt={activeNextTarget.name}
                      draggable={false}
                      className="h-[24px] w-[24px] shrink-0 rounded-[2px] border border-[#E9B949]/65 bg-[#0B111B] object-cover"
                    />
                    <span className="truncate text-[12px] font-semibold leading-tight text-[#F0F6FC]">
                      {activeNextTarget.name}
                    </span>
                  </div>
                  <div className="shrink-0 text-right tabular-nums leading-tight">
                    <p className="text-[12px] font-bold text-[#E9B949]">
                      {activeNextTarget.payNow.toLocaleString('es-ES')}g
                    </p>
                    <p className="text-[10px] text-[#94ADC7]">
                      faltan {missingForTarget.toLocaleString('es-ES')}g
                    </p>
                  </div>
                </div>
                <div className="mt-1.5 h-[3px] w-full overflow-hidden rounded-[1px] bg-[#1B2A3E]">
                  <div
                    className="h-full bg-gradient-to-r from-[#22D3EE] to-[#E9B949] transition-all duration-150 motion-reduce:transition-none"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            ) : (
              <p className="truncate text-[12px] text-[#94ADC7]">Sigue farmeando.</p>
            )
          ) : (
            <div className="flex flex-col justify-center gap-1">
              <p className="truncate text-[12px] font-semibold text-[#F0F6FC]">
                {plan?.laneRule || 'Plan de línea en espera'}
              </p>
              <p className="truncate text-[11px] text-[#94ADC7]">
                {plan?.missionTitle || 'Sin misión activa'}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

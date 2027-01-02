import { useCallback, useEffect, useRef, useState } from 'react';
import type { TabHudSnapshot } from '../../../shared/types';

type TabPanelId = 'macro' | 'team' | 'enemies';
type TabPanelPos = { x: number; y: number };
type TabHudLayout = Partial<Record<TabPanelId, TabPanelPos>>;
type TabHudProfileId = 'ranked' | 'stream' | 'secondary';
type TabHudProfiles = Partial<Record<TabHudProfileId, TabHudLayout>>;

const TAB_LAYOUT_STORAGE_KEY = 'prio_tab_hud_layout_v1';
const TAB_PROFILES_STORAGE_KEY = 'prio_tab_hud_profiles_v1';
const TAB_ACTIVE_PROFILE_KEY = 'prio_tab_hud_active_profile_v1';

const TAB_PROFILE_META: { id: TabHudProfileId; label: string; pro: boolean }[] = [
  { id: 'ranked', label: 'Ranked', pro: false },
  { id: 'stream', label: 'Stream / OBS', pro: true },
  { id: 'secondary', label: 'Monitor 2', pro: true },
];

function sanitizeLayoutObject(rawObj: unknown): TabHudLayout {
  const out: TabHudLayout = {};
  if (!rawObj || typeof rawObj !== 'object') return out;
  const parsed = rawObj as Record<string, unknown>;
  for (const id of ['macro', 'team', 'enemies'] as TabPanelId[]) {
    const entry = parsed[id];
    if (entry && typeof entry === 'object') {
      const rec = entry as { x?: unknown; y?: unknown };
      if (
        typeof rec.x === 'number' &&
        Number.isFinite(rec.x) &&
        typeof rec.y === 'number' &&
        Number.isFinite(rec.y)
      ) {
        out[id] = { x: Math.round(rec.x), y: Math.round(rec.y) };
      }
    }
  }
  return out;
}

function loadActiveProfileId(): TabHudProfileId {
  try {
    const raw = localStorage.getItem(TAB_ACTIVE_PROFILE_KEY);
    if (raw === 'ranked' || raw === 'stream' || raw === 'secondary') return raw;
  } catch {
    // Ignorar
  }
  return 'ranked';
}

function loadAllTabProfiles(): TabHudProfiles {
  const out: TabHudProfiles = {};
  try {
    const raw = localStorage.getItem(TAB_PROFILES_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const id of ['ranked', 'stream', 'secondary'] as TabHudProfileId[]) {
        if (parsed[id]) out[id] = sanitizeLayoutObject(parsed[id]);
      }
    }
    // Compatibilidad hacia atrás con prio_tab_hud_layout_v1
    if (!out.ranked) {
      const legacy = localStorage.getItem(TAB_LAYOUT_STORAGE_KEY);
      if (legacy) out.ranked = sanitizeLayoutObject(JSON.parse(legacy));
    }
  } catch {
    // Ignorar
  }
  return out;
}

function saveTabLayoutForProfile(profileId: TabHudProfileId, layout: TabHudLayout): void {
  try {
    const all = loadAllTabProfiles();
    if (Object.keys(layout).length === 0) {
      delete all[profileId];
    } else {
      all[profileId] = layout;
    }
    localStorage.setItem(TAB_PROFILES_STORAGE_KEY, JSON.stringify(all));
    localStorage.setItem(TAB_ACTIVE_PROFILE_KEY, profileId);
    if (profileId === 'ranked') {
      if (Object.keys(layout).length === 0) {
        localStorage.removeItem(TAB_LAYOUT_STORAGE_KEY);
      } else {
        localStorage.setItem(TAB_LAYOUT_STORAGE_KEY, JSON.stringify(layout));
      }
    }
  } catch {
    // Ignorar errores de almacenamiento
  }
}

function loadTabLayout(profileId: TabHudProfileId): TabHudLayout {
  const all = loadAllTabProfiles();
  return all[profileId] ? { ...all[profileId] } : {};
}

function stateAccent(gameState: TabHudSnapshot['gameState']): {
  bg: string;
  text: string;
  border: string;
} {
  if (gameState === 'ahead') {
    return { bg: 'bg-[#34D399]', text: 'text-[#050910]', border: 'border-[#34D399]/70' };
  }
  if (gameState === 'behind') {
    return { bg: 'bg-[#FB7185]', text: 'text-[#050910]', border: 'border-[#FB7185]/70' };
  }
  return { bg: 'bg-[#E9B949]', text: 'text-[#050910]', border: 'border-[#E9B949]/70' };
}

function threatPill(level: 'EXTREMA' | 'ALTA' | 'MEDIA' | 'BAJA'): string {
  if (level === 'EXTREMA') return 'bg-[#FB7185] text-[#050910]';
  if (level === 'ALTA') return 'bg-[#F97316] text-[#050910]';
  if (level === 'MEDIA') return 'bg-[#E9B949] text-[#050910]';
  return 'bg-[#1E3048] text-[#F0F6FC]';
}

export function TabHudView() {
  const initialCustomize = new URLSearchParams(window.location.search).get('customize') === '1';
  const [data, setData] = useState<TabHudSnapshot | null>(null);
  const [isCustomizing, setIsCustomizing] = useState<boolean>(initialCustomize);
  const [activeProfile, setActiveProfile] = useState<TabHudProfileId>(() => loadActiveProfileId());
  const [isProActive, setIsProActive] = useState<boolean>(false);
  const [profileNotice, setProfileNotice] = useState<string | null>(null);
  const [layout, setLayout] = useState<TabHudLayout>(() => loadTabLayout(loadActiveProfileId()));
  const [draggingId, setDraggingId] = useState<TabPanelId | null>(null);
  const [savedId, setSavedId] = useState<TabPanelId | null>(null);

  const layoutRef = useRef<TabHudLayout>(layout);
  const activeProfileRef = useRef<TabHudProfileId>(activeProfile);
  const isCustomizingRef = useRef<boolean>(isCustomizing);
  const hoveredCountRef = useRef<number>(0);
  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const noticeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDragRef = useRef<{
    id: TabPanelId;
    startMouseX: number;
    startMouseY: number;
    startX: number;
    startY: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    layoutRef.current = layout;
  }, [layout]);

  useEffect(() => {
    activeProfileRef.current = activeProfile;
  }, [activeProfile]);

  useEffect(() => {
    isCustomizingRef.current = isCustomizing;
  }, [isCustomizing]);

  useEffect(() => {
    void fetch('/api/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((st: { license?: { active?: boolean } } | null) => {
        if (st?.license?.active) {
          setIsProActive(true);
        } else {
          setIsProActive(false);
          if (activeProfileRef.current !== 'ranked') {
            activeProfileRef.current = 'ranked';
            setActiveProfile('ranked');
            const rankedLayout = loadTabLayout('ranked');
            layoutRef.current = rankedLayout;
            setLayout(rankedLayout);
          }
        }
      })
      .catch(() => {});
  }, []);

  const switchProfile = useCallback(
    (nextId: TabHudProfileId, isPro: boolean) => {
      if (isPro && !isProActive) {
        setProfileNotice('Exclusivo Prio+ · Activa tu clave en la pestaña Prio+');
        if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
        noticeTimerRef.current = setTimeout(() => {
          noticeTimerRef.current = null;
          setProfileNotice(null);
        }, 2500);
        return;
      }
      setProfileNotice(null);
      saveTabLayoutForProfile(activeProfileRef.current, layoutRef.current);
      activeProfileRef.current = nextId;
      setActiveProfile(nextId);
      const nextLayout = loadTabLayout(nextId);
      layoutRef.current = nextLayout;
      setLayout(nextLayout);
      try {
        localStorage.setItem(TAB_ACTIVE_PROFILE_KEY, nextId);
      } catch {
        // Ignorar
      }
    },
    [isProActive]
  );

  const finishPanelDrag = useCallback(() => {
    const drag = activeDragRef.current;
    if (!drag) return;
    activeDragRef.current = null;
    setDraggingId(null);
    saveTabLayoutForProfile(activeProfileRef.current, layoutRef.current);
    setSavedId(drag.id);
    if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => {
      savedTimerRef.current = null;
      setSavedId(null);
    }, 1500);
    if (!isCustomizingRef.current && hoveredCountRef.current <= 0) {
      void window.prioDesktop?.setTabHudInteractive?.(false);
    }
  }, []);

  const resetAllPanels = useCallback(() => {
    saveTabLayoutForProfile(activeProfileRef.current, {});
    layoutRef.current = {};
    setLayout({});
    setSavedId(null);
  }, []);

  const handleCardPointerEnter = useCallback(() => {
    hoveredCountRef.current += 1;
    void window.prioDesktop?.setTabHudInteractive?.(true);
  }, []);

  const handleCardPointerLeave = useCallback(() => {
    hoveredCountRef.current = Math.max(0, hoveredCountRef.current - 1);
    if (!activeDragRef.current && !isCustomizingRef.current && hoveredCountRef.current === 0) {
      void window.prioDesktop?.setTabHudInteractive?.(false);
    }
  }, []);

  const handleCardPointerDown = useCallback(
    (id: TabPanelId, e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0) return;
      const target = e.target as HTMLElement | null;
      if (target?.closest('button, a, input')) return;
      e.preventDefault();
      const rect = e.currentTarget.getBoundingClientRect();
      void window.prioDesktop?.setTabHudInteractive?.(true);
      const startX = Math.round(rect.left);
      const startY = Math.round(rect.top);
      activeDragRef.current = {
        id,
        startMouseX: e.clientX,
        startMouseY: e.clientY,
        startX,
        startY,
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      };
      const next = { ...layoutRef.current, [id]: { x: startX, y: startY } };
      layoutRef.current = next;
      setLayout(next);
      setDraggingId(id);
    },
    []
  );

  useEffect(() => {
    void fetch('/api/tab-hud/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: TabHudSnapshot | null) => {
        if (json) setData(json);
      })
      .catch(() => {});

    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws?view=tab-hud`);
      ws.onmessage = (ev) => {
        try {
          const next = JSON.parse(ev.data) as TabHudSnapshot;
          if (!cancelled) setData(next);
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
      ws?.close();
    };
  }, []);

  useEffect(() => {
    const onPointerMove = (e: PointerEvent) => {
      const drag = activeDragRef.current;
      if (!drag) return;
      if (e.buttons === 0) {
        finishPanelDrag();
        return;
      }
      const rawX = Math.round(drag.startX + (e.clientX - drag.startMouseX));
      const rawY = Math.round(drag.startY + (e.clientY - drag.startMouseY));
      const maxX = Math.max(8, window.innerWidth - Math.min(drag.width, 160) - 8);
      const maxY = Math.max(8, window.innerHeight - 64);
      const clampedX = Math.max(8, Math.min(rawX, maxX));
      const clampedY = Math.max(8, Math.min(rawY, maxY));
      const next = { ...layoutRef.current, [drag.id]: { x: clampedX, y: clampedY } };
      layoutRef.current = next;
      setLayout(next);
    };

    const onPointerUp = () => finishPanelDrag();
    const onPointerCancel = () => finishPanelDrag();
    const onWindowBlur = () => finishPanelDrag();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isCustomizingRef.current) {
        void window.prioDesktop?.stopTabHudCustomize?.();
      }
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('blur', onWindowBlur);
    window.addEventListener('keydown', onKeyDown);

    const unsubCustomize = window.prioDesktop?.onTabHudCustomize?.((customizing) => {
      isCustomizingRef.current = customizing;
      setIsCustomizing(customizing);
      if (!customizing) {
        finishPanelDrag();
      }
    });
    const unsubHidden = window.prioDesktop?.onTabHudHidden?.(() => {
      finishPanelDrag();
      hoveredCountRef.current = 0;
    });
    const unsubReset = window.prioDesktop?.onTabHudResetLayout?.(() => {
      resetAllPanels();
    });

    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerCancel);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('keydown', onKeyDown);
      if (savedTimerRef.current) clearTimeout(savedTimerRef.current);
      if (noticeTimerRef.current) clearTimeout(noticeTimerRef.current);
      unsubCustomize?.();
      unsubHidden?.();
      unsubReset?.();
    };
  }, [finishPanelDrag, resetAllPanels]);

  if (!data || !data.liveAllowed) {
    return null;
  }

  const accent = stateAccent(data.gameState);
  const { scoreSummary, macroPlan, allySynergy, enemyCounters, personalBack } = data;
  const split = macroPlan.enemyDamageSplit;
  const tabScale = Math.max(0.8, Math.min(1.3, data.tabHudScale ?? 1.05));
  const isWaiting = !personalBack && enemyCounters.threats.length === 0 && !data.practiceCoach;
  const urgentAlert = (data.liveAlerts || []).find((a) => a.severity === 'urgent') || null;
  const activeComboLine = data.comboGuide
    ? data.gameTimeSec < 360
      ? data.comboGuide.comboLv3
      : data.gameTimeSec < 960
        ? data.comboGuide.comboLv6
        : data.comboGuide.comboTeamfight
    : null;

  const renderDragBadge = (id: TabPanelId) => {
    if (draggingId === id) {
      return (
        <span className="shrink-0 rounded-[2px] bg-[#22D3EE] px-1.5 py-0.5 text-[9.5px] font-bold uppercase leading-none text-[#050910]">
          Moviendo...
        </span>
      );
    }
    if (savedId === id) {
      return (
        <span className="shrink-0 rounded-[2px] bg-[#34D399] px-1.5 py-0.5 text-[9.5px] font-bold uppercase leading-none text-[#050910]">
          ✓ Guardado
        </span>
      );
    }
    return null;
  };

  const panelFrameClass = (id: TabPanelId) =>
    `pointer-events-auto cursor-grab active:cursor-grabbing ${
      draggingId === id
        ? 'z-40 ring-2 ring-[#22D3EE] shadow-[0_0_26px_rgba(34,211,238,0.45)]'
        : isCustomizing
          ? 'ring-1 ring-dashed ring-[#22D3EE]/70'
          : ''
    }`;

  const macroCard = (
    <div
      onPointerEnter={handleCardPointerEnter}
      onPointerLeave={handleCardPointerLeave}
      onPointerDown={(e) => handleCardPointerDown('macro', e)}
      title="Arrastra para mover este panel donde quieras"
      className={`space-y-2.5 ${panelFrameClass('macro')}`}
    >
      {/* Tarjeta 1: Plan Macro */}
      <div className={`overflow-hidden rounded-[2px] border ${accent.border} bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)]`}>
        <div className="h-[2px] w-full bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]" />
        <div className="flex items-center justify-between gap-2 border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              aria-hidden="true"
              className="text-[11px] font-bold leading-none tracking-tighter text-[#22D3EE]/80"
            >
              ⋮⋮
            </span>
            <span
              className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                data.mode === 'soloq'
                  ? 'bg-[#E9B949] text-[#050910]'
                  : 'bg-[#22D3EE] text-[#050910]'
              }`}
            >
              {data.mode === 'soloq' ? 'SOLO Q' : 'EQUIPO'}
            </span>
            <span className={`${accent.bg} ${accent.text} truncate rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide`}>
              {macroPlan.badge}
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            {renderDragBadge('macro')}
            <span className="font-display text-[17px] font-bold leading-none text-[#22D3EE]">
              {macroPlan.phaseLabel}
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between border-b border-[#1B2A3E] bg-[#09111D] px-3 py-1 text-[11px] font-bold tabular-nums text-[#C9D7E8]">
          <span>
            Kills <span className="text-[#34D399]">{scoreSummary.allyKills}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyKills}</span>
          </span>
          <span>
            {scoreSummary.epicKnown === false ? (
              <>Drag <span className="text-[#8BA0B8]">–</span></>
            ) : (
              <>Drag <span className="text-[#34D399]">{scoreSummary.allyDragons}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyDragons}</span></>
            )}
          </span>
          <span>
            Torres <span className="text-[#34D399]">{scoreSummary.allyTowers}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyTowers}</span>
          </span>
          {(scoreSummary.allyBarons > 0 || scoreSummary.enemyBarons > 0) && (
            <span>
              Barón <span className="text-[#34D399]">{scoreSummary.allyBarons}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyBarons}</span>
            </span>
          )}
        </div>

        {/* Tira compacta de Objetivos Épicos + Hechizos en recarga */}
        {((data.epicTimers && data.epicTimers.length > 0) ||
          (data.enemySpellTimers && data.enemySpellTimers.length > 0)) && (
          <div className="space-y-1 border-b border-[#1B2A3E] bg-[#070E1A] px-2.5 py-1.5 text-[10px] tabular-nums">
            {data.epicTimers && data.epicTimers.length > 0 && (
              <div className="flex items-center justify-between gap-1">
                {data.epicTimers.map((obj) => (
                  <span key={obj.id} className="truncate">
                    <span className="text-[#8BA0B8]">{obj.label.slice(0, 4)}:</span>{' '}
                    <strong
                      className={
                        obj.status === 'alive'
                          ? 'text-[#34D399]'
                          : obj.status === 'gone'
                            ? 'text-[#64748B]'
                            : 'text-[#E9B949]'
                      }
                    >
                      {obj.status === 'alive'
                        ? 'VIVO'
                        : obj.status === 'gone'
                          ? 'FIN'
                          : `${Math.floor(obj.remainingSec / 60)}:${String(obj.remainingSec % 60).padStart(2, '0')}`}
                    </strong>
                  </span>
                ))}
              </div>
            )}
            {data.enemySpellTimers && data.enemySpellTimers.length > 0 && (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {data.enemySpellTimers.slice(0, 4).map((st) => (
                  <span
                    key={`${st.championName}-${st.spell}`}
                    className="rounded-[2px] border border-[#FB7185]/50 bg-[#FB7185]/15 px-1 py-0 text-[9.5px] font-bold text-[#FB7185]"
                  >
                    {st.championName} {st.label} {st.readyClock}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="space-y-1.5 p-3">
          {data.brain ? (
            <>
              <div className="flex items-center justify-between gap-2 text-[12px] font-bold tabular-nums">
                <div className="min-w-0 truncate text-[#22D3EE]">
                  {data.brain.numbers &&
                  data.brain.numbers.allyAlive !== data.brain.numbers.enemyAlive ? (
                    <>
                      <span className="text-[#F0F6FC]">{data.brain.numbers.label}</span>
                      {data.brain.numbers.windowBucketSec !== null && (
                        <span className="ml-1 text-[#94ADC7]">
                          · ~{data.brain.numbers.windowBucketSec} s
                        </span>
                      )}
                    </>
                  ) : null}
                </div>
                {data.brain.alert ? (
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold ${
                      data.brain.alert.tone === 'good'
                        ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/50'
                        : 'bg-[#FB7185]/20 text-[#FB7185] border border-[#FB7185]/50'
                    }`}
                  >
                    <span aria-hidden="true">{data.brain.alert.tone === 'good' ? '★' : '▲'}</span>
                    {data.brain.alert.text}
                  </span>
                ) : (
                  <span
                    className={`shrink-0 text-[12px] font-bold ${
                      data.brain.momentumScore >= 20
                        ? 'text-[#34D399]'
                        : data.brain.momentumScore <= -20
                          ? 'text-[#FB7185]'
                          : 'text-[#E9B949]'
                    }`}
                  >
                    {data.brain.momentumScore >= 20
                      ? '▲ Ventaja'
                      : data.brain.momentumScore <= -20
                        ? '▼ Desventaja'
                        : '◆ Parejo'}
                  </span>
                )}
              </div>

              {data.brain.level === 'options' && data.brain.primaryPlay && (
                <>
                  <p className="text-[17px] font-bold leading-tight text-[#F0F6FC]">
                    {data.brain.primaryPlay.title}
                  </p>
                  <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
                    {data.brain.playerDead ? 'Al reaparecer · ' : ''}
                    {data.brain.primaryPlay.reason}
                  </p>
                  {data.brain.alternatives.length > 0 && (
                    <p className="text-[12px] leading-snug text-[#8BA0B8]">
                      También: {data.brain.alternatives.map((a) => a.title).join(' · ')}
                    </p>
                  )}
                  {data.formation && (
                    <p className="truncate border-t border-[#1B2A3E] pt-1 text-[11px] leading-tight text-[#D6E2F0]">
                      <span className="mr-1.5 rounded-[2px] bg-[#22D3EE]/20 px-1 py-0.5 text-[10px] font-bold text-[#22D3EE]">
                        {data.formation.code}
                      </span>
                      {data.formation.roleDuty}
                    </p>
                  )}
                </>
              )}
            </>
          ) : data.practiceCoach ? (
            <div className="space-y-1">
              <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                Modo Práctica · {data.practiceCoach.championName} Nv {data.practiceCoach.level}
              </p>
              <p className="text-[14.5px] font-bold leading-snug text-[#F0F6FC]">
                {data.practiceCoach.stageLabel}: {data.practiceCoach.activeCombo}
              </p>
              <p className="text-[12px] leading-snug text-[#94ADC7]">
                {data.practiceCoach.bronzeToPlatTip}
              </p>
            </div>
          ) : (
            <>
              <p className="text-[14px] font-bold leading-snug text-[#F0F6FC]">
                {isWaiting
                  ? 'Vista previa — en partida verás aquí tu plan macro para cerrar o remontar.'
                  : macroPlan.headline}
              </p>
              {macroPlan.directives.length > 0 && (
                <div className="space-y-1.5">
                  {macroPlan.directives.map((d, i) => (
                    <p
                      key={i}
                      className="border-l-2 border-[#E9B949] pl-2.5 text-[12.5px] leading-snug text-[#D6E2F0]"
                    >
                      {d}
                    </p>
                  ))}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Alerta reactiva urgente */}
      {urgentAlert && (
        <div className="overflow-hidden rounded-[2px] border border-[#FB7185] bg-[#1A0C14]/[0.96] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
          <div className="flex items-center gap-2">
            {urgentAlert.iconUrl && (
              <img
                src={urgentAlert.iconUrl}
                alt={urgentAlert.championName || ''}
                draggable={false}
                className="h-7 w-7 shrink-0 rounded-[2px] border border-[#FB7185]/80 object-cover"
              />
            )}
            <p className="text-[12.5px] font-bold leading-tight text-[#FB7185]">
              ▲ {urgentAlert.title}
            </p>
          </div>
          <p className="mt-1 text-[11.5px] leading-snug text-[#F0F6FC]">
            {urgentAlert.detail}
          </p>
        </div>
      )}
    </div>
  );

  const teamCard = (
    <div
      onPointerEnter={handleCardPointerEnter}
      onPointerLeave={handleCardPointerLeave}
      onPointerDown={(e) => handleCardPointerDown('team', e)}
      title="Arrastra para mover este panel donde quieras"
      className={`overflow-hidden rounded-[2px] border border-[#22D3EE]/35 bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)] ${panelFrameClass('team')}`}
    >
      <div className="border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
        <div className="flex items-center justify-between gap-2">
          <p
            className={`flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] ${
              allySynergy.pure1v9 ? 'text-[#E9B949]' : 'text-[#34D399]'
            }`}
          >
            <span aria-hidden="true" className="text-[11px] tracking-tighter text-[#22D3EE]/80">
              ⋮⋮
            </span>
            {data.mode === 'soloq'
              ? allySynergy.pure1v9
                ? 'Modo 1v9 · Carry individual'
                : 'Solo Q · Con quién jugar'
              : 'Tu equipo · Sinergias'}
          </p>
          {renderDragBadge('team')}
        </div>
        <p className="font-display text-[20px] font-bold leading-tight text-[#F0F6FC]">
          {allySynergy.winConditionTitle}
        </p>
      </div>

      <div className="space-y-2 p-3">
        {allySynergy.carryHighlight ? (
          <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0D1624]/90 p-2">
            <div className="flex items-center gap-2.5">
              <img
                src={allySynergy.carryHighlight.iconUrl}
                alt={allySynergy.carryHighlight.championName}
                draggable={false}
                className="h-8 w-8 shrink-0 rounded-[2px] border border-[#34D399]/70 object-cover"
              />
              <div className="min-w-0 leading-tight">
                <div className="flex items-center gap-1.5">
                  <span className="truncate text-[13px] font-bold text-[#F0F6FC]">
                    {allySynergy.carryHighlight.championName}
                  </span>
                  <span className="text-[11px] font-bold text-[#34D399] tabular-nums">
                    {allySynergy.carryHighlight.kda}
                  </span>
                </div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-[#94ADC7]">
                  {allySynergy.carryHighlight.isPlayer ? 'Tu momento clave' : 'Aliado más fuerte'}
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-[#D6E2F0]">
              {allySynergy.carryHighlight.note}
            </p>
          </div>
        ) : isWaiting ? (
          <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
            Aquí verás a tu aliado más fiable (o aviso de Modo 1v9) y cómo jugar con tu rol.
          </p>
        ) : null}

        {allySynergy.tips.length > 0 && (
          <ul className="space-y-1.5">
            {allySynergy.tips.slice(0, 2).map((tip, i) => (
              <li
                key={i}
                className="border-l-2 border-[#22D3EE]/85 pl-2.5 text-[12.5px] leading-snug text-[#F0F6FC]"
              >
                {tip}
              </li>
            ))}
          </ul>
        )}
        {activeComboLine && data.comboGuide && (
          <div className="rounded-[2px] border-t border-[#1B2A3E] pt-1.5 text-[11.5px] leading-snug">
            <span className="font-bold uppercase tracking-[0.06em] text-[#E9B949]">
              Combo {data.comboGuide.championName}:{' '}
            </span>
            <span className="text-[#D6E2F0]">{activeComboLine}</span>
          </div>
        )}
      </div>

      {personalBack && (
        <div className="flex items-center justify-between gap-2 border-t border-[#1B2A3E] bg-[#0B1422] px-3 py-2">
          <div className="flex min-w-0 items-center gap-2">
            <img
              src={personalBack.championIconUrl}
              alt={personalBack.championName}
              draggable={false}
              className="h-6 w-6 shrink-0 rounded-[2px] border border-[#22D3EE]/45 object-cover"
            />
            <span className="shrink-0 font-display text-[19px] font-bold leading-none text-[#E9B949] tabular-nums">
              {personalBack.currentGold.toLocaleString('es-ES')}g
            </span>
            {personalBack.topOption ? (
              <div className="flex min-w-0 items-center gap-1.5 border-l border-[#1B2A3E] pl-2">
                <img
                  src={personalBack.topOption.buys[0]?.iconUrl}
                  alt={personalBack.topOption.buys[0]?.name}
                  draggable={false}
                  className="h-5 w-5 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                />
                <span className="truncate text-[12px] font-semibold text-[#F0F6FC]">
                  {personalBack.topOption.buys.map((b) => b.name).join(' + ')}
                </span>
              </div>
            ) : personalBack.nextTarget ? (
              <div className="flex min-w-0 items-center gap-1.5 border-l border-[#1B2A3E] pl-2">
                <img
                  src={personalBack.nextTarget.iconUrl}
                  alt={personalBack.nextTarget.name}
                  draggable={false}
                  className="h-5 w-5 shrink-0 rounded-[2px] border border-[#E9B949]/60 object-cover"
                />
                <span className="truncate text-[12px] text-[#D6E2F0]">
                  -{Math.max(0, personalBack.nextTarget.payNow - personalBack.currentGold)}g
                </span>
              </div>
            ) : null}
          </div>
          <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#8BA0B8]">
            Suelta Tab
          </span>
        </div>
      )}
    </div>
  );

  const enemiesCard = (
    <div
      onPointerEnter={handleCardPointerEnter}
      onPointerLeave={handleCardPointerLeave}
      onPointerDown={(e) => handleCardPointerDown('enemies', e)}
      title="Arrastra para mover este panel donde quieras"
      className={`overflow-hidden rounded-[2px] border border-[#FB7185]/40 bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)] ${panelFrameClass('enemies')}`}
    >
      <div className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#F97316] to-[#E9B949]" />
      <div className="flex items-center justify-between gap-2 border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.1em] text-[#FB7185]">
            <span aria-hidden="true" className="text-[11px] tracking-tighter text-[#22D3EE]/80">
              ⋮⋮
            </span>
            Rivales · Contramedidas ({enemyCounters.threats.length}/5)
          </p>
          <p className="font-display text-[19px] font-bold leading-tight text-[#F0F6FC]">
            Los 5 enemigos en vivo
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {renderDragBadge('enemies')}
          <div className="text-right text-[11px] font-bold tabular-nums leading-tight">
            <p className="text-[#F97316]">{split.ad}% AD</p>
            <p className="text-[#38BDF8]">{split.ap}% AP</p>
          </div>
        </div>
      </div>

      <div className="space-y-1.5 p-2.5">
        {enemyCounters.threats.length > 0 ? (
          enemyCounters.threats.slice(0, 5).map((t, idx) => {
            const isTop = idx < 2;
            const repeated = (t.killedPlayerCount ?? 0) >= 2;
            return (
              <div
                key={t.championName}
                className={`rounded-[2px] border bg-[#0D1624]/92 ${
                  repeated
                    ? 'border-[#FB7185] bg-[#1A0D16]/95'
                    : 'border-[#1B2A3E]'
                } ${isTop ? 'p-2' : 'px-2 py-1.5'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2">
                    <img
                      src={t.iconUrl}
                      alt={t.championName}
                      draggable={false}
                      className={`${
                        isTop ? 'h-7 w-7' : 'h-6 w-6'
                      } shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover`}
                    />
                    <div className="min-w-0 leading-tight">
                      <p className={`truncate ${isTop ? 'text-[13px]' : 'text-[12px]'} font-bold text-[#F0F6FC]`}>
                        {t.championName}{' '}
                        <span className="font-normal text-[#94ADC7] tabular-nums">{t.kda}</span>
                        <span
                          className={`ml-1.5 text-[10px] font-bold ${
                            t.damageType === 'AP'
                              ? 'text-[#38BDF8]'
                              : t.damageType === 'AD'
                                ? 'text-[#F97316]'
                                : 'text-[#8BA0B8]'
                          }`}
                        >
                          {t.damageType}
                        </span>
                      </p>
                      {t.signatureSpell && (
                        <p className="truncate text-[10.5px] font-semibold text-[#22D3EE]">
                          {t.signatureSpell}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {repeated && (
                      <span className="rounded-[2px] bg-[#FB7185] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#050910]">
                        Te mató {t.killedPlayerCount}x
                      </span>
                    )}
                    <span className={`rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${threatPill(t.threatLevel)}`}>
                      {t.threatLevel}
                    </span>
                  </div>
                </div>

                <p className={`mt-1 ${isTop ? 'text-[11.5px]' : 'text-[11px]'} leading-snug text-[#D6E2F0]`}>
                  {t.counterTip}
                </p>
                {isTop && t.recommendedItem && (
                  <p className="mt-0.5 text-[10.5px] font-bold text-[#E9B949]">
                    Opción: {t.recommendedItem}
                  </p>
                )}
              </div>
            );
          })
        ) : (
          <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
            {isWaiting
              ? 'Aquí verás cómo jugar contra los 5 rivales con su habilidad clave y contrajugada en tiempo real.'
              : 'Sin amenazas registradas aún.'}
          </p>
        )}

        {data.mode === 'soloq' && enemyCounters.exploitableEnemy && (
          <div className="rounded-[2px] border border-[#34D399]/65 bg-[#0D1A1D]/90 p-2.5">
            <div className="flex items-center gap-2">
              <img
                src={enemyCounters.exploitableEnemy.iconUrl}
                alt={enemyCounters.exploitableEnemy.championName}
                draggable={false}
                className="h-7 w-7 shrink-0 rounded-[2px] border border-[#34D399]/70 object-cover"
              />
              <div className="min-w-0 leading-tight">
                <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#34D399]">
                  Rival explotable
                </p>
                <p className="truncate text-[13px] font-bold text-[#F0F6FC]">
                  {enemyCounters.exploitableEnemy.championName}{' '}
                  <span className="font-normal text-[#94ADC7] tabular-nums">
                    {enemyCounters.exploitableEnemy.kda} · Nv {enemyCounters.exploitableEnemy.level}
                  </span>
                </p>
              </div>
            </div>
            <p className="mt-1.5 text-[12px] leading-snug text-[#D6E2F0]">
              {enemyCounters.exploitableEnemy.note}
            </p>
          </div>
        )}

        {enemyCounters.compAlerts.length > 0 && (
          <div className="border-t border-[#1B2A3E] pt-2">
            <p className="border-l-2 border-[#E9B949] pl-2.5 text-[12px] leading-snug text-[#F0F6FC]">
              {enemyCounters.compAlerts[0]}
            </p>
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div
      className={`fixed inset-0 select-none overflow-hidden text-[#F0F6FC] ${
        isCustomizing ? 'pointer-events-auto bg-[#03060C]/45' : 'pointer-events-none'
      }`}
    >
      {/* Guía visual y barra de control en Modo Acomodar */}
      {isCustomizing && (
        <>
          <div className="pointer-events-none fixed left-[25%] right-[25%] top-[14%] bottom-[30%] flex items-center justify-center rounded-[4px] border-2 border-dashed border-[#22D3EE]/35 bg-[#050910]/20">
            <span className="rounded-[2px] bg-[#070C14]/85 px-3 py-1.5 text-center text-[12px] font-semibold text-[#94ADC7]">
              Marcador Tab de League of Legends (zona recomendada libre)
            </span>
          </div>

          <div className="pointer-events-auto fixed left-1/2 top-3 z-50 flex -translate-x-1/2 flex-col items-center gap-1.5 rounded-[4px] border border-[#22D3EE]/60 bg-[#070C14]/95 px-3.5 py-2 shadow-[0_12px_32px_rgba(0,0,0,0.85)]">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-[12.5px] font-semibold text-[#F0F6FC]">
                Acomoda los paneles ·
              </span>
              <div className="inline-flex overflow-hidden rounded-[3px] border border-white/[0.14] bg-[#050912]">
                {TAB_PROFILE_META.map((prof) => {
                  const locked = prof.pro && !isProActive;
                  const active = activeProfile === prof.id;
                  return (
                    <button
                      key={prof.id}
                      type="button"
                      onClick={() => switchProfile(prof.id, prof.pro)}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold transition ${
                        active
                          ? 'bg-[#22D3EE] text-[#050910]'
                          : locked
                            ? 'text-[#94ADC7]/75 hover:bg-white/[0.06]'
                            : 'text-[#C9D7E8] hover:bg-white/[0.08]'
                      }`}
                    >
                      {prof.label}
                      {prof.pro && (
                        <span
                          className={`rounded-[2px] px-1 py-0 text-[8.5px] font-extrabold uppercase ${
                            active
                              ? 'bg-[#050910]/20 text-[#050910]'
                              : 'bg-[#E9B949]/20 text-[#FDE68A]'
                          }`}
                        >
                          {locked ? '🔒 PRO' : 'PRO'}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={resetAllPanels}
                className="rounded-[3px] border border-white/[0.16] bg-[#0B1422] px-2.5 py-1 text-[11.5px] font-semibold text-[#C9D7E8] hover:border-[#22D3EE] hover:text-[#F0F6FC]"
              >
                Restablecer
              </button>
              <button
                type="button"
                onClick={() => {
                  saveTabLayoutForProfile(activeProfileRef.current, layoutRef.current);
                  void window.prioDesktop?.stopTabHudCustomize?.();
                }}
                className="rounded-[3px] bg-[#22D3EE] px-3 py-1 text-[11.5px] font-bold text-[#050910] hover:bg-[#38BDF8]"
              >
                ✓ Guardar y cerrar
              </button>
            </div>
            {profileNotice && (
              <p className="text-[11px] font-semibold text-[#FDE68A]">{profileNotice}</p>
            )}
          </div>
        </>
      )}

      {/* Columna izquierda por defecto (solo los paneles sin posición personalizada aún) */}
      {(!layout.macro || !layout.team) && (
        <div
          className="pointer-events-none fixed left-[14px] top-[20px] w-[336px] space-y-2.5"
          style={{ transform: `scale(${tabScale})`, transformOrigin: 'top left' }}
        >
          {!layout.macro && macroCard}
          {!layout.team && teamCard}
        </div>
      )}

      {/* Panel Macro en posición libre */}
      {layout.macro && (
        <div
          className="pointer-events-none fixed w-[336px]"
          style={{
            left: layout.macro.x,
            top: layout.macro.y,
            transform: `scale(${tabScale})`,
            transformOrigin: 'top left',
          }}
        >
          {macroCard}
        </div>
      )}

      {/* Panel Equipo / Próximo Back en posición libre */}
      {layout.team && (
        <div
          className="pointer-events-none fixed w-[336px]"
          style={{
            left: layout.team.x,
            top: layout.team.y,
            transform: `scale(${tabScale})`,
            transformOrigin: 'top left',
          }}
        >
          {teamCard}
        </div>
      )}

      {/* Panel Rivales (columna derecha por defecto o posición libre) */}
      {layout.enemies ? (
        <div
          className="pointer-events-none fixed w-[336px]"
          style={{
            left: layout.enemies.x,
            top: layout.enemies.y,
            transform: `scale(${tabScale})`,
            transformOrigin: 'top left',
          }}
        >
          {enemiesCard}
        </div>
      ) : (
        <div
          className="pointer-events-none fixed right-[14px] top-[56px] w-[336px]"
          style={{ transform: `scale(${tabScale})`, transformOrigin: 'top right' }}
        >
          {enemiesCard}
        </div>
      )}
    </div>
  );
}

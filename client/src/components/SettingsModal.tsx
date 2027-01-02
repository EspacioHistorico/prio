import { Layers, Plus, RotateCcw, Save, Smartphone, Sparkles, Trash2, User, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  AppMode,
  ClientPhase,
  FlashKey,
  ImportPartsConfig,
  MobileCompanionStatus,
  OverlayConfig,
  OverlayHint,
  PublicUserConfig,
  RiotRegion,
  Role,
  TabHudMode,
  UpdateConfigRequest,
} from '../../../shared/types';
import { validateOverlayHotkey } from '../../../shared/overlayPolicy';

declare global {
  interface Window {
    prioDesktop?: {
      getInfo: () => Promise<{ version: string; isPackaged: boolean; dataDir: string }>;
      getAutoLaunch: () => Promise<boolean>;
      setAutoLaunch: (enabled: boolean) => Promise<boolean>;
      importPreviousData: () => Promise<{ ok: boolean; message: string }>;
      getOverlayStatus: () => Promise<{
        visible: boolean;
        positioning: boolean;
        hotkey: string;
        hotkeyError: string | null;
        phase: ClientPhase;
      }>;
      toggleOverlay: () => Promise<unknown>;
      startOverlayPositioning: () => Promise<{ ok: boolean; message: string }>;
      stopOverlayPositioning: () => Promise<{ ok: boolean; message: string }>;
      setOverlayHover?: (hovering: boolean) => Promise<void>;
      beginOverlayDrag?: () => Promise<void>;
      endOverlayDrag?: () => Promise<void>;
      setOverlayLocked?: (locked: boolean) => Promise<void>;
      onOverlayTabHeld?: (cb: (held: boolean) => void) => () => void;
      getMainPinned?: () => Promise<boolean>;
      setMainPinned?: (pinned: boolean) => Promise<boolean>;
      previewTabHud?: () => Promise<{ ok: boolean; message: string }>;
      setTabHudInteractive?: (interactive: boolean) => Promise<void>;
      startTabHudCustomize?: () => Promise<{ ok: boolean; message: string }>;
      stopTabHudCustomize?: () => Promise<{ ok: boolean; message: string }>;
      resetTabHudLayout?: () => Promise<{ ok: boolean; message: string }>;
      onTabHudCustomize?: (cb: (customizing: boolean) => void) => () => void;
      onTabHudHidden?: (cb: () => void) => () => void;
      onTabHudResetLayout?: (cb: () => void) => () => void;
      openCheckout?: (url: string) => Promise<{ ok: boolean; message?: string }>;
      checkForUpdates?: () => Promise<{
        ok: boolean;
        currentVersion: string;
        latestVersion: string;
        updateAvailable: boolean;
        message: string;
      }>;
    };
  }
}

interface SettingsModalProps {
  config: PublicUserConfig;
  patchVersion: string;
  overlayHint?: OverlayHint;
  clientPhase: ClientPhase;
  mode?: AppMode;
  onToggleMode?: (mode: AppMode) => void;
  onSave: (partial: UpdateConfigRequest) => Promise<void>;
  onRestoreItemSets: () => Promise<{ ok: boolean; message: string }>;
  onRemovePrioItemSet: () => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

type SettingsTab = 'profile' | 'spells' | 'overlays' | 'system';

const SETTINGS_TABS: { id: SettingsTab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Perfil y LoL', icon: User },
  { id: 'spells', label: 'Hechizos y Carga', icon: Sparkles },
  { id: 'overlays', label: 'Overlays y Tab', icon: Layers },
  { id: 'system', label: 'Android y Sistema', icon: Smartphone },
];

const REGIONS: RiotRegion[] = ['LA2', 'LA1', 'BR1', 'NA1', 'EUW1', 'KR'];
const ROLES: { value: Role; label: string }[] = [
  { value: 'TOP', label: 'Top' },
  { value: 'JUNGLE', label: 'Jungla' },
  { value: 'MIDDLE', label: 'Mid' },
  { value: 'BOTTOM', label: 'ADC' },
  { value: 'UTILITY', label: 'Support' },
];
const ELOS = ['Plata', 'Oro', 'Platino', 'Esmeralda', 'Diamante', 'Master'];

const CLASSIC_SPELL_OPTIONS = [
  { id: 4, name: 'Destello' },
  { id: 12, name: 'Teleportación' },
  { id: 14, name: 'Ignición' },
  { id: 11, name: 'Castigo' },
  { id: 21, name: 'Barrera' },
  { id: 7, name: 'Curación' },
  { id: 3, name: 'Extenuación' },
  { id: 6, name: 'Fantasma' },
  { id: 1, name: 'Purificación' },
];

export function SettingsModal({
  config,
  patchVersion,
  overlayHint,
  mode = 'live',
  onToggleMode,
  onSave,
  onRestoreItemSets,
  onRemovePrioItemSet,
  onClose,
}: SettingsModalProps) {
  const [activeTab, setActiveTab] = useState<SettingsTab>('profile');
  const [lolInstallPath, setLolInstallPath] = useState(config.lolInstallPath);
  const [riotApiKey, setRiotApiKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [region, setRegion] = useState<RiotRegion>(config.region);
  const [summonerName, setSummonerName] = useState(config.summonerName);
  const [primaryRole, setPrimaryRole] = useState<Role>(config.primaryRole);
  const [targetElo, setTargetElo] = useState(config.targetElo);
  const [pool, setPool] = useState<string[]>(config.championPool);
  const [flashKey, setFlashKey] = useState<FlashKey>(config.flashKey ?? null);
  const [autoImportOnLock, setAutoImportOnLock] = useState<boolean>(Boolean(config.autoImportOnLock));
  const [importParts, setImportParts] = useState<ImportPartsConfig>(
    config.importParts ?? { runes: true, spells: true, itemSet: true }
  );
  const [spellsByRole, setSpellsByRole] = useState<Record<Role, [number, number]>>(config.spellsByRole);
  const [itemSetNotice, setItemSetNotice] = useState<string | null>(null);
  const [autoLaunch, setAutoLaunch] = useState<boolean>(false);
  const [desktopNotice, setDesktopNotice] = useState<string | null>(null);
  const [overlayCfg, setOverlayCfg] = useState<OverlayConfig>(
    config.overlay ?? {
      enabled: false,
      liveBack: false,
      stayVisible: false,
      tabHudEnabled: true,
      tabHudMode: 'soloq',
      tabHudScale: 1.05,
      anchor: 'top-left',
      hotkey: 'Alt+P',
      opacity: 0.92,
      scale: 0.88,
      locked: false,
      autoFocusChampSelect: true,
      positions: {},
    }
  );
  const [anchorTouched, setAnchorTouched] = useState(false);
  const [hotkeyInput, setHotkeyInput] = useState(config.overlay?.hotkey || 'Alt+P');
  const [hotkeyError, setHotkeyError] = useState<string | null>(null);
  const [newChamp, setNewChamp] = useState('');
  const [saving, setSaving] = useState(false);
  const [mobileStatus, setMobileStatus] = useState<MobileCompanionStatus | null>(null);
  const [mobileBusy, setMobileBusy] = useState(false);

  useEffect(() => {
    fetch('/api/mobile/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { status?: MobileCompanionStatus } | null) => {
        if (d?.status) setMobileStatus(d.status);
      })
      .catch(() => {});
  }, []);

  const toggleMobileBridge = async () => {
    setMobileBusy(true);
    try {
      const endpoint = mobileStatus?.enabled ? '/api/mobile/disable' : '/api/mobile/enable';
      const res = await fetch(endpoint, { method: 'POST' });
      if (res.ok) {
        const d = (await res.json()) as { status?: MobileCompanionStatus };
        if (d.status) setMobileStatus(d.status);
      }
    } finally {
      setMobileBusy(false);
    }
  };

  useEffect(() => {
    if (!window.prioDesktop) return;
    void window.prioDesktop.getAutoLaunch().then(setAutoLaunch).catch(() => {});
    void window.prioDesktop
      .getOverlayStatus()
      .then((st) => {
        if (st.hotkeyError) setHotkeyError(st.hotkeyError);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (anchorTouched || !config.overlay) return;
    setOverlayCfg((prev) => ({
      ...prev,
      anchor: config.overlay.anchor,
      positions: config.overlay.positions,
    }));
  }, [config.overlay?.anchor, config.overlay?.positions, anchorTouched]);

  const addChamp = () => {
    const clean = newChamp.trim();
    if (!clean || pool.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    setPool([...pool, clean]);
    setNewChamp('');
  };

  const removeChamp = (name: string) => {
    setPool(pool.filter((c) => c !== name));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const checkedHotkey = validateOverlayHotkey(hotkeyInput);
      if (!checkedHotkey.ok) {
        setHotkeyError(checkedHotkey.reason);
        setActiveTab('overlays');
        setSaving(false);
        return;
      }

      const overlayPayload: Partial<OverlayConfig> = {
        enabled: overlayCfg.enabled,
        liveBack: overlayCfg.liveBack,
        stayVisible: overlayCfg.stayVisible,
        tabHudEnabled: overlayCfg.tabHudEnabled,
        tabHudMode: overlayCfg.tabHudMode,
        tabHudScale: overlayCfg.tabHudScale,
        hotkey: checkedHotkey.normalized,
        opacity: overlayCfg.opacity,
        scale: overlayCfg.scale,
        locked: overlayCfg.locked,
        autoFocusChampSelect: overlayCfg.autoFocusChampSelect,
      };
      if (anchorTouched) {
        overlayPayload.anchor = overlayCfg.anchor;
        overlayPayload.positions = overlayCfg.positions;
      }

      const payload: UpdateConfigRequest = {
        lolInstallPath,
        region,
        summonerName,
        primaryRole,
        targetElo,
        championPool: pool,
        flashKey,
        autoImportOnLock,
        importParts,
        spellsByRole,
        overlay: overlayPayload as OverlayConfig,
      };
      if (clearKey) payload.clearRiotApiKey = true;
      else if (riotApiKey.trim()) payload.riotApiKey = riotApiKey.trim();
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  const inputCls =
    'min-h-[38px] w-full rounded-[4px] border border-white/[0.12] bg-[#080E18]/90 px-3 text-[13.5px] text-[#F0F6FC] outline-none transition focus:border-[#22D3EE]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030509]/82 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de Prio"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="hex-panel flex max-h-[88vh] w-full max-w-[740px] flex-col overflow-hidden rounded-[6px] border border-[#22D3EE]/35 shadow-[0_28px_72px_rgba(0,0,0,0.92)]">
        {/* Top energy bar */}
        <div className="theme-accent-line h-[2px] w-full shrink-0" />

        {/* Fixed Header */}
        <div className="flex shrink-0 items-center justify-between border-b border-white/[0.08] px-5 py-3.5">
          <div>
            <h2 className="theme-accent-text text-[15px] font-bold uppercase tracking-[0.1em]">
              Ajustes de Prio
            </h2>
            <p className="text-[12px] text-[#8BA0B8]">
              Configuración limpia por secciones · Los cambios se guardan al pulsar Guardar.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="hex-btn-ghost inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[3px]"
            aria-label="Cerrar ajustes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Fixed 4-Tab Bar */}
        <div
          role="tablist"
          aria-label="Categorías de ajustes"
          className="flex shrink-0 flex-wrap gap-1 border-b border-white/[0.08] bg-[#050A12]/60 px-4 pt-2"
        >
          {SETTINGS_TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(id)}
                className={`relative inline-flex items-center gap-1.5 rounded-t-[4px] px-3.5 py-2.5 text-[12.5px] font-bold transition ${
                  active
                    ? 'bg-white/[0.06] text-[#F0F6FC]'
                    : 'text-[#8BA0B8] hover:bg-white/[0.03] hover:text-[#F0F6FC]'
                }`}
              >
                <Icon
                  className="h-3.5 w-3.5"
                  style={{ color: active ? 'var(--t-accent)' : '#6E859E' }}
                />
                {label}
                {active && (
                  <span className="theme-accent-line absolute inset-x-0 bottom-0 h-[2px]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 space-y-5 overflow-y-auto p-5 text-[14px]">
          {activeTab === 'profile' && (
            <div className="space-y-4">
              <div className="grid gap-3.5 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-semibold text-[#94ADC7]">
                    Riot ID (Nombre#TAG)
                  </span>
                  <input
                    value={summonerName}
                    onChange={(e) => setSummonerName(e.target.value)}
                    placeholder="TuNick#LAS"
                    className={inputCls}
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-semibold text-[#94ADC7]">Región</span>
                  <select
                    value={region}
                    onChange={(e) => setRegion(e.target.value as RiotRegion)}
                    className={inputCls}
                  >
                    {REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-semibold text-[#94ADC7]">
                    Rol principal
                  </span>
                  <select
                    value={primaryRole}
                    onChange={(e) => setPrimaryRole(e.target.value as Role)}
                    className={inputCls}
                  >
                    {ROLES.map((r) => (
                      <option key={r.value} value={r.value}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="mb-1 block text-[12.5px] font-semibold text-[#94ADC7]">
                    Elo de referencia
                  </span>
                  <select
                    value={targetElo}
                    onChange={(e) => setTargetElo(e.target.value)}
                    className={inputCls}
                  >
                    {ELOS.map((e) => (
                      <option key={e} value={e}>
                        {e}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <label className="block">
                <span className="mb-1 block text-[12.5px] font-semibold text-[#94ADC7]">
                  Carpeta de instalación de LoL
                </span>
                <input
                  value={lolInstallPath}
                  onChange={(e) => setLolInstallPath(e.target.value)}
                  className={inputCls}
                />
              </label>

              <div className="rounded-[4px] border border-white/[0.08] bg-[#060C16]/70 p-3.5">
                <span className="mb-2 block text-[12.5px] font-semibold text-[#94ADC7]">
                  Tu champion pool
                </span>
                <div className="mb-2.5 flex flex-wrap gap-2">
                  {pool.map((c) => (
                    <span
                      key={c}
                      className="inline-flex min-h-[30px] items-center gap-1.5 rounded-[4px] border border-white/[0.12] bg-[#0A1220] px-2.5 text-[12.5px] font-medium text-[#F0F6FC]"
                    >
                      {c}
                      <button
                        type="button"
                        onClick={() => removeChamp(c)}
                        className="text-[#8BA0B8] hover:text-[#FB7185]"
                        aria-label={`Quitar ${c}`}
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex gap-2">
                  <input
                    value={newChamp}
                    onChange={(e) => setNewChamp(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addChamp();
                      }
                    }}
                    placeholder="Shaco, Teemo, Shen..."
                    className={`${inputCls} flex-1`}
                  />
                  <button
                    type="button"
                    onClick={addChamp}
                    className="hex-btn-ghost inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-[4px] px-3.5 text-[13px] font-semibold"
                  >
                    <Plus className="h-4 w-4" /> Añadir
                  </button>
                </div>
              </div>

              <div className="rounded-[4px] border border-white/[0.08] bg-[#060C16]/60 p-3.5">
                <div className="mb-1 flex items-center justify-between gap-2">
                  <span className="text-[12.5px] font-semibold text-[#94ADC7]">
                    Riot API Key personal (opcional)
                  </span>
                  {config.riotApiKeySet && !clearKey && (
                    <button
                      type="button"
                      onClick={() => {
                        setClearKey(true);
                        setRiotApiKey('');
                      }}
                      className="text-[12px] font-semibold text-[#FB7185] hover:underline"
                    >
                      Borrar clave
                    </button>
                  )}
                </div>
                <p className="mb-2 text-[11.5px] text-[#8BA0B8]">
                  No necesitas poner ninguna clave: Prio Cloud ya descarga las builds Pro y el meta automáticamente.
                </p>
                <input
                  type="password"
                  value={riotApiKey}
                  onChange={(e) => {
                    setRiotApiKey(e.target.value);
                    if (clearKey && e.target.value.trim()) setClearKey(false);
                  }}
                  placeholder={
                    config.riotApiKeySet && !clearKey
                      ? 'Clave guardada (deja vacío para conservar)'
                      : 'Solo si deseas conectar tu propia clave de Riot'
                  }
                  className={inputCls}
                />
                {clearKey && (
                  <p className="mt-1 text-[12px] text-[#E9B949]">
                    Se borrará tu clave al guardar.
                  </p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'spells' && (
            <div className="space-y-5">
              {/* Tecla Destello */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <div className="flex items-center gap-3">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                    alt="Destello"
                    className="h-10 w-10 rounded-[4px] border border-white/[0.18] object-cover"
                  />
                  <div>
                    <p className="text-[14px] font-bold text-[#F0F6FC]">Tu tecla de Destello</p>
                    <p className="text-[12px] text-[#8BA0B8]">
                      Prio siempre respeta tu tecla favorita en todos los roles (incluyendo Jungla con Castigo).
                    </p>
                  </div>
                </div>
                <div
                  className="inline-flex overflow-hidden rounded-[4px] border border-white/[0.16]"
                  role="group"
                  aria-label="Tecla de Destello"
                >
                  {(['D', 'F'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      aria-pressed={flashKey === k}
                      onClick={() => setFlashKey(k)}
                      className={`min-h-[38px] min-w-[52px] px-4 text-[14px] font-bold transition ${
                        flashKey === k
                          ? 'bg-[#22D3EE] text-[#050910]'
                          : 'bg-[#0A111C] text-[#94ADC7] hover:text-[#F0F6FC]'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              {/* Tabla perfectamente alineada de 1 fila por rol */}
              <div className="rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <h3 className="mb-3 text-[13px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                  Hechizos por rol
                </h3>
                <div className="mb-2 grid grid-cols-[96px_1fr_1fr] gap-2.5 px-1 text-[11px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                  <span>Rol</span>
                  <span>Hechizo 1 (D)</span>
                  <span>Hechizo 2 (F)</span>
                </div>
                <div className="space-y-2">
                  {ROLES.map((r) => {
                    const pair = spellsByRole[r.value] || [4, 14];
                    return (
                      <div
                        key={r.value}
                        className="grid grid-cols-[96px_1fr_1fr] items-center gap-2.5 rounded-[4px] border border-white/[0.08] bg-[#0A1220]/90 px-3 py-2"
                      >
                        <span className="truncate text-[13px] font-bold text-[#F0F6FC]">
                          {r.label}
                        </span>
                        <select
                          aria-label={`${r.label} hechizo 1`}
                          value={pair[0]}
                          onChange={(e) => {
                            const nextFirst = Number(e.target.value);
                            if (nextFirst === pair[1]) return;
                            setSpellsByRole({ ...spellsByRole, [r.value]: [nextFirst, pair[1]] });
                          }}
                          className="min-h-[34px] w-full min-w-0 rounded-[3px] border border-white/[0.12] bg-[#0D1624] px-2 text-[13px] text-[#F0F6FC]"
                        >
                          {CLASSIC_SPELL_OPTIONS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                        <select
                          aria-label={`${r.label} hechizo 2`}
                          value={pair[1]}
                          onChange={(e) => {
                            const nextSecond = Number(e.target.value);
                            if (nextSecond === pair[0]) return;
                            setSpellsByRole({ ...spellsByRole, [r.value]: [pair[0], nextSecond] });
                          }}
                          className="min-h-[34px] w-full min-w-0 rounded-[3px] border border-white/[0.12] bg-[#0D1624] px-2 text-[13px] text-[#F0F6FC]"
                        >
                          {CLASSIC_SPELL_OPTIONS.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
                <p className="mt-2.5 text-[12px] text-[#8BA0B8]">
                  Valores iniciales configurables por rol; puedes cambiarlos cuando quieras.
                </p>
              </div>

              {/* Preparación automática */}
              <div className="space-y-2.5 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input
                    type="checkbox"
                    checked={autoImportOnLock}
                    onChange={(e) => setAutoImportOnLock(e.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                  />
                  <span>
                    <span className="block text-[13.5px] font-bold text-[#F0F6FC]">
                      Preparación automática al fijar campeón
                    </span>
                    <span className="block text-[12px] text-[#8BA0B8]">
                      Al fijar tu campeón, Prio prepara runas, hechizos y tienda. Nunca elige ni banea por ti.
                    </span>
                  </span>
                </label>
                <div className="flex flex-wrap gap-5 pl-6 text-[13px] text-[#F0F6FC]">
                  {([
                    ['runes', 'Runas'],
                    ['spells', 'Hechizos'],
                    ['itemSet', 'Tienda'],
                  ] as const).map(([part, label]) => (
                    <label key={part} className="inline-flex cursor-pointer items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={importParts[part]}
                        onChange={() =>
                          setImportParts({ ...importParts, [part]: !importParts[part] })
                        }
                        className="h-4 w-4 accent-[#22D3EE]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {/* Tienda de LoL */}
              <div className="space-y-2.5 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <h3 className="text-[13.5px] font-bold text-[#F0F6FC]">
                  Tienda de LoL (sets de ítems)
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => void onRestoreItemSets().then((r) => setItemSetNotice(r.message))}
                    className="hex-btn-ghost inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] px-3 text-[12.5px] font-semibold"
                  >
                    <RotateCcw className="h-3.5 w-3.5" /> Restaurar mis sets de ítems
                  </button>
                  <button
                    type="button"
                    onClick={() => void onRemovePrioItemSet().then((r) => setItemSetNotice(r.message))}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-white/[0.14] bg-[#0A111C] px-3 text-[12.5px] font-semibold text-[#FB7185] hover:border-[#FB7185]"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Quitar el set de Prio
                  </button>
                </div>
                {itemSetNotice && (
                  <p className="text-[12.5px] text-[#F0F6FC]">{itemSetNotice}</p>
                )}
              </div>
            </div>
          )}

          {activeTab === 'overlays' && (
            <div className="space-y-4">
              {overlayHint?.needsBorderless && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-[4px] border border-[#E9B949]/45 bg-[#19140A]/80 px-3.5 py-2.5 text-[12.5px] text-[#F0F6FC]">
                  <span>Para ver el overlay, activa Sin bordes en League of Legends.</span>
                  <button
                    type="button"
                    onClick={() => {
                      void fetch('/api/system/enable-borderless', { method: 'POST' })
                        .then((r) => r.json())
                        .then((d: { message?: string }) => {
                          setDesktopNotice(d.message || 'Listo.');
                        })
                        .catch(() => setDesktopNotice('Error al actualizar game.cfg.'));
                    }}
                    className="hex-btn-gold shrink-0 rounded-[3px] px-2.5 py-1 text-[11.5px] font-bold"
                  >
                    Activar Sin Bordes
                  </button>
                </div>
              )}

              {/* Panel Tab */}
              <div className="space-y-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-[#F0F6FC]">
                  <input
                    type="checkbox"
                    checked={overlayCfg.tabHudEnabled ?? true}
                    onChange={(e) =>
                      setOverlayCfg({ ...overlayCfg, tabHudEnabled: e.target.checked })
                    }
                    className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                  />
                  <span>
                    <span className="block font-bold">Panel táctico al mantener Tab</span>
                    <span className="block text-[12px] text-[#8BA0B8]">
                      Estrategias, sinergias aliadas y contramedidas alrededor del marcador de LoL solo mientras mantienes Tab.
                    </span>
                  </span>
                </label>

                <div className="flex flex-wrap items-center gap-2 pl-6">
                  <span className="text-[12px] text-[#8BA0B8]">Modo del panel Tab:</span>
                  <div
                    className="inline-flex overflow-hidden rounded-[4px] border border-white/[0.14]"
                    role="group"
                    aria-label="Modo del panel Tab"
                  >
                    {([
                      ['soloq', 'Solo Q (1v9)'],
                      ['team', 'Equipo / Flex'],
                    ] as [TabHudMode, string][]).map(([m, label]) => (
                      <button
                        key={m}
                        type="button"
                        aria-pressed={(overlayCfg.tabHudMode || 'soloq') === m}
                        onClick={() => setOverlayCfg({ ...overlayCfg, tabHudMode: m })}
                        className={`min-h-[28px] px-2.5 text-[12px] font-semibold transition ${
                          (overlayCfg.tabHudMode || 'soloq') === m
                            ? 'bg-[#22D3EE] text-[#050910]'
                            : 'bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-2 pl-6">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] text-[#8BA0B8]">
                      Tamaño de los consejos (Tab): {Math.round((overlayCfg.tabHudScale ?? 1.05) * 100)}%
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {([
                        [0.85, 'Pequeño'],
                        [1.0, 'Normal'],
                        [1.15, 'Grande'],
                        [1.25, 'Extra'],
                      ] as [number, string][]).map(([val, label]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setOverlayCfg({ ...overlayCfg, tabHudScale: val })}
                          className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition ${
                            Math.abs((overlayCfg.tabHudScale ?? 1.05) - val) < 0.03
                              ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
                              : 'border-white/[0.12] bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <input
                      type="range"
                      min={0.8}
                      max={1.3}
                      step={0.01}
                      value={overlayCfg.tabHudScale ?? 1.05}
                      onChange={(e) =>
                        setOverlayCfg({ ...overlayCfg, tabHudScale: Number(e.target.value) })
                      }
                      className="flex-1 accent-[#22D3EE]"
                    />
                    {typeof window !== 'undefined' && window.prioDesktop?.previewTabHud && (
                      <button
                        type="button"
                        onClick={() => {
                          void fetch('/api/config', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({
                              overlay: {
                                tabHudScale: overlayCfg.tabHudScale ?? 1.05,
                                tabHudMode: overlayCfg.tabHudMode || 'soloq',
                              },
                            }),
                          }).finally(() => {
                            void window.prioDesktop
                              ?.previewTabHud?.()
                              .then((r) => setDesktopNotice(r.message));
                          });
                        }}
                        className="hex-btn-ghost shrink-0 rounded-[4px] px-2.5 py-1 text-[12px] font-semibold"
                      >
                        Vista previa (5 s)
                      </button>
                    )}
                  </div>
                  <p className="text-[11.5px] leading-snug text-[#94ADC7]">
                    Arrastra cualquiera de los 3 bloques del Panel Tab (y la mini-pantalla de objetos) directamente mientras mantienes Tab en partida, o acomódalos aquí cuando quieras.
                  </p>
                  {typeof window !== 'undefined' && window.prioDesktop && (
                    <div className="flex flex-wrap gap-2 pt-0.5">
                      {window.prioDesktop.startTabHudCustomize && (
                        <button
                          type="button"
                          onClick={() => {
                            void fetch('/api/config', {
                              method: 'POST',
                              headers: { 'Content-Type': 'application/json' },
                              body: JSON.stringify({
                                overlay: {
                                  tabHudScale: overlayCfg.tabHudScale ?? 1.05,
                                  tabHudMode: overlayCfg.tabHudMode || 'soloq',
                                },
                              }),
                            }).finally(() => {
                              void window.prioDesktop
                                ?.startTabHudCustomize?.()
                                .then((r) => setDesktopNotice(r.message));
                            });
                          }}
                          className="hex-btn-primary min-h-[32px] rounded-[4px] px-3 text-[12px] font-bold"
                        >
                          Acomodar paneles Tab
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          try {
                            localStorage.removeItem('prio_tab_hud_layout_v1');
                          } catch {
                            // Ignorar
                          }
                          void window.prioDesktop
                            ?.resetTabHudLayout?.()
                            .then((r) =>
                              setDesktopNotice(
                                r?.message || 'Paneles Tab restablecidos a su posición inicial.'
                              )
                            );
                        }}
                        className="hex-btn-ghost min-h-[32px] rounded-[4px] px-2.5 text-[12px] font-semibold"
                      >
                        Restablecer paneles Tab
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Mini-Overlay */}
              <div className="space-y-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <h3 className="text-[13.5px] font-bold text-[#F0F6FC]">Mini-Overlay sobre LoL</h3>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#F0F6FC]">
                    <input
                      type="checkbox"
                      checked={overlayCfg.enabled}
                      onChange={(e) => setOverlayCfg({ ...overlayCfg, enabled: e.target.checked })}
                      className="h-4 w-4 accent-[#22D3EE]"
                    />
                    Activar Mini-Overlay
                  </label>
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#F0F6FC]">
                    <input
                      type="checkbox"
                      checked={Boolean(overlayCfg.locked)}
                      onChange={(e) => setOverlayCfg({ ...overlayCfg, locked: e.target.checked })}
                      className="h-4 w-4 accent-[#22D3EE]"
                    />
                    Bloquear posición
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
                    <input
                      type="checkbox"
                      checked={Boolean(overlayCfg.stayVisible)}
                      onChange={(e) =>
                        setOverlayCfg({ ...overlayCfg, stayVisible: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                    />
                    <span>Mantener siempre visible en partida</span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
                    <input
                      type="checkbox"
                      checked={overlayCfg.liveBack}
                      onChange={(e) => setOverlayCfg({ ...overlayCfg, liveBack: e.target.checked })}
                      className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                    />
                    <span>Nivel 2: Mi próximo back</span>
                  </label>
                  <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC] sm:col-span-2">
                    <input
                      type="checkbox"
                      checked={overlayCfg.autoFocusChampSelect !== false}
                      onChange={(e) =>
                        setOverlayCfg({ ...overlayCfg, autoFocusChampSelect: e.target.checked })
                      }
                      className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
                    />
                    <span>
                      Mostrar Prio encima de LoL en Champ Select (se oculta al empezar la partida)
                    </span>
                  </label>
                </div>

                <div className="space-y-2 rounded-[4px] border border-white/[0.1] bg-[#050A12]/75 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12.5px] font-semibold text-[#F0F6FC]">
                      Posición libre manual
                    </span>
                    {overlayCfg.anchor === 'custom' && (
                      <span className="rounded-[2px] border border-[#34D399]/50 bg-[#34D399]/12 px-2 py-0.5 text-[10.5px] font-bold text-[#34D399]">
                        ✓ Posición personalizada guardada
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] leading-snug text-[#94ADC7]">
                    Arrastra la mini-pantalla directamente con el ratón a cualquier lugar desde el primer momento; su ubicación se guarda sola al soltarla. Incluso si bloqueas su posición, puedes arrastrarla en cualquier momento manteniendo pulsado Tab.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorTouched(true);
                        setOverlayCfg({
                          ...overlayCfg,
                          anchor: 'top-left',
                          positions: {},
                          locked: false,
                        });
                      }}
                      className="hex-btn-ghost min-h-[30px] rounded-[3px] px-2.5 text-[11.5px] font-semibold"
                    >
                      Restablecer posición
                    </button>
                  </div>
                </div>

                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-[#8BA0B8]">Atajo global</span>
                    <input
                      value={hotkeyInput}
                      onChange={(e) => {
                        const next = e.target.value;
                        setHotkeyInput(next);
                        const v = validateOverlayHotkey(next);
                        setHotkeyError(v.ok ? null : v.reason);
                      }}
                      placeholder="Alt+P"
                      className={inputCls}
                    />
                    {hotkeyError && (
                      <p className="mt-1 text-[12px] text-[#FB7185]">{hotkeyError}</p>
                    )}
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-[12px] text-[#8BA0B8]">
                      Opacidad ({Math.round(overlayCfg.opacity * 100)}%)
                    </span>
                    <input
                      type="range"
                      min={0.6}
                      max={1}
                      step={0.02}
                      value={overlayCfg.opacity}
                      onChange={(e) =>
                        setOverlayCfg({ ...overlayCfg, opacity: Number(e.target.value) })
                      }
                      className="mt-2.5 w-full accent-[#22D3EE]"
                    />
                  </label>
                </div>

                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] text-[#8BA0B8]">
                      Tamaño del Mini-Overlay ({Math.round((overlayCfg.scale ?? 0.88) * 100)}%)
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {([
                        [0.75, 'Mini'],
                        [0.88, 'Compacto'],
                        [1.0, 'Normal'],
                        [1.15, 'Grande'],
                      ] as [number, string][]).map(([val, label]) => (
                        <button
                          key={label}
                          type="button"
                          onClick={() => setOverlayCfg({ ...overlayCfg, scale: val })}
                          className={`rounded-[3px] border px-2 py-0.5 text-[11px] font-semibold transition ${
                            Math.abs((overlayCfg.scale ?? 0.88) - val) < 0.02
                              ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
                              : 'border-white/[0.12] bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <input
                    type="range"
                    min={0.7}
                    max={1.25}
                    step={0.01}
                    value={overlayCfg.scale ?? 0.88}
                    onChange={(e) =>
                      setOverlayCfg({ ...overlayCfg, scale: Number(e.target.value) })
                    }
                    className="w-full accent-[#22D3EE]"
                  />
                </div>

                {typeof window !== 'undefined' && window.prioDesktop && (
                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorTouched(false);
                        void window.prioDesktop
                          ?.startOverlayPositioning()
                          .then((r) => setDesktopNotice(r.message));
                      }}
                      className="hex-btn-ghost min-h-[36px] rounded-[4px] px-3 text-[12.5px] font-semibold"
                    >
                      Mover / ubicar ahora en pantalla
                    </button>
                    <span className="text-[11.5px] text-[#8BA0B8]">
                      Arrastra el panel donde prefieras y pulsa Guardar.
                    </span>
                  </div>
                )}
              </div>
              {desktopNotice && (
                <p className="text-[12.5px] font-medium text-[#34D399]">{desktopNotice}</p>
              )}
            </div>
          )}

          {activeTab === 'system' && (
            <div className="space-y-4">
              {/* Conectar Android QR */}
              <div className="space-y-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#F0F6FC]">
                      Conectar Android (Segunda Pantalla · QR)
                    </h3>
                    <p className="text-[12px] text-[#94ADC7]">
                      Controla builds Pro/OTP, Destello, Modo Zen y mira el Cerebro Táctico desde tu teléfono en el mismo Wi-Fi.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleMobileBridge()}
                    disabled={mobileBusy}
                    className={`min-h-[34px] rounded-[3px] px-3.5 text-[12px] font-bold uppercase disabled:opacity-50 ${
                      mobileStatus?.enabled
                        ? 'border border-[#FB7185] bg-[#24101A] text-[#FB7185]'
                        : 'hex-btn-primary'
                    }`}
                  >
                    {mobileBusy
                      ? '...'
                      : mobileStatus?.enabled
                        ? 'Apagar puente'
                        : 'Activar QR Android'}
                  </button>
                </div>

                {mobileStatus?.enabled && mobileStatus.url && (
                  <div className="flex flex-wrap items-center gap-4 rounded-[4px] border border-[#22D3EE]/50 bg-[#070E18] p-3">
                    {mobileStatus.qrSvg && (
                      <div
                        className="shrink-0 rounded-[2px] bg-white p-1.5"
                        dangerouslySetInnerHTML={{ __html: mobileStatus.qrSvg }}
                      />
                    )}
                    <div className="min-w-0 space-y-1 text-[12px]">
                      <p className="font-bold uppercase tracking-[0.06em] text-[#34D399]">
                        ● Puente LAN activo · Escanea con la cámara de tu Android
                      </p>
                      <p className="text-[#F0F6FC]">
                        PIN de seguridad:{' '}
                        <strong className="font-mono text-[16px] tracking-[0.15em] text-[#E9B949]">
                          {mobileStatus.pin}
                        </strong>
                      </p>
                      <p className="break-all font-mono text-[11px] text-[#94ADC7]">
                        {mobileStatus.url}
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Aplicación de escritorio */}
              {typeof window !== 'undefined' && window.prioDesktop && (
                <div className="space-y-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                  <h3 className="text-[14px] font-bold text-[#F0F6FC]">
                    Aplicación de escritorio
                  </h3>
                  <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#F0F6FC]">
                    <input
                      type="checkbox"
                      checked={autoLaunch}
                      onChange={(e) => {
                        const next = e.target.checked;
                        void window.prioDesktop?.setAutoLaunch(next).then(setAutoLaunch);
                      }}
                      className="h-4 w-4 accent-[#22D3EE]"
                    />
                    Iniciar con Windows
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        void window.prioDesktop
                          ?.importPreviousData()
                          .then((r) => setDesktopNotice(r.message))
                      }
                      className="hex-btn-ghost min-h-[36px] rounded-[4px] px-3 text-[12.5px] font-semibold"
                    >
                      Importar datos de una carpeta anterior
                    </button>
                    {window.prioDesktop?.checkForUpdates && (
                      <button
                        type="button"
                        onClick={() => {
                          setDesktopNotice('Buscando actualizaciones...');
                          void window.prioDesktop
                            ?.checkForUpdates?.()
                            .then((r) => setDesktopNotice(r.message))
                            .catch(() =>
                              setDesktopNotice('No se pudo comprobar actualizaciones.')
                            );
                        }}
                        className="hex-btn-primary min-h-[36px] rounded-[4px] px-3.5 text-[12.5px] font-bold"
                      >
                        Buscar actualizaciones
                      </button>
                    )}
                  </div>
                  {desktopNotice && (
                    <p className="text-[12.5px] text-[#F0F6FC]">{desktopNotice}</p>
                  )}
                </div>
              )}

              {/* Simulador interactivo (sin abrir LoL) */}
              {onToggleMode && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-white/[0.1] bg-[#060C16]/75 p-4">
                  <div>
                    <h3 className="text-[14px] font-bold text-[#F0F6FC]">
                      Simulador interactivo (sin abrir LoL)
                    </h3>
                    <p className="text-[12px] text-[#94ADC7]">
                      Prueba overlays, coach en vivo y Autopsia con una partida de ejemplo sin iniciar el cliente.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onToggleMode(mode === 'simulator' ? 'live' : 'simulator');
                      onClose();
                    }}
                    className={
                      mode === 'simulator'
                        ? 'hex-btn-gold min-h-[34px] rounded-[3px] px-3.5 text-[12px] font-bold'
                        : 'hex-btn-ghost min-h-[34px] rounded-[3px] px-3.5 text-[12px] font-bold'
                    }
                  >
                    {mode === 'simulator' ? 'Salir del simulador' : 'Abrir simulador'}
                  </button>
                </div>
              )}

              <p className="text-[11.5px] leading-snug text-[#8BA0B8]">
                Prio no cuenta con el respaldo de Riot Games y no refleja las opiniones ni los puntos de vista de Riot Games ni de ninguna persona involucrada oficialmente en la producción o gestión de League of Legends. League of Legends y Riot Games son marcas comerciales o marcas registradas de Riot Games, Inc.
              </p>
            </div>
          )}
        </div>

        {/* Fixed Footer */}
        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/[0.08] bg-[#050A12]/70 px-5 py-3.5">
          <button
            type="button"
            onClick={onClose}
            className="hex-btn-ghost min-h-[38px] rounded-[3px] px-4 text-[13px] font-semibold"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving}
            className="hex-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-[3px] px-5 text-[13px] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            {saving ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </div>
    </div>
  );
}

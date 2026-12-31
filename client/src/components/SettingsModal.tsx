import { Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ClientPhase,
  FlashKey,
  ImportPartsConfig,
  MobileCompanionStatus,
  OverlayAnchor,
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
      getMainPinned?: () => Promise<boolean>;
      setMainPinned?: (pinned: boolean) => Promise<boolean>;
      previewTabHud?: () => Promise<{ ok: boolean; message: string }>;
      openCheckout?: (url: string) => Promise<{ ok: boolean; message?: string }>;
    };
  }
}

interface SettingsModalProps {
  config: PublicUserConfig;
  patchVersion: string;
  overlayHint?: OverlayHint;
  clientPhase: ClientPhase;
  onSave: (partial: UpdateConfigRequest) => Promise<void>;
  onRestoreItemSets: () => Promise<{ ok: boolean; message: string }>;
  onRemovePrioItemSet: () => Promise<{ ok: boolean; message: string }>;
  onClose: () => void;
}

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
  clientPhase,
  onSave,
  onRestoreItemSets,
  onRemovePrioItemSet,
  onClose,
}: SettingsModalProps) {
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
      anchor: 'bottom-left',
      hotkey: 'Alt+P',
      opacity: 0.92,
      scale: 0.88,
      locked: false,
      autoFocusChampSelect: true,
      positions: {},
    }
  );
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
        setSaving(false);
        return;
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
        overlay: {
          ...overlayCfg,
          hotkey: checkedHotkey.normalized,
        },
      };
      if (clearKey) payload.clearRiotApiKey = true;
      else if (riotApiKey.trim()) payload.riotApiKey = riotApiKey.trim();
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#030509]/80 p-4 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de Prio"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-[2px] border border-[#22D3EE]/35 bg-[#080E17]/95 shadow-[0_24px_64px_rgba(0,0,0,0.88)]">
        <div className="h-[2px] w-full bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]" />
        <div className="flex items-center justify-between border-b border-[#1B2A3E] px-5 py-4">
          <h2 className="text-[16px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
            Ajustes de Prio
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="hex-btn-ghost inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-[2px]"
            aria-label="Cerrar ajustes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-[14px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[13px] text-[#8BA0B8]">Riot ID (Nombre#TAG)</span>
              <input
                value={summonerName}
                onChange={(e) => setSummonerName(e.target.value)}
                placeholder="TuNick#LAS"
                className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#8BA0B8]">Región</span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RiotRegion)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#8BA0B8]">Rol principal</span>
              <select
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value as Role)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#8BA0B8]">Elo de referencia</span>
              <select
                value={targetElo}
                onChange={(e) => setTargetElo(e.target.value)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
              >
                {ELOS.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="block">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[13px] text-[#8BA0B8]">
                Riot API Key (opcional, para completar hasta 20 partidas)
              </span>
              {config.riotApiKeySet && !clearKey && (
                <button
                  type="button"
                  onClick={() => {
                    setClearKey(true);
                    setRiotApiKey('');
                  }}
                  className="text-[13px] font-semibold text-[#FB7185] hover:underline"
                >
                  Borrar clave
                </button>
              )}
            </div>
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
                  : 'Pega aquí tu clave de Riot Developer Portal'
              }
              className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
            />
            {clearKey && (
              <p className="mt-1 text-[13px] text-[#E9B949]">
                Se borrará tu clave al guardar.
              </p>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-[13px] text-[#8BA0B8]">Carpeta de instalación de LoL</span>
            <input
              value={lolInstallPath}
              onChange={(e) => setLolInstallPath(e.target.value)}
              className="min-h-[38px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-[13px] text-[#8BA0B8]">Tu champion pool</span>
            <div className="mb-2 flex flex-wrap gap-2">
              {pool.map((c) => (
                <span
                  key={c}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-2.5 text-[13px] text-[#F0F6FC]"
                >
                  {c}
                  <button
                    type="button"
                    onClick={() => removeChamp(c)}
                    className="text-[#8BA0B8] hover:text-[#F0F6FC]"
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
                className="min-h-[38px] flex-1 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[#F0F6FC]"
              />
              <button
                type="button"
                onClick={addChamp}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] font-semibold text-[#F0F6FC] hover:border-[#8BA0B8]"
              >
                <Plus className="h-4 w-4" /> Añadir
              </button>
            </div>
          </div>

          {/* Destello D / F y hechizos iniciales */}
          <div className="space-y-3 border-t border-[#1B2A3E] pt-4">
            <h3 className="text-[15px] font-semibold text-[#F0F6FC]">Hechizos y tecla de Destello</h3>
            <div className="flex flex-wrap items-center gap-3">
              <img
                src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                alt="Destello"
                className="h-9 w-9 rounded-[4px] border border-[#1B2A3E] object-cover"
              />
              <span className="text-[13px] text-[#8BA0B8]">
                {flashKey ? 'Tu tecla de Destello:' : '¿En qué tecla usas Destello?'}
              </span>
              <div className="inline-flex overflow-hidden rounded-[4px] border border-[#1B2A3E]" role="group" aria-label="Tecla de Destello">
                {(['D', 'F'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={flashKey === k}
                    onClick={() => setFlashKey(k)}
                    className={`min-h-[34px] min-w-[40px] px-3 text-[13px] font-bold transition ${
                      flashKey === k
                        ? 'bg-[#22D3EE] text-[#050910]'
                        : 'bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {ROLES.map((r) => {
                const pair = spellsByRole[r.value] || [4, 14];
                return (
                  <div key={r.value} className="flex items-center justify-between gap-2 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-2.5 py-2">
                    <span className="text-[13px] font-medium text-[#F0F6FC]">{r.label}</span>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={pair[0]}
                        onChange={(e) => {
                          const nextFirst = Number(e.target.value);
                          if (nextFirst === pair[1]) return;
                          setSpellsByRole({ ...spellsByRole, [r.value]: [nextFirst, pair[1]] });
                        }}
                        className="rounded-[3px] border border-[#1B2A3E] bg-[#0D1624] px-1.5 py-1 text-[13px] text-[#F0F6FC]"
                      >
                        {CLASSIC_SPELL_OPTIONS.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                      <select
                        value={pair[1]}
                        onChange={(e) => {
                          const nextSecond = Number(e.target.value);
                          if (nextSecond === pair[0]) return;
                          setSpellsByRole({ ...spellsByRole, [r.value]: [pair[0], nextSecond] });
                        }}
                        className="rounded-[3px] border border-[#1B2A3E] bg-[#0D1624] px-1.5 py-1 text-[13px] text-[#F0F6FC]"
                      >
                        {CLASSIC_SPELL_OPTIONS.map((s) => (
                          <option key={s.id} value={s.id}>{s.name}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="text-[13px] text-[#8BA0B8]">
              Valores iniciales configurables por rol; puedes cambiarlos cuando quieras.
            </p>
          </div>

          {/* Preparación automática */}
          <div className="space-y-2.5 border-t border-[#1B2A3E] pt-4">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={autoImportOnLock}
                onChange={(e) => setAutoImportOnLock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block text-[14px] font-semibold text-[#F0F6FC]">
                  Preparación automática al fijar campeón
                </span>
                <span className="block text-[13px] text-[#8BA0B8]">
                  Al fijar tu campeón, Prio prepara runas, hechizos y tienda. Nunca elige ni banea por ti.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap gap-4 pl-6 text-[13px] text-[#F0F6FC]">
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

          {/* Tienda de LoL (Sets de ítems) */}
          <div className="space-y-2 border-t border-[#1B2A3E] pt-4">
            <h3 className="text-[15px] font-semibold text-[#F0F6FC]">Tienda de LoL (sets de ítems)</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onRestoreItemSets().then((r) => setItemSetNotice(r.message))}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] font-semibold text-[#F0F6FC] hover:border-[#8BA0B8]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar mis sets de ítems
              </button>
              <button
                type="button"
                onClick={() => void onRemovePrioItemSet().then((r) => setItemSetNotice(r.message))}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] font-semibold text-[#FB7185] hover:border-[#FB7185]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Quitar el set de Prio
              </button>
            </div>
            {itemSetNotice && (
              <p className="text-[13px] text-[#F0F6FC]">{itemSetNotice}</p>
            )}
          </div>

          {/* Mini-Overlay sobre LoL */}
          <div className="space-y-3 border-t border-[#1B2A3E] pt-4">
            <h3 className="text-[15px] font-semibold text-[#F0F6FC]">Mini-Overlay sobre LoL</h3>
            {overlayHint?.needsBorderless && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-l-2 border-[#E9B949] pl-3 text-[13px] text-[#F0F6FC]">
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
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={overlayCfg.tabHudEnabled ?? true}
                onChange={(e) =>
                  setOverlayCfg({ ...overlayCfg, tabHudEnabled: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block font-medium">Panel táctico al mantener Tab</span>
                <span className="block text-[#8BA0B8]">
                  Muestra estrategias para remontar/cerrar, sinergias aliadas y contramedidas alrededor del marcador de LoL solo mientras mantienes Tab.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <span className="text-[12px] text-[#8BA0B8]">Modo del panel Tab:</span>
              <div className="inline-flex overflow-hidden rounded-[4px] border border-[#1B2A3E]" role="group" aria-label="Modo del panel Tab">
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
                          : 'border-[#1B2A3E] bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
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
                    className="shrink-0 rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-2.5 py-1 text-[12px] font-semibold text-[#F0F6FC] hover:border-[#8BA0B8]"
                  >
                    Vista previa (5 s)
                  </button>
                )}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={overlayCfg.enabled}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, enabled: e.target.checked })}
                className="h-4 w-4 accent-[#22D3EE]"
              />
              Activar Mini-Overlay
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={Boolean(overlayCfg.stayVisible)}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, stayVisible: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block font-medium">Mantener siempre visible en partida</span>
                <span className="block text-[#8BA0B8]">
                  Si lo desactivas, se oculta solo al minuto 1:30 hasta que pulses el atajo.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={overlayCfg.liveBack}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, liveBack: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block font-medium">Nivel 2: Mi próximo back</span>
                <span className="block text-[#8BA0B8]">
                  Usa datos de tu partida en vivo. Está pendiente de confirmar con Riot.
                </span>
              </span>
            </label>
            <div>
              <span className="mb-1.5 block text-[13px] text-[#8BA0B8]">Posición rápida</span>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4" role="group" aria-label="Posición rápida del overlay">
                {([
                  ['bottom-left', 'Abajo izq.'],
                  ['bottom-right', 'Abajo der.'],
                  ['left-center', 'Izquierda'],
                  ['top-left', 'Arriba izq.'],
                ] as [OverlayAnchor, string][]).map(([anchor, label]) => (
                  <button
                    key={anchor}
                    type="button"
                    aria-pressed={overlayCfg.anchor === anchor}
                    onClick={() => setOverlayCfg({ ...overlayCfg, anchor })}
                    className={`min-h-[34px] rounded-[4px] border px-2 text-[13px] font-semibold transition ${
                      overlayCfg.anchor === anchor
                        ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
                        : 'border-[#1B2A3E] bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#8BA0B8]">Atajo global</span>
                <input
                  value={hotkeyInput}
                  onChange={(e) => {
                    const next = e.target.value;
                    setHotkeyInput(next);
                    const v = validateOverlayHotkey(next);
                    setHotkeyError(v.ok ? null : v.reason);
                  }}
                  placeholder="Alt+P"
                  className="min-h-[36px] w-full rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] text-[#F0F6FC]"
                />
                {hotkeyError && (
                  <p className="mt-1 text-[13px] text-[#FB7185]">{hotkeyError}</p>
                )}
              </label>
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#8BA0B8]">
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
                  className="mt-2 w-full accent-[#22D3EE]"
                />
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#8BA0B8]">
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
                          : 'border-[#1B2A3E] bg-[#0A111C] text-[#8BA0B8] hover:text-[#F0F6FC]'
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
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={overlayCfg.autoFocusChampSelect !== false}
                onChange={(e) =>
                  setOverlayCfg({ ...overlayCfg, autoFocusChampSelect: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block font-medium">Mostrar Prio encima de LoL en Champ Select</span>
                <span className="block text-[#8BA0B8]">
                  Pone Prio al frente al entrar a selección de campeón para elegir runas y hechizos, y se quita al empezar la partida.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={Boolean(overlayCfg.locked)}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, locked: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#22D3EE]"
              />
              <span>
                <span className="block font-medium">Bloquear posición del Mini-Overlay</span>
                <span className="block text-[#8BA0B8]">
                  Desactívalo para arrastrar el panel directamente dentro del juego agarrando su barra superior (⋮⋮).
                </span>
              </span>
            </label>

          {typeof window !== 'undefined' && window.prioDesktop && (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    void window.prioDesktop
                      ?.startOverlayPositioning()
                      .then((r) => setDesktopNotice(r.message))
                  }
                  className="min-h-[36px] rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] font-semibold text-[#F0F6FC] hover:border-[#8BA0B8]"
                >
                  Mover libremente en pantalla
                </button>
                <span className="text-[12px] text-[#8BA0B8]">
                  Arrastra el panel donde te quede más cómodo (incluso en partida) y pulsa Guardar.
                </span>
              </div>
            )}
          </div>

          {/* === CONECTAR ANDROID (QR · Wi-Fi Local) === */}
          <div className="space-y-3 border-t border-[#1B2A3E] pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[15px] font-semibold text-[#F0F6FC]">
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
                className={`min-h-[34px] rounded-[2px] px-3.5 text-[12px] font-bold uppercase disabled:opacity-50 ${
                  mobileStatus?.enabled
                    ? 'border border-[#FB7185] bg-[#24101A] text-[#FB7185]'
                    : 'hex-btn-primary'
                }`}
              >
                {mobileBusy ? '...' : mobileStatus?.enabled ? 'Apagar puente' : 'Activar QR Android'}
              </button>
            </div>

            {mobileStatus?.enabled && mobileStatus.url && (
              <div className="flex flex-wrap items-center gap-4 rounded-[2px] border border-[#22D3EE]/50 bg-[#070E18] p-3">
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

          {typeof window !== 'undefined' && window.prioDesktop && (
            <div className="space-y-2.5 border-t border-[#1B2A3E] pt-4">
              <h3 className="text-[15px] font-semibold text-[#F0F6FC]">Aplicación de escritorio</h3>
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
              <div>
                <button
                  type="button"
                  onClick={() =>
                    void window.prioDesktop?.importPreviousData().then((r) => setDesktopNotice(r.message))
                  }
                  className="min-h-[36px] rounded-[4px] border border-[#1B2A3E] bg-[#0A111C] px-3 text-[13px] font-semibold text-[#F0F6FC] hover:border-[#8BA0B8]"
                >
                  Importar datos de una carpeta anterior
                </button>
              </div>
              {desktopNotice && (
                <p className="text-[13px] text-[#F0F6FC]">{desktopNotice}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-[#1B2A3E] px-5 py-4">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="hex-btn-ghost min-h-[38px] rounded-[2px] px-4 text-[13px] font-semibold"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="hex-btn-primary inline-flex min-h-[38px] items-center gap-1.5 rounded-[2px] px-5 text-[13px] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>

          <p className="text-[12px] leading-snug text-[#8BA0B8]">
            Prio no cuenta con el respaldo de Riot Games y no refleja las opiniones ni los puntos de vista de Riot Games ni de ninguna persona involucrada oficialmente en la producción o gestión de League of Legends. League of Legends y Riot Games son marcas comerciales o marcas registradas de Riot Games, Inc.
          </p>
        </div>
      </div>
    </div>
  );
}

import { Plus, RotateCcw, Save, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import type {
  ClientPhase,
  FlashKey,
  ImportPartsConfig,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de Prio"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-[#2C3437] bg-[#181D1F]">
        <div className="flex items-center justify-between border-b border-[#2C3437] px-5 py-4">
          <h2 className="text-[18px] font-semibold text-[#E9EEEC]">Ajustes de Prio</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[4px] border border-[#2C3437] text-[#9BA8A8] hover:text-[#E9EEEC]"
            aria-label="Cerrar ajustes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-[14px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Riot ID (Nombre#TAG)</span>
              <input
                value={summonerName}
                onChange={(e) => setSummonerName(e.target.value)}
                placeholder="TuNick#LAS"
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Región</span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RiotRegion)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Rol principal</span>
              <select
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value as Role)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Elo de referencia</span>
              <select
                value={targetElo}
                onChange={(e) => setTargetElo(e.target.value)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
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
              <span className="text-[13px] text-[#9BA8A8]">
                Riot API Key (opcional, para completar hasta 20 partidas)
              </span>
              {config.riotApiKeySet && !clearKey && (
                <button
                  type="button"
                  onClick={() => {
                    setClearKey(true);
                    setRiotApiKey('');
                  }}
                  className="text-[13px] font-semibold text-[#F0646A] hover:underline"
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
              className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
            />
            {clearKey && (
              <p className="mt-1 text-[13px] text-[#E9B949]">
                Se borrará tu clave al guardar.
              </p>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-[13px] text-[#9BA8A8]">Carpeta de instalación de LoL</span>
            <input
              value={lolInstallPath}
              onChange={(e) => setLolInstallPath(e.target.value)}
              className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-[13px] text-[#9BA8A8]">Tu champion pool</span>
            <div className="mb-2 flex flex-wrap gap-2">
              {pool.map((c) => (
                <span
                  key={c}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[4px] border border-[#2C3437] bg-[#101314] px-2.5 text-[13px] text-[#E9EEEC]"
                >
                  {c}
                  <button
                    type="button"
                    onClick={() => removeChamp(c)}
                    className="text-[#9BA8A8] hover:text-[#E9EEEC]"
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
                className="min-h-[38px] flex-1 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              />
              <button
                type="button"
                onClick={addChamp}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
              >
                <Plus className="h-4 w-4" /> Añadir
              </button>
            </div>
          </div>

          {/* Destello D / F y hechizos iniciales */}
          <div className="space-y-3 border-t border-[#2C3437] pt-4">
            <h3 className="text-[15px] font-semibold text-[#E9EEEC]">Hechizos y tecla de Destello</h3>
            <div className="flex flex-wrap items-center gap-3">
              <img
                src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                alt="Destello"
                className="h-9 w-9 rounded-[4px] border border-[#2C3437] object-cover"
              />
              <span className="text-[13px] text-[#9BA8A8]">
                {flashKey ? 'Tu tecla de Destello:' : '¿En qué tecla usas Destello?'}
              </span>
              <div className="inline-flex overflow-hidden rounded-[4px] border border-[#2C3437]" role="group" aria-label="Tecla de Destello">
                {(['D', 'F'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={flashKey === k}
                    onClick={() => setFlashKey(k)}
                    className={`min-h-[34px] min-w-[40px] px-3 text-[13px] font-bold transition ${
                      flashKey === k
                        ? 'bg-[#E9EEEC] text-[#101314]'
                        : 'bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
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
                  <div key={r.value} className="flex items-center justify-between gap-2 rounded-[4px] border border-[#2C3437] bg-[#101314] px-2.5 py-2">
                    <span className="text-[13px] font-medium text-[#E9EEEC]">{r.label}</span>
                    <div className="flex items-center gap-1.5">
                      <select
                        value={pair[0]}
                        onChange={(e) => {
                          const nextFirst = Number(e.target.value);
                          if (nextFirst === pair[1]) return;
                          setSpellsByRole({ ...spellsByRole, [r.value]: [nextFirst, pair[1]] });
                        }}
                        className="rounded-[3px] border border-[#2C3437] bg-[#181D1F] px-1.5 py-1 text-[13px] text-[#E9EEEC]"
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
                        className="rounded-[3px] border border-[#2C3437] bg-[#181D1F] px-1.5 py-1 text-[13px] text-[#E9EEEC]"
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
            <p className="text-[13px] text-[#9BA8A8]">
              Valores iniciales configurables por rol; puedes cambiarlos cuando quieras.
            </p>
          </div>

          {/* Preparación automática */}
          <div className="space-y-2.5 border-t border-[#2C3437] pt-4">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={autoImportOnLock}
                onChange={(e) => setAutoImportOnLock(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block text-[14px] font-semibold text-[#E9EEEC]">
                  Preparación automática al fijar campeón
                </span>
                <span className="block text-[13px] text-[#9BA8A8]">
                  Al fijar tu campeón, Prio prepara runas, hechizos y tienda. Nunca elige ni banea por ti.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap gap-4 pl-6 text-[13px] text-[#E9EEEC]">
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
                    className="h-4 w-4 accent-[#E9EEEC]"
                  />
                  {label}
                </label>
              ))}
            </div>
          </div>

          {/* Tienda de LoL (Sets de ítems) */}
          <div className="space-y-2 border-t border-[#2C3437] pt-4">
            <h3 className="text-[15px] font-semibold text-[#E9EEEC]">Tienda de LoL (sets de ítems)</h3>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => void onRestoreItemSets().then((r) => setItemSetNotice(r.message))}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Restaurar mis sets de ítems
              </button>
              <button
                type="button"
                onClick={() => void onRemovePrioItemSet().then((r) => setItemSetNotice(r.message))}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#F0646A] hover:border-[#F0646A]"
              >
                <Trash2 className="h-3.5 w-3.5" /> Quitar el set de Prio
              </button>
            </div>
            {itemSetNotice && (
              <p className="text-[13px] text-[#E9EEEC]">{itemSetNotice}</p>
            )}
          </div>

          {/* Mini-Overlay sobre LoL */}
          <div className="space-y-3 border-t border-[#2C3437] pt-4">
            <h3 className="text-[15px] font-semibold text-[#E9EEEC]">Mini-Overlay sobre LoL</h3>
            {overlayHint?.needsBorderless && (
              <p className="border-l-2 border-[#E9B949] pl-3 text-[13px] text-[#E9EEEC]">
                Para ver el overlay, en LoL ve a Ajustes → Video → Modo de ventana → Sin bordes.
              </p>
            )}
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={overlayCfg.tabHudEnabled ?? true}
                onChange={(e) =>
                  setOverlayCfg({ ...overlayCfg, tabHudEnabled: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block font-medium">Panel táctico al mantener Tab</span>
                <span className="block text-[#9BA8A8]">
                  Muestra estrategias para remontar/cerrar, sinergias aliadas y contramedidas alrededor del marcador de LoL solo mientras mantienes Tab.
                </span>
              </span>
            </label>
            <div className="flex flex-wrap items-center gap-2 pl-6">
              <span className="text-[12px] text-[#9BA8A8]">Modo del panel Tab:</span>
              <div className="inline-flex overflow-hidden rounded-[4px] border border-[#2C3437]" role="group" aria-label="Modo del panel Tab">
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
                        ? 'bg-[#E9EEEC] text-[#101314]'
                        : 'bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2 pl-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[12px] text-[#9BA8A8]">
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
                          ? 'border-[#E9EEEC] bg-[#E9EEEC] text-[#101314]'
                          : 'border-[#2C3437] bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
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
                  className="flex-1 accent-[#E9EEEC]"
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
                    className="shrink-0 rounded-[4px] border border-[#2C3437] bg-[#101314] px-2.5 py-1 text-[12px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
                  >
                    Vista previa (5 s)
                  </button>
                )}
              </div>
            </div>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={overlayCfg.enabled}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, enabled: e.target.checked })}
                className="h-4 w-4 accent-[#E9EEEC]"
              />
              Activar Mini-Overlay
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={Boolean(overlayCfg.stayVisible)}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, stayVisible: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block font-medium">Mantener siempre visible en partida</span>
                <span className="block text-[#9BA8A8]">
                  Si lo desactivas, se oculta solo al minuto 1:30 hasta que pulses el atajo.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={overlayCfg.liveBack}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, liveBack: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block font-medium">Nivel 2: Mi próximo back</span>
                <span className="block text-[#9BA8A8]">
                  Usa datos de tu partida en vivo. Está pendiente de confirmar con Riot.
                </span>
              </span>
            </label>
            <div>
              <span className="mb-1.5 block text-[13px] text-[#9BA8A8]">Posición rápida</span>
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
                        ? 'border-[#E9EEEC] bg-[#E9EEEC] text-[#101314]'
                        : 'border-[#2C3437] bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#9BA8A8]">Atajo global</span>
                <input
                  value={hotkeyInput}
                  onChange={(e) => {
                    const next = e.target.value;
                    setHotkeyInput(next);
                    const v = validateOverlayHotkey(next);
                    setHotkeyError(v.ok ? null : v.reason);
                  }}
                  placeholder="Alt+P"
                  className="min-h-[36px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] text-[#E9EEEC]"
                />
                {hotkeyError && (
                  <p className="mt-1 text-[13px] text-[#F0646A]">{hotkeyError}</p>
                )}
              </label>
              <label className="block">
                <span className="mb-1 block text-[13px] text-[#9BA8A8]">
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
                  className="mt-2 w-full accent-[#E9EEEC]"
                />
              </label>
            </div>
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[13px] text-[#9BA8A8]">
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
                          ? 'border-[#E9EEEC] bg-[#E9EEEC] text-[#101314]'
                          : 'border-[#2C3437] bg-[#101314] text-[#9BA8A8] hover:text-[#E9EEEC]'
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
                className="w-full accent-[#E9EEEC]"
              />
            </div>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={overlayCfg.autoFocusChampSelect !== false}
                onChange={(e) =>
                  setOverlayCfg({ ...overlayCfg, autoFocusChampSelect: e.target.checked })
                }
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block font-medium">Mostrar Prio encima de LoL en Champ Select</span>
                <span className="block text-[#9BA8A8]">
                  Pone Prio al frente al entrar a selección de campeón para elegir runas y hechizos, y se quita al empezar la partida.
                </span>
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2 text-[13px] text-[#E9EEEC]">
              <input
                type="checkbox"
                checked={Boolean(overlayCfg.locked)}
                onChange={(e) => setOverlayCfg({ ...overlayCfg, locked: e.target.checked })}
                className="mt-0.5 h-4 w-4 accent-[#E9EEEC]"
              />
              <span>
                <span className="block font-medium">Bloquear posición del Mini-Overlay</span>
                <span className="block text-[#9BA8A8]">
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
                  className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
                >
                  Mover libremente en pantalla
                </button>
                <span className="text-[12px] text-[#9BA8A8]">
                  Arrastra el panel donde te quede más cómodo (incluso en partida) y pulsa Guardar.
                </span>
              </div>
            )}
          </div>

          {typeof window !== 'undefined' && window.prioDesktop && (
            <div className="space-y-2.5 border-t border-[#2C3437] pt-4">
              <h3 className="text-[15px] font-semibold text-[#E9EEEC]">Aplicación de escritorio</h3>
              <label className="flex cursor-pointer items-center gap-2 text-[13px] text-[#E9EEEC]">
                <input
                  type="checkbox"
                  checked={autoLaunch}
                  onChange={(e) => {
                    const next = e.target.checked;
                    void window.prioDesktop?.setAutoLaunch(next).then(setAutoLaunch);
                  }}
                  className="h-4 w-4 accent-[#E9EEEC]"
                />
                Iniciar con Windows
              </label>
              <div>
                <button
                  type="button"
                  onClick={() =>
                    void window.prioDesktop?.importPreviousData().then((r) => setDesktopNotice(r.message))
                  }
                  className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
                >
                  Importar datos de una carpeta anterior
                </button>
              </div>
              {desktopNotice && (
                <p className="text-[13px] text-[#E9EEEC]">{desktopNotice}</p>
              )}
            </div>
          )}
        </div>

        <div className="space-y-3 border-t border-[#2C3437] px-5 py-4">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-[4px] border border-[#2C3437] px-4 text-[14px] font-semibold text-[#9BA8A8] hover:text-[#E9EEEC]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[4px] bg-[#E9EEEC] px-4 text-[14px] font-semibold text-[#101314] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>

          <p className="text-[13px] leading-snug text-[#9BA8A8]">
            Prio no cuenta con el respaldo de Riot Games y no refleja las opiniones ni los puntos de vista de Riot Games ni de ninguna persona involucrada oficialmente en la producción o gestión de League of Legends. League of Legends y Riot Games son marcas comerciales o marcas registradas de Riot Games, Inc.
          </p>
        </div>
      </div>
    </div>
  );
}

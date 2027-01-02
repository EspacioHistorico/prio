import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  ChampionCatalogEntry,
  ChampSelectState,
  DraftAnalysisResult,
  DraftRecommendation,
  FlashKey,
  ImportPartsConfig,
  LoadoutExecutionState,
  LoadoutPart,
  LoadoutPreview,
  Role,
  RunePagePayload,
} from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { GameModesCockpit, type DraftGameMode } from './GameModesCockpit';
import { PrioritySlab } from './PrioritySlab';
import { ProBuildsCockpit } from './ProBuildsCockpit';

interface DraftViewProps {
  champSelect: ChampSelectState | null;
  draftAnalysis: DraftAnalysisResult | null;
  zenMode: boolean;
  flashKey: FlashKey;
  autoImportOnLock: boolean;
  importParts: ImportPartsConfig;
  patchVersion: string;
  loadout: LoadoutExecutionState | null;
  onImportRunes: (runePage: RunePagePayload) => void;
  onHoverChampion?: (championId: number, championName: string) => void;
  onPrepareLoadout: (parts: LoadoutPart[]) => void;
  onFetchLoadoutPreview: () => Promise<LoadoutPreview | null>;
  onChangeFlashKey: (key: 'D' | 'F') => void;
  onToggleAutoImportOnLock: () => void;
  onToggleImportPart: (part: LoadoutPart) => void;
  onSelectVariant?: (championId: number, variantId: string) => void;
  onSelectRole?: (role: Role) => void;
  onSelectEnemy?: (championId: number | null) => void;
  onImportSpells?: () => void;
  onSyncPool?: () => void;
  onFetchChampionsCatalog?: () => Promise<ChampionCatalogEntry[]>;
  onFetchChampionBuilds?: (
    championRef: string | number,
    opts?: { role?: Role; enemy?: string | number | null; variant?: string | null }
  ) => Promise<{
    recommendation: DraftRecommendation;
    role: Role;
    enemyLaner: { champId: number; champName: string; championKey: string; iconUrl: string } | null;
  } | null>;
  lcuConnected?: boolean;
  summonerDisplay?: string;
  clientPhase?: string;
  topMasteryChampions?: string[];
  externalChampRequest?: { championKey: string; role: Role; seq: number } | null;
  onExplorerChampChange?: (championKey: string | null, role?: Role) => void;
  busy: boolean;
}

const ROLE_LABEL: Record<Role, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

const ROLE_SHORT: [Role, string][] = [
  ['TOP', 'Top'],
  ['JUNGLE', 'Jg'],
  ['MIDDLE', 'Mid'],
  ['BOTTOM', 'ADC'],
  ['UTILITY', 'Supp'],
];

type DraftStage = 'ban' | 'pick' | 'build';

export function DraftView({
  champSelect,
  draftAnalysis,
  zenMode,
  flashKey,
  autoImportOnLock,
  importParts,
  patchVersion,
  loadout,
  onImportRunes,
  onHoverChampion,
  onPrepareLoadout,
  onFetchLoadoutPreview,
  onChangeFlashKey,
  onToggleAutoImportOnLock,
  onToggleImportPart,
  onSelectVariant,
  onSelectRole,
  onSelectEnemy,
  onImportSpells,
  onSyncPool,
  onFetchChampionsCatalog,
  onFetchChampionBuilds,
  lcuConnected,
  summonerDisplay,
  clientPhase,
  topMasteryChampions,
  externalChampRequest,
  onExplorerChampChange,
  busy,
}: DraftViewProps) {
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [preview, setPreview] = useState<LoadoutPreview | null>(null);
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'AD' | 'AP' | 'CC'>('ALL');
  const [draftMode, setDraftMode] = useState<DraftGameMode>('classic');
  const [copiedChat, setCopiedChat] = useState(false);
  const [manualStage, setManualStage] = useState<DraftStage | null>(null);
  const prevAutoStageRef = useRef<DraftStage | null>(null);
  const prevSessionKeyRef = useRef<string | null>(null);
  const prevMyTurnKeyRef = useRef<string>('');

  // === Explorador Universal de 173 campeones ===
  const [catalog, setCatalog] = useState<ChampionCatalogEntry[]>([]);
  const [champSearch, setChampSearch] = useState('');
  const [pickerOpen, setPickerOpen] = useState(false);
  const [explorerRef, setExplorerRef] = useState<string | null>(null);
  const [explorerRole, setExplorerRole] = useState<Role>('TOP');
  const [explorerEnemy, setExplorerEnemy] = useState<string | null>(null);
  const [explorerBuildId, setExplorerBuildId] = useState<string | null>(null);
  const [explorerData, setExplorerData] = useState<{
    recommendation: DraftRecommendation;
    role: Role;
    enemyLaner: { champId: number; champName: string; championKey: string; iconUrl: string } | null;
  } | null>(null);

  useEffect(() => {
    if (!onFetchChampionsCatalog) return;
    let cancelled = false;
    void onFetchChampionsCatalog().then((list) => {
      if (!cancelled) setCatalog(list);
    });
    return () => {
      cancelled = true;
    };
  }, [onFetchChampionsCatalog]);

  const inChampSelect = Boolean(
    champSelect &&
      draftAnalysis &&
      (draftAnalysis.lockedPick || draftAnalysis.recommendations.length > 0)
  );

  const autoStage: DraftStage = useMemo(() => {
    if (!champSelect || !draftAnalysis) return 'pick';
    if (
      Boolean(draftAnalysis.lockedPick) ||
      Boolean(champSelect.playerLock?.locked) ||
      champSelect.subPhase === 'FINALIZATION'
    ) {
      return 'build';
    }
    if (champSelect.myTurnType === 'ban' || champSelect.subPhase === 'BAN') return 'ban';
    if (champSelect.myTurnType === 'pick' || champSelect.subPhase === 'PICK') return 'pick';
    if (champSelect.subPhase === 'PLANNING') {
      const hasBans = (draftAnalysis.recommendedBans?.length ?? 0) > 0;
      const hasEnemyPicked = champSelect.enemies.some((e) => e.championId > 0);
      return hasBans && !hasEnemyPicked ? 'ban' : 'pick';
    }
    return 'pick';
  }, [champSelect, draftAnalysis]);

  useEffect(() => {
    if (!inChampSelect) {
      prevAutoStageRef.current = null;
      prevSessionKeyRef.current = null;
      prevMyTurnKeyRef.current = '';
      setManualStage(null);
      return;
    }
    const sessionKey = champSelect?.sessionKey ?? null;
    const sessionChanged = prevSessionKeyRef.current !== sessionKey;
    const stageChanged =
      prevAutoStageRef.current !== null && prevAutoStageRef.current !== autoStage;
    const turnKey = champSelect?.isMyTurn
      ? `${champSelect.myTurnType || 'turn'}-${autoStage}`
      : '';
    const myTurnJustStarted = Boolean(turnKey) && turnKey !== prevMyTurnKeyRef.current;

    prevSessionKeyRef.current = sessionKey;
    prevAutoStageRef.current = autoStage;
    prevMyTurnKeyRef.current = turnKey;

    if (sessionChanged || stageChanged || myTurnJustStarted) {
      setManualStage(null);
      if (sessionChanged || autoStage === 'build' || (stageChanged && autoStage === 'pick')) {
        setExplorerRef(null);
      }
      if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    }
  }, [inChampSelect, autoStage, champSelect?.sessionKey, champSelect?.isMyTurn, champSelect?.myTurnType]);

  const activeStage: DraftStage = manualStage ?? autoStage;

  // Al salir de Champ Select, abrir un campeón por defecto en el explorador
  useEffect(() => {
    if (!inChampSelect && !explorerRef) {
      setExplorerRef(topMasteryChampions?.[0] || 'Teemo');
    }
  }, [inChampSelect, explorerRef, topMasteryChampions]);

  useEffect(() => {
    if (!externalChampRequest) return;
    setExplorerRef(externalChampRequest.championKey);
    setExplorerRole(externalChampRequest.role);
    setExplorerBuildId(null);
  }, [externalChampRequest?.seq]);

  useEffect(() => {
    if (!onFetchChampionBuilds || !explorerRef) {
      setExplorerData(null);
      return;
    }
    let cancelled = false;
    void onFetchChampionBuilds(explorerRef, {
      role: explorerRole,
      enemy: explorerEnemy,
      variant: explorerBuildId,
    }).then((res) => {
      if (!cancelled && res) setExplorerData(res);
    });
    return () => {
      cancelled = true;
    };
  }, [onFetchChampionBuilds, explorerRef, explorerRole, explorerEnemy, explorerBuildId, flashKey]);

  useEffect(() => {
    onExplorerChampChange?.(explorerRef, explorerRole);
  }, [explorerRef, explorerRole, onExplorerChampChange]);

  useEffect(() => {
    const endsAt = champSelect?.timerEndsAt;
    if (!endsAt) {
      setRemainingSec(champSelect?.timerRemainingSec ?? null);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [champSelect?.timerEndsAt, champSelect?.timerRemainingSec]);

  useEffect(() => {
    if (!champSelect || !draftAnalysis?.lockedPick) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    void onFetchLoadoutPreview().then((p) => {
      if (!cancelled) setPreview(p);
    });
    return () => {
      cancelled = true;
    };
  }, [
    champSelect?.sessionKey,
    draftAnalysis?.lockedPick?.champId,
    draftAnalysis?.lockedPick?.activeBuildId,
    draftAnalysis?.lockedPick?.variantId,
    flashKey,
    champSelect?.playerRole,
    champSelect?.enemies.length,
    onFetchLoadoutPreview,
  ]);

  const filteredChamps = useMemo(() => {
    const q = champSearch.trim().toLowerCase();
    if (!q) return catalog.slice(0, 24);
    return catalog
      .filter((c) => c.championName.toLowerCase().includes(q) || c.championKey.toLowerCase().includes(q))
      .slice(0, 24);
  }, [catalog, champSearch]);

  const openChampionInExplorer = (champKey: string, role?: Role) => {
    setExplorerRef(champKey);
    if (role) setExplorerRole(role);
    setExplorerBuildId(null);
    setPickerOpen(false);
    setChampSearch('');
  };

  // === MODO EXPLORADOR (Fuera de Champ Select o inspeccionando otro campeón) ===
  if (!inChampSelect || (explorerRef && !champSelect?.playerLock?.locked && explorerData && pickerOpen === false && !draftAnalysis)) {
    const activeRec = explorerData?.recommendation ?? null;
    const activeRole = explorerData?.role ?? explorerRole;
    const enemyLaner = explorerData?.enemyLaner ?? null;

    return (
      <div className="space-y-3">
        {/* Aviso compacto de estado LCU */}
        <div className="hex-panel flex flex-wrap items-center justify-between gap-2 rounded-[2px] px-3.5 py-2 text-[12px]">
          <p className="text-[#94ADC7]">
            {lcuConnected && summonerDisplay ? (
              <>
                <strong className="text-[#34D399]">● {summonerDisplay}</strong> · Fase: {clientPhase || 'Lobby'} · Explorador universal de los <strong className="text-[#F0F6FC]">173 campeones</strong>
              </>
            ) : (
              <>
                Explorador universal de <strong className="text-[#22D3EE]">173 campeones</strong> · Meta, Win Rate, Matchups y <strong className="text-[#E9B949]">Pro / OTP 100% desbloqueado</strong>
              </>
            )}
          </p>
          {lcuConnected && topMasteryChampions && topMasteryChampions.length > 0 && onSyncPool && (
            <button
              type="button"
              onClick={onSyncPool}
              disabled={busy}
              className="hex-btn-ghost rounded-[2px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
            >
              Sincronizar mis mains
            </button>
          )}
        </div>

        {/* Barra superior de búsqueda de campeón + rol + Flash */}
        <div className="hex-panel flex flex-wrap items-center justify-between gap-2.5 rounded-[2px] px-3.5 py-2.5">
          <div className="relative flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setPickerOpen((v) => !v)}
              className="flex min-h-[34px] items-center gap-2 rounded-[2px] border border-[#22D3EE]/60 bg-[#0B1828] px-3 text-[13px] font-bold text-[#F0F6FC]"
            >
              {activeRec && (
                <img
                  src={activeRec.iconUrl}
                  alt={activeRec.champName}
                  className="h-5 w-5 rounded-[2px] object-cover"
                />
              )}
              <span>{activeRec?.champName || explorerRef || 'Elegir campeón'}</span>
              <span className="text-[#22D3EE]">▾</span>
            </button>

            {pickerOpen && (
              <div className="absolute left-0 top-10 z-40 w-[310px] rounded-[2px] border border-[#22D3EE]/60 bg-[#070E18] p-2 shadow-2xl">
                <input
                  type="text"
                  autoFocus
                  value={champSearch}
                  onChange={(e) => setChampSearch(e.target.value)}
                  placeholder="Buscar entre 173 campeones..."
                  className="mb-2 w-full rounded-[2px] border border-[#1E3048] bg-[#050910] px-2.5 py-1.5 text-[12px] text-[#F0F6FC] outline-none focus:border-[#22D3EE]"
                />
                <div className="grid max-h-[260px] grid-cols-2 gap-1 overflow-y-auto">
                  {filteredChamps.map((c) => (
                    <button
                      key={c.championKey}
                      type="button"
                      onClick={() => openChampionInExplorer(c.championKey, c.roles[0])}
                      className="flex items-center gap-2 rounded-[2px] border border-transparent px-2 py-1 text-left text-[11.5px] text-[#D6E2F0] hover:border-[#22D3EE]/50 hover:bg-[#0C2234]"
                    >
                      <img src={c.iconUrl} alt={c.championName} className="h-5 w-5 rounded-[2px] object-cover" />
                      <span className="truncate">{c.championName}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#050910]">
              {ROLE_SHORT.map(([r, label]) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setExplorerRole(r);
                    setExplorerBuildId(null);
                  }}
                  className={`min-h-[30px] px-2 text-[11px] font-bold uppercase ${
                    activeRole === r
                      ? 'bg-[#22D3EE] text-[#050910]'
                      : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {/* Rival opcional rápido */}
            <select
              aria-label="Rival de línea"
              value={explorerEnemy || ''}
              onChange={(e) => setExplorerEnemy(e.target.value || null)}
              className="min-h-[30px] rounded-[2px] border border-[#1E3048] bg-[#050910] px-2 text-[11.5px] font-semibold text-[#D6E2F0] outline-none focus:border-[#FB7185]"
            >
              <option value="">vs Sin rival específico</option>
              {catalog.map((c) => (
                <option key={`en-${c.championKey}`} value={c.championKey}>
                  vs {c.championName}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-3 text-[12px]">
            <div className="inline-flex overflow-hidden rounded-[3px] border border-[#1E3048] bg-[#050910]" role="group" aria-label="Modo de juego">
              {([
                ['classic', 'Grieta'],
                ['aram', 'ARAM'],
                ['arena', 'Arena'],
              ] as [DraftGameMode, string][]).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  aria-pressed={draftMode === m}
                  onClick={() => setDraftMode(m)}
                  className={`min-h-[26px] px-2.5 text-[11px] font-bold uppercase tracking-[0.05em] transition ${
                    draftMode === m
                      ? m === 'arena'
                        ? 'bg-[#C084FC] text-[#050910]'
                        : 'bg-[#22D3EE] text-[#050910]'
                      : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <span className="font-semibold text-[#94ADC7]">Destello:</span>
              {(['D', 'F'] as const).map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => onChangeFlashKey(k)}
                  className={`min-h-[26px] min-w-[28px] rounded-[2px] border text-[12px] font-bold ${
                    flashKey === k
                      ? 'border-[#E9B949] bg-[#E9B949] text-[#06090F]'
                      : 'border-[#1E3048] text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  {k}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Cockpit compacto de 3 columnas o modos ARAM / Arena */}
        {draftMode !== 'classic' && activeRec ? (
          <GameModesCockpit
            championKey={activeRec.championKey}
            mode={draftMode}
            busy={busy}
            onImportRunes={onImportRunes}
          />
        ) : activeRec ? (
          <PrioritySlab
            label={
              enemyLaner
                ? `Explorador · ${activeRec.champName} vs ${enemyLaner.champName}`
                : `Explorador · ${activeRec.champName} (${ROLE_LABEL[activeRole]})`
            }
          >
            <ProBuildsCockpit
              recommendation={activeRec}
              patchVersion={patchVersion}
              busy={busy}
              isLockedInChampSelect={false}
              onSelectBuild={(_cid, buildId) => setExplorerBuildId(buildId)}
              onImportRunes={onImportRunes}
            />
          </PrioritySlab>
        ) : (
          <p className="hex-panel rounded-[2px] p-4 text-[13px] text-[#94ADC7]">
            Cargando builds de {explorerRef}...
          </p>
        )}
      </div>
    );
  }

  // === MODO CHAMP SELECT / DEMO ACTIVO (Flujo automático 1. Banear → 2. Elegir → 3. Runas y Build) ===
  const { compAnalysis, enemyCompAnalysis, detectedEnemyLaner, recommendations, lockedPick } =
    draftAnalysis!;
  const hoveredPick = draftAnalysis!.hoveredPick ?? null;
  const activeExplorerOverride = explorerRef && explorerData ? explorerData.recommendation : null;
  const isInspectingOther = Boolean(activeExplorerOverride && !lockedPick);
  const topPick = isInspectingOther
    ? activeExplorerOverride!
    : lockedPick ?? hoveredPick ?? recommendations[0];
  const isLockedSlab = Boolean(lockedPick && !isInspectingOther);
  const isHoveredSlab = Boolean(!lockedPick && hoveredPick && !isInspectingOther);
  const activeRole = preview?.role || champSelect!.playerRole;
  const pickedEnemies = champSelect!.enemies.filter((e) => e.championId > 0 || Boolean(e.championName));
  const recommendedBans = draftAnalysis!.recommendedBans || [];

  const canHover = Boolean(
    onHoverChampion &&
      champSelect!.isMyTurn &&
      typeof champSelect!.myActionId === 'number' &&
      (champSelect!.myTurnType === 'ban' || champSelect!.myTurnType === 'pick')
  );

  const goToStage = (step: DraftStage) => {
    setManualStage(step === autoStage ? null : step);
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const inspectChampionBuild = (champKey: string, role: Role = activeRole) => {
    openChampionInExplorer(champKey, role);
    setManualStage('build');
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const renderPersonal = (rec: DraftRecommendation, onSlab: boolean) => {
    if (!rec.personal) return null;
    if (zenMode && rec.personal.losses > rec.personal.wins) return null;
    return (
      <span className={`tabular-nums ${onSlab ? 'text-[#94ADC7]' : 'text-[#8BA0B8]'}`}>
        Tu récord: {rec.personal.wins}–{rec.personal.losses}
        {rec.personal.games >= 5 && rec.personal.winrate !== null
          ? ` (${Math.round(rec.personal.winrate * 100)}%)`
          : ''}
      </span>
    );
  };

  const renderEnemySelector = () => {
    if (pickedEnemies.length === 0 || !onSelectEnemy) return null;
    return (
      <div className="hex-panel flex flex-wrap items-center gap-2 rounded-[2px] px-3 py-2 text-[11.5px]">
        <span className="font-bold uppercase tracking-[0.08em] text-[#FB7185]">Rival de línea:</span>
        <button
          type="button"
          onClick={() => onSelectEnemy(null)}
          className={`rounded-[2px] border px-2 py-0.5 text-[10.5px] font-bold transition ${
            !draftAnalysis!.enemyLanerManual
              ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
              : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7] hover:text-[#F0F6FC]'
          }`}
        >
          Auto
        </button>
        {pickedEnemies.map((enemy, idx) => {
          const selected =
            Boolean(detectedEnemyLaner) &&
            ((enemy.championId > 0 && detectedEnemyLaner?.champId === enemy.championId) ||
              detectedEnemyLaner?.champName === enemy.championName);
          return (
            <button
              key={`vs-${enemy.championId || enemy.championName}-${idx}`}
              type="button"
              onClick={() => onSelectEnemy(enemy.championId > 0 ? enemy.championId : null)}
              className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-bold transition ${
                selected
                  ? 'border-[#FB7185] bg-[#FB7185] text-[#050910]'
                  : 'border-[#1E3048] bg-[#0B121E] text-[#D6E2F0] hover:border-[#FB7185]/60'
              }`}
            >
              vs {enemy.championName || `#${enemy.championId}`}
            </button>
          );
        })}
      </div>
    );
  };

  const renderWinProbability = () => {
    if (!draftAnalysis!.winProbability) return null;
    const wp = draftAnalysis!.winProbability!;
    return (
      <section
        aria-label="Probabilidad de victoria del draft"
        className="hex-panel rounded-[2px] px-3.5 py-2.5"
      >
        <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[11.5px]">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
              Tu equipo {wp.allyWinPct.toFixed(1)}%
            </span>
            <span className="text-[#8BA0B8]">vs</span>
            <span className="font-bold uppercase tracking-[0.08em] text-[#FB7185]">
              {wp.enemyWinPct.toFixed(1)}% Rival
            </span>
            <span className="hidden text-[#94ADC7] sm:inline">· {wp.summary}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(wp.lobbyChatText);
              setCopiedChat(true);
              setTimeout(() => setCopiedChat(false), 1800);
            }}
            className="hex-btn-ghost rounded-[2px] px-2 py-0.5 text-[10.5px] font-bold"
          >
            {copiedChat ? '¡Copiado!' : 'Copiar para chat'}
          </button>
        </div>
        <div className="flex h-2 overflow-hidden rounded-[1px] bg-[#050910]">
          <div className="bg-[#22D3EE] transition-all" style={{ width: `${wp.allyWinPct}%` }} />
          <div className="bg-[#FB7185] transition-all" style={{ width: `${wp.enemyWinPct}%` }} />
        </div>
        {wp.factors.length > 0 && (
          <div className="mt-1.5 flex flex-wrap gap-2 text-[10px]">
            {wp.factors.map((f) => (
              <span
                key={f.label}
                className={`rounded-[2px] border px-1.5 py-0.5 font-semibold ${
                  f.side === 'ally'
                    ? 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]'
                    : f.side === 'enemy'
                      ? 'border-[#FB7185]/40 bg-[#FB7185]/10 text-[#FB7185]'
                      : 'border-[#1B2A3E] text-[#8BA0B8]'
                }`}
              >
                {f.label}: {f.delta > 0 ? '+' : ''}{f.delta}%
              </span>
            ))}
          </div>
        )}
      </section>
    );
  };

  const renderDamageStrip = () => (
    <section className="hex-panel space-y-3 rounded-[2px] p-3.5" aria-label="Composición del equipo">
      <div className="grid gap-4 md:grid-cols-2">
        <div>
          <div className="mb-1 flex items-center justify-between text-[11px] font-bold tabular-nums">
            <span className="uppercase tracking-[0.08em] text-[#22D3EE]">Daño de tu equipo</span>
            <span>
              <span className="text-[#F97316]">AD {compAnalysis.adPct}%</span>
              <span className="mx-1 text-[#8BA0B8]">/</span>
              <span className="text-[#38BDF8]">AP {compAnalysis.apPct}%</span>
            </span>
          </div>
          <div className="flex h-2 overflow-hidden rounded-[1px] bg-[#06090F]">
            <div className="bg-[#F97316]" style={{ width: `${compAnalysis.adPct}%` }} />
            <div className="bg-[#38BDF8]" style={{ width: `${compAnalysis.apPct}%` }} />
          </div>
        </div>

        {enemyCompAnalysis && (
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px] font-bold tabular-nums">
              <span className="uppercase tracking-[0.08em] text-[#FB7185]">Daño del equipo rival</span>
              <span>
                <span className="text-[#F97316]">AD {enemyCompAnalysis.adPct}%</span>
                <span className="mx-1 text-[#8BA0B8]">/</span>
                <span className="text-[#38BDF8]">AP {enemyCompAnalysis.apPct}%</span>
              </span>
            </div>
            <div className="flex h-2 overflow-hidden rounded-[1px] bg-[#06090F]">
              <div className="bg-[#F97316]" style={{ width: `${enemyCompAnalysis.adPct}%` }} />
              <div className="bg-[#38BDF8]" style={{ width: `${enemyCompAnalysis.apPct}%` }} />
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const renderDraftBoard = () => {
    const board = draftAnalysis!.draftBoard;
    if (!board) return null;
    const renderIcons = (
      keyPrefix: string,
      items: { champId: number; champName: string; iconUrl: string; isPlayer?: boolean }[],
      banned?: boolean
    ) => {
      if (items.length === 0) {
        return <span className="text-[10px] text-[#6E859E]">—</span>;
      }
      const sizeCls = banned ? 'h-5 w-5 opacity-60 grayscale' : 'h-6 w-6';
      return items.map((c) => (
        <span key={`${keyPrefix}-${c.champId}`} className="relative" title={c.champName}>
          <img
            src={c.iconUrl}
            alt={c.champName}
            className={`${sizeCls} rounded-[2px] border object-cover ${
              c.isPlayer ? 'border-[#E9B949]' : 'border-[#1E3048]'
            }`}
          />
          {banned && (
            <span className="absolute inset-0 flex items-center justify-center text-[11px] font-black text-[#FB7185]">
              ✕
            </span>
          )}
        </span>
      ));
    };

    return (
      <section aria-label="Mesa del draft" className="hex-panel rounded-[2px] px-2.5 py-2">
        <div className="grid grid-cols-2 gap-2">
          <div className="space-y-1 border-r border-[#1B2A3E] pr-2">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#22D3EE]">
                Tu equipo
              </span>
              <div className="flex flex-wrap items-center justify-end gap-0.5">
                {renderIcons('ally', board.allyPicks)}
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
                Ban
              </span>
              <div className="flex flex-wrap items-center justify-end gap-0.5">
                {renderIcons('myban', board.myBans, true)}
              </div>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9.5px] font-bold uppercase tracking-[0.06em] text-[#FB7185]">
                Rivales
              </span>
              <div className="flex flex-wrap items-center justify-end gap-0.5">
                {renderIcons('enemy', board.enemyPicks)}
              </div>
            </div>
            <div className="flex items-center justify-between gap-1">
              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
                Ban
              </span>
              <div className="flex flex-wrap items-center justify-end gap-0.5">
                {renderIcons('theirban', board.theirBans, true)}
              </div>
            </div>
          </div>
        </div>
      </section>
    );
  };

  const stageOrder: DraftStage[] = ['ban', 'pick', 'build'];
  const autoStageIdx = stageOrder.indexOf(autoStage);

  const turnBanner = (() => {
    if (champSelect!.isMyTurn && champSelect!.myTurnType === 'ban') {
      return {
        tone: 'border-[#FB7185] bg-[#24101A] text-[#FB7185]',
        text: `▲ ¡Tu turno de banear! — Evita estos counters de ${ROLE_LABEL[activeRole]}`,
      };
    }
    if (champSelect!.isMyTurn && champSelect!.myTurnType === 'pick') {
      return {
        tone: 'border-[#22D3EE] bg-[#0B1E2E] text-[#22D3EE] animate-pulse',
        text: '◆ ¡Tu turno de elegir! — Elige entre tus mejores counters y mains abajo',
      };
    }
    if (autoStage === 'build') {
      return {
        tone: 'border-[#34D399]/60 bg-[#0B1E1A] text-[#34D399]',
        text: `✓ ${topPick.champName} fijado — Runas, Hechizos (Destello ${flashKey}) y Builds Pro listos`,
      };
    }
    if (autoStage === 'ban') {
      return {
        tone: 'border-[#E9B949]/60 bg-[#1B160C] text-[#E9B949]',
        text: 'Fase de baneo · Al terminar cambiará automáticamente a Elegir Campeón',
      };
    }
    return {
      tone: 'border-[#22D3EE]/45 bg-[#081523] text-[#94ADC7]',
      text: 'Fase de selección · Al fijar tu campeón abrirá Runas y Builds Pro',
    };
  })();

  const availableForRole = draftAnalysis!.availableForRole || [];
  const filteredAvailable = availableForRole.filter((rec) => {
    if (roleFilter === 'ALL') return true;
    if (roleFilter === 'AD') return rec.damageType === 'AD';
    if (roleFilter === 'AP') return rec.damageType === 'AP';
    return Boolean(rec.tags?.includes('frontline') || rec.tags?.includes('heavyCC'));
  });

  return (
    <div className="space-y-3">
      {/* === CABECERA COMPACTA SINCRONIZADA CON LOL (Paso 1 -> Paso 2 -> Paso 3) === */}
      <div className="hex-panel space-y-2.5 rounded-[2px] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[11.5px]">
            <span className="inline-flex items-center gap-1.5 rounded-[2px] border border-[#34D399]/40 bg-[#34D399]/10 px-2 py-0.5 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#34D399]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              Sincronizado con LoL
            </span>
            {onSelectRole ? (
              <div
                className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]"
                role="group"
                aria-label="Rol de partida"
              >
                {ROLE_SHORT.map(([r, label]) => {
                  const isActiveRole = activeRole === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      aria-pressed={isActiveRole}
                      onClick={() => onSelectRole(r)}
                      className={`min-h-[24px] px-2 text-[10.5px] font-bold uppercase tracking-[0.04em] transition ${
                        isActiveRole
                          ? 'bg-[#22D3EE] text-[#050910]'
                          : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span className="font-bold uppercase text-[#22D3EE]">{ROLE_LABEL[activeRole]}</span>
            )}
            {remainingSec !== null && remainingSec > 0 && (
              <span className="rounded-[2px] border border-[#E9B949]/45 bg-[#E9B949]/10 px-2 py-0.5 text-[11px] font-bold tabular-nums text-[#E9B949]">
                {remainingSec} s
              </span>
            )}
          </div>

          <div className="relative flex items-center gap-2">
            {manualStage !== null && manualStage !== autoStage && (
              <button
                type="button"
                onClick={() => {
                  setManualStage(null);
                  setExplorerRef(null);
                }}
                className="rounded-[2px] border border-[#22D3EE]/60 bg-[#0B2234] px-2.5 py-1 text-[10.5px] font-bold text-[#22D3EE] hover:bg-[#11314A]"
              >
                Volver al paso actual
              </button>
            )}
            {catalog.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={() => setPickerOpen((v) => !v)}
                  className="hex-btn-ghost rounded-[2px] px-2.5 py-1 text-[11px] font-bold"
                >
                  Buscar (173) ▾
                </button>
                {pickerOpen && (
                  <div className="absolute right-0 top-9 z-40 w-[300px] rounded-[2px] border border-[#22D3EE]/60 bg-[#070E18] p-2 shadow-2xl">
                    <input
                      type="text"
                      autoFocus
                      value={champSearch}
                      onChange={(e) => setChampSearch(e.target.value)}
                      placeholder="Buscar campeón..."
                      className="mb-2 w-full rounded-[2px] border border-[#1E3048] bg-[#050910] px-2.5 py-1.5 text-[12px] text-[#F0F6FC] outline-none focus:border-[#22D3EE]"
                    />
                    <div className="grid max-h-[240px] grid-cols-2 gap-1 overflow-y-auto">
                      {filteredChamps.map((c) => (
                        <button
                          key={c.championKey}
                          type="button"
                          onClick={() => inspectChampionBuild(c.championKey, c.roles[0])}
                          className="flex items-center gap-2 rounded-[2px] px-2 py-1 text-left text-[11.5px] text-[#D6E2F0] hover:bg-[#0C2234]"
                        >
                          <img src={c.iconUrl} alt={c.championName} className="h-5 w-5 rounded-[2px] object-cover" />
                          <span className="truncate">{c.championName}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Stepper interactivo de 3 pasos */}
        <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="Pasos de selección de campeones">
          {([
            {
              id: 'ban' as const,
              label: '1. Banear',
              activeCls: 'border-[#FB7185] bg-[#FB7185]/18 text-[#FB7185]',
            },
            {
              id: 'pick' as const,
              label: '2. Elegir Campeón',
              activeCls: 'border-[#22D3EE] bg-[#22D3EE]/18 text-[#22D3EE]',
            },
            {
              id: 'build' as const,
              label: '3. Runas y Build',
              activeCls: 'border-[#34D399] bg-[#34D399]/18 text-[#34D399]',
            },
          ]).map((step, idx) => {
            const isActive = activeStage === step.id;
            const isDone = idx < autoStageIdx;
            return (
              <button
                key={step.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => goToStage(step.id)}
                className={`flex min-h-[34px] items-center justify-center gap-1.5 rounded-[2px] border px-2 text-[11px] font-bold uppercase tracking-[0.04em] transition sm:text-[12px] ${
                  isActive
                    ? step.activeCls
                    : isDone
                      ? 'border-[#34D399]/35 bg-[#091815] text-[#34D399]/90 hover:border-[#34D399]/60'
                      : 'border-[#1B2A3E] bg-[#060B14] text-[#8BA0B8] hover:border-[#334A66] hover:text-[#F0F6FC]'
                }`}
              >
                {isDone && <span aria-hidden="true">✓</span>}
                <span className="truncate">{step.label}</span>
              </button>
            );
          })}
        </div>

        {/* Banner de turno en vivo */}
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-3 py-1.5 text-[11.5px] font-bold uppercase tracking-[0.05em] ${turnBanner.tone}`}
        >
          <span>{turnBanner.text}</span>
          {remainingSec !== null && remainingSec > 0 && (
            <span className="tabular-nums text-[#F0F6FC]">{remainingSec} s</span>
          )}
        </div>
      </div>

      {renderDraftBoard()}

      {/* === PASO 1: BANEAR === */}
      {activeStage === 'ban' && (
        <>
          <section
            aria-label="Mejores baneos recomendados"
            className="hex-panel rounded-[2px] border-t-2 border-t-[#FB7185] p-3.5"
          >
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#FB7185]">
                Mejores baneos · {ROLE_LABEL[activeRole]}
              </h3>
              <span className="text-[11px] text-[#94ADC7]">
                Counters directos a tus mains + amenazas meta del rol
              </span>
            </div>
            {recommendedBans.length > 0 ? (
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {recommendedBans.map((ban) => (
                  <div
                    key={ban.champId}
                    className={`rounded-[2px] border p-2.5 ${
                      ban.tag === 'COUNTER A TU PICK'
                        ? 'border-[#FB7185]/65 bg-[#1A0D16]/90'
                        : 'border-[#1B2A3E] bg-[#0B121E]/90'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <img
                        src={ban.iconUrl}
                        alt={ban.champName}
                        className="h-10 w-10 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-bold text-[#F0F6FC]">{ban.champName}</p>
                        <p
                          className={`text-[9.5px] font-bold uppercase ${
                            ban.tag === 'COUNTER A TU PICK' ? 'text-[#FB7185]' : 'text-[#E9B949]'
                          }`}
                        >
                          {ban.tag === 'COUNTER A TU PICK' ? 'Counter a tu pick' : 'Meta OP'}
                        </p>
                      </div>
                    </div>
                    {ban.reason && (
                      <p className="mt-1.5 text-[10.5px] leading-snug text-[#94ADC7]">{ban.reason}</p>
                    )}
                    {canHover && champSelect!.myTurnType === 'ban' && (
                      <button
                        type="button"
                        onClick={() => onHoverChampion!(ban.champId, ban.champName)}
                        className="mt-2 w-full rounded-[2px] border border-[#FB7185] bg-[#FB7185]/15 px-2 py-1 text-[11px] font-bold uppercase text-[#FB7185] hover:bg-[#FB7185]/30"
                      >
                        Marcar ban en LoL
                      </button>
                    )}
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-[12px] text-[#94ADC7]">
                Sin baneos urgentes detectados para {ROLE_LABEL[activeRole]}.
              </p>
            )}
          </section>

          {/* Tira compacta de próximos picks si quedan libres */}
          {recommendations.length > 0 && (
            <section className="hex-panel rounded-[2px] p-3" aria-label="Tus 3 mejores picks si quedan libres">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-[11.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  Tus 3 mejores picks si quedan libres
                </h3>
                <button
                  type="button"
                  onClick={() => goToStage('pick')}
                  className="hex-btn-ghost rounded-[2px] px-2.5 py-1 text-[11px] font-bold text-[#22D3EE]"
                >
                  Ir a elegir →
                </button>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {recommendations.slice(0, 3).map((rec, idx) => (
                  <button
                    key={rec.champId}
                    type="button"
                    onClick={() => goToStage('pick')}
                    className="hex-panel-interactive flex items-center gap-2.5 rounded-[2px] p-2 text-left"
                  >
                    <img
                      src={rec.iconUrl}
                      alt={rec.champName}
                      className="h-9 w-9 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-bold text-[#F0F6FC]">
                        <span className="mr-1 text-[#22D3EE]">#{idx + 1}</span>
                        {rec.champName}
                      </p>
                      <p className="text-[10.5px] font-semibold text-[#E9B949] tabular-nums">
                        Encaje {rec.score}/100{rec.counterVs ? ` · Counter vs ${rec.counterVs.enemyName}` : ''}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {renderWinProbability()}
          {renderDamageStrip()}
        </>
      )}

      {/* === PASO 2: ELEGIR CAMPEÓN (ARRIBA DEL TODO, CERO SCROLL) === */}
      {activeStage === 'pick' && (
        <>
          {renderEnemySelector()}

          {hoveredPick && !lockedPick && (
            <div className="hex-panel flex flex-wrap items-center justify-between gap-2.5 rounded-[2px] border border-[#22D3EE]/60 bg-[#0A1E2E]/90 px-3.5 py-2.5">
              <div className="flex items-center gap-2.5">
                <img
                  src={hoveredPick.iconUrl}
                  alt={hoveredPick.champName}
                  className="h-10 w-10 rounded-[2px] border border-[#22D3EE]/60 object-cover"
                />
                <div>
                  <p className="text-[12.5px] font-bold text-[#F0F6FC]">
                    Preseleccionado en LoL: <span className="text-[#22D3EE]">{hoveredPick.champName}</span>{' '}
                    <span className="text-[#E9B949] tabular-nums">({hoveredPick.score}/100)</span>
                  </p>
                  <p className="text-[11px] text-[#94ADC7]">
                    {hoveredPick.counterVs
                      ? `Counter vs ${hoveredPick.counterVs.enemyName} · `
                      : ''}
                    {hoveredPick.runePage.keystoneName} · {hoveredPick.buildCatalog?.length || 0} builds Pro/OTP
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setExplorerRef(null);
                  goToStage('build');
                }}
                className="hex-btn-primary rounded-[2px] px-3 py-1.5 text-[11.5px] font-bold"
              >
                Ver sus Runas y Builds Pro →
              </button>
            </div>
          )}

          {/* Bloque principal arriba del todo: Recomendaciones */}
          <section
            aria-label={`Campeones recomendados para elegir en ${ROLE_LABEL[activeRole]}`}
            className="hex-panel rounded-[2px] border-t-2 border-t-[#22D3EE] p-3.5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-[13.5px] font-bold uppercase tracking-[0.06em] text-[#22D3EE]">
                  Campeones recomendados para elegir · {ROLE_LABEL[activeRole]}
                </h2>
                <p className="text-[11px] text-[#94ADC7]">
                  {detectedEnemyLaner
                    ? `Ordenados contra ${detectedEnemyLaner.champName}, tu pool y el balance de tu equipo`
                    : 'Ordenados según tu pool, sinergia de equipo y meta actual'}
                </p>
              </div>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-3">
              {recommendations.map((rec, idx) => (
                <article
                  key={rec.champId}
                  className={`flex flex-col justify-between rounded-[2px] border p-3 ${
                    idx === 0
                      ? 'border-[#22D3EE]/70 bg-[#0A1A29]/95 shadow-[0_0_24px_-14px_rgba(34,211,238,0.6)]'
                      : 'border-[#1E3048] bg-[#08121E]/95'
                  }`}
                >
                  <div>
                    <div className="flex items-start gap-2.5">
                      <img
                        src={rec.iconUrl}
                        alt={rec.champName}
                        className="h-12 w-12 shrink-0 rounded-[3px] border border-[#22D3EE]/45 object-cover"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${
                              idx === 0
                                ? 'bg-[#22D3EE] text-[#050910]'
                                : 'bg-[#1B2A3E] text-[#94ADC7]'
                            }`}
                          >
                            {idx === 0 ? '#1 Mejor Pick' : `#${idx + 1}`}
                          </span>
                          <span className="text-[11px] font-bold text-[#E9B949] tabular-nums">
                            {rec.score}/100
                          </span>
                        </div>
                        <h3 className="mt-0.5 truncate font-display text-[22px] font-bold leading-tight text-[#F0F6FC]">
                          {rec.champName}
                        </h3>
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap gap-1">
                      {rec.counterVs && (
                        <span className="rounded-[2px] border border-[#34D399]/60 bg-[#34D399]/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#34D399]">
                          Counter vs {rec.counterVs.enemyName}
                        </span>
                      )}
                      {rec.inUserPool && (
                        <span className="rounded-[2px] border border-[#E9B949]/50 bg-[#E9B949]/15 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#E9B949]">
                          Tu Main
                        </span>
                      )}
                    </div>

                    <p className="mt-2 text-[11.5px] leading-snug text-[#D6E2F0]">
                      {rec.rationale || rec.teamNeedFilled}
                    </p>
                    <p className="mt-1.5 text-[10.5px] text-[#94ADC7]">
                      {rec.runePage.keystoneName} · {rec.buildCatalog?.length || 0} builds Pro/OTP
                    </p>
                    <div className="mt-0.5 text-[10.5px]">{renderPersonal(rec, false)}</div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {canHover && champSelect!.myTurnType === 'pick' && (
                      <button
                        type="button"
                        onClick={() => onHoverChampion!(rec.champId, rec.champName)}
                        className="min-h-[30px] w-full rounded-[2px] border border-[#22D3EE] bg-[#22D3EE]/15 px-2 text-[11px] font-bold uppercase text-[#22D3EE] hover:bg-[#22D3EE]/30"
                      >
                        Marcar en LoL
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => inspectChampionBuild(rec.championKey, activeRole)}
                      className="hex-btn-primary min-h-[30px] flex-1 rounded-[2px] px-2 text-[11px] font-bold"
                    >
                      Ver Runas y Builds
                    </button>
                    <button
                      type="button"
                      onClick={() => onImportRunes(rec.runePage)}
                      disabled={busy}
                      className="hex-btn-ghost min-h-[30px] rounded-[2px] px-2.5 text-[11px] font-semibold disabled:opacity-50"
                    >
                      Importar
                    </button>
                  </div>
                </article>
              ))}
            </div>
          </section>

          {/* Más campeones disponibles para el rol con filtros AD / AP / Tank/CC */}
          {availableForRole.length > 0 && (
            <section
              aria-label={`Más campeones disponibles para ${ROLE_LABEL[activeRole]}`}
              className="hex-panel rounded-[2px] p-3.5"
            >
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-baseline gap-2">
                  <h3 className="text-[12.5px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
                    Más campeones disponibles para {ROLE_LABEL[activeRole]}
                  </h3>
                  <span className="text-[11px] text-[#8BA0B8] tabular-nums">
                    {filteredAvailable.length} sin baneados ni elegidos
                  </span>
                </div>
                <div className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]" role="group">
                  {([
                    ['ALL', 'Todos'],
                    ['AD', 'AD'],
                    ['AP', 'AP'],
                    ['CC', 'Tank/CC'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={roleFilter === key}
                      onClick={() => setRoleFilter(key)}
                      className={`min-h-[26px] px-2 text-[11px] font-bold ${
                        roleFilter === key
                          ? 'bg-[#22D3EE] text-[#050910]'
                          : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAvailable.map((rec) => (
                  <div
                    key={rec.champName}
                    className="hex-panel-interactive flex items-center justify-between gap-2 rounded-[2px] p-2"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={rec.iconUrl}
                        alt={rec.champName}
                        className="h-9 w-9 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[13px] font-bold text-[#F0F6FC]">{rec.champName}</span>
                          <span className="text-[10.5px] font-bold text-[#E9B949] tabular-nums">{rec.score}</span>
                          {rec.counterVs && (
                            <span className="rounded-[2px] bg-[#34D399]/15 px-1 text-[8.5px] font-bold uppercase text-[#34D399]">
                              Counter
                            </span>
                          )}
                        </div>
                        <span className="block truncate text-[10.5px] text-[#8BA0B8]">
                          {rec.runePage.keystoneName} · {rec.buildCatalog?.length || 0} builds
                        </span>
                      </div>
                    </div>
                    <div className="flex shrink-0 gap-1">
                      {canHover && champSelect!.myTurnType === 'pick' && (
                        <button
                          type="button"
                          onClick={() => onHoverChampion!(rec.champId, rec.champName)}
                          className="min-h-[26px] rounded-[2px] border border-[#22D3EE] bg-[#22D3EE]/15 px-2 text-[10.5px] font-bold text-[#22D3EE] hover:bg-[#22D3EE]/30"
                        >
                          Marcar
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => inspectChampionBuild(rec.championKey, activeRole)}
                        className="hex-btn-ghost min-h-[26px] shrink-0 rounded-[2px] px-2 text-[10.5px] font-semibold"
                      >
                        Ver Builds
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          )}

          {renderWinProbability()}
          {renderDamageStrip()}
        </>
      )}

      {/* === PASO 3: RUNAS, HECHIZOS Y BUILDS (META / WIN / PRO & OTP) === */}
      {activeStage === 'build' && (
        <>
          {!lockedPick && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[2px] border border-[#1E3048] bg-[#07111E] px-3 py-2 text-[11.5px]">
              <button
                type="button"
                onClick={() => {
                  setExplorerRef(null);
                  goToStage('pick');
                }}
                className="font-bold text-[#22D3EE] hover:underline"
              >
                ← Volver a Campeones Recomendados
              </button>
              <span className="text-[#94ADC7]">
                Inspeccionando: <strong className="text-[#F0F6FC]">{topPick.champName}</strong>
              </span>
            </div>
          )}

          <ChampionSplash
            championKey={topPick.championKey}
            secondaryChampionKey={detectedEnemyLaner?.championKey}
            heightClass="h-[115px] sm:h-[135px]"
          >
            <div className="flex flex-wrap items-end justify-between gap-2.5">
              <div>
                <div className="mb-1 flex flex-wrap items-center gap-2 text-[11.5px] text-[#94ADC7] tabular-nums">
                  <span className="font-semibold uppercase tracking-[0.08em] text-[#34D399]">
                    {isLockedSlab ? 'Campeón fijado' : isHoveredSlab ? 'Preselección' : 'Vista de build'}
                  </span>
                  <span>· {ROLE_LABEL[activeRole]}</span>
                  {remainingSec !== null && remainingSec > 0 && (
                    <span className="font-bold text-[#E9B949]">· {remainingSec}s</span>
                  )}
                </div>
                <h2 className="font-display text-[30px] font-bold leading-none text-[#F0F6FC] sm:text-[38px]">
                  {topPick.champName}
                  {detectedEnemyLaner && (
                    <>
                      <span className="mx-2 text-[#22D3EE]">vs</span>
                      {detectedEnemyLaner.champName}
                    </>
                  )}
                </h2>
              </div>
              {isInspectingOther && (
                <button
                  type="button"
                  onClick={() => setExplorerRef(null)}
                  className="rounded-[2px] border border-[#22D3EE]/60 bg-[#0B2234] px-2.5 py-1 text-[11px] font-bold text-[#22D3EE]"
                >
                  Volver a sugerencia
                </button>
              )}
            </div>
          </ChampionSplash>

          {renderEnemySelector()}

          <PrioritySlab
            label={
              isInspectingOther
                ? `Vista rápida · ${topPick.champName}`
                : isLockedSlab
                  ? detectedEnemyLaner
                    ? `Campeón fijado · vs ${detectedEnemyLaner.champName}`
                    : 'Campeón fijado'
                  : isHoveredSlab
                    ? 'Tu preselección (Hover)'
                    : topPick.counterVs
                      ? `Counterpick vs ${topPick.counterVs.enemyName}`
                      : 'Sugerencia 1'
            }
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <img
                  src={topPick.iconUrl}
                  alt={topPick.champName}
                  className="h-12 w-12 shrink-0 rounded-[3px] border border-[#22D3EE]/55 object-cover"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-[28px] font-bold leading-none text-[#F0F6FC]">
                      {topPick.champName}
                    </h3>
                    <span className="rounded-[2px] border border-[#E9B949]/50 bg-[#E9B949]/15 px-1.5 py-0.5 text-[11px] font-bold uppercase text-[#E9B949] tabular-nums">
                      Encaje {topPick.score}/100
                    </span>
                    {topPick.counterVs && (
                      <span className="rounded-[2px] border border-[#34D399]/60 bg-[#34D399]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#34D399]">
                        Counter vs {topPick.counterVs.enemyName}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[12px] text-[#94ADC7]">
                    {topPick.rationale} · {renderPersonal(topPick, true)}
                  </p>
                </div>
              </div>

              {isLockedSlab ? (
                <button
                  type="button"
                  onClick={() =>
                    onPrepareLoadout(
                      (['runes', 'spells', 'itemSet'] as LoadoutPart[]).filter((p) => importParts[p])
                    )
                  }
                  disabled={busy || (!importParts.runes && !importParts.spells && !importParts.itemSet)}
                  className="hex-btn-primary min-h-[38px] shrink-0 rounded-[2px] px-4 text-[13px] disabled:opacity-50"
                >
                  {busy
                    ? 'Preparando...'
                    : detectedEnemyLaner
                      ? `Aplicar Runas + Hechizos vs ${detectedEnemyLaner.champName}`
                      : 'Preparar partida'}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onImportRunes(topPick.runePage)}
                  disabled={busy}
                  className="hex-btn-primary min-h-[38px] shrink-0 rounded-[2px] px-4 text-[13px] disabled:opacity-50"
                >
                  Importar runas
                </button>
              )}
            </div>

            {isLockedSlab && loadout && loadout.championId === topPick.champId && loadout.results.length > 0 && (
              <div className="mb-3 rounded-[2px] border border-[#34D399]/40 bg-[#0A1F1A] px-3 py-2">
                <ul className="flex flex-wrap gap-x-4 gap-y-1 text-[12px] font-bold">
                  {loadout.results.map((r) => (
                    <li
                      key={r.part}
                      className={
                        r.status === 'error'
                          ? 'text-[#FB7185]'
                          : r.status === 'applied'
                            ? 'text-[#34D399]'
                            : 'text-[#94ADC7]'
                      }
                    >
                      {r.status === 'applied' ? '✓ ' : ''}
                      {r.part === 'runes' ? 'Runas' : r.part === 'spells' ? 'Hechizos' : 'Tienda'}:{' '}
                      {r.status === 'applied'
                        ? 'Listo'
                        : r.status === 'unchanged'
                          ? 'Sin cambios'
                          : r.message}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Selector rápido de modo de juego (Grieta / ARAM / Arena) */}
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div
                className="inline-flex overflow-hidden rounded-[3px] border border-[#1E3048] bg-[#050910]"
                role="group"
                aria-label="Modo de juego"
              >
                {([
                  ['classic', 'Grieta'],
                  ['aram', 'ARAM'],
                  ['arena', 'Arena'],
                ] as [DraftGameMode, string][]).map(([m, label]) => (
                  <button
                    key={`cs-${m}`}
                    type="button"
                    aria-pressed={draftMode === m}
                    onClick={() => setDraftMode(m)}
                    className={`min-h-[28px] px-3 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
                      draftMode === m
                        ? m === 'arena'
                          ? 'bg-[#C084FC] text-[#050910]'
                          : 'bg-[#22D3EE] text-[#050910]'
                        : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <span className="text-[11px] font-semibold text-[#94ADC7]">
                {draftMode === 'aram'
                  ? 'Abismo de los Lamentos · 173 campeones'
                  : draftMode === 'arena'
                    ? 'Arena 2v2v2v2 · Aumentos y Prismáticos'
                    : 'Grieta del Invocador · Builds Meta / Win / Pro'}
              </span>
            </div>

            {draftMode !== 'classic' ? (
              <GameModesCockpit
                championKey={topPick.championKey}
                mode={draftMode}
                busy={busy}
                onImportRunes={onImportRunes}
              />
            ) : (
              <ProBuildsCockpit
                recommendation={topPick}
                patchVersion={patchVersion}
                busy={busy}
                isLockedInChampSelect={isLockedSlab}
                onSelectBuild={(cid, buildId) => {
                  if (isInspectingOther) {
                    setExplorerBuildId(buildId);
                  } else if (onSelectVariant) {
                    onSelectVariant(cid, buildId);
                  }
                }}
                onImportRunes={onImportRunes}
                onImportSpells={onImportSpells}
              />
            )}

            {/* Barra inferior compacta: Destello (D/F) + Auto al fijar + Partes */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1B2A3E] pt-2.5 text-[12px] text-[#F0F6FC]">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-1.5">
                  <img
                    src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                    alt="Destello"
                    className="h-6 w-6 rounded-[2px] border border-[#E9B949]/50 object-cover"
                  />
                  <span className="font-semibold text-[#94ADC7]">Destello:</span>
                  <div className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]" role="group" aria-label="Tecla de Destello">
                    {(['D', 'F'] as const).map((k) => (
                      <button
                        key={k}
                        type="button"
                        aria-pressed={flashKey === k}
                        onClick={() => onChangeFlashKey(k)}
                        className={`min-h-[26px] min-w-[28px] px-2 text-[12px] font-bold transition ${
                          flashKey === k
                            ? 'bg-[#E9B949] text-[#06090F]'
                            : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {k}
                      </button>
                    ))}
                  </div>
                </div>

                <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-[#1B2A3E] pl-3 font-semibold text-[#F0F6FC]">
                  <input
                    type="checkbox"
                    checked={autoImportOnLock}
                    onChange={onToggleAutoImportOnLock}
                    className="h-3.5 w-3.5 accent-[#22D3EE]"
                  />
                  Auto al fijar (Runas · Hechizos · Tienda)
                </label>
              </div>

              {isLockedSlab && (
                <div className="flex flex-wrap items-center gap-3">
                  {([
                    ['runes', 'Runas'],
                    ['spells', 'Hechizos'],
                    ['itemSet', 'Tienda'],
                  ] as const).map(([part, label]) => (
                    <label key={part} className="inline-flex cursor-pointer items-center gap-1 font-semibold">
                      <input
                        type="checkbox"
                        checked={importParts[part]}
                        onChange={() => onToggleImportPart(part)}
                        className="h-3.5 w-3.5 accent-[#22D3EE]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              )}
            </div>
          </PrioritySlab>

          {renderWinProbability()}
          {renderDamageStrip()}
        </>
      )}
    </div>
  );
}

import { Activity, Compass, Crown, FileSearch, Map, Swords, Trophy, User } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppThemeId, Role, RunePagePayload, TimelineAutopsy } from '../../shared/types';
import { AmbientBackdrop } from './components/AmbientBackdrop';
import { AutopsyView } from './components/AutopsyView';
import { CommandPalette } from './components/CommandPalette';
import { DraftView } from './components/DraftView';
import { GameplanView } from './components/GameplanView';
import { LiveCoachView } from './components/LiveCoachView';
import { PrioPlusView } from './components/PrioPlusView';
import { ProfileView } from './components/ProfileView';
import { SettingsModal } from './components/SettingsModal';
import { SoloQView } from './components/SoloQView';
import { StatusBar } from './components/StatusBar';
import { TierListView } from './components/TierListView';
import { useMatches } from './hooks/useMatches';
import { usePrio } from './hooks/usePrio';

type Tab = 'profile' | 'soloq' | 'draft' | 'tierlist' | 'plan' | 'live' | 'autopsy' | 'plus';

const TABS: { id: Tab; label: string; icon: typeof User }[] = [
  { id: 'profile', label: 'Perfil', icon: User },
  { id: 'soloq', label: 'Solo Q', icon: Swords },
  { id: 'draft', label: 'Draft', icon: Compass },
  { id: 'tierlist', label: 'Tier List', icon: Trophy },
  { id: 'plan', label: 'Plan', icon: Map },
  { id: 'live', label: 'En Vivo', icon: Activity },
  { id: 'autopsy', label: 'Autopsia', icon: FileSearch },
  { id: 'plus', label: 'Prio+', icon: Crown },
];

export default function App() {
  const {
    snapshot,
    wsConnected,
    busy,
    setMode,
    adjustSimulatedGold,
    selectDemoBrainCase,
    selectDemoPhase,
    updateConfig,
    importRunes,
    hoverChampion,
    analyzeLatestMatch,
    syncPoolFromLcu,
    setDraftVariant,
    setDraftRole,
    setDraftEnemy,
    fetchChampionsCatalog,
    fetchChampionBuilds,
    fetchLoadoutPreview,
    importLoadout,
    restoreItemSets,
    removePrioItemSet,
  } = usePrio();

  const matchData = useMatches(snapshot?.mode, snapshot?.historyRevision);

  const [activeTab, setActiveTab] = useState<Tab>('profile');
  const [tierPickRequest, setTierPickRequest] = useState<{ championKey: string; role: Role; seq: number } | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [cmdOpen, setCmdOpen] = useState(false);
  const [previewTheme, setPreviewTheme] = useState<AppThemeId | null>(null);
  const [previewSecondsLeft, setPreviewSecondsLeft] = useState(0);
  const [explorerAmbient, setExplorerAmbient] = useState<{ championKey: string | null; role: Role | null }>({
    championKey: null,
    role: null,
  });
  const [borderlessDismissed, setBorderlessDismissed] = useState(false);
  const [borderlessBusy, setBorderlessBusy] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);

  const [selectedGameId, setSelectedGameId] = useState<string | null>(null);
  const [selectedAutopsy, setSelectedAutopsy] = useState<TimelineAutopsy | null>(null);
  const [autopsyLoading, setAutopsyLoading] = useState(false);
  const [autopsyError, setAutopsyError] = useState<string | null>(null);

  const prevPhaseRef = useRef<string | null>(null);

  useEffect(() => {
    if (!snapshot?.lastToast) return;
    setToast({ type: snapshot.lastToast.type, message: snapshot.lastToast.message });
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [snapshot?.lastToast?.id]);

  // Global Ctrl+K / Cmd+K spotlight shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Limpiar selección de Autopsia al cambiar entre En vivo y Demo
  useEffect(() => {
    setSelectedGameId(null);
    setSelectedAutopsy(null);
    setAutopsyError(null);
  }, [snapshot?.mode]);

  // Cambio automático al entrar en una fase en vivo (también al abrir Prio ya en Champ Select / Práctica)
  useEffect(() => {
    if (!snapshot || snapshot.mode !== 'live') {
      prevPhaseRef.current = snapshot?.phase ?? null;
      return;
    }
    if (prevPhaseRef.current === null || prevPhaseRef.current !== snapshot.phase) {
      const wasInitial = prevPhaseRef.current === null;
      prevPhaseRef.current = snapshot.phase;
      if (snapshot.phase === 'ChampSelect') setActiveTab('draft');
      else if (snapshot.phase === 'GameStart') setActiveTab('plan');
      else if (snapshot.phase === 'InProgress') setActiveTab('live');
      else if (!wasInitial && snapshot.phase === 'EndOfGame') {
        setSelectedGameId(null);
        setSelectedAutopsy(null);
        setActiveTab('autopsy');
      }
    }
  }, [snapshot?.mode, snapshot?.phase]);

  const openMatchAutopsy = async (gameId: string) => {
    setActiveTab('autopsy');
    setSelectedGameId(gameId);
    setAutopsyLoading(true);
    setAutopsyError(null);
    try {
      const res = await matchData.fetchMatchAutopsy(gameId);
      setSelectedAutopsy(res.autopsy);
    } catch (err) {
      setAutopsyError(err instanceof Error ? err.message : 'No se pudo abrir la Autopsia.');
    } finally {
      setAutopsyLoading(false);
    }
  };

  const handleUseMission = async (gameId: string) => {
    try {
      const m = await matchData.activateMission(gameId);
      setToast({ type: 'success', message: `Misión activa: ${m.title}` });
    } catch (err) {
      setToast({
        type: 'error',
        message: err instanceof Error ? err.message : 'No se pudo guardar la misión.',
      });
    }
  };

  const handleImportRunes = async (runePage: RunePagePayload) => {
    const res = await importRunes(runePage);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  };

  const handleHoverChampion = async (championId: number, label: string) => {
    const res = await hoverChampion(championId);
    setToast({
      type: res.ok ? 'success' : 'error',
      message: res.ok ? `${label} marcado en LoL. Confirma con el botón del juego.` : res.message,
    });
  };

  const handleEnableBorderless = async () => {
    setBorderlessBusy(true);
    try {
      const res = await fetch('/api/system/enable-borderless', { method: 'POST' });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setToast({
        type: data.ok ? 'success' : 'error',
        message: data.message || 'No se pudo cambiar game.cfg.',
      });
    } catch {
      setToast({ type: 'error', message: 'Error comunicando con Prio local.' });
    } finally {
      setBorderlessBusy(false);
    }
  };

  const isLicenseActive = Boolean(snapshot?.config.license?.active);
  const effectiveTheme: AppThemeId =
    previewTheme ?? (isLicenseActive ? (snapshot?.config.theme ?? 'hextech') : 'hextech');

  useEffect(() => {
    document.documentElement.dataset.theme = effectiveTheme;
  }, [effectiveTheme]);

  useEffect(() => {
    if (!previewTheme) {
      setPreviewSecondsLeft(0);
      return;
    }
    setPreviewSecondsLeft(8);
    const interval = setInterval(() => {
      setPreviewSecondsLeft((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          setPreviewTheme(null);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [previewTheme]);

  useEffect(() => {
    if (isLicenseActive && previewTheme) {
      setPreviewTheme(null);
    }
  }, [isLicenseActive, previewTheme]);

  if (!snapshot) {
    return (
      <div className="hex-canvas flex min-h-screen flex-col items-center justify-center gap-2 bg-[#06090F] text-[#F0F6FC]">
        <p className="font-display text-[38px] font-bold tracking-[0.08em] text-[#F0F6FC]">
          PRIO
        </p>
        <div className="h-[2px] w-24 bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]" />
      </div>
    );
  }

  const displayedAutopsy = selectedAutopsy || snapshot.autopsy;
  const activeIdx = selectedGameId
    ? matchData.matches.findIndex((m) => m.gameId === selectedGameId)
    : displayedAutopsy
      ? matchData.matches.findIndex((m) => m.gameId === displayedAutopsy.matchId.replace(/\D/g, ''))
      : -1;

  const ambientChampKey: string | null =
    activeTab === 'draft'
      ? snapshot.draftAnalysis?.lockedPick?.championKey ||
        snapshot.draftAnalysis?.recommendations[0]?.championKey ||
        explorerAmbient.championKey
      : activeTab === 'live'
        ? snapshot.liveGame?.activePlayer?.championName || null
        : activeTab === 'plan'
          ? snapshot.gameplan?.playerChampionKey || snapshot.gameplan?.playerChampion || null
          : activeTab === 'autopsy'
            ? displayedAutopsy?.championKey || displayedAutopsy?.championName || null
            : null;

  const ambientRole: Role | null =
    activeTab === 'draft'
      ? snapshot.champSelect?.playerRole || explorerAmbient.role || snapshot.config.primaryRole
      : snapshot.config.primaryRole;

  const THEME_LABELS: Record<AppThemeId, string> = {
    hextech: 'Hextech Obsidiana',
    noxus: 'Noxus Carmesí',
    piltover: 'Arcane Piltover',
    void: 'Vacío Púrpura',
    ionia: 'Jonia Esmeralda',
  };

  return (
    <div
      data-theme={effectiveTheme}
      className="hex-canvas relative min-h-screen text-[#F0F6FC]"
    >
      <AmbientBackdrop
        championKey={ambientChampKey}
        role={ambientRole}
        activeTab={activeTab}
        theme={effectiveTheme}
        animated={snapshot.config.animatedBackground ?? true}
        seasonal={snapshot.config.seasonalEffects ?? true}
        inMatch={snapshot.phase === 'InProgress' || snapshot.connection.liveClientConnected}
      />

      <StatusBar
        connection={snapshot.connection}
        mode={snapshot.mode}
        zenMode={snapshot.config.zenMode}
        wsConnected={wsConnected}
        seasonalEffects={snapshot.config.seasonalEffects ?? true}
        licenseTier={snapshot.config.license?.tier ?? 'free'}
        onToggleMode={(m) => void setMode(m)}
        onToggleZen={() => void updateConfig({ zenMode: !snapshot.config.zenMode })}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        onOpenPlus={() => setActiveTab('plus')}
      />

      {previewTheme && (
        <div
          className="relative z-20 border-b px-4 py-2 backdrop-blur-xl"
          style={{
            backgroundColor: 'rgba(var(--t-accent-rgb), 0.16)',
            borderBottomColor: 'rgba(var(--t-accent-rgb), 0.45)',
          }}
        >
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-2 text-[12.5px]">
            <p className="font-semibold text-[#F0F6FC]">
              Vista previa en vivo:{' '}
              <strong style={{ color: 'var(--t-accent)' }}>{THEME_LABELS[previewTheme]}</strong>{' '}
              <span className="text-[#CBD5E1]">({previewSecondsLeft}s)</span> — Desbloquéalo para siempre con Prio+.
            </p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab('plus')}
                className="hex-btn-primary rounded-[3px] px-3 py-1 text-[11.5px] font-bold"
              >
                Desbloquear Prio+
              </button>
              <button
                type="button"
                onClick={() => setPreviewTheme(null)}
                className="hex-btn-ghost rounded-[3px] px-2.5 py-1 text-[11.5px] font-semibold"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Navegación principal */}
      <nav
        aria-label="Secciones de Prio"
        className="theme-nav relative z-10 border-b backdrop-blur-xl"
      >
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center gap-1 px-4 sm:px-6">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = activeTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                aria-current={active ? 'page' : undefined}
                className={`relative inline-flex min-h-[46px] items-center gap-2 px-4 text-[13.5px] font-bold uppercase tracking-[0.06em] transition sm:px-5 ${
                  active
                    ? 'text-[#F0F6FC]'
                    : 'text-[#8BA0B8] hover:bg-white/[0.04] hover:text-[#F0F6FC]'
                }`}
                style={
                  active
                    ? {
                        background:
                          'linear-gradient(to top, rgba(var(--t-accent-rgb), 0.16), transparent)',
                      }
                    : undefined
                }
              >
                <Icon
                  className="h-3.5 w-3.5"
                  style={{ color: active ? 'var(--t-accent)' : '#6E859E' }}
                />
                {label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="theme-accent-line absolute inset-x-0 bottom-0 h-[2px]"
                  />
                )}
              </button>
            );
          })}
        </div>
      </nav>

      <main className="relative z-10 mx-auto max-w-[1280px] px-4 py-6 sm:px-6">
        {snapshot.config.flashKey === null && (
          <div className="hex-panel sss-fade-in mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[4px] border border-[#22D3EE]/45 px-4 py-3">
            <div className="flex items-center gap-3">
              <img
                src={`https://ddragon.leagueoflegends.com/cdn/${snapshot.connection.patchVersion}/img/spell/SummonerFlash.png`}
                alt="Destello"
                className="h-9 w-9 shrink-0 rounded-[4px] border border-white/[0.2] object-cover"
              />
              <div>
                <p className="text-[13.5px] font-bold text-[#F0F6FC]">
                  ¡Bienvenido a Prio! ¿En qué tecla usas Destello?
                </p>
                <p className="text-[12px] text-[#94ADC7]">
                  Prio respetará tu elección automáticamente en todos los roles.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                type="button"
                onClick={() => void updateConfig({ flashKey: 'D' })}
                className="hex-btn-ghost min-h-[36px] min-w-[88px] rounded-[3px] px-4 text-[13px] font-bold"
              >
                Tecla D
              </button>
              <button
                type="button"
                onClick={() => void updateConfig({ flashKey: 'F' })}
                className="hex-btn-primary min-h-[36px] min-w-[88px] rounded-[3px] px-4 text-[13px] font-bold"
              >
                Tecla F
              </button>
            </div>
          </div>
        )}

        {snapshot.overlayHint?.needsBorderless &&
          !borderlessDismissed &&
          (snapshot.config.overlay.enabled || snapshot.config.overlay.tabHudEnabled) && (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#E9B949]/40 bg-[#14130D]/90 px-4 py-3 text-[13px] text-[#F0F6FC] shadow-[0_0_24px_-12px_rgba(233,185,73,0.4)]">
              <p>
                <strong className="text-[#E9B949]">Para ver el panel táctico (Tab) y el Mini-Overlay dentro de LoL:</strong>{' '}
                en el juego ve a <span className="font-semibold text-[#22D3EE]">Esc → Video → Modo de ventana → Sin bordes → Aceptar</span>.{' '}
                <span className="text-[#8BA0B8]">
                  (Runas, hechizos y tienda funcionan igual en Pantalla completa.)
                </span>
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={borderlessBusy}
                  onClick={() => void handleEnableBorderless()}
                  className="hex-btn-gold rounded-[3px] px-3 py-1 text-[12px] font-bold disabled:opacity-50"
                >
                  {borderlessBusy ? 'Aplicando...' : 'Activar Sin Bordes (1 clic)'}
                </button>
                <button
                  type="button"
                  onClick={() => setBorderlessDismissed(true)}
                  className="hex-btn-ghost shrink-0 rounded-[3px] px-3 py-1 text-[12px] font-semibold"
                >
                  Entendido
                </button>
              </div>
            </div>
          )}

        {activeTab === 'profile' && (
          <ProfileView
            mode={snapshot.mode}
            profile={snapshot.profile}
            patchVersion={snapshot.connection.patchVersion}
            primaryRole={snapshot.config.primaryRole}
            zenMode={snapshot.config.zenMode}
            lcuConnected={snapshot.connection.lcuConnected}
            activeMission={snapshot.activeMission}
            matches={matchData.matches}
            totalStored={matchData.totalStored}
            stats={matchData.stats}
            loading={matchData.loading}
            syncing={matchData.syncing}
            error={matchData.error}
            queueFilter={matchData.queueFilter}
            championFilter={matchData.championFilter}
            onQueueFilterChange={matchData.setQueueFilter}
            onChampionFilterChange={matchData.setChampionFilter}
            onOpenMatchAutopsy={(id) => void openMatchAutopsy(id)}
            onSync={() => void matchData.syncMatches()}
            onRetry={() => void matchData.retry()}
            onSwitchToDemo={() => void setMode('simulator')}
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}

        {activeTab === 'soloq' && (
          <SoloQView
            matches={matchData.matches}
            stats={matchData.stats}
            primaryRole={snapshot.config.primaryRole}
            zenMode={snapshot.config.zenMode}
            tabHudEnabled={Boolean(snapshot.config.overlay.tabHudEnabled)}
            tabHudMode={snapshot.config.overlay.tabHudMode || 'soloq'}
            tabHudScale={snapshot.config.overlay.tabHudScale ?? 1.05}
            onToggleTabHud={() =>
              void updateConfig({
                overlay: {
                  ...snapshot.config.overlay,
                  tabHudEnabled: !snapshot.config.overlay.tabHudEnabled,
                },
              })
            }
            onChangeTabHudMode={(m) =>
              void updateConfig({
                overlay: {
                  ...snapshot.config.overlay,
                  tabHudMode: m,
                },
              })
            }
            onChangeTabHudScale={(scale) =>
              void updateConfig({
                overlay: {
                  ...snapshot.config.overlay,
                  tabHudScale: scale,
                },
              })
            }
            onOpenMatchAutopsy={(id) => void openMatchAutopsy(id)}
            mode={snapshot.mode}
          />
        )}

        {activeTab === 'draft' && (
          <DraftView
            champSelect={snapshot.champSelect}
            draftAnalysis={snapshot.draftAnalysis}
            zenMode={snapshot.config.zenMode}
            flashKey={snapshot.config.flashKey}
            autoImportOnLock={snapshot.config.autoImportOnLock}
            importParts={snapshot.config.importParts}
            patchVersion={snapshot.connection.patchVersion}
            loadout={snapshot.loadout}
            onImportRunes={(rp) => void handleImportRunes(rp)}
            onHoverChampion={(cid, name) => void handleHoverChampion(cid, name)}
            onPrepareLoadout={(parts) => void importLoadout(parts)}
            onFetchLoadoutPreview={fetchLoadoutPreview}
            onChangeFlashKey={(key) => void updateConfig({ flashKey: key })}
            onToggleAutoImportOnLock={() =>
              void updateConfig({ autoImportOnLock: !snapshot.config.autoImportOnLock })
            }
            onToggleImportPart={(part) =>
              void updateConfig({
                importParts: {
                  ...snapshot.config.importParts,
                  [part]: !snapshot.config.importParts[part],
                },
              })
            }
            onSelectVariant={(cid, vid) => void setDraftVariant(cid, vid)}
            onSelectRole={(role) => void setDraftRole(role)}
            onSelectEnemy={(cid) => void setDraftEnemy(cid)}
            onImportSpells={() => void importLoadout(['spells'])}
            onSyncPool={() => void syncPoolFromLcu()}
            onFetchChampionsCatalog={fetchChampionsCatalog}
            onFetchChampionBuilds={fetchChampionBuilds}
            externalChampRequest={tierPickRequest}
            onExplorerChampChange={(championKey, role) =>
              setExplorerAmbient({ championKey, role: role ?? null })
            }
            lcuConnected={snapshot.connection.lcuConnected}
            summonerDisplay={snapshot.connection.summonerDisplay}
            clientPhase={snapshot.phase}
            topMasteryChampions={snapshot.connection.topMasteryChampions}
            busy={busy}
          />
        )}

        {activeTab === 'tierlist' && (
          <TierListView
            patchVersion={snapshot.connection.patchVersion}
            onSelectChampion={(championKey, role) => {
              setTierPickRequest({ championKey, role, seq: Date.now() });
              setActiveTab('draft');
            }}
          />
        )}

        {activeTab === 'plan' && <GameplanView gameplan={snapshot.gameplan} />}

        {activeTab === 'live' && (
          <LiveCoachView
            liveGame={snapshot.liveGame}
            adaptiveBuild={snapshot.adaptiveBuild}
            brain={snapshot.tacticalBrain ?? null}
            proStrategist={snapshot.proStrategist ?? null}
            liveCoachAlerts={snapshot.liveCoachAlerts ?? []}
            comboGuide={snapshot.playerComboGuide ?? null}
            epicTimers={snapshot.epicTimers ?? []}
            enemySpellTimers={snapshot.enemySpellTimers ?? []}
            mode={snapshot.mode}
            onAdjustGold={(payload) => void adjustSimulatedGold(payload)}
            onSelectBrainCase={(brainCase) => void selectDemoBrainCase(brainCase)}
            onSelectDemoPhase={(phase) => void selectDemoPhase(phase)}
          />
        )}

        {activeTab === 'autopsy' && (
          <AutopsyView
            autopsy={displayedAutopsy}
            patchVersion={snapshot.connection.patchVersion}
            loading={autopsyLoading}
            error={autopsyError}
            riotApiConfigured={snapshot.connection.riotApiConfigured}
            lcuConnected={snapshot.connection.lcuConnected}
            busy={busy}
            activeMissionGameId={snapshot.activeMission?.sourceGameId}
            canPrev={activeIdx > 0}
            canNext={activeIdx >= 0 && activeIdx < matchData.matches.length - 1}
            onPrev={
              activeIdx > 0
                ? () => void openMatchAutopsy(matchData.matches[activeIdx - 1].gameId)
                : undefined
            }
            onNext={
              activeIdx >= 0 && activeIdx < matchData.matches.length - 1
                ? () => void openMatchAutopsy(matchData.matches[activeIdx + 1].gameId)
                : undefined
            }
            onUseMission={(id) => void handleUseMission(id)}
            onAnalyzeLatest={() => void analyzeLatestMatch()}
            onRetry={
              selectedGameId ? () => void openMatchAutopsy(selectedGameId) : undefined
            }
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
        {activeTab === 'plus' && (
          <PrioPlusView
            theme={effectiveTheme}
            savedTheme={snapshot.config.theme ?? 'hextech'}
            previewTheme={previewTheme}
            previewSecondsLeft={previewSecondsLeft}
            animatedBackground={snapshot.config.animatedBackground ?? true}
            seasonalEffects={snapshot.config.seasonalEffects ?? true}
            license={snapshot.config.license}
            onUpdateConfig={updateConfig}
            onStartThemePreview={(t) => setPreviewTheme(t)}
            onCancelThemePreview={() => setPreviewTheme(null)}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          config={snapshot.config}
          patchVersion={snapshot.connection.patchVersion}
          overlayHint={snapshot.overlayHint}
          clientPhase={snapshot.phase}
          mode={snapshot.mode}
          onToggleMode={(m) => void setMode(m)}
          onSave={updateConfig}
          onRestoreItemSets={restoreItemSets}
          onRemovePrioItemSet={removePrioItemSet}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      <CommandPalette
        open={cmdOpen}
        zenMode={snapshot.config.zenMode}
        onClose={() => setCmdOpen(false)}
        onSelectChampion={(championKey, role) => {
          setTierPickRequest({ championKey, role, seq: Date.now() });
          setActiveTab('draft');
        }}
        onNavigateTab={(tab) => setActiveTab(tab)}
        onToggleZen={() => void updateConfig({ zenMode: !snapshot.config.zenMode })}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm" role="status">
          <div
            className={`hex-panel rounded-[2px] border-l-2 px-4 py-3 text-[14px] text-[#F0F6FC] ${
              toast.type === 'success'
                ? 'border-l-[#34D399]'
                : toast.type === 'error'
                  ? 'border-l-[#FB7185]'
                  : 'border-l-[#22D3EE]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

import { Activity, Crosshair, Radio, Swords } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RunePagePayload, SimulatorScenario } from '../../shared/types';
import { AutopsyView } from './components/AutopsyView';
import { DraftView } from './components/DraftView';
import { GameplanView } from './components/GameplanView';
import { LiveCoachView } from './components/LiveCoachView';
import { SettingsModal } from './components/SettingsModal';
import { StatusBar } from './components/StatusBar';
import { usePrio } from './hooks/usePrio';

type Tab = SimulatorScenario;

const TABS: { id: Tab; label: string; icon: typeof Swords }[] = [
  { id: 'champ_select', label: 'Draft', icon: Swords },
  { id: 'loading_gameplan', label: 'Gameplan 30s', icon: Crosshair },
  { id: 'live_in_game', label: 'En Vivo (Próximo Back)', icon: Radio },
  { id: 'post_game_autopsy', label: 'Autopsia & LP Guard', icon: Activity },
];

export default function App() {
  const {
    snapshot,
    wsConnected,
    busy,
    setMode,
    adjustSimulatedGold,
    updateConfig,
    importRunes,
    analyzeLatestMatch,
    syncPoolFromLcu,
    setDraftVariant,
  } = usePrio();

  const [activeTab, setActiveTab] = useState<Tab>('live_in_game');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [toast, setToast] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);

  useEffect(() => {
    if (!snapshot?.lastToast) return;
    setToast({ type: snapshot.lastToast.type, message: snapshot.lastToast.message });
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [snapshot?.lastToast?.id]);

  // Sincronización automática de pestaña cuando estás en modo LIVE real
  useEffect(() => {
    if (!snapshot || snapshot.mode !== 'live') return;
    if (snapshot.phase === 'ChampSelect') setActiveTab('champ_select');
    else if (snapshot.phase === 'GameStart') setActiveTab('loading_gameplan');
    else if (snapshot.phase === 'InProgress') setActiveTab('live_in_game');
    else if (snapshot.phase === 'EndOfGame') setActiveTab('post_game_autopsy');
  }, [snapshot?.mode, snapshot?.phase]);

  const handleSelectTab = (tab: Tab) => {
    setActiveTab(tab);
    if (snapshot?.mode === 'simulator') {
      void setMode('simulator', tab);
    }
  };

  const handleImportRunes = async (runePage: RunePagePayload) => {
    const res = await importRunes(runePage);
    setToast({ type: res.ok ? 'success' : 'error', message: res.message });
  };

  if (!snapshot) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#090D16] text-slate-300">
        <div className="text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#C8AA6E]/40 bg-[#C8AA6E]/10 text-2xl font-black text-[#C8AA6E]">
            P
          </div>
          <p className="text-sm font-semibold">Conectando con el motor de Prio...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#090D16] text-slate-100">
      <StatusBar
        connection={snapshot.connection}
        mode={snapshot.mode}
        zenMode={snapshot.config.zenMode}
        wsConnected={wsConnected}
        onToggleMode={(m) => void setMode(m)}
        onToggleZen={() => void updateConfig({ zenMode: !snapshot.config.zenMode })}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="mx-auto max-w-7xl px-4 py-5">
        {/* Navegación por fases */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <nav className="flex flex-wrap gap-1.5 rounded-xl border border-[#1F2937] bg-[#111827] p-1">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = activeTab === id;
              return (
                <button
                  key={id}
                  onClick={() => handleSelectTab(id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                    active
                      ? 'bg-[#1F2937] text-white shadow ring-1 ring-[#C8AA6E]/40'
                      : 'text-slate-400 hover:bg-[#1F2937]/50 hover:text-white'
                  }`}
                >
                  <Icon className={`h-3.5 w-3.5 ${active ? 'text-[#C8AA6E]' : ''}`} />
                  {label}
                </button>
              );
            })}
          </nav>

          {snapshot.mode === 'simulator' ? (
            <span className="rounded-full border border-[#C8AA6E]/30 bg-[#C8AA6E]/10 px-3 py-1 text-[11px] font-semibold text-[#C8AA6E]">
              Modo Simulador activo · Cambia a LIVE LoL cuando abras el juego
            </span>
          ) : (
            snapshot.connection.lcuConnected && (
              <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-[11px] font-semibold text-emerald-300">
                Cuenta real conectada · Fase: {snapshot.phase}
              </span>
            )
          )}
        </div>

        {/* Vista activa */}
        {activeTab === 'champ_select' && (
          <DraftView
            champSelect={snapshot.champSelect}
            draftAnalysis={snapshot.draftAnalysis}
            zenMode={snapshot.config.zenMode}
            onImportRunes={(rp) => void handleImportRunes(rp)}
            onSelectVariant={(cid, vid) => void setDraftVariant(cid, vid)}
            onSyncPool={() => void syncPoolFromLcu()}
            lcuConnected={snapshot.connection.lcuConnected}
            summonerDisplay={snapshot.connection.summonerDisplay}
            clientPhase={snapshot.phase}
            topMasteryChampions={snapshot.connection.topMasteryChampions}
            busy={busy}
          />
        )}

        {activeTab === 'loading_gameplan' && <GameplanView gameplan={snapshot.gameplan} />}

        {activeTab === 'live_in_game' && (
          <LiveCoachView
            liveGame={snapshot.liveGame}
            adaptiveBuild={snapshot.adaptiveBuild}
            mode={snapshot.mode}
            onAdjustGold={(payload) => void adjustSimulatedGold(payload)}
          />
        )}

        {activeTab === 'post_game_autopsy' && (
          <AutopsyView
            autopsy={snapshot.autopsy}
            riotApiConfigured={snapshot.connection.riotApiConfigured}
            lcuConnected={snapshot.connection.lcuConnected}
            summonerDisplay={snapshot.connection.summonerDisplay}
            busy={busy}
            onAnalyzeLatest={() => void analyzeLatestMatch()}
            onOpenSettings={() => setSettingsOpen(true)}
          />
        )}
      </main>

      {settingsOpen && (
        <SettingsModal
          config={snapshot.config}
          onSave={updateConfig}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {toast && (
        <div className="fixed bottom-4 right-4 z-50 max-w-sm">
          <div
            className={`rounded-xl border px-4 py-2.5 text-xs font-semibold shadow-2xl ${
              toast.type === 'success'
                ? 'border-emerald-500/50 bg-[#0D1F1B] text-emerald-200'
                : toast.type === 'error'
                  ? 'border-red-500/50 bg-[#231012] text-red-200'
                  : 'border-[#0AC8B9]/50 bg-[#0E1E24] text-[#0AC8B9]'
            }`}
          >
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}

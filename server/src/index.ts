import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import type {
  AppMode,
  AppSnapshot,
  ClientPhase,
  MissionCard,
  Role,
  RunePagePayload,
  SimulatorScenario,
  TimelineAutopsy,
  UserConfig,
} from '../../shared/types.js';
import { loadConfig, saveConfig } from './config.js';
import { importRunePageToLcu, pollLcu } from './connectors/lcu.js';
import { pollLiveClient } from './connectors/liveClient.js';
import { getPatchVersion, refreshDDragonCache } from './ddragon.js';
import { computeAdaptiveBuild } from './engines/adaptiveBuildEngine.js';
import { getChampionCatalog, resolveChampion } from './engines/championMeta.js';
import { analyzeDraft } from './engines/draftEngine.js';
import { generateGameplan30s } from './engines/gameplanEngine.js';
import { updateLiveSessionCache } from './state/sessionState.js';
import {
  isAllowedWsUpgrade,
  sanitizeConfigUpdate,
  securityMiddleware,
  toPublicConfig,
} from './security.js';
import { HistoryService, ServiceError } from './services/historyService.js';
import {
  buildSimulatedAutopsy,
  buildSimulatedChampSelect,
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
} from './simulator/scenarios.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4747);
const historyService = new HistoryService();

// Estado global en memoria
let config: UserConfig = loadConfig();
let mode: AppMode = 'simulator';
let userChoseMode = false;
let simulatorScenario: SimulatorScenario = 'live_in_game';
let simulatedGold = 1350;
let livePhase: ClientPhase = 'Disconnected';
let lcuConnected = false;
let liveClientConnected = false;
let summonerDisplay: string | undefined;
let summonerLevel: number | undefined;
let rankedSummary: string | undefined;
let topMasteryChampions: string[] | undefined;
let lastError: string | undefined;
let toastCounter = 1;
let lastToast: AppSnapshot['lastToast'] = undefined;
let lastBroadcastDigest = '';
let isPolling = false;
let retrySyncTimers: ReturnType<typeof setTimeout>[] = [];

let cachedLiveChampSelect: AppSnapshot['champSelect'] = null;
let cachedLiveGame: AppSnapshot['liveGame'] = null;
let manualDraftVariants: Record<number, string> = {};
let cachedLiveAutopsy: TimelineAutopsy | null = null;
let activeMission: MissionCard | null = {
  id: 'default-cs',
  title: 'Mantén 7.0 CS/min constante',
  target: 7.0,
  unit: 'CS/min',
  why: 'Cada oleada extra acelera tus powerspikes de ítems.',
  category: 'cs',
};

function pushToast(type: 'success' | 'info' | 'error', message: string): void {
  lastToast = { id: toastCounter++, type, message };
}

function buildSnapshot(): AppSnapshot {
  const connection = {
    lcuConnected,
    liveClientConnected,
    riotApiConfigured: Boolean(config.riotApiKey.trim()),
    patchVersion: getPatchVersion(),
    lastError,
    summonerDisplay,
    rankedSummary,
    summonerLevel,
    topMasteryChampions,
  };

  if (mode === 'simulator') {
    const simCs =
      simulatorScenario === 'loading_gameplan'
        ? buildSimulatedGameplanLobby(config)
        : buildSimulatedChampSelect(config);
    const simLive = buildSimulatedLiveGame(config, simulatedGold);
    const simAutopsy = buildSimulatedAutopsy(config);

    const phaseMap: Record<SimulatorScenario, ClientPhase> = {
      champ_select: 'ChampSelect',
      loading_gameplan: 'GameStart',
      live_in_game: 'InProgress',
      post_game_autopsy: 'EndOfGame',
    };

    const simLobby = buildSimulatedGameplanLobby(config);
    const simDraftStats = historyService.getDraftPersonalStats('simulator', config, simCs.playerRole);
    const simLiveMeta = resolveChampion(simLive.activePlayer.championName, { warn: false });
    const simLiveVariantId = simLiveMeta ? manualDraftVariants[simLiveMeta.key] : undefined;

    return {
      mode,
      simulatorScenario,
      phase: phaseMap[simulatorScenario],
      connection,
      config: toPublicConfig(config),
      champSelect: simCs,
      draftAnalysis: analyzeDraft(
        simCs,
        config,
        simDraftStats,
        manualDraftVariants
      ),
      gameplan: generateGameplan30s(simLobby, config, {
        liveGame: simulatorScenario === 'live_in_game' ? simLive : null,
        manualVariants: manualDraftVariants,
        personalStats: simDraftStats,
      }),
      liveGame: simLive,
      adaptiveBuild: computeAdaptiveBuild(simLive, activeMission, {
        variantId: simLiveVariantId,
        playerRole: simCs.playerRole,
        personalStats: simDraftStats,
      }),
      autopsy: simAutopsy,
      activeMission,
      profile: historyService.getProfile('simulator', config),
      historyRevision: historyService.getRevision(),
      lastUpdated: new Date().toISOString(),
      lastToast,
    };
  }

  const champSelect = cachedLiveChampSelect;
  const effectiveRole = champSelect?.playerRole ?? config.primaryRole;
  const liveDraftStats = historyService.getDraftPersonalStats('live', config, effectiveRole);
  const draftAnalysis = champSelect
    ? analyzeDraft(
        champSelect,
        config,
        liveDraftStats,
        manualDraftVariants
      )
    : null;
  const liveGame = cachedLiveGame;
  const gameplan = champSelect
    ? generateGameplan30s(champSelect, config, {
        liveGame,
        manualVariants: manualDraftVariants,
        personalStats: liveDraftStats,
      })
    : null;
  const liveMeta = liveGame
    ? resolveChampion(liveGame.activePlayer.championName, { warn: false })
    : null;
  const liveVariantId = liveMeta ? manualDraftVariants[liveMeta.key] : undefined;
  const adaptiveBuild = liveGame
    ? computeAdaptiveBuild(liveGame, activeMission, {
        variantId: liveVariantId,
        playerRole: effectiveRole,
        personalStats: liveDraftStats,
      })
    : null;

  return {
    mode,
    simulatorScenario,
    phase: liveClientConnected ? 'InProgress' : livePhase,
    connection,
    config: toPublicConfig(config),
    champSelect,
    draftAnalysis,
    gameplan,
    liveGame,
    adaptiveBuild,
    autopsy: cachedLiveAutopsy,
    activeMission,
    profile: historyService.getProfile('live', config),
    historyRevision: historyService.getRevision(),
    lastUpdated: new Date().toISOString(),
    lastToast,
  };
}

function sendError(res: express.Response, err: unknown): void {
  if (err instanceof ServiceError) {
    res.status(err.status).json({ ok: false, code: err.code, message: err.message });
    return;
  }
  const message = err instanceof Error ? err.message : 'Error interno del servidor.';
  res.status(500).json({ ok: false, code: 'INTERNAL', message });
}

const app = express();
app.use(securityMiddleware);
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ noServer: true });

server.on('upgrade', (req, socket, head) => {
  const pathname = (req.url || '').split('?')[0];
  if (pathname !== '/ws' || !isAllowedWsUpgrade(req)) {
    socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
    socket.destroy();
    return;
  }
  wss.handleUpgrade(req, socket, head, (ws) => {
    wss.emit('connection', ws, req);
  });
});

function broadcast(force = false): void {
  const snap = buildSnapshot();
  // Emitir solo si el contenido cambió, sin contar lastUpdated
  const { lastUpdated: _ignored, ...comparable } = snap;
  const digest = JSON.stringify(comparable);
  if (!force && digest === lastBroadcastDigest) return;
  lastBroadcastDigest = digest;

  const payload = JSON.stringify(snap);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload);
    }
  }
}

wss.on('connection', (ws) => {
  ws.send(JSON.stringify(buildSnapshot()));
});

// ================= REST API =================

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    service: 'prio',
    patch: getPatchVersion(),
    mode,
    lcuConnected,
    summonerDisplay,
  });
});

app.get('/api/state', (_req, res) => {
  res.json(buildSnapshot());
});

app.get('/api/profile', (_req, res) => {
  const profile = historyService.getProfile(mode, config);
  if (!profile) {
    res.status(503).json({
      ok: false,
      code: 'NO_PROFILE',
      message: 'Abre LoL al menos una vez para cargar tu perfil.',
    });
    return;
  }
  res.json(profile);
});

app.get('/api/matches', (req, res) => {
  const queue = typeof req.query.queue === 'string' ? req.query.queue : 'all';
  const championId =
    typeof req.query.championId === 'string' && /^\d+$/.test(req.query.championId)
      ? Number(req.query.championId)
      : undefined;
  const limitRaw =
    typeof req.query.limit === 'string' && /^\d+$/.test(req.query.limit)
      ? Number(req.query.limit)
      : 20;
  const limit = Math.max(1, Math.min(100, limitRaw));
  const data = historyService.getMatches(mode, config, { queue, championId, limit });
  res.json({ ok: true, ...data });
});

app.post('/api/matches/sync', async (_req, res) => {
  try {
    const syncRes = await historyService.syncNow({ config, lcuConnected });
    if (mode === 'live' && syncRes.totalStored > 0) {
      const latest = await historyService.getLatestCachedOrFetchAutopsy({
        mode: 'live',
        config,
        lcuConnected,
      });
      if (latest) cachedLiveAutopsy = latest;
    }
    broadcast();
    res.json({ ok: true, ...syncRes });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/matches/:gameId/autopsy', async (req, res) => {
  try {
    const gameId = String(req.params.gameId || '');
    if (!/^\d{1,20}$/.test(gameId)) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'gameId inválido.' });
      return;
    }
    // Solo lectura: nunca cambia activeMission ni cachedLiveAutopsy
    const result = await historyService.getMatchAutopsy({
      mode,
      config,
      lcuConnected,
      gameId,
    });
    res.json({ ok: true, ...result });
  } catch (err) {
    sendError(res, err);
  }
});

app.post('/api/mission', async (req, res) => {
  try {
    const gameId = typeof req.body?.gameId === 'string' ? req.body.gameId.trim() : '';
    if (!/^\d{1,20}$/.test(gameId)) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'gameId inválido.' });
      return;
    }
    activeMission = await historyService.selectMissionFromMatch({
      mode,
      config,
      lcuConnected,
      gameId,
    });
    pushToast('success', `Nueva misión activa: ${activeMission.title}`);
    broadcast();
    res.json({ ok: true, activeMission });
  } catch (err) {
    sendError(res, err);
  }
});

app.get('/api/champions/stats', (req, res) => {
  const queue = typeof req.query.queue === 'string' ? req.query.queue : 'ranked';
  const role = typeof req.query.role === 'string' ? (req.query.role as Role | 'all') : null;
  const data = historyService.getChampionStats(mode, config, { queue, role });
  res.json({ ok: true, ...data });
});

app.get('/api/champions', (_req, res) => {
  res.json(getChampionCatalog());
});

app.post('/api/draft/variant', (req, res) => {
  const body = req.body as { championId?: number; variantId?: string };
  if (typeof body.championId !== 'number' || typeof body.variantId !== 'string' || !body.variantId.trim()) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'championId y variantId son requeridos.' });
    return;
  }
  manualDraftVariants[body.championId] = body.variantId.trim();
  broadcast();
  res.json(buildSnapshot());
});

app.post('/api/mode', (req, res) => {
  const body = req.body as { mode?: AppMode; scenario?: SimulatorScenario };
  if (body.mode === 'live' || body.mode === 'simulator') {
    mode = body.mode;
    userChoseMode = true;
  }
  if (
    body.scenario &&
    ['champ_select', 'loading_gameplan', 'live_in_game', 'post_game_autopsy'].includes(body.scenario)
  ) {
    simulatorScenario = body.scenario;
    mode = 'simulator';
    userChoseMode = true;
  }
  broadcast();
  res.json(buildSnapshot());
});

app.post('/api/simulator/gold', (req, res) => {
  const body = req.body as { delta?: number; gold?: number };
  if (typeof body.gold === 'number' && Number.isFinite(body.gold)) {
    simulatedGold = Math.max(0, Math.min(20000, Math.round(body.gold)));
  } else if (typeof body.delta === 'number' && Number.isFinite(body.delta)) {
    simulatedGold = Math.max(0, Math.min(20000, Math.round(simulatedGold + body.delta)));
  }
  broadcast();
  res.json(buildSnapshot());
});

app.post('/api/config', (req, res) => {
  const prevApiKey = config.riotApiKey;
  config = saveConfig(sanitizeConfigUpdate(req.body, config));
  if (config.riotApiKey !== prevApiKey) {
    historyService.onApiKeyChanged();
  }
  pushToast('success', 'Ajustes de Prio guardados.');
  broadcast();
  res.json(buildSnapshot());
});

app.post('/api/lcu/sync-pool', (_req, res) => {
  if (!topMasteryChampions || topMasteryChampions.length === 0) {
    res.status(400).json({ ok: false, code: 'LCU_OFFLINE', message: 'Abre LoL para leer tus campeones con más maestría.' });
    return;
  }
  config = saveConfig({ ...config, championPool: topMasteryChampions });
  pushToast('success', `Champion Pool sincronizado con tus mains: ${topMasteryChampions.join(', ')}`);
  broadcast();
  res.json({ ok: true, championPool: config.championPool });
});

app.post('/api/runes/import', async (req, res) => {
  const runePage = req.body?.runePage as RunePagePayload | undefined;
  if (!runePage || !runePage.selectedPerkIds?.length) {
    res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Página de runas inválida.' });
    return;
  }

  if (mode === 'simulator' && !lcuConnected) {
    pushToast('info', `[Simulador] Runas "${runePage.name}" (${runePage.keystoneName}) listas para importar al abrir LoL.`);
    broadcast();
    res.json({ ok: true, simulated: true, message: `Runas "${runePage.name}" simuladas correctamente.` });
    return;
  }

  const result = await importRunePageToLcu(config.lolInstallPath, runePage);
  pushToast(result.ok ? 'success' : 'error', result.message);
  broadcast();
  const status = result.ok ? 200 : result.code === 'NO_SLOT' ? 409 : result.code === 'LCU_OFFLINE' ? 503 : 400;
  res.status(status).json(result);
});

app.post('/api/riot/analyze-latest', async (_req, res) => {
  try {
    await historyService.syncNow({ config, lcuConnected });
    const autopsy = await historyService.getLatestCachedOrFetchAutopsy({
      mode: 'live',
      config,
      lcuConnected,
    });
    if (autopsy) {
      cachedLiveAutopsy = autopsy;
      mode = 'live';
      pushToast('success', `Última partida actualizada (${autopsy.championName} · ${autopsy.kda}).`);
      broadcast();
      res.json({ ok: true, autopsy });
      return;
    }
    const msg = 'No se encontraron partidas recientes. Abre LoL o configura tu Riot API Key.';
    pushToast('info', msg);
    broadcast();
    res.status(404).json({ ok: false, code: 'MATCH_NOT_FOUND', message: msg });
  } catch (err) {
    sendError(res, err);
  }
});

// ================= SERVIR FRONTEND COMPILADO =================
const distCandidates = [
  path.resolve(__dirname, '../../client/dist'),
  path.resolve(__dirname, '../../../client/dist'),
  path.resolve(__dirname, '../../../../client/dist'),
];
const clientDist = distCandidates.find((p) => fs.existsSync(path.join(p, 'index.html')));

if (clientDist) {
  app.use(express.static(clientDist));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// ================= POLLING LIGERO LOCAL =================
function clearRetrySyncTimers(): void {
  for (const t of retrySyncTimers) clearTimeout(t);
  retrySyncTimers = [];
}

function schedulePostGameSyncRetries(): void {
  clearRetrySyncTimers();
  for (const delaySec of [5, 15, 40]) {
    const t = setTimeout(() => {
      if (!lcuConnected) return;
      void historyService.syncNow({ config, lcuConnected }).then(async (res) => {
        if (res.added > 0) {
          clearRetrySyncTimers();
          const latest = await historyService.getLatestCachedOrFetchAutopsy({
            mode: 'live',
            config,
            lcuConnected,
          });
          if (latest) cachedLiveAutopsy = latest;
          broadcast();
        }
      });
    }, delaySec * 1000);
    retrySyncTimers.push(t);
  }
}

async function pollLoop(): Promise<void> {
  if (isPolling) return;
  isPolling = true;

  try {
    const wasConnected = lcuConnected;
    const prevPhase = livePhase;

    const [lcuRes, liveRes] = await Promise.all([
      pollLcu(config.lolInstallPath, { primaryRole: config.primaryRole }),
      pollLiveClient(),
    ]);

    lcuConnected = lcuRes.connected;
    livePhase = lcuRes.phase;
    summonerDisplay = lcuRes.summonerDisplay;
    summonerLevel = lcuRes.summonerLevel;
    rankedSummary = lcuRes.rankedSummary;
    topMasteryChampions = lcuRes.topMasteryChampions;
    lastError = lcuRes.error;

    let accountSwitched = false;
    if (lcuRes.connected && lcuRes.puuid) {
      accountSwitched = historyService.setActiveLcuAccount({
        puuid: lcuRes.puuid,
        riotId: lcuRes.summonerDisplay,
        level: lcuRes.summonerLevel,
        solo: lcuRes.solo,
        flex: lcuRes.flex,
        topMasteryChampions: lcuRes.topMasteryChampions,
      });
      if (accountSwitched) {
        cachedLiveAutopsy = null;
      }
    }

    liveClientConnected = liveRes.connected;
    cachedLiveGame = liveRes.liveGame || null;

    const nextSession = updateLiveSessionCache(
      {
        champSelect: cachedLiveChampSelect,
        manualDraftVariants,
        lastPhase: prevPhase,
      },
      {
        phase: lcuRes.phase,
        champSelect: lcuRes.champSelect,
        liveClientConnected,
        isLiveMode: mode === 'live',
      }
    );
    cachedLiveChampSelect = nextSession.champSelect;
    manualDraftVariants = nextSession.manualDraftVariants;

    if (lcuConnected && !userChoseMode) {
      mode = 'live';
    }

    const justConnected = lcuConnected && (!wasConnected || accountSwitched);
    const justEndedGame =
      lcuConnected &&
      (livePhase === 'EndOfGame' || livePhase === 'WaitingForStats') &&
      prevPhase !== livePhase;

    if (justConnected) {
      void historyService.syncNow({ config, lcuConnected }).then(async () => {
        const latest = await historyService.getLatestCachedOrFetchAutopsy({
          mode: 'live',
          config,
          lcuConnected,
        });
        if (latest) {
          cachedLiveAutopsy = latest;
          if (activeMission?.id === 'default-cs') {
            activeMission = latest.nextMission;
          }
        }
        broadcast();
      });
    } else if (justEndedGame) {
      void pollLcu(config.lolInstallPath, { forceRefreshSlow: true });
      schedulePostGameSyncRetries();
    }

    broadcast();
  } finally {
    isPolling = false;
  }
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Prio] Servidor activo en http://127.0.0.1:${PORT}`);
  void refreshDDragonCache().then(() => broadcast());
  void pollLoop();
  setInterval(() => {
    void pollLoop();
  }, 2500);
});

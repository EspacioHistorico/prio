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
  RunePagePayload,
  SimulatorScenario,
  TimelineAutopsy,
  UserConfig,
} from '../../shared/types.js';
import { loadConfig, saveConfig } from './config.js';
import { fetchLcuRecentAutopsy, importRunePageToLcu, pollLcu } from './connectors/lcu.js';
import { pollLiveClient } from './connectors/liveClient.js';
import { fetchAndAnalyzeLatestMatch } from './connectors/riotApi.js';
import { getPatchVersion, refreshDDragonCache } from './ddragon.js';
import { computeAdaptiveBuild } from './engines/adaptiveBuildEngine.js';
import { getChampionCatalog } from './engines/championMeta.js';
import { analyzeDraft } from './engines/draftEngine.js';
import { generateGameplan30s } from './engines/gameplanEngine.js';
import {
  isAllowedWsUpgrade,
  sanitizeConfigUpdate,
  securityMiddleware,
  toPublicConfig,
} from './security.js';
import {
  buildSimulatedAutopsy,
  buildSimulatedChampSelect,
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
} from './simulator/scenarios.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4747);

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
let lastLcuAutopsyFetchAt = 0;
let toastCounter = 1;
let lastToast: AppSnapshot['lastToast'] = undefined;

let cachedLiveChampSelect: AppSnapshot['champSelect'] = null;
let cachedLiveGame: AppSnapshot['liveGame'] = null;
let manualDraftVariants: Record<number, string> = {};
let cachedLiveAutopsy: TimelineAutopsy | null = null; // SOLO partidas reales (LCU o Riot API)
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

    return {
      mode,
      simulatorScenario,
      phase: phaseMap[simulatorScenario],
      connection,
      config: toPublicConfig(config),
      champSelect: simCs,
      draftAnalysis: analyzeDraft(simCs, config, manualDraftVariants),
      gameplan: generateGameplan30s(buildSimulatedGameplanLobby(config), config),
      liveGame: simLive,
      adaptiveBuild: computeAdaptiveBuild(simLive, activeMission),
      autopsy: simAutopsy,
      activeMission,
      lastUpdated: new Date().toISOString(),
      lastToast,
    };
  }

  // Modo LIVE real: NUNCA mostrar la demo simulada de Ahri
  const champSelect = cachedLiveChampSelect;
  const draftAnalysis = champSelect ? analyzeDraft(champSelect, config, manualDraftVariants) : null;
  const gameplan = champSelect ? generateGameplan30s(champSelect, config) : null;
  const liveGame = cachedLiveGame;
  const adaptiveBuild = liveGame ? computeAdaptiveBuild(liveGame, activeMission) : null;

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
    lastUpdated: new Date().toISOString(),
    lastToast,
  };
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

function broadcast(): void {
  const snap = buildSnapshot();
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
  config = saveConfig(sanitizeConfigUpdate(req.body, config));
  pushToast('success', 'Ajustes de Prio guardados.');
  broadcast();
  res.json(buildSnapshot());
});

app.post('/api/lcu/sync-pool', (_req, res) => {
  if (!topMasteryChampions || topMasteryChampions.length === 0) {
    res.status(400).json({ ok: false, message: 'Abre LoL para leer tus campeones con más maestría.' });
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
    res.status(400).json({ ok: false, message: 'Página de runas inválida.' });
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
  // Si el usuario tiene Riot API Key, usar Riot API v5 oficial
  if (config.riotApiKey.trim()) {
    try {
      const autopsy = await fetchAndAnalyzeLatestMatch(config);
      cachedLiveAutopsy = autopsy;
      activeMission = autopsy.nextMission;
      mode = 'live';
      pushToast('success', `Partida real ${autopsy.matchId} analizada (Riot API).`);
      broadcast();
      res.json({ ok: true, autopsy });
      return;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Error consultando Riot API.';
      pushToast('error', message);
      broadcast();
      res.status(400).json({ ok: false, message });
      return;
    }
  }

  // Fallback inmediato: leer última partida real directamente desde tu cliente LoL abierto (LCU)
  if (lcuConnected) {
    const autopsy = await fetchLcuRecentAutopsy(config.lolInstallPath, config.targetElo);
    if (autopsy) {
      cachedLiveAutopsy = autopsy;
      activeMission = autopsy.nextMission;
      lastLcuAutopsyFetchAt = Date.now();
      mode = 'live';
      pushToast('success', `Última partida real cargada desde tu LoL (${autopsy.championName} · ${autopsy.kda}).`);
      broadcast();
      res.json({ ok: true, autopsy });
      return;
    }
    const msg = 'No se encontraron partidas recientes en tu historial local del cliente.';
    pushToast('info', msg);
    broadcast();
    res.status(404).json({ ok: false, message: msg });
    return;
  }

  const msg = 'Abre League of Legends o configura tu Riot API Key en Ajustes.';
  pushToast('error', msg);
  broadcast();
  res.status(400).json({ ok: false, message: msg });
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
async function pollLoop(): Promise<void> {
  const wasConnected = lcuConnected;
  const prevPhase = livePhase;

  const [lcuRes, liveRes] = await Promise.all([
    pollLcu(config.lolInstallPath),
    pollLiveClient(),
  ]);

  lcuConnected = lcuRes.connected;
  livePhase = lcuRes.phase;
  summonerDisplay = lcuRes.summonerDisplay;
  summonerLevel = lcuRes.summonerLevel;
  rankedSummary = lcuRes.rankedSummary;
  topMasteryChampions = lcuRes.topMasteryChampions;
  lastError = lcuRes.error;

  if (lcuRes.champSelect) {
    cachedLiveChampSelect = lcuRes.champSelect;
  } else if (lcuRes.phase !== 'ChampSelect' && lcuRes.phase !== 'GameStart') {
    cachedLiveChampSelect = null;
    if (mode === 'live') {
      manualDraftVariants = {};
    }
  }

  liveClientConnected = liveRes.connected;
  cachedLiveGame = liveRes.liveGame || null;

  // Si detectamos LoL abierto al arrancar y el usuario no eligió manualmente Simulador, ir directo a LIVE LoL
  if (lcuConnected && !userChoseMode) {
    mode = 'live';
  }

  // Cargar automáticamente tu última partida real desde LCU al conectar o terminar una partida
  const justConnected = lcuConnected && !wasConnected;
  const justEndedGame =
    lcuConnected &&
    (livePhase === 'EndOfGame' || livePhase === 'WaitingForStats') &&
    prevPhase !== livePhase;
  const staleAndEmpty =
    lcuConnected &&
    cachedLiveAutopsy === null &&
    Date.now() - lastLcuAutopsyFetchAt > 30000;

  if (justConnected || justEndedGame || staleAndEmpty) {
    lastLcuAutopsyFetchAt = Date.now();
    void fetchLcuRecentAutopsy(config.lolInstallPath, config.targetElo).then((autopsy) => {
      if (autopsy) {
        cachedLiveAutopsy = autopsy;
        activeMission = autopsy.nextMission;
        broadcast();
      }
    });
  }

  broadcast();
}

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[Prio] Servidor activo en http://127.0.0.1:${PORT}`);
  void refreshDDragonCache().then(() => broadcast());
  void pollLoop();
  setInterval(() => {
    void pollLoop();
  }, 2500);
});

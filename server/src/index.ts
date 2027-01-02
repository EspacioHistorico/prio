import express from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocket, WebSocketServer } from 'ws';
import { resolveBrainLevel } from '../../shared/overlayPolicy.js';
import type {
  AppMode,
  AppSnapshot,
  ClientPhase,
  LcuTransport,
  LiveGameState,
  LoadoutExecutionState,
  LoadoutPart,
  MissionCard,
  Role,
  RunePagePayload,
  SimulatorScenario,
  TimelineAutopsy,
  UserConfig,
} from '../../shared/types.js';
import { loadConfig, saveConfig } from './config.js';
import { enableLolBorderlessMode, readLolWindowMode } from './connectors/gameCfg.js';
import {
  fetchGameflowMapId,
  hoverChampionInLcu,
  importRunePageToLcu,
  normalizeChampSelect,
  normalizeClientPhase,
  pollLcu,
  sanitizeLcuText,
  type RawSummoner,
} from './connectors/lcu.js';
import { LcuSocket, type ChampSelectEventPayload } from './connectors/lcuSocket.js';
import { pollLiveClient } from './connectors/liveClient.js';
import { LiveEventLedger } from './connectors/liveEvents.js';
import { getPatchVersion, refreshDDragonCache } from './ddragon.js';
import { computeAdaptiveBuild } from './engines/adaptiveBuildEngine.js';
import { getChampionCatalog, resolveChampion } from './engines/championMeta.js';
import { analyzeDraft, buildSingleChampionDraftView } from './engines/draftEngine.js';
import {
  computeEnemySpellTimers,
  computeEpicObjectiveTimers,
  computeSpellExpirySec,
  type RawEnemySpellTimer,
  type TrackedSpell,
} from './engines/epicTimersEngine.js';
import { buildAramGuide, buildArenaGuide } from './engines/gameModesEngine.js';
import { generateGameplan30s } from './engines/gameplanEngine.js';
import { itemSetContentHash } from './engines/itemSetBuilder.js';
import { buildOverlaySnapshot } from './engines/overlayBuilder.js';
import { buildTabHudSnapshot } from './engines/tabStrategyEngine.js';
import { evaluateReactiveLiveCoach } from './engines/liveCoachReactiveEngine.js';
import { evaluateProStrategist } from './engines/proStrategistEngine.js';
import { createBrainMemory, evaluateBrain } from './engines/tacticalBrainEngine.js';
import { buildTierList } from './engines/tierListEngine.js';
import {
  autoSyncProBuildsOnStartup,
  getProSyncStatus,
  syncProBuildsFromRiot,
} from './services/proSyncService.js';
import {
  getCloudBaseUrl,
  getCloudConnectionStatus,
  scoutPlayersViaCloud,
  syncCloudTierStats,
} from './services/cloudMetaClient.js';
import { MobileCompanionBridge } from './services/mobileCompanionService.js';
import {
  isAllowedWsUpgrade,
  sanitizeConfigUpdate,
  securityMiddleware,
  toPublicConfig,
} from './security.js';
import { HistoryService, ServiceError } from './services/historyService.js';
import { ItemSetService } from './services/itemSetService.js';
import { fetchLcuRecommendedRunes } from './services/liveRuneSyncService.js';
import {
  buildLoadoutPreview,
  executeLoadoutImport,
  LoadoutSessionTracker,
} from './services/loadoutService.js';
import {
  applyDemoBrainCase,
  applyDemoPhaseOverride,
  buildSimulatedAutopsy,
  buildSimulatedChampSelect,
  buildSimulatedGameplanLobby,
  buildSimulatedLiveGame,
  VALID_DEMO_BRAIN_CASES,
  VALID_DEMO_PHASES,
  type DemoBrainCase,
  type DemoPhaseOverride,
} from './simulator/scenarios.js';
import { BrainRuntime, computeMatchupForLiveGame } from './state/brainRuntime.js';
import {
  applyChampSelectDelete,
  createBroadcastCoalescer,
  getLiveClientPollIntervalMs,
  updateLiveSessionCache,
  type LiveSessionCache,
} from './state/sessionState.js';

export const PRIO_VERSION = '0.2.1';

const moduleDir =
  typeof __dirname === 'string' && __dirname.length > 0
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

export interface CreatePrioServerOptions {
  port?: number;
  host?: string;
  clientDir?: string;
  startBackground?: boolean;
}

export interface PrioServerHandle {
  app: express.Express;
  server: http.Server;
  start: () => Promise<{ port: number }>;
  stop: () => Promise<void>;
}

export function createPrioServer(options: CreatePrioServerOptions = {}): PrioServerHandle {
  const targetPort =
    typeof options.port === 'number' ? options.port : Number(process.env.PORT || 4747);
  const targetHost = options.host || '127.0.0.1';
  const startBackground = options.startBackground ?? true;

  const historyService = new HistoryService();
  const itemSetService = new ItemSetService();
  const loadoutTracker = new LoadoutSessionTracker();
  const liveEventLedger = new LiveEventLedger();
  const brainRuntime = new BrainRuntime();
  let demoBrainCase: DemoBrainCase | null = null;
  let demoPhaseOverride: DemoPhaseOverride = 'auto';
  let lastGoodLiveAt = 0;

  let config: UserConfig = loadConfig();
  let mode: AppMode = startBackground ? 'live' : 'simulator';
  let userChoseMode = false;
  let simulatorScenario: SimulatorScenario = 'live_in_game';
  let simulatedGold = 1350;
  let livePhase: ClientPhase = 'Disconnected';
  let lcuConnected = false;
  let lcuTransport: LcuTransport = 'offline';
  let liveClientConnected = false;
  let summonerId: number | undefined;
  let summonerDisplay: string | undefined;
  let summonerLevel: number | undefined;
  let rankedSummary: string | undefined;
  let topMasteryChampions: string[] | undefined;
  let lastError: string | undefined;
  let toastCounter = 1;
  let lastToast: AppSnapshot['lastToast'] = undefined;
  let lastBroadcastDigest = '';
  let isLcuPolling = false;
  let isLiveClientPolling = false;
  let lcuRestTimer: ReturnType<typeof setTimeout> | null = null;
  let liveClientTimer: ReturnType<typeof setTimeout> | null = null;
  let lastLiveClientIntervalMs: number | null | undefined = undefined;
  let retrySyncTimers: ReturnType<typeof setTimeout>[] = [];
  let itemSetDebounceTimer: ReturnType<typeof setTimeout> | null = null;
  let hasSyncedCurrentLcuSession = false;
  let lastLoadoutState: LoadoutExecutionState | null = null;
  let isStopping = false;
  const manualSpellTimers = new Map<string, RawEnemySpellTimer>();

  let liveSession: LiveSessionCache = {
    champSelect: null,
    planChampSelect: null,
    manualDraftVariants: {},
    lastPhase: 'Disconnected',
    fallbackSessionKey: null,
  };
  let cachedLiveGame: AppSnapshot['liveGame'] = null;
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
      lcuTransport,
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
      const baseSimLive = buildSimulatedLiveGame(config, simulatedGold);
      const patchedSimLive = demoBrainCase
        ? applyDemoBrainCase(baseSimLive, demoBrainCase)
        : baseSimLive;
      const simLive = applyDemoPhaseOverride(patchedSimLive, demoPhaseOverride);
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
      const simLiveVariantId = simLiveMeta ? liveSession.manualDraftVariants[simLiveMeta.key] : undefined;
      const simHudMode = config.overlay.tabHudMode === 'team' ? 'team' : 'soloq';
      const simMatchup = computeMatchupForLiveGame(simLive);
      const simBrainLevel = resolveBrainLevel();
      const simBrain =
        simBrainLevel === 'off'
          ? null
          : evaluateBrain(
              {
                live: simLive,
                mode: simHudMode,
                role: simCs.playerRole,
                matchup: simMatchup,
                level: simBrainLevel,
              },
              createBrainMemory()
            ).snapshot;

      const simReactive = evaluateReactiveLiveCoach(simLive, simCs.playerRole);
      const simStrategist = evaluateProStrategist({
        live: simLive,
        role: simCs.playerRole,
        mode: simHudMode,
        brain: simBrain,
        matchup: simMatchup,
      });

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
          liveSession.manualDraftVariants,
          liveSession.manualEnemyChampionId
        ),
        gameplan: generateGameplan30s(simLobby, config, {
          liveGame: simulatorScenario === 'live_in_game' ? simLive : null,
          manualVariants: liveSession.manualDraftVariants,
          personalStats: simDraftStats,
        }),
        liveGame: simLive,
        adaptiveBuild: computeAdaptiveBuild(simLive, activeMission, {
          variantId: simLiveVariantId,
          playerRole: simCs.playerRole,
          personalStats: simDraftStats,
        }),
        tacticalBrain: simBrain,
        proStrategist: simStrategist,
        liveCoachAlerts: simReactive.alerts,
        playerComboGuide: simReactive.comboGuide,
        epicTimers: computeEpicObjectiveTimers(simLive),
        enemySpellTimers: computeEnemySpellTimers(manualSpellTimers.values(), simLive.gameTime),
        autopsy: simAutopsy,
        activeMission,
        profile: historyService.getProfile('simulator', config),
        loadout: null,
        overlayHint: readLolWindowMode(config.lolInstallPath),
        historyRevision: historyService.getRevision(),
        lastUpdated: new Date().toISOString(),
        lastToast,
      };
    }

    const champSelect =
      liveSession.champSelect && liveSession.manualDraftRole
        ? { ...liveSession.champSelect, playerRole: liveSession.manualDraftRole }
        : liveSession.champSelect;
    const planSource = liveSession.planChampSelect ?? liveSession.champSelect;
    const effectiveRole =
      liveSession.manualDraftRole ?? champSelect?.playerRole ?? planSource?.playerRole ?? config.primaryRole;
    const liveDraftStats = historyService.getDraftPersonalStats('live', config, effectiveRole);
    const draftAnalysis = champSelect
      ? analyzeDraft(
          champSelect,
          config,
          liveDraftStats,
          liveSession.manualDraftVariants,
          liveSession.manualEnemyChampionId
        )
      : null;
    const liveGame = cachedLiveGame;
    const gameplan = planSource
      ? generateGameplan30s(planSource, config, {
          liveGame,
          manualVariants: liveSession.manualDraftVariants,
          personalStats: liveDraftStats,
        })
      : null;
    const liveMeta = liveGame
      ? resolveChampion(liveGame.activePlayer.championName, { warn: false })
      : null;
    const liveVariantId = liveMeta ? liveSession.manualDraftVariants[liveMeta.key] : undefined;
    const adaptiveBuild = liveGame
      ? computeAdaptiveBuild(liveGame, activeMission, {
          variantId: liveVariantId,
          playerRole: effectiveRole,
          personalStats: liveDraftStats,
        })
      : null;

    const liveReactive = liveGame ? evaluateReactiveLiveCoach(liveGame, effectiveRole) : null;
    const liveHudMode = config.overlay.tabHudMode === 'team' ? 'team' : 'soloq';
    const liveBrainSnap = brainRuntime.current();
    const liveStrategist = liveGame
      ? evaluateProStrategist({
          live: liveGame,
          role: effectiveRole,
          mode: liveHudMode,
          brain: liveBrainSnap,
          matchup: computeMatchupForLiveGame(liveGame),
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
      tacticalBrain: liveBrainSnap,
      proStrategist: liveStrategist,
      liveCoachAlerts: liveReactive?.alerts ?? [],
      playerComboGuide: liveReactive?.comboGuide ?? null,
      epicTimers: computeEpicObjectiveTimers(liveGame),
      enemySpellTimers: liveGame
        ? computeEnemySpellTimers(manualSpellTimers.values(), liveGame.gameTime)
        : [],
      autopsy: cachedLiveAutopsy,
      activeMission,
      profile: historyService.getProfile('live', config),
      loadout: lastLoadoutState,
      overlayHint: readLolWindowMode(config.lolInstallPath),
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
  const overlayClients = new WeakSet<WebSocket>();
  const tabHudClients = new WeakSet<WebSocket>();

  server.on('upgrade', (req, socket, head) => {
    const parsedUrl = new URL(req.url || '/', `http://${targetHost}:${targetPort}`);
    if (parsedUrl.pathname !== '/ws' || !isAllowedWsUpgrade(req)) {
      socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
      socket.destroy();
      return;
    }
    const viewParam = parsedUrl.searchParams.get('view');
    wss.handleUpgrade(req, socket, head, (ws) => {
      if (viewParam === 'overlay') overlayClients.add(ws);
      else if (viewParam === 'tab-hud') tabHudClients.add(ws);
      wss.emit('connection', ws, req);
    });
  });

  function broadcast(force = false): void {
    if (isStopping) return;
    const snap = buildSnapshot();
    const { lastUpdated: _ignored, ...comparable } = snap;
    const digest = JSON.stringify(comparable);
    if (!force && digest === lastBroadcastDigest) return;
    lastBroadcastDigest = digest;

    const fullPayload = JSON.stringify(snap);
    const overlayPayload = JSON.stringify(buildOverlaySnapshot(snap));
    const tabHudPayload = JSON.stringify(buildTabHudSnapshot(snap));
    for (const client of wss.clients) {
      if (client.readyState === WebSocket.OPEN) {
        if (overlayClients.has(client)) client.send(overlayPayload);
        else if (tabHudClients.has(client)) client.send(tabHudPayload);
        else client.send(fullPayload);
      }
    }
  }

  wss.on('connection', (ws) => {
    const snap = buildSnapshot();
    if (overlayClients.has(ws)) ws.send(JSON.stringify(buildOverlaySnapshot(snap)));
    else if (tabHudClients.has(ws)) ws.send(JSON.stringify(buildTabHudSnapshot(snap)));
    else ws.send(JSON.stringify(snap));
  });

  const broadcastCoalescer = createBroadcastCoalescer(broadcast, 50);

  // ================= REST API =================

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'prio',
      version: PRIO_VERSION,
      patch: getPatchVersion(),
      mode,
      lcuConnected,
      lcuTransport,
      summonerDisplay,
    });
  });

  app.get('/api/state', (_req, res) => {
    res.json(buildSnapshot());
  });

  app.get('/api/overlay/state', (_req, res) => {
    res.json(buildOverlaySnapshot(buildSnapshot()));
  });

  app.get('/api/tab-hud/state', (_req, res) => {
    res.json(buildTabHudSnapshot(buildSnapshot()));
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

  app.get('/api/tier-list', (req, res) => {
    const rawRole = typeof req.query.role === 'string' ? req.query.role.toUpperCase() : 'ALL';
    const valid = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY', 'ALL'];
    const role = valid.includes(rawRole) ? (rawRole as Role | 'ALL') : 'ALL';
    res.json({ ok: true, patch: getPatchVersion(), role, entries: buildTierList(role) });
  });

  app.get('/api/pro-builds/status', (_req, res) => {
    res.json({ ok: true, status: getProSyncStatus() });
  });

  app.get('/api/cloud/status', (_req, res) => {
    res.json({ ok: true, cloud: getCloudConnectionStatus() });
  });

  const DEFAULT_CHECKOUT_MONTHLY =
    'https://buy.polar.sh/polar_cl_Jz38tZ7NYbnpjkE75UjAbSIHxWKphjuqf08400E7cpX';
  const DEFAULT_CHECKOUT_ANNUAL =
    'https://buy.polar.sh/polar_cl_Lkx73Xt5alJ3f9tpZdgafD69G8yewL2MzW6hi2GUT6a';
  const DEFAULT_CHECKOUT_FOUNDER =
    'https://buy.polar.sh/polar_cl_6cf3GVkMGPqDP81qXHC1WLIRR5cuG61DxEdjf1OjU9M';

  app.get('/api/cloud/site-config', async (_req, res) => {
    const baseUrl = getCloudBaseUrl();
    const fallbackUrl = baseUrl || 'https://www.priogg.com';
    if (!baseUrl) {
      res.json({
        ok: true,
        cloudUrl: fallbackUrl,
        paymentProvider: 'polar',
        checkoutMonthlyUrl: DEFAULT_CHECKOUT_MONTHLY,
        checkoutAnnualUrl: DEFAULT_CHECKOUT_ANNUAL,
        checkoutFounderUrl: DEFAULT_CHECKOUT_FOUNDER,
      });
      return;
    }
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 4000);
      const r = await fetch(`${baseUrl}/api/site-config.json`, { signal: controller.signal });
      clearTimeout(timer);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const d = (await r.json()) as {
        paymentProvider?: string;
        checkoutMonthlyUrl?: string;
        checkoutAnnualUrl?: string;
        checkoutFounderUrl?: string;
      };
      res.json({
        ok: true,
        cloudUrl: fallbackUrl,
        paymentProvider: d.paymentProvider || 'polar',
        checkoutMonthlyUrl: d.checkoutMonthlyUrl || DEFAULT_CHECKOUT_MONTHLY,
        checkoutAnnualUrl: d.checkoutAnnualUrl || DEFAULT_CHECKOUT_ANNUAL,
        checkoutFounderUrl: d.checkoutFounderUrl || DEFAULT_CHECKOUT_FOUNDER,
      });
    } catch {
      res.json({
        ok: true,
        cloudUrl: fallbackUrl,
        paymentProvider: 'polar',
        checkoutMonthlyUrl: DEFAULT_CHECKOUT_MONTHLY,
        checkoutAnnualUrl: DEFAULT_CHECKOUT_ANNUAL,
        checkoutFounderUrl: DEFAULT_CHECKOUT_FOUNDER,
      });
    }
  });

  app.get('/api/cloud/scout', async (req, res) => {
    const rawRegion = String(req.query.region || config.region || 'LA2').toUpperCase();
    const region = (['LA1', 'LA2', 'BR1', 'NA1', 'EUW1', 'KR'].includes(rawRegion)
      ? rawRegion
      : config.region || 'LA2') as UserConfig['region'];
    const names = String(req.query.names || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const players = await scoutPlayersViaCloud(region, names);
    res.json({ ok: true, region, players });
  });

  app.post('/api/license/activate', async (req, res) => {
    const body = (req.body || {}) as { licenseKey?: string };
    const licenseKey = String(body.licenseKey || '').trim();
    if (licenseKey.length < 8) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Ingresa una clave de licencia válida.',
      });
      return;
    }

    const masked = `${licenseKey.slice(0, 4)}••••${licenseKey.slice(-4)}`;
    const baseUrl = getCloudBaseUrl();

    if (!baseUrl) {
      if (licenseKey === 'PRIO-FOUNDER-DEMO') {
        config.license = {
          tier: 'founder',
          active: true,
          holderEmail: 'founder@prio.gg',
          keyMasked: masked,
          validatedAt: new Date().toISOString(),
          source: 'founder_local',
        };
        saveConfig(config);
        broadcast(true);
        res.json({ ok: true, license: config.license, message: 'Pase Fundador activado.' });
        return;
      }
      res.status(400).json({
        ok: false,
        message: 'Clave de licencia inválida o sin conexión con Prio Cloud.',
      });
      return;
    }

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 7000);
      const verifyRes = await fetch(`${baseUrl}/api/license/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey, instanceName: 'Prio Desktop' }),
        signal: controller.signal,
      });
      clearTimeout(timer);
      const data = (await verifyRes.json()) as {
        valid?: boolean;
        tier?: 'free' | 'plus' | 'founder';
        holderEmail?: string | null;
        keyMasked?: string | null;
        source?: 'polar' | 'lemon_squeezy' | 'founder_local' | 'free';
        message?: string;
      };

      if (!verifyRes.ok || !data.valid) {
        res.status(400).json({
          ok: false,
          message: data.message || 'Clave de licencia inválida o expirada.',
        });
        return;
      }

      config.license = {
        tier: data.tier === 'founder' ? 'founder' : 'plus',
        active: true,
        holderEmail: data.holderEmail ?? null,
        keyMasked: data.keyMasked || masked,
        validatedAt: new Date().toISOString(),
        source: data.source || 'polar',
      };
      saveConfig(config);
      pushToast(
        'success',
        config.license.tier === 'founder'
          ? '¡Pase Fundador activado!'
          : '¡Prio+ activado!'
      );
      broadcast(true);
      res.json({
        ok: true,
        license: config.license,
        message: data.message || 'Licencia activada correctamente.',
      });
    } catch {
      res.status(502).json({
        ok: false,
        message: 'No se pudo validar la licencia con Prio Cloud.',
      });
    }
  });

  app.post('/api/license/deactivate', (_req, res) => {
    config.license = { tier: 'free', active: false, source: 'free' };
    config.theme = 'hextech';
    saveConfig(config);
    pushToast('info', 'Licencia desactivada en este equipo.');
    broadcast(true);
    res.json({ ok: true, license: config.license });
  });

  app.post('/api/pro-builds/sync', async (_req, res) => {
    const status = await syncProBuildsFromRiot(config);
    pushToast(
      status.totalRecords > 0 ? 'success' : 'info',
      status.lastMessage || 'Sincronización Pro finalizada.'
    );
    broadcast();
    res.json({ ok: true, status });
  });

  const mobileBridge = new MobileCompanionBridge(
    () => {
      const addr = server.address();
      return typeof addr === 'object' && addr ? addr.port : targetPort;
    },
    () => {
      const candidate =
        options.clientDir || path.resolve(moduleDir, '..', '..', '..', 'client', 'dist');
      return fs.existsSync(candidate) ? candidate : null;
    }
  );

  app.get('/api/mobile/status', (_req, res) => {
    res.json({ ok: true, status: mobileBridge.getStatus() });
  });

  app.post('/api/mobile/enable', async (_req, res) => {
    try {
      const status = await mobileBridge.enable(4748);
      res.json({ ok: true, status });
    } catch (err) {
      const status = await mobileBridge.enable(0);
      res.json({ ok: true, status, note: err instanceof Error ? err.message : undefined });
    }
  });

  app.post('/api/mobile/disable', async (_req, res) => {
    const status = await mobileBridge.disable();
    res.json({ ok: true, status });
  });

  // === Sprint 11: Borderless 1-clic + Timers de hechizos + ARAM / Arena ===
  app.post('/api/system/enable-borderless', (_req, res) => {
    if (liveClientConnected) {
      res.status(409).json({
        ok: false,
        message: 'Cierra la partida actual de LoL antes de modificar game.cfg.',
      });
      return;
    }
    const result = enableLolBorderlessMode(config.lolInstallPath);
    if (result.ok) {
      pushToast('success', result.message);
      broadcast(true);
      res.json(result);
    } else {
      res.status(400).json(result);
    }
  });

  app.post('/api/live/spell-timer', (req, res) => {
    const body = (req.body || {}) as {
      championName?: string;
      spell?: string;
      reduced?: boolean;
    };
    const championName = String(body.championName || '').trim().slice(0, 40);
    const spell = String(body.spell || '').toLowerCase() as TrackedSpell;
    if (!championName || !['flash', 'tp', 'ignite'].includes(spell)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Especifica championName y spell (flash, tp o ignite).',
      });
      return;
    }
    const currentSnap = buildSnapshot();
    const gameTime = currentSnap.liveGame?.gameTime ?? 0;
    const key = `${championName.toLowerCase()}::${spell}`;
    const expiresAtGameSec = computeSpellExpirySec(gameTime, spell, Boolean(body.reduced));
    manualSpellTimers.set(key, { championName, spell, expiresAtGameSec });
    broadcast(true);
    res.json({
      ok: true,
      timers: computeEnemySpellTimers(manualSpellTimers.values(), gameTime),
    });
  });

  app.delete('/api/live/spell-timer', (req, res) => {
    const body = (req.body || {}) as { championName?: string; spell?: string };
    const championName = String(body.championName || '').trim().toLowerCase();
    const spell = String(body.spell || '').trim().toLowerCase();
    if (championName && spell) {
      manualSpellTimers.delete(`${championName}::${spell}`);
    } else if (championName) {
      for (const k of Array.from(manualSpellTimers.keys())) {
        if (k.startsWith(`${championName}::`)) manualSpellTimers.delete(k);
      }
    } else {
      manualSpellTimers.clear();
    }
    const currentSnap = buildSnapshot();
    const gameTime = currentSnap.liveGame?.gameTime ?? 0;
    broadcast(true);
    res.json({
      ok: true,
      timers: computeEnemySpellTimers(manualSpellTimers.values(), gameTime),
    });
  });

  app.get('/api/modes/aram/:ref', (req, res) => {
    const rawRef = decodeURIComponent(req.params.ref || '').trim();
    const numeric = /^\d+$/.test(rawRef) ? Number(rawRef) : rawRef;
    const guide = buildAramGuide(numeric, config.flashKey);
    if (!guide) {
      res.status(404).json({ ok: false, code: 'INVALID_INPUT', message: 'Campeón no encontrado.' });
      return;
    }
    res.json({ ok: true, guide });
  });

  app.get('/api/modes/arena/:ref', (req, res) => {
    const rawRef = decodeURIComponent(req.params.ref || '').trim();
    const numeric = /^\d+$/.test(rawRef) ? Number(rawRef) : rawRef;
    const guide = buildArenaGuide(numeric);
    if (!guide) {
      res.status(404).json({ ok: false, code: 'INVALID_INPUT', message: 'Campeón no encontrado.' });
      return;
    }
    res.json({ ok: true, guide });
  });

  app.get('/api/champions/:ref/builds', (req, res) => {
    const rawRef = decodeURIComponent(req.params.ref || '').trim();
    const numeric = /^\d+$/.test(rawRef) ? Number(rawRef) : rawRef;
    const roleParam = typeof req.query.role === 'string' ? (req.query.role.toUpperCase() as Role) : null;
    const enemyParam = typeof req.query.enemy === 'string' && req.query.enemy.trim()
      ? (/^\d+$/.test(req.query.enemy.trim()) ? Number(req.query.enemy.trim()) : req.query.enemy.trim())
      : null;
    const variantParam = typeof req.query.variant === 'string' && req.query.variant.trim()
      ? req.query.variant.trim()
      : null;

    const result = buildSingleChampionDraftView({
      championRef: numeric,
      role: roleParam,
      config,
      enemyRef: enemyParam,
      selectedBuildId: variantParam,
    });
    if (!result) {
      res.status(404).json({ ok: false, code: 'INVALID_INPUT', message: 'Campeón no encontrado.' });
      return;
    }
    res.json({ ok: true, ...result });
  });

  app.post('/api/draft/variant', async (req, res) => {
    const body = req.body as { championId?: number; variantId?: string };
    if (
      typeof body.championId !== 'number' ||
      typeof body.variantId !== 'string' ||
      !body.variantId.trim()
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'championId y variantId son requeridos.',
      });
      return;
    }
    const nextVariants = {
      ...liveSession.manualDraftVariants,
      [body.championId]: body.variantId.trim(),
    };
    liveSession = {
      ...liveSession,
      manualDraftVariants: nextVariants,
    };

    if (
      mode === 'live' &&
      liveSession.champSelect?.playerLock?.locked &&
      config.autoImportOnLock
    ) {
      const effectiveRole = liveSession.manualDraftRole ?? liveSession.champSelect.playerRole;
      const stats = historyService.getDraftPersonalStats('live', config, effectiveRole);
      const prioUid = historyService.getOrCreatePrioItemSetUid();
      const execRes = await executeLoadoutImport({
        mode: 'live',
        lcuConnected,
        champSelect: liveSession.champSelect,
        config,
        auto: false,
        summonerId,
        summonerLevel,
        prioUid,
        manualVariants: nextVariants,
        personalStats: stats,
        manualRole: liveSession.manualDraftRole,
        manualEnemyChampionId: liveSession.manualEnemyChampionId,
        itemSetService,
        tracker: loadoutTracker,
      });
      lastLoadoutState = {
        sessionKey: execRes.sessionKey,
        championId: execRes.championId,
        results: execRes.results,
        auto: false,
      };
    }

    broadcast();
    res.json(buildSnapshot());
  });

  app.post('/api/draft/enemy', (req, res) => {
    const rawId = req.body?.championId;
    if (
      rawId !== null &&
      rawId !== undefined &&
      (typeof rawId !== 'number' || !Number.isFinite(rawId) || rawId < 0)
    ) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'championId inválido.' });
      return;
    }
    liveSession = {
      ...liveSession,
      manualEnemyChampionId: rawId && rawId > 0 ? Math.round(rawId) : null,
    };
    broadcast();
    res.json(buildSnapshot());
  });

  app.post('/api/draft/role', async (req, res) => {
    const role = req.body?.role as Role | undefined;
    if (!role || !['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].includes(role)) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Rol inválido.',
      });
      return;
    }
    liveSession = {
      ...liveSession,
      manualDraftRole: role,
    };

    if (
      mode === 'live' &&
      liveSession.champSelect?.playerLock?.locked &&
      config.autoImportOnLock
    ) {
      const stats = historyService.getDraftPersonalStats('live', config, role);
      const prioUid = historyService.getOrCreatePrioItemSetUid();
      const execRes = await executeLoadoutImport({
        mode: 'live',
        lcuConnected,
        champSelect: liveSession.champSelect,
        config,
        auto: false,
        summonerId,
        summonerLevel,
        prioUid,
        manualVariants: liveSession.manualDraftVariants,
        personalStats: stats,
        manualRole: role,
        manualEnemyChampionId: liveSession.manualEnemyChampionId,
        itemSetService,
        tracker: loadoutTracker,
      });
      lastLoadoutState = {
        sessionKey: execRes.sessionKey,
        championId: execRes.championId,
        results: execRes.results,
        auto: false,
      };
      const summaryMsg = execRes.results.map((r) => r.message).join(' · ');
      pushToast(execRes.ok ? 'success' : 'error', summaryMsg || `Rol cambiado a ${role}.`);
    } else {
      pushToast('info', `Rol de partida ajustado a ${role}.`);
    }

    broadcast();
    res.json(buildSnapshot());
  });

  app.post('/api/mode', (req, res) => {
    const body = req.body as { mode?: AppMode; scenario?: SimulatorScenario };
    const prevMode = mode;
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
    if (mode !== prevMode) {
      brainRuntime.reset();
      if (mode === 'live' && cachedLiveGame) {
        tickLiveBrain(cachedLiveGame);
      }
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

  app.post('/api/simulator/brain-case', (req, res) => {
    const rawCase = req.body?.case;
    if (
      typeof rawCase !== 'string' ||
      !(VALID_DEMO_BRAIN_CASES as readonly string[]).includes(rawCase)
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Caso de demo inválido.',
      });
      return;
    }
    demoBrainCase = rawCase as DemoBrainCase;
    mode = 'simulator';
    userChoseMode = true;
    broadcast();
    const snapshot = buildSnapshot();
    res.json({ ok: true, case: demoBrainCase, tacticalBrain: snapshot.tacticalBrain, snapshot });
  });

  app.post('/api/simulator/phase', (req, res) => {
    const rawPhase = req.body?.phase;
    if (
      typeof rawPhase !== 'string' ||
      !(VALID_DEMO_PHASES as readonly string[]).includes(rawPhase)
    ) {
      res.status(400).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Fase de demo inválida.',
      });
      return;
    }
    demoPhaseOverride = rawPhase as DemoPhaseOverride;
    mode = 'simulator';
    userChoseMode = true;
    broadcast();
    const snapshot = buildSnapshot();
    res.json({ ok: true, phase: demoPhaseOverride, proStrategist: snapshot.proStrategist, snapshot });
  });

  app.post('/api/config', (req, res) => {
    const prevApiKey = config.riotApiKey;
    const prevTabHudMode = config.overlay.tabHudMode;
    const sanitized = sanitizeConfigUpdate(req.body, config);
    let themeLockedNotice = false;
    if (sanitized.theme && sanitized.theme !== 'hextech' && !config.license?.active) {
      sanitized.theme = 'hextech';
      themeLockedNotice = true;
    }
    config = saveConfig(sanitized);
    if (config.riotApiKey !== prevApiKey) {
      historyService.onApiKeyChanged();
    }
    if (config.overlay.tabHudMode !== prevTabHudMode) {
      brainRuntime.reset();
      if (cachedLiveGame) {
        tickLiveBrain(cachedLiveGame);
      }
    }
    pushToast(
      themeLockedNotice ? 'info' : 'success',
      themeLockedNotice
        ? 'Los temas Premium se desbloquean con Prio+.'
        : 'Ajustes de Prio guardados.'
    );
    broadcast();
    res.json(buildSnapshot());
  });

  app.post('/api/lcu/sync-pool', (_req, res) => {
    if (!topMasteryChampions || topMasteryChampions.length === 0) {
      res.status(400).json({
        ok: false,
        code: 'LCU_OFFLINE',
        message: 'Abre LoL para leer tus campeones con más maestría.',
      });
      return;
    }
    config = saveConfig({ ...config, championPool: topMasteryChampions });
    pushToast('success', `Champion Pool sincronizado con tus mains: ${topMasteryChampions.join(', ')}`);
    broadcast();
    res.json({ ok: true, championPool: config.championPool });
  });

  app.post('/api/draft/hover', async (req, res) => {
    const championId = Number(req.body?.championId);
    if (!Number.isInteger(championId) || championId <= 0) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Campeón inválido.' });
      return;
    }
    if (mode === 'simulator') {
      res.json({ ok: true, simulated: true, message: '[Demo] En modo Demo no se toca tu cliente de LoL.' });
      return;
    }
    const cs = liveSession.champSelect;
    if (!cs || !cs.isMyTurn || typeof cs.myActionId !== 'number') {
      res.status(409).json({
        ok: false,
        code: 'INVALID_INPUT',
        message: 'Solo puedes marcar un campeón cuando es tu turno de banear o elegir.',
      });
      return;
    }
    const result = await hoverChampionInLcu(config.lolInstallPath, cs.myActionId, championId);
    res.status(result.ok ? 200 : result.code === 'LCU_OFFLINE' ? 503 : 400).json(result);
  });

  app.post('/api/runes/import', async (req, res) => {
    const runePage = req.body?.runePage as RunePagePayload | undefined;
    if (!runePage || !runePage.selectedPerkIds?.length) {
      res.status(400).json({ ok: false, code: 'INVALID_INPUT', message: 'Página de runas inválida.' });
      return;
    }

    if (mode === 'simulator') {
      pushToast('info', `[Demo] Runas "${runePage.name}" (${runePage.keystoneName}) listas para importar al abrir LoL.`);
      broadcast();
      res.json({
        ok: true,
        simulated: true,
        message: '[Demo] En modo Demo no se escribe nada en tu cliente de LoL.',
      });
      return;
    }

    const result = await importRunePageToLcu(config.lolInstallPath, runePage);
    pushToast(result.ok ? 'success' : 'error', result.message);
    broadcast();
    const status = result.ok
      ? 200
      : result.code === 'NO_SLOT'
        ? 409
        : result.code === 'LCU_OFFLINE'
          ? 503
          : 400;
    res.status(status).json(result);
  });

  app.get('/api/loadout/preview', async (_req, res) => {
    const cs = mode === 'simulator' ? buildSimulatedGameplanLobby(config) : liveSession.champSelect;
    if (!cs) {
      res.status(404).json({
        ok: false,
        code: 'NOT_IN_CHAMP_SELECT',
        message: 'Entra a Champ Select para ver la vista previa.',
      });
      return;
    }
    const role = cs.playerRole || config.primaryRole;
    const stats = historyService.getDraftPersonalStats(mode, config, role);
    const mapId = mode === 'simulator' ? 11 : await fetchGameflowMapId(config.lolInstallPath);
    const prioUid = mode === 'simulator' ? 'sim-prio-uid' : historyService.getOrCreatePrioItemSetUid();
    const built = buildLoadoutPreview({
      champSelect: cs,
      config,
      prioUid,
      mapId,
      manualVariants: liveSession.manualDraftVariants,
      personalStats: stats,
      manualRole: liveSession.manualDraftRole,
      manualEnemyChampionId: liveSession.manualEnemyChampionId,
    });
    if (!built) {
      res.status(404).json({
        ok: false,
        code: 'NOT_IN_CHAMP_SELECT',
        message: 'Aún no hay un campeón seleccionado.',
      });
      return;
    }
    res.json({ ok: true, preview: built.preview });
  });

  app.post('/api/loadout/import', async (req, res) => {
    const rawParts = req.body?.parts;
    const parts: LoadoutPart[] | undefined = Array.isArray(rawParts)
      ? rawParts.filter((p): p is LoadoutPart => p === 'runes' || p === 'spells' || p === 'itemSet')
      : undefined;

    const cs = mode === 'simulator' ? buildSimulatedGameplanLobby(config) : liveSession.champSelect;
    const role = cs?.playerRole || config.primaryRole;
    const stats = historyService.getDraftPersonalStats(mode, config, role);
    const prioUid = mode === 'simulator' ? 'sim-prio-uid' : historyService.getOrCreatePrioItemSetUid();

    const execRes = await executeLoadoutImport({
      mode,
      lcuConnected,
      champSelect: cs,
      config,
      parts,
      auto: false,
      summonerId,
      summonerLevel,
      prioUid,
      manualVariants: liveSession.manualDraftVariants,
      personalStats: stats,
      manualRole: liveSession.manualDraftRole,
      manualEnemyChampionId: liveSession.manualEnemyChampionId,
      itemSetService,
      tracker: loadoutTracker,
    });

    lastLoadoutState = {
      sessionKey: execRes.sessionKey,
      championId: execRes.championId,
      results: execRes.results,
      auto: false,
    };
    const summaryMsg = execRes.results.map((r) => r.message).join(' · ');
    pushToast(execRes.ok ? 'success' : 'error', summaryMsg || 'Preparación completada.');
    broadcast();
    res.json({ ok: execRes.ok, results: execRes.results });
  });

  app.post('/api/item-sets/restore', async (_req, res) => {
    if (!summonerId) {
      res.status(503).json({
        ok: false,
        code: 'LCU_OFFLINE',
        message: 'Abre LoL para restaurar tus sets de ítems.',
      });
      return;
    }
    const restoreRes = await itemSetService.restoreLatestBackup({
      lolInstallPath: config.lolInstallPath,
      summonerId,
    });
    pushToast(restoreRes.ok ? 'success' : 'error', restoreRes.message);
    broadcast();
    res.status(restoreRes.ok ? 200 : 400).json(restoreRes);
  });

  app.delete('/api/item-sets/prio', async (_req, res) => {
    if (!summonerId) {
      res.status(503).json({
        ok: false,
        code: 'LCU_OFFLINE',
        message: 'Abre LoL para quitar el set de Prio.',
      });
      return;
    }
    const prioUid = historyService.getOrCreatePrioItemSetUid();
    const rmRes = await itemSetService.removePrioSet({
      lolInstallPath: config.lolInstallPath,
      summonerId,
      prioUid,
    });
    pushToast(rmRes.ok ? 'success' : 'error', rmRes.message);
    broadcast();
    res.status(rmRes.ok ? 200 : 400).json(rmRes);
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
  const envClientDir = options.clientDir || process.env.PRIO_CLIENT_DIR;
  const distCandidates = [
    ...(envClientDir ? [path.resolve(envClientDir)] : []),
    path.resolve(moduleDir, '../../client/dist'),
    path.resolve(moduleDir, '../../../client/dist'),
    path.resolve(moduleDir, '../../../../client/dist'),
  ];
  const clientDist = distCandidates.find((p) => fs.existsSync(path.join(p, 'index.html')));

  if (clientDist) {
    app.use(express.static(clientDist));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(clientDist, 'index.html'));
    });
  }

  // ================= LCU WEBSOCKET + RESPALDO REST + :2999 =================
  function clearRetrySyncTimers(): void {
    for (const t of retrySyncTimers) clearTimeout(t);
    retrySyncTimers = [];
  }

  function schedulePostGameSyncRetries(): void {
    clearRetrySyncTimers();
    for (const delaySec of [5, 15, 40]) {
      const t = setTimeout(() => {
        if (isStopping || !lcuConnected) return;
        void historyService.syncNow({ config, lcuConnected }).then(async (res) => {
          if (res.added > 0 && !isStopping) {
            clearRetrySyncTimers();
            const latest = await historyService.getLatestCachedOrFetchAutopsy({
              mode: 'live',
              config,
              lcuConnected,
            });
            if (latest) cachedLiveAutopsy = latest;
            broadcastCoalescer.schedule();
          }
        });
      }, delaySec * 1000);
      retrySyncTimers.push(t);
    }
  }

  function syncHistoryOnConnect(): void {
    if (isStopping || !lcuConnected) return;
    void historyService.syncNow({ config, lcuConnected }).then(async () => {
      if (isStopping) return;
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
      broadcastCoalescer.schedule();
    });
  }

  const OUT_OF_GAME_PHASES = new Set<ClientPhase>([
    'EndOfGame',
    'WaitingForStats',
    'PreEndOfGame',
    'Lobby',
    'None',
    'Disconnected',
    'Matchmaking',
    'ReadyCheck',
    'ChampSelect',
  ]);

  function handlePhaseTransition(nextPhase: ClientPhase): void {
    const prevPhase = livePhase;
    livePhase = normalizeClientPhase(nextPhase);
    if (OUT_OF_GAME_PHASES.has(livePhase) && (liveClientConnected || cachedLiveGame !== null)) {
      liveClientConnected = false;
      cachedLiveGame = null;
      brainRuntime.reset();
    }
    liveSession = updateLiveSessionCache(liveSession, {
      phase: livePhase,
      champSelect: null,
      liveClientConnected,
      isLiveMode: mode === 'live',
    });

    const justEndedGame =
      lcuConnected &&
      (livePhase === 'EndOfGame' || livePhase === 'WaitingForStats' || livePhase === 'PreEndOfGame') &&
      prevPhase !== livePhase;
    if (justEndedGame) {
      void pollLcu(config.lolInstallPath, {
        forceRefreshSlow: true,
        primaryRole: config.primaryRole,
        fallbackSessionKey: liveSession.fallbackSessionKey ?? undefined,
      }).then((res) => {
        if (res.connected) {
          rankedSummary = res.rankedSummary ?? rankedSummary;
          topMasteryChampions = res.topMasteryChampions ?? topMasteryChampions;
        }
      });
      schedulePostGameSyncRetries();
    }

    if (
      !liveClientConnected &&
      (livePhase === 'EndOfGame' ||
        livePhase === 'WaitingForStats' ||
        livePhase === 'PreEndOfGame' ||
        livePhase === 'Lobby' ||
        livePhase === 'None' ||
        livePhase === 'Disconnected')
    ) {
      brainRuntime.reset();
    }

    rearmLiveClientPoll();
  }

  function tickLiveBrain(live: LiveGameState): void {
    const effectiveRole =
      liveSession.manualDraftRole ??
      liveSession.champSelect?.playerRole ??
      liveSession.planChampSelect?.playerRole ??
      config.primaryRole;
    const hudMode = config.overlay.tabHudMode === 'team' ? 'team' : 'soloq';
    brainRuntime.tick({
      live,
      mode: hudMode,
      role: effectiveRole,
    });
  }

  function rearmLiveClientPoll(): void {
    if (isStopping || !startBackground) return;
    const intervalMs = getLiveClientPollIntervalMs(lcuConnected, livePhase);
    if (intervalMs === lastLiveClientIntervalMs && (intervalMs === null || liveClientTimer !== null)) {
      return;
    }
    lastLiveClientIntervalMs = intervalMs;
    if (liveClientTimer) {
      clearInterval(liveClientTimer);
      liveClientTimer = null;
    }
    if (intervalMs !== null) {
      void pollLiveClientOnce();
      liveClientTimer = setInterval(() => {
        void pollLiveClientOnce();
      }, intervalMs);
    } else if (liveClientConnected || cachedLiveGame !== null) {
      liveClientConnected = false;
      cachedLiveGame = null;
      brainRuntime.reset();
      broadcastCoalescer.schedule();
    }
  }

  async function pollLiveClientOnce(): Promise<void> {
    if (isStopping || isLiveClientPolling) return;
    isLiveClientPolling = true;
    try {
      const liveRes = await pollLiveClient(liveEventLedger);
      if (liveRes.connected && liveRes.liveGame) {
        lastGoodLiveAt = Date.now();
        const prevBrain = JSON.stringify(brainRuntime.current());
        const changed =
          !liveClientConnected ||
          JSON.stringify(cachedLiveGame) !== JSON.stringify(liveRes.liveGame);
        liveClientConnected = true;
        cachedLiveGame = liveRes.liveGame;
        tickLiveBrain(cachedLiveGame);
        const brainChanged = JSON.stringify(brainRuntime.current()) !== prevBrain;
        if (changed || brainChanged) {
          broadcastCoalescer.schedule();
        }
      } else {
        // Tolerancia de 5 s ante un fallo aislado de :2999 para evitar parpadeos
        if (cachedLiveGame && Date.now() - lastGoodLiveAt < 5000) {
          return;
        }
        const changed = liveClientConnected || cachedLiveGame !== null;
        liveClientConnected = false;
        cachedLiveGame = null;
        brainRuntime.reset();
        if (changed) {
          broadcastCoalescer.schedule();
        }
      }
    } finally {
      isLiveClientPolling = false;
    }
  }

  const lcuSocket = new LcuSocket({
    getInstallPath: () => config.lolInstallPath,
  });

  lcuSocket.on('state', (state) => {
    if (isStopping) return;
    if (state === 'EN_VIVO') {
      const wasConnected = lcuConnected;
      lcuConnected = true;
      lcuTransport = 'ws';
      lastError = undefined;
      if (lcuConnected && !userChoseMode) {
        mode = 'live';
      }
      if (!wasConnected || !hasSyncedCurrentLcuSession) {
        hasSyncedCurrentLcuSession = true;
        syncHistoryOnConnect();
      }
      void runLcuRestPollOnce(true);
      rearmLiveClientPoll();
      broadcastCoalescer.schedule();
    } else if (state === 'SIN_LOCKFILE') {
      lcuConnected = false;
      lcuTransport = 'offline';
      livePhase = 'Disconnected';
      hasSyncedCurrentLcuSession = false;
      liveSession = updateLiveSessionCache(liveSession, {
        phase: 'Disconnected',
        champSelect: null,
        liveClientConnected,
        isLiveMode: mode === 'live',
      });
      rearmLiveClientPoll();
      broadcastCoalescer.schedule();
    } else if (lcuConnected && lcuTransport === 'ws') {
      lcuTransport = 'rest';
      broadcastCoalescer.schedule();
    }
  });

  lcuSocket.on('phase', (phase: ClientPhase) => {
    if (isStopping) return;
    handlePhaseTransition(phase);
    broadcastCoalescer.schedule();
  });

  lcuSocket.on('summoner', (sum: RawSummoner) => {
    if (isStopping || !sum) return;
    summonerId = sum.summonerId ?? summonerId;
    summonerDisplay =
      sum.gameName && sum.tagLine
        ? `${sum.gameName}#${sum.tagLine}`
        : sum.displayName || summonerDisplay;
    summonerLevel = sum.summonerLevel ?? summonerLevel;
    if (sum.puuid) {
      const switched = historyService.setActiveLcuAccount({
        puuid: sum.puuid,
        riotId: summonerDisplay,
        level: summonerLevel,
        topMasteryChampions,
      });
      if (switched) {
        cachedLiveAutopsy = null;
        syncHistoryOnConnect();
      }
    }
    broadcastCoalescer.schedule();
  });

  function processChampSelectLoadout(normalized: NonNullable<typeof liveSession.champSelect>): void {
    if (mode !== 'live') return;
    const effectiveRole = liveSession.manualDraftRole ?? normalized.playerRole;
    const syncChampId =
      (normalized.playerLock?.championId && normalized.playerLock.championId > 0
        ? normalized.playerLock.championId
        : null) ||
      (normalized.hoveredChampionId && normalized.hoveredChampionId > 0
        ? normalized.hoveredChampionId
        : null);
    if (syncChampId) {
      void fetchLcuRecommendedRunes(
        config.lolInstallPath,
        syncChampId,
        effectiveRole,
        getPatchVersion()
      ).then((pages) => {
        if (!isStopping && pages.length > 0) {
          broadcastCoalescer.schedule();
        }
      });
    }
    const decision = loadoutTracker.onChampSelectUpdate(normalized, config);
    if (decision.shouldAutoImport) {
      const stats = historyService.getDraftPersonalStats('live', config, effectiveRole);
      const prioUid = historyService.getOrCreatePrioItemSetUid();
      void executeLoadoutImport({
        mode: 'live',
        lcuConnected,
        champSelect: normalized,
        config,
        auto: true,
        summonerId,
        summonerLevel,
        prioUid,
        manualVariants: liveSession.manualDraftVariants,
        personalStats: stats,
        manualRole: liveSession.manualDraftRole,
        itemSetService,
        tracker: loadoutTracker,
      }).then((execRes) => {
        if (isStopping) return;
        lastLoadoutState = {
          sessionKey: execRes.sessionKey,
          championId: execRes.championId,
          results: execRes.results,
          auto: true,
        };
        broadcastCoalescer.schedule();
      });
    } else if (decision.shouldUpdateItemSet && summonerId) {
      if (itemSetDebounceTimer) clearTimeout(itemSetDebounceTimer);
      itemSetDebounceTimer = setTimeout(() => {
        itemSetDebounceTimer = null;
        if (isStopping || livePhase !== 'ChampSelect' || !liveSession.champSelect || !summonerId) return;
        const currentCs = liveSession.champSelect;
        const curRole = liveSession.manualDraftRole ?? currentCs.playerRole;
        const stats = historyService.getDraftPersonalStats('live', config, curRole);
        const prioUid = historyService.getOrCreatePrioItemSetUid();
        void fetchGameflowMapId(config.lolInstallPath).then((mapId) => {
          if (isStopping) return;
          const built = buildLoadoutPreview({
            champSelect: currentCs,
            config,
            prioUid,
            mapId,
            manualVariants: liveSession.manualDraftVariants,
            personalStats: stats,
            manualRole: liveSession.manualDraftRole,
          });
          if (!built) return;
          const nextHash = itemSetContentHash(built.itemSetRaw);
          if (!loadoutTracker.shouldRewriteItemSet(nextHash)) return;
          void itemSetService
            .applyPrioItemSet({
              lolInstallPath: config.lolInstallPath,
              summonerId: summonerId!,
              prioUid,
              prioSet: built.itemSetRaw,
              mapId,
            })
            .then((res) => {
              if (res.status === 'applied') loadoutTracker.recordItemSetApplied(nextHash);
            });
        });
      }, 1000);
    }
  }

  lcuSocket.on('champSelect', (payload: ChampSelectEventPayload) => {
    if (isStopping) return;
    if (payload.eventType === 'Delete' || !payload.data) {
      if (itemSetDebounceTimer) {
        clearTimeout(itemSetDebounceTimer);
        itemSetDebounceTimer = null;
      }
      loadoutTracker.resetSession();
      lastLoadoutState = null;
      liveSession = applyChampSelectDelete(liveSession);
      broadcastCoalescer.schedule();
      return;
    }

    const stableFallback =
      liveSession.fallbackSessionKey ||
      (typeof payload.data.gameId === 'number' && payload.data.gameId > 0
        ? String(payload.data.gameId)
        : crypto.randomUUID());

    const normalized = normalizeChampSelect(payload.data, config, {
      fallbackSessionKey: stableFallback,
    });

    liveSession = updateLiveSessionCache(liveSession, {
      phase: 'ChampSelect',
      champSelect: normalized,
      liveClientConnected,
      isLiveMode: mode === 'live',
    });
    livePhase = 'ChampSelect';

    processChampSelectLoadout(normalized);

    rearmLiveClientPoll();
    broadcastCoalescer.schedule();
  });

  async function runLcuRestPollOnce(isReconciliation = false): Promise<void> {
    if (isStopping || isLcuPolling) return;
    isLcuPolling = true;
    try {
      const wsLive = lcuSocket.isLive();
      const wasConnected = lcuConnected;
      const lcuRes = await pollLcu(config.lolInstallPath, {
        forceRefreshSlow: isReconciliation,
        primaryRole: config.primaryRole,
        fallbackSessionKey: liveSession.fallbackSessionKey ?? undefined,
      });
      if (isStopping) return;

      if (lcuRes.connected) {
        lcuConnected = true;
        lcuTransport = wsLive ? 'ws' : 'rest';
        summonerId = lcuRes.summonerId ?? summonerId;
        summonerDisplay = lcuRes.summonerDisplay ?? summonerDisplay;
        summonerLevel = lcuRes.summonerLevel ?? summonerLevel;
        rankedSummary = lcuRes.rankedSummary ?? rankedSummary;
        topMasteryChampions = lcuRes.topMasteryChampions ?? topMasteryChampions;
        lastError = undefined;

        let accountSwitched = false;
        if (lcuRes.puuid) {
          accountSwitched = historyService.setActiveLcuAccount({
            puuid: lcuRes.puuid,
            riotId: summonerDisplay,
            level: summonerLevel,
            solo: lcuRes.solo,
            flex: lcuRes.flex,
            topMasteryChampions,
          });
          if (accountSwitched) {
            cachedLiveAutopsy = null;
          }
        }

        if (!wsLive) {
          handlePhaseTransition(lcuRes.phase);
          if (lcuRes.champSelect) {
            liveSession = updateLiveSessionCache(liveSession, {
              phase: lcuRes.phase,
              champSelect: lcuRes.champSelect,
              liveClientConnected,
              isLiveMode: mode === 'live',
            });
            processChampSelectLoadout(lcuRes.champSelect);
          }
        }

        if (!userChoseMode) {
          mode = 'live';
        }

        if (!wasConnected || accountSwitched || !hasSyncedCurrentLcuSession) {
          hasSyncedCurrentLcuSession = true;
          syncHistoryOnConnect();
        }
      } else if (!wsLive) {
        lcuConnected = false;
        lcuTransport = 'offline';
        lastError = lcuRes.error ? sanitizeLcuText(lcuRes.error) : undefined;
        if (livePhase !== 'Disconnected') {
          handlePhaseTransition('Disconnected');
        }
      }

      rearmLiveClientPoll();
      broadcastCoalescer.schedule();
    } finally {
      isLcuPolling = false;
    }
  }

  function scheduleLcuRestPoll(): void {
    if (isStopping || !startBackground) return;
    if (lcuRestTimer) {
      clearTimeout(lcuRestTimer);
      lcuRestTimer = null;
    }
    const delayMs = lcuSocket.isLive() ? 15_000 : 2_500;
    lcuRestTimer = setTimeout(() => {
      void runLcuRestPollOnce(lcuSocket.isLive()).finally(() => {
        scheduleLcuRestPoll();
      });
    }, delayMs);
  }

  async function start(): Promise<{ port: number }> {
    isStopping = false;
    return new Promise<{ port: number }>((resolve, reject) => {
      server.once('error', reject);
      server.listen(targetPort, targetHost, () => {
        server.removeListener('error', reject);
        const addr = server.address();
        const actualPort = typeof addr === 'object' && addr ? addr.port : targetPort;
        console.log(`[Prio] Servidor activo en http://${targetHost}:${actualPort}`);

        if (startBackground) {
          void refreshDDragonCache().then(() => {
            if (!isStopping) broadcast();
            return Promise.all([
              autoSyncProBuildsOnStartup(config),
              syncCloudTierStats(),
            ]);
          }).then(() => {
            if (!isStopping) broadcast();
          });
          lcuSocket.start();
          void runLcuRestPollOnce(false).finally(() => {
            scheduleLcuRestPoll();
          });
          rearmLiveClientPoll();
        }

        resolve({ port: actualPort });
      });
    });
  }

  async function stop(): Promise<void> {
    isStopping = true;
    broadcastCoalescer.cancel();
    clearRetrySyncTimers();
    if (lcuRestTimer) {
      clearTimeout(lcuRestTimer);
      lcuRestTimer = null;
    }
    if (liveClientTimer) {
      clearInterval(liveClientTimer);
      liveClientTimer = null;
    }
    if (itemSetDebounceTimer) {
      clearTimeout(itemSetDebounceTimer);
      itemSetDebounceTimer = null;
    }
    lcuSocket.stop();
    await mobileBridge.disable();

    for (const client of wss.clients) {
      try {
        client.terminate();
      } catch {
        // Ignorar al cerrar
      }
    }
    await new Promise<void>((resolve) => wss.close(() => resolve()));
    if (server.listening) {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  }

  return { app, server, start, stop };
}

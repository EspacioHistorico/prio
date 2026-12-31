import type { ChampSelectState, ClientPhase } from '../../../shared/types.js';

export interface LiveSessionCache {
  champSelect: ChampSelectState | null;
  planChampSelect?: ChampSelectState | null;
  manualDraftVariants: Record<number, string>;
  manualDraftRole?: ChampSelectState['playerRole'] | null;
  manualEnemyChampionId?: number | null;
  lastPhase: ClientPhase;
  fallbackSessionKey?: string | null;
}

const KEEP_PHASES = new Set<string>(['ChampSelect', 'GameStart', 'InProgress', 'Reconnect']);
const LIVE_CLIENT_ACTIVE_PHASES = new Set<string>(['GameStart', 'InProgress', 'Reconnect']);

export function applyChampSelectDelete(prev: LiveSessionCache): LiveSessionCache {
  return {
    champSelect: null,
    planChampSelect: prev.planChampSelect ?? prev.champSelect,
    manualDraftVariants: prev.manualDraftVariants,
    manualDraftRole: null,
    manualEnemyChampionId: null,
    lastPhase: prev.lastPhase,
    fallbackSessionKey: null,
  };
}

export function updateLiveSessionCache(
  prev: LiveSessionCache,
  input: {
    phase: ClientPhase;
    champSelect: ChampSelectState | null;
    liveClientConnected: boolean;
    isLiveMode: boolean;
  }
): LiveSessionCache {
  if (input.champSelect) {
    const enteringNewChampSelect = prev.lastPhase !== 'ChampSelect';
    return {
      champSelect: input.champSelect,
      planChampSelect: input.champSelect,
      manualDraftVariants:
        enteringNewChampSelect && input.isLiveMode ? {} : prev.manualDraftVariants,
      manualDraftRole:
        enteringNewChampSelect && input.isLiveMode ? null : (prev.manualDraftRole ?? null),
      manualEnemyChampionId:
        enteringNewChampSelect && input.isLiveMode ? null : (prev.manualEnemyChampionId ?? null),
      lastPhase: input.phase,
      fallbackSessionKey: input.champSelect.sessionKey,
    };
  }

  if (KEEP_PHASES.has(input.phase) || input.liveClientConnected) {
    return {
      champSelect: prev.champSelect,
      planChampSelect: prev.planChampSelect ?? prev.champSelect,
      manualDraftVariants: prev.manualDraftVariants,
      manualDraftRole: prev.manualDraftRole ?? null,
      manualEnemyChampionId: prev.manualEnemyChampionId ?? null,
      lastPhase: input.phase,
      fallbackSessionKey: prev.fallbackSessionKey ?? null,
    };
  }

  return {
    champSelect: null,
    planChampSelect: null,
    manualDraftVariants: input.isLiveMode ? {} : prev.manualDraftVariants,
    manualDraftRole: null,
    manualEnemyChampionId: null,
    lastPhase: input.phase,
    fallbackSessionKey: null,
  };
}

export function getLiveClientPollIntervalMs(
  lcuConnected: boolean,
  phase: ClientPhase
): number | null {
  if (LIVE_CLIENT_ACTIVE_PHASES.has(phase)) return 1000;
  if (!lcuConnected) return 5000;
  return null;
}

export interface BroadcastCoalescer {
  schedule: (force?: boolean) => void;
  flush: () => void;
  cancel: () => void;
}

export function createBroadcastCoalescer(
  fn: (force?: boolean) => void,
  windowMs = 50
): BroadcastCoalescer {
  let timer: ReturnType<typeof setTimeout> | null = null;
  let pendingForce = false;

  const flush = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    const force = pendingForce;
    pendingForce = false;
    fn(force);
  };

  const schedule = (force = false) => {
    if (force) pendingForce = true;
    if (timer) return;
    timer = setTimeout(flush, windowMs);
  };

  const cancel = () => {
    if (timer) {
      clearTimeout(timer);
      timer = null;
    }
    pendingForce = false;
  };

  return { schedule, flush, cancel };
}

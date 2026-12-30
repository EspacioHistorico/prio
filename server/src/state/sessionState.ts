import type { ChampSelectState, ClientPhase } from '../../../shared/types.js';

export interface LiveSessionCache {
  champSelect: ChampSelectState | null;
  manualDraftVariants: Record<number, string>;
  lastPhase: ClientPhase;
}

const KEEP_PHASES = new Set<string>(['ChampSelect', 'GameStart', 'InProgress', 'Reconnect']);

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
      manualDraftVariants:
        enteringNewChampSelect && input.isLiveMode ? {} : prev.manualDraftVariants,
      lastPhase: input.phase,
    };
  }

  if (KEEP_PHASES.has(input.phase) || input.liveClientConnected) {
    return {
      champSelect: prev.champSelect,
      manualDraftVariants: prev.manualDraftVariants,
      lastPhase: input.phase,
    };
  }

  return {
    champSelect: null,
    manualDraftVariants: input.isLiveMode ? {} : prev.manualDraftVariants,
    lastPhase: input.phase,
  };
}

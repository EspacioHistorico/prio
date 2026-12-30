import { BRAIN_LIVE_LEVEL, OVERLAY_LIVE_ALLOWED, resolveBrainLevel } from '../../../shared/overlayPolicy.js';
import type {
  BrainLevel,
  CompMatchup,
  LiveGameState,
  TacticalBrainSnapshot,
} from '../../../shared/types.js';
import { computeCompIdentity, computeCompMatchup } from '../engines/compIdentityEngine.js';
import {
  createBrainMemory,
  evaluateBrain,
  type BrainInput,
  type BrainMemory,
} from '../engines/tacticalBrainEngine.js';

export interface BrainRuntimeOptions {
  liveAllowed?: boolean;
  level?: BrainLevel;
}

function buildRosterKey(live: LiveGameState): string {
  const allies = live.allies
    .map((p) => p.championName)
    .sort()
    .join(',');
  const enemies = live.enemies
    .map((p) => p.championName)
    .sort()
    .join(',');
  const teleports = live.allies.filter((p) => p.teleport === 'spell').length;
  return `${allies}|${enemies}|tp:${teleports}`;
}

export function computeMatchupForLiveGame(live: LiveGameState): CompMatchup | null {
  const allyIds = live.allies.map((p) => p.championName);
  const enemyIds = live.enemies.map((p) => p.championName);
  const teleports = live.allies.filter((p) => p.teleport === 'spell').length;

  const allyIdentity = computeCompIdentity(allyIds, { teleports });
  const enemyIdentity = computeCompIdentity(enemyIds);
  if (allyIdentity.resolvedChampions < 3 || enemyIdentity.resolvedChampions < 3) {
    return null;
  }
  return computeCompMatchup(allyIdentity, enemyIdentity);
}

export class BrainRuntime {
  private memory: BrainMemory = createBrainMemory();
  private latest: TacticalBrainSnapshot | null = null;
  private cachedRosterKey: string | null = null;
  private cachedMatchup: CompMatchup | null = null;
  private readonly liveAllowed: boolean;
  private readonly level: BrainLevel;

  constructor(options: BrainRuntimeOptions = {}) {
    this.liveAllowed = options.liveAllowed ?? OVERLAY_LIVE_ALLOWED;
    this.level = options.level ?? BRAIN_LIVE_LEVEL;
  }

  tick(input: Omit<BrainInput, 'matchup' | 'level'>): void {
    const effectiveLevel = resolveBrainLevel(this.liveAllowed, this.level);
    if (effectiveLevel === 'off') {
      this.latest = null;
      return;
    }

    const rosterKey = buildRosterKey(input.live);
    if (rosterKey !== this.cachedRosterKey) {
      this.cachedRosterKey = rosterKey;
      this.cachedMatchup = computeMatchupForLiveGame(input.live);
    }

    const res = evaluateBrain(
      {
        ...input,
        matchup: this.cachedMatchup,
        level: effectiveLevel,
      },
      this.memory
    );
    this.memory = res.memory;
    this.latest = res.snapshot;
  }

  /**
   * Side-effect free read for buildSnapshot(), GET /api/state and WS connections.
   */
  current(): TacticalBrainSnapshot | null {
    return this.latest;
  }

  reset(): void {
    this.memory = createBrainMemory();
    this.latest = null;
    this.cachedRosterKey = null;
    this.cachedMatchup = null;
  }
}

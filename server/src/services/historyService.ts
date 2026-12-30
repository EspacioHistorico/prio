import type {
  ApiErrorCode,
  AppMode,
  ChampionPersonalStats,
  DataSource,
  MatchSummary,
  MissionCard,
  PlayerProfile,
  RankedQueueInfo,
  Role,
  TimelineAutopsy,
  UserConfig,
} from '../../../shared/types.js';
import {
  fetchLcuGameDetailAndTimeline,
  fetchLcuMatchList,
} from '../connectors/lcu.js';
import {
  fetchRiotGameDetailAndTimeline,
  fetchRiotMatchSummaries,
} from '../connectors/riotApi.js';
import { computeChampionStats, matchesQueueFilter } from '../engines/statsEngine.js';
import {
  analyzeTiltPatternsFromSummaries,
  analyzeTimeline,
} from '../engines/timelineEngine.js';
import {
  canonicalGameId,
  findLatestStoredProfile,
  loadProfileStore,
  mergeMatches,
  saveProfileStoreAtomic,
} from '../store/matchStore.js';
import {
  buildSimulatedAutopsy,
  buildSimulatedHistory,
  buildSimulatedProfile,
} from '../simulator/scenarios.js';

export class ServiceError extends Error {
  constructor(
    public code: ApiErrorCode,
    public status: number,
    message: string
  ) {
    super(message);
  }
}

export class HistoryService {
  private currentAccountKey: string | null = null;
  private currentProfile: PlayerProfile | null = null;
  private currentMatches: MatchSummary[] = [];
  private historyRevision = 1;
  private inFlightSync: Promise<{ added: number; totalStored: number; revision: number }> | null = null;
  private autopsyCache = new Map<string, TimelineAutopsy>();
  private readonly MAX_AUTOPSY_CACHE = 20;

  constructor() {
    this.loadLatestFromDisk();
  }

  private loadLatestFromDisk(): void {
    const latest = findLatestStoredProfile();
    if (latest) {
      this.currentProfile = latest.data.profile;
      this.currentMatches = latest.data.matches;
      this.historyRevision += 1;
    }
  }

  public getRevision(): number {
    return this.historyRevision;
  }

  public setActiveLcuAccount(info: {
    puuid: string;
    riotId?: string;
    level?: number;
    solo?: RankedQueueInfo | null;
    flex?: RankedQueueInfo | null;
    topMasteryChampions?: string[];
  }): boolean {
    const switched = this.currentAccountKey !== info.puuid;
    if (switched) {
      this.currentAccountKey = info.puuid;
      this.autopsyCache.clear();
      const stored = loadProfileStore(info.puuid);
      this.currentMatches = stored.matches;
      this.currentProfile = stored.profile;
      this.historyRevision += 1;
    }

    const stats = computeChampionStats(this.currentMatches, { queue: 'all' });
    const splashKey =
      stats[0]?.championKey ||
      this.currentMatches[0]?.championKey ||
      null;

    this.currentProfile = {
      riotId: info.riotId || this.currentProfile?.riotId || 'Jugador LoL',
      level: info.level ?? this.currentProfile?.level ?? null,
      solo: info.solo !== undefined ? info.solo : (this.currentProfile?.solo ?? null),
      flex: info.flex !== undefined ? info.flex : (this.currentProfile?.flex ?? null),
      splashChampionKey: splashKey,
      storedMatches: this.currentMatches.length,
      lastSyncAt: this.currentProfile?.lastSyncAt ?? null,
      source: 'lcu_local',
    };

    if (switched) {
      this.persist();
    }
    return switched;
  }

  private persist(): void {
    if (!this.currentAccountKey) return;
    saveProfileStoreAtomic(this.currentAccountKey, {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      profile: this.currentProfile,
      matches: this.currentMatches,
    });
  }

  private putAutopsyCache(cacheKey: string, autopsy: TimelineAutopsy): void {
    if (this.autopsyCache.has(cacheKey)) {
      this.autopsyCache.delete(cacheKey);
    }
    this.autopsyCache.set(cacheKey, autopsy);
    if (this.autopsyCache.size > this.MAX_AUTOPSY_CACHE) {
      const oldestKey = this.autopsyCache.keys().next().value;
      if (oldestKey) this.autopsyCache.delete(oldestKey);
    }
  }

  public getProfile(mode: AppMode, config: UserConfig): PlayerProfile | null {
    if (mode === 'simulator') return buildSimulatedProfile(config);
    return this.currentProfile;
  }

  public getMatches(
    mode: AppMode,
    config: UserConfig,
    opts?: { queue?: string; championId?: number; limit?: number }
  ): { matches: MatchSummary[]; totalStored: number; limit: number; revision: number } {
    const limit = Math.max(1, Math.min(100, opts?.limit ?? 20));
    const sourceList = mode === 'simulator' ? buildSimulatedHistory(config) : this.currentMatches;

    const filtered = sourceList.filter((m) => {
      if (!matchesQueueFilter(m.queueGroup, opts?.queue || 'all')) return false;
      if (opts?.championId && m.championId !== opts.championId) return false;
      return true;
    });

    return {
      matches: filtered.slice(0, limit),
      totalStored: filtered.length,
      limit,
      revision: this.historyRevision,
    };
  }

  public getChampionStats(
    mode: AppMode,
    config: UserConfig,
    opts?: { queue?: string; role?: Role | 'all' | null }
  ): { stats: ChampionPersonalStats[]; revision: number } {
    const sourceList = mode === 'simulator' ? buildSimulatedHistory(config) : this.currentMatches;
    return {
      stats: computeChampionStats(sourceList, {
        queue: opts?.queue || 'ranked',
        role: opts?.role || null,
      }),
      revision: this.historyRevision,
    };
  }

  public getDraftPersonalStats(
    mode: AppMode,
    config: UserConfig,
    role: Role
  ): ChampionPersonalStats[] {
    const sourceList = mode === 'simulator' ? buildSimulatedHistory(config) : this.currentMatches;
    // Ranked y normales en la Grieta (mapa 11), sin remakes
    const riftMatches = sourceList.filter(
      (m) =>
        m.mapId === 11 &&
        m.result !== 'REMAKE' &&
        (m.queueGroup === 'ranked_solo' ||
          m.queueGroup === 'ranked_flex' ||
          m.queueGroup === 'normal')
    );
    const byRole = computeChampionStats(riftMatches, { queue: 'all', role });
    const overall = computeChampionStats(riftMatches, { queue: 'all', role: null });
    return [...byRole, ...overall];
  }

  public async syncNow(params: {
    config: UserConfig;
    lcuConnected: boolean;
  }): Promise<{ added: number; totalStored: number; revision: number }> {
    if (this.inFlightSync) return this.inFlightSync;

    this.inFlightSync = this.doSync(params).finally(() => {
      this.inFlightSync = null;
    });
    return this.inFlightSync;
  }

  private async doSync(params: {
    config: UserConfig;
    lcuConnected: boolean;
  }): Promise<{ added: number; totalStored: number; revision: number }> {
    const { config, lcuConnected } = params;
    let totalAdded = 0;
    const incoming: MatchSummary[] = [];

    if (lcuConnected) {
      const lcuRes = await fetchLcuMatchList(config.lolInstallPath);
      if (lcuRes && lcuRes.puuid) {
        if (this.currentAccountKey !== lcuRes.puuid) {
          this.setActiveLcuAccount({ puuid: lcuRes.puuid });
        }
        incoming.push(...lcuRes.matches);
      }
    }

    // Completar hasta 20 con Riot API Key solo si el Riot ID coincide con la cuenta activa (o no hay LCU)
    if (config.riotApiKey.trim()) {
      const targetRiotId = this.currentProfile?.riotId || config.summonerName;
      if (targetRiotId && targetRiotId.includes('#')) {
        try {
          const riotRes = await fetchRiotMatchSummaries(config, 20, targetRiotId);
          incoming.push(...riotRes.matches);
          if (!this.currentAccountKey && !lcuConnected) {
            this.currentAccountKey = riotRes.puuid;
            const stored = loadProfileStore(riotRes.puuid);
            this.currentMatches = stored.matches;
          }
          if (this.currentProfile) {
            this.currentProfile = {
              ...this.currentProfile,
              source: lcuConnected ? 'lcu_local' : 'riot_api',
            };
          } else {
            this.currentProfile = {
              riotId: targetRiotId,
              level: null,
              solo: null,
              flex: null,
              splashChampionKey: riotRes.matches[0]?.championKey || null,
              storedMatches: 0,
              lastSyncAt: null,
              source: 'riot_api',
            };
          }
        } catch (err) {
          console.warn('[historyService] Sync Riot API omitido:', err instanceof Error ? err.message : err);
        }
      }
    }

    if (incoming.length > 0 && this.currentAccountKey) {
      const merged = mergeMatches(this.currentMatches, incoming, 300);
      this.currentMatches = merged.matches;
      totalAdded = merged.added;
      const stats = computeChampionStats(this.currentMatches, { queue: 'all' });
      if (this.currentProfile) {
        this.currentProfile = {
          ...this.currentProfile,
          storedMatches: this.currentMatches.length,
          lastSyncAt: new Date().toISOString(),
          splashChampionKey: stats[0]?.championKey || this.currentMatches[0]?.championKey || null,
        };
      }
      this.persist();
      this.historyRevision += 1;
    }

    return {
      added: totalAdded,
      totalStored: this.currentMatches.length,
      revision: this.historyRevision,
    };
  }

  public async getMatchAutopsy(params: {
    mode: AppMode;
    config: UserConfig;
    lcuConnected: boolean;
    gameId: string;
  }): Promise<{ match: MatchSummary; autopsy: TimelineAutopsy }> {
    const cleanId = canonicalGameId(params.gameId);
    if (!/^\d{1,20}$/.test(cleanId)) {
      throw new ServiceError('INVALID_INPUT', 400, 'ID de partida inválido.');
    }

    if (params.mode === 'simulator') {
      const simList = buildSimulatedHistory(params.config);
      const found = simList.find((m) => m.gameId === cleanId) || simList[0];
      const base = buildSimulatedAutopsy(params.config);
      return {
        match: found,
        autopsy: {
          ...base,
          matchId: found.gameId,
          championKey: found.championKey,
          championName: found.championName,
          championIconUrl: found.championIconUrl,
          queueGroup: found.queueGroup,
          playedAt: found.playedAt,
          role: found.role,
          result: found.result,
          durationSec: found.durationSec,
          kda: `${found.kills}/${found.deaths}/${found.assists}`,
          cs: found.cs,
          csPerMin: found.csPerMin,
        },
      };
    }

    const match = this.currentMatches.find((m) => canonicalGameId(m.gameId) === cleanId);
    if (!match) {
      throw new ServiceError(
        'MATCH_NOT_FOUND',
        404,
        'Esa partida no pertenece a tu historial guardado.'
      );
    }

    const cacheKey = `${this.currentAccountKey || 'disk'}:${cleanId}`;
    const cached = this.autopsyCache.get(cacheKey);
    if (cached) {
      return { match, autopsy: cached };
    }

    const tiltOverride = analyzeTiltPatternsFromSummaries(this.currentMatches);
    let source: DataSource = 'lcu_local';

    if (params.lcuConnected) {
      const lcuData = await fetchLcuGameDetailAndTimeline(params.config.lolInstallPath, cleanId);
      if (lcuData) {
        if (lcuData.updatedSummary) {
          const merged = mergeMatches(this.currentMatches, [lcuData.updatedSummary], 300);
          this.currentMatches = merged.matches;
          this.persist();
          this.historyRevision += 1;
        }
        const autopsy = analyzeTimeline(
          lcuData.detail,
          lcuData.timeline,
          lcuData.puuid,
          params.config.targetElo,
          [],
          source,
          {
            queueGroup: match.queueGroup,
            playedAt: match.playedAt,
            tiltOverride,
          }
        );
        this.putAutopsyCache(cacheKey, autopsy);
        return { match: lcuData.updatedSummary || match, autopsy };
      }
    }

    if (params.config.riotApiKey.trim() && this.currentAccountKey) {
      const riotData = await fetchRiotGameDetailAndTimeline(
        params.config,
        cleanId,
        this.currentAccountKey
      );
      if (riotData) {
        source = 'riot_api';
        const autopsy = analyzeTimeline(
          riotData.detail,
          riotData.timeline,
          this.currentAccountKey,
          params.config.targetElo,
          [],
          source,
          {
            queueGroup: match.queueGroup,
            playedAt: match.playedAt,
            tiltOverride,
          }
        );
        this.putAutopsyCache(cacheKey, autopsy);
        return { match, autopsy };
      }
    }

    if (!params.lcuConnected) {
      throw new ServiceError(
        'LCU_OFFLINE',
        503,
        'LoL está cerrado y esta partida no está en caché. Ábrelo o configura una Riot API Key.'
      );
    }

    throw new ServiceError(
      'MATCH_UNAVAILABLE',
      404,
      'No se pudo obtener el detalle de esta partida desde el cliente.'
    );
  }

  public async selectMissionFromMatch(params: {
    mode: AppMode;
    config: UserConfig;
    lcuConnected: boolean;
    gameId: string;
  }): Promise<MissionCard> {
    const { autopsy } = await this.getMatchAutopsy(params);
    return autopsy.nextMission;
  }

  public async getLatestCachedOrFetchAutopsy(params: {
    mode: AppMode;
    config: UserConfig;
    lcuConnected: boolean;
  }): Promise<TimelineAutopsy | null> {
    if (params.mode === 'simulator') return buildSimulatedAutopsy(params.config);
    const latest = this.currentMatches[0];
    if (!latest) return null;
    try {
      const res = await this.getMatchAutopsy({ ...params, gameId: latest.gameId });
      return res.autopsy;
    } catch {
      return null;
    }
  }
}

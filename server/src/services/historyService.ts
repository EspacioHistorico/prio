import crypto from 'node:crypto';
import type {
  ApiErrorCode,
  AppMode,
  ChampionPersonalStats,
  DataSource,
  LpHistoryPoint,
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
  fetchRiotAccountPuuid,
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

export interface HistoryServiceDeps {
  fetchLcuMatchList?: typeof fetchLcuMatchList;
  fetchLcuGameDetailAndTimeline?: typeof fetchLcuGameDetailAndTimeline;
  fetchRiotAccountPuuid?: typeof fetchRiotAccountPuuid;
  fetchRiotMatchSummaries?: typeof fetchRiotMatchSummaries;
  fetchRiotGameDetailAndTimeline?: typeof fetchRiotGameDetailAndTimeline;
}

function hashApiKey(key: string): string {
  return crypto.createHash('sha256').update(key.trim()).digest('hex').slice(0, 16);
}

function sameRiotId(a?: string | null, b?: string | null): boolean {
  const normA = (a || '').trim().toLowerCase();
  const normB = (b || '').trim().toLowerCase();
  if (!normA.includes('#') || !normB.includes('#')) return false;
  return normA === normB;
}

function rankedToLpScore(solo: RankedQueueInfo): number {
  const tierKey = (solo.tier || '').toLowerCase();
  let base = 1200;
  if (tierKey.includes('hierro') || tierKey.includes('iron')) base = 0;
  else if (tierKey.includes('bronce') || tierKey.includes('bronze')) base = 400;
  else if (tierKey.includes('plata') || tierKey.includes('silver')) base = 800;
  else if (tierKey.includes('oro') || tierKey.includes('gold')) base = 1200;
  else if (tierKey.includes('platino') || tierKey.includes('platinum')) base = 1600;
  else if (tierKey.includes('esmeralda') || tierKey.includes('emerald')) base = 2000;
  else if (tierKey.includes('diamante') || tierKey.includes('diamond')) base = 2400;
  else if (tierKey.includes('gran') || tierKey.includes('grandmaster')) base = 2900;
  else if (tierKey.includes('retador') || tierKey.includes('challenger')) base = 3000;
  else if (tierKey.includes('maestro') || tierKey.includes('master')) base = 2800;

  let divOffset = 0;
  const div = (solo.division || '').toUpperCase();
  if (div === 'III') divOffset = 100;
  else if (div === 'II') divOffset = 200;
  else if (div === 'I') divOffset = 300;
  return base + divOffset + Math.max(0, Number(solo.lp) || 0);
}

export class HistoryService {
  private currentAccountKey: string | null = null;
  private currentRiotApiPuuid: string | null = null;
  private currentRiotApiKeyHash: string | null = null;
  private currentPrioItemSetUid: string | null = null;
  private currentProfile: PlayerProfile | null = null;
  private currentMatches: MatchSummary[] = [];
  private currentLpHistory: LpHistoryPoint[] = [];
  private historyRevision = 1;
  private inFlightSync: Promise<{ added: number; totalStored: number; revision: number }> | null = null;
  private autopsyCache = new Map<string, TimelineAutopsy>();
  private readonly MAX_AUTOPSY_CACHE = 20;
  private readonly deps: Required<HistoryServiceDeps>;

  constructor(deps: HistoryServiceDeps = {}) {
    this.deps = {
      fetchLcuMatchList: deps.fetchLcuMatchList ?? fetchLcuMatchList,
      fetchLcuGameDetailAndTimeline:
        deps.fetchLcuGameDetailAndTimeline ?? fetchLcuGameDetailAndTimeline,
      fetchRiotAccountPuuid: deps.fetchRiotAccountPuuid ?? fetchRiotAccountPuuid,
      fetchRiotMatchSummaries: deps.fetchRiotMatchSummaries ?? fetchRiotMatchSummaries,
      fetchRiotGameDetailAndTimeline:
        deps.fetchRiotGameDetailAndTimeline ?? fetchRiotGameDetailAndTimeline,
    };
    this.loadLatestFromDisk();
  }

  private loadLatestFromDisk(): void {
    const latest = findLatestStoredProfile();
    if (latest) {
      this.currentAccountKey = latest.data.accountKey ?? null;
      this.currentRiotApiPuuid = latest.data.riotApiPuuid ?? null;
      this.currentRiotApiKeyHash = latest.data.riotApiKeyHash ?? null;
      this.currentPrioItemSetUid = latest.data.prioItemSetUid ?? null;
      this.currentProfile = latest.data.profile;
      this.currentMatches = latest.data.matches;
      this.currentLpHistory = Array.isArray(latest.data.lpHistory) ? latest.data.lpHistory : [];
      this.historyRevision += 1;
    }
  }

  private ensureApiKeyState(apiKey: string): void {
    const trimmed = apiKey.trim();
    if (!trimmed) {
      this.currentRiotApiPuuid = null;
      this.currentRiotApiKeyHash = null;
      return;
    }
    const nextHash = hashApiKey(trimmed);
    if (this.currentRiotApiKeyHash !== nextHash) {
      this.currentRiotApiPuuid = null;
      this.currentRiotApiKeyHash = null;
    }
  }

  public onApiKeyChanged(): void {
    this.currentRiotApiPuuid = null;
    this.currentRiotApiKeyHash = null;
    this.persist();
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
      this.currentRiotApiPuuid = stored.riotApiPuuid ?? null;
      this.currentRiotApiKeyHash = stored.riotApiKeyHash ?? null;
      this.currentPrioItemSetUid = stored.prioItemSetUid ?? null;
      this.currentMatches = stored.matches;
      this.currentLpHistory = Array.isArray(stored.lpHistory) ? stored.lpHistory : [];
      this.currentProfile = stored.profile;
      this.historyRevision += 1;
    }

    let lpChanged = false;
    const effectiveSolo = info.solo !== undefined ? info.solo : (this.currentProfile?.solo ?? null);
    if (effectiveSolo) {
      const last = this.currentLpHistory[this.currentLpHistory.length - 1];
      const changed =
        !last ||
        last.tier !== effectiveSolo.tier ||
        last.division !== effectiveSolo.division ||
        last.lp !== effectiveSolo.lp ||
        last.wins !== effectiveSolo.wins ||
        last.losses !== effectiveSolo.losses;
      if (changed) {
        this.currentLpHistory = [
          ...this.currentLpHistory,
          {
            recordedAt: new Date().toISOString(),
            tier: effectiveSolo.tier,
            division: effectiveSolo.division,
            lp: effectiveSolo.lp,
            score: rankedToLpScore(effectiveSolo),
            wins: effectiveSolo.wins,
            losses: effectiveSolo.losses,
          },
        ].slice(-150);
        lpChanged = true;
      }
    }

    const stats = computeChampionStats(this.currentMatches, { queue: 'all' });
    const splashKey =
      stats[0]?.championKey ||
      this.currentMatches[0]?.championKey ||
      null;

    this.currentProfile = {
      riotId: info.riotId || this.currentProfile?.riotId || 'Jugador LoL',
      level: info.level ?? this.currentProfile?.level ?? null,
      solo: effectiveSolo,
      flex: info.flex !== undefined ? info.flex : (this.currentProfile?.flex ?? null),
      splashChampionKey: splashKey,
      storedMatches: this.currentMatches.length,
      lastSyncAt: this.currentProfile?.lastSyncAt ?? null,
      source: 'lcu_local',
      lpHistory: this.currentLpHistory,
    };

    if (switched || lpChanged) {
      this.persist();
    }
    return switched;
  }

  public getOrCreatePrioItemSetUid(): string {
    if (this.currentPrioItemSetUid) return this.currentPrioItemSetUid;
    this.currentPrioItemSetUid = crypto.randomUUID();
    this.persist();
    return this.currentPrioItemSetUid;
  }

  private persist(): void {
    if (!this.currentAccountKey) return;
    saveProfileStoreAtomic(this.currentAccountKey, {
      schemaVersion: 1,
      updatedAt: new Date().toISOString(),
      accountKey: this.currentAccountKey,
      riotApiPuuid: this.currentRiotApiPuuid ?? undefined,
      riotApiKeyHash: this.currentRiotApiKeyHash ?? undefined,
      prioItemSetUid: this.currentPrioItemSetUid ?? undefined,
      profile: this.currentProfile,
      matches: this.currentMatches,
      lpHistory: this.currentLpHistory,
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
    let shouldPersist = false;

    if (lcuConnected) {
      const lcuRes = await this.deps.fetchLcuMatchList(config.lolInstallPath);
      if (lcuRes && lcuRes.puuid) {
        if (this.currentAccountKey !== lcuRes.puuid) {
          this.setActiveLcuAccount({ puuid: lcuRes.puuid });
        }
        incoming.push(...lcuRes.matches);
      }
    }

    // Completar hasta 20 con Riot API Key solo si el Riot ID coincide con la cuenta activa (o no hay LCU)
    const apiKey = config.riotApiKey.trim();
    if (apiKey) {
      this.ensureApiKeyState(apiKey);
      const keyHash = hashApiKey(apiKey);
      const configuredId = config.summonerName.trim();
      const activeId = this.currentProfile?.riotId?.trim() || '';

      if (activeId.includes('#')) {
        if (configuredId.includes('#') && !sameRiotId(configuredId, activeId)) {
          // Riot ID distinto: con LCU conectado no mezclamos; sin LCU abrimos el otro perfil aparte
          if (!lcuConnected) {
            try {
              const riotRes = await this.deps.fetchRiotMatchSummaries(config, 20, configuredId);
              this.currentAccountKey = riotRes.puuid;
              this.currentRiotApiPuuid = riotRes.puuid;
              this.currentRiotApiKeyHash = keyHash;
              this.autopsyCache.clear();
              const stored = loadProfileStore(riotRes.puuid);
              this.currentMatches = stored.matches;
              this.currentProfile = {
                riotId: configuredId,
                level: stored.profile?.level ?? null,
                solo: stored.profile?.solo ?? null,
                flex: stored.profile?.flex ?? null,
                splashChampionKey:
                  riotRes.matches[0]?.championKey || stored.profile?.splashChampionKey || null,
                storedMatches: stored.matches.length,
                lastSyncAt: stored.profile?.lastSyncAt ?? null,
                source: 'riot_api',
              };
              incoming.push(...riotRes.matches);
              shouldPersist = true;
            } catch (err) {
              console.warn('[historyService] Sync Riot API omitido:', err instanceof Error ? err.message : err);
            }
          }
        } else {
          // Mismo Riot ID (o summonerName vacío): unir sin perder las partidas del disco
          try {
            const riotRes = await this.deps.fetchRiotMatchSummaries(config, 20, activeId);
            this.currentRiotApiPuuid = riotRes.puuid;
            this.currentRiotApiKeyHash = keyHash;
            shouldPersist = true;
            if (!this.currentAccountKey) {
              this.currentAccountKey = riotRes.puuid;
              const stored = loadProfileStore(riotRes.puuid);
              if (stored.matches.length > 0) {
                const combined = mergeMatches(this.currentMatches, stored.matches, 300);
                this.currentMatches = combined.matches;
              }
            }
            incoming.push(...riotRes.matches);
            if (this.currentProfile && !lcuConnected) {
              this.currentProfile = {
                ...this.currentProfile,
                source: 'riot_api',
              };
            }
          } catch (err) {
            console.warn('[historyService] Sync Riot API omitido:', err instanceof Error ? err.message : err);
          }
        }
      } else if (!lcuConnected && configuredId.includes('#')) {
        try {
          const riotRes = await this.deps.fetchRiotMatchSummaries(config, 20, configuredId);
          this.currentAccountKey = riotRes.puuid;
          this.currentRiotApiPuuid = riotRes.puuid;
          this.currentRiotApiKeyHash = keyHash;
          this.autopsyCache.clear();
          const stored = loadProfileStore(riotRes.puuid);
          this.currentMatches = stored.matches;
          this.currentProfile = {
            riotId: configuredId,
            level: stored.profile?.level ?? null,
            solo: stored.profile?.solo ?? null,
            flex: stored.profile?.flex ?? null,
            splashChampionKey:
              riotRes.matches[0]?.championKey || stored.profile?.splashChampionKey || null,
            storedMatches: stored.matches.length,
            lastSyncAt: stored.profile?.lastSyncAt ?? null,
            source: 'riot_api',
          };
          incoming.push(...riotRes.matches);
          shouldPersist = true;
        } catch (err) {
          console.warn('[historyService] Sync Riot API omitido:', err instanceof Error ? err.message : err);
        }
      }
    }

    if ((incoming.length > 0 || shouldPersist) && this.currentAccountKey) {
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
      const lcuData = await this.deps.fetchLcuGameDetailAndTimeline(
        params.config.lolInstallPath,
        cleanId
      );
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

    const apiKey = params.config.riotApiKey.trim();
    if (apiKey) {
      this.ensureApiKeyState(apiKey);
      let apiPuuid = this.currentRiotApiPuuid;
      if (!apiPuuid) {
        const lookupRiotId = (this.currentProfile?.riotId || params.config.summonerName || '').trim();
        if (lookupRiotId.includes('#')) {
          try {
            apiPuuid = await this.deps.fetchRiotAccountPuuid(params.config, lookupRiotId);
            this.currentRiotApiPuuid = apiPuuid;
            this.currentRiotApiKeyHash = hashApiKey(apiKey);
            if (!this.currentAccountKey) {
              this.currentAccountKey = apiPuuid;
            }
            this.persist();
          } catch (err) {
            console.warn(
              '[historyService] No se pudo resolver riotApiPuuid:',
              err instanceof Error ? err.message : err
            );
          }
        }
      }

      if (apiPuuid) {
        const riotData = await this.deps.fetchRiotGameDetailAndTimeline(
          params.config,
          cleanId,
          apiPuuid
        );
        if (riotData) {
          source = 'riot_api';
          const autopsy = analyzeTimeline(
            riotData.detail,
            riotData.timeline,
            apiPuuid,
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

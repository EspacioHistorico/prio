import type {
  ChampionPersonalStats,
  MatchSummary,
  QueueGroup,
  Role,
  SampleQuality,
} from '../../../shared/types.js';

export const STANDARD_ROLES: Role[] = ['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'];

export function mapQueueGroup(queueId: number): QueueGroup {
  if (queueId === 420) return 'ranked_solo';
  if (queueId === 440) return 'ranked_flex';
  if (queueId === 400 || queueId === 430 || queueId === 480 || queueId === 490) return 'normal';
  if (queueId === 450 || queueId === 2400) return 'aram';
  if (queueId === 1700 || queueId === 1710) return 'arena';
  return 'other';
}

export function isRemake(durationSec: number, earlySurrender?: boolean): boolean {
  return Boolean(earlySurrender) || durationSec < 300;
}

export function inferRoleFromList(input: {
  mapId?: number;
  spell1Id?: number;
  spell2Id?: number;
  lane?: string;
  role?: string;
  teamPosition?: string;
}): { role: Role | null; roleConfidence: 'high' | 'low' } {
  const tp = (input.teamPosition || '').toUpperCase();
  if (STANDARD_ROLES.includes(tp as Role)) {
    return { role: tp as Role, roleConfidence: 'high' };
  }

  if (typeof input.mapId === 'number' && input.mapId !== 11) {
    return { role: null, roleConfidence: 'high' };
  }

  const hasSmite = input.spell1Id === 11 || input.spell2Id === 11;
  if (hasSmite) {
    return { role: 'JUNGLE', roleConfidence: 'high' };
  }

  const r = (input.role || '').toUpperCase();
  if (r.includes('SUPPORT')) {
    return { role: 'UTILITY', roleConfidence: 'high' };
  }

  const l = (input.lane || '').toUpperCase();
  if (l === 'BOTTOM') return { role: 'BOTTOM', roleConfidence: 'high' };
  if (l === 'MIDDLE' || l === 'MID') return { role: 'MIDDLE', roleConfidence: 'high' };
  if (l === 'TOP') return { role: 'TOP', roleConfidence: 'high' };
  if (l === 'JUNGLE') {
    // LCU suele marcar JUNGLE/NONE sin Castigo: nunca confiar en ello como jungla
    return { role: 'TOP', roleConfidence: 'low' };
  }

  return { role: null, roleConfidence: 'low' };
}

export function resolveTeamRoles<
  T extends {
    mapId?: number;
    spell1Id?: number;
    spell2Id?: number;
    lane?: string;
    role?: string;
    teamPosition?: string;
  },
>(allies: T[]): { role: Role | null; roleConfidence: 'high' | 'low' }[] {
  const results = allies.map((a) => inferRoleFromList(a));
  if (allies.length !== 5) return results;

  const uncertainIndexes: number[] = [];
  const takenRoles = new Set<Role>();
  for (let i = 0; i < results.length; i++) {
    const res = results[i];
    if (res.role && res.roleConfidence === 'high') {
      takenRoles.add(res.role);
    } else {
      uncertainIndexes.push(i);
    }
  }

  const freeRoles = STANDARD_ROLES.filter((r) => !takenRoles.has(r));
  if (uncertainIndexes.length === 1 && freeRoles.length === 1) {
    results[uncertainIndexes[0]] = { role: freeRoles[0], roleConfidence: 'high' };
  }

  return results;
}

export function getSampleQuality(games: number): SampleQuality {
  if (games < 5) return 'insufficient';
  if (games < 20) return 'low';
  return 'ok';
}

export function matchesQueueFilter(
  group: QueueGroup,
  filter?: string
): boolean {
  if (!filter || filter === 'all') return true;
  if (filter === 'ranked') return group === 'ranked_solo' || group === 'ranked_flex';
  return group === filter;
}

export function computeChampionStats(
  matches: MatchSummary[],
  opts?: { queue?: string; role?: Role | 'all' | null }
): ChampionPersonalStats[] {
  const queueFilter = opts?.queue ?? 'ranked';
  const roleFilter = opts?.role && opts.role !== 'all' ? opts.role : null;

  interface Bucket {
    championId: number;
    championKey: string;
    championName: string;
    championIconUrl: string;
    games: number;
    wins: number;
    losses: number;
    kills: number;
    deaths: number;
    assists: number;
    cs: number;
    durationSec: number;
    physDmg: number;
    magDmg: number;
    lastPlayedAt: string;
  }

  const buckets = new Map<number, Bucket>();

  for (const m of matches) {
    if (m.result === 'REMAKE') continue;
    if (!matchesQueueFilter(m.queueGroup, queueFilter)) continue;
    if (roleFilter && m.role !== roleFilter) continue;

    let b = buckets.get(m.championId);
    if (!b) {
      b = {
        championId: m.championId,
        championKey: m.championKey,
        championName: m.championName,
        championIconUrl: m.championIconUrl,
        games: 0,
        wins: 0,
        losses: 0,
        kills: 0,
        deaths: 0,
        assists: 0,
        cs: 0,
        durationSec: 0,
        physDmg: 0,
        magDmg: 0,
        lastPlayedAt: m.playedAt,
      };
      buckets.set(m.championId, b);
    }

    b.games += 1;
    if (m.result === 'WIN') b.wins += 1;
    else if (m.result === 'LOSS') b.losses += 1;
    b.kills += m.kills;
    b.deaths += m.deaths;
    b.assists += m.assists;
    b.cs += m.cs;
    b.durationSec += m.durationSec;
    b.physDmg += m.physicalDamageToChampions;
    b.magDmg += m.magicDamageToChampions;
    if (Date.parse(m.playedAt) > Date.parse(b.lastPlayedAt)) {
      b.lastPlayedAt = m.playedAt;
    }
  }

  return Array.from(buckets.values())
    .map((b): ChampionPersonalStats => {
      const totalDmg = b.physDmg + b.magDmg;
      const minutes = b.durationSec / 60;
      return {
        championId: b.championId,
        championKey: b.championKey,
        championName: b.championName,
        championIconUrl: b.championIconUrl,
        role: roleFilter,
        games: b.games,
        wins: b.wins,
        losses: b.losses,
        winrate: b.games > 0 ? b.wins / b.games : null,
        adjustedWinrate: (b.wins + 5) / (b.games + 10),
        kda: Number(((b.kills + b.assists) / Math.max(1, b.deaths)).toFixed(2)),
        csPerMin: minutes > 0 ? Number((b.cs / minutes).toFixed(1)) : 0,
        magicShare: totalDmg > 0 ? b.magDmg / totalDmg : null,
        sample: getSampleQuality(b.games),
        lastPlayedAt: b.lastPlayedAt,
      };
    })
    .sort((a, b) => {
      if (b.games !== a.games) return b.games - a.games;
      return Date.parse(b.lastPlayedAt) - Date.parse(a.lastPlayedAt);
    });
}

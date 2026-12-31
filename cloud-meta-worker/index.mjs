import http from 'node:http';
import zlib from 'node:zlib';

const PORT = Number(process.env.PORT || 8080);
const RIOT_API_KEY = (process.env.RIOT_API_KEY || '').trim();
const REFRESH_MS = 30 * 60 * 1000;
const SCOUT_CACHE_MS = 5 * 60 * 1000;

const REGIONS = [
  { platform: 'kr', routing: 'asia', tag: 'KR CH' },
  { platform: 'euw1', routing: 'europe', tag: 'EUW CH' },
  { platform: 'na1', routing: 'americas', tag: 'NA CH' },
  { platform: 'la2', routing: 'americas', tag: 'LAS CH' },
  { platform: 'br1', routing: 'americas', tag: 'BR CH' },
];

const REGION_MAP = {
  LA1: { platform: 'la1', routing: 'americas' },
  LA2: { platform: 'la2', routing: 'americas' },
  BR1: { platform: 'br1', routing: 'americas' },
  NA1: { platform: 'na1', routing: 'americas' },
  EUW1: { platform: 'euw1', routing: 'europe' },
  KR: { platform: 'kr', routing: 'asia' },
};

const BOOTS = new Set([3006, 3009, 3020, 3047, 3111, 3117, 3158, 3013]);

let latestPayload = {
  updatedAt: null,
  patch: '16.24.1',
  totalRecords: 0,
  records: [],
};

let latestTierList = {
  updatedAt: null,
  patch: '16.24.1',
  sampleMatches: 0,
  entries: [],
};

const scoutCache = new Map();

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'X-Riot-Token': RIOT_API_KEY } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function sendJson(req, res, statusCode, data, cacheControl = 'public, max-age=300') {
  const raw = Buffer.from(JSON.stringify(data), 'utf8');
  const accept = String(req.headers['accept-encoding'] || '');
  const baseHeaders = {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    'Access-Control-Allow-Origin': '*',
    'Vary': 'Accept-Encoding',
  };

  if (accept.includes('gzip') && raw.length > 512) {
    zlib.gzip(raw, (err, zipped) => {
      if (err) {
        res.writeHead(statusCode, baseHeaders);
        res.end(raw);
        return;
      }
      res.writeHead(statusCode, { ...baseHeaders, 'Content-Encoding': 'gzip' });
      res.end(zipped);
    });
    return;
  }

  res.writeHead(statusCode, baseHeaders);
  res.end(raw);
}

function buildTierStats(records) {
  const buckets = new Map();
  let totalGames = 0;

  for (const r of records) {
    const key = `${r.championId}::${r.role || 'MIDDLE'}`;
    if (!buckets.has(key)) {
      buckets.set(key, {
        championId: r.championId,
        role: r.role || 'MIDDLE',
        games: 0,
        wins: 0,
      });
    }
    const b = buckets.get(key);
    b.games += 1;
    if (r.win) b.wins += 1;
    totalGames += 1;
  }

  const entries = Array.from(buckets.values())
    .map((b) => {
      const winRate = b.games > 0 ? Math.round((b.wins / b.games) * 1000) / 10 : 50;
      const pickRate = totalGames > 0 ? Math.round((b.games / totalGames) * 1000) / 10 : 0;
      const score = winRate + Math.min(8, pickRate * 0.5);
      const tier = score >= 57 ? 'S+' : score >= 53 ? 'S' : score >= 49 ? 'A' : 'B';
      return { ...b, winRate, pickRate, tier };
    })
    .sort((a, b) => b.winRate - a.winRate || b.games - a.games);

  return {
    updatedAt: new Date().toISOString(),
    patch: latestPayload.patch,
    sampleMatches: totalGames,
    entries,
  };
}

async function refreshAllRegions() {
  if (!RIOT_API_KEY) {
    console.log('[worker] Falta RIOT_API_KEY en variables de entorno.');
    return;
  }
  const records = [];
  for (const r of REGIONS) {
    try {
      const league = await fetchJson(
        `https://${r.platform}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5`
      );
      const top = (league.entries || [])
        .slice()
        .sort((a, b) => (b.leaguePoints || 0) - (a.leaguePoints || 0))
        .slice(0, 6);

      for (let i = 0; i < top.length; i++) {
        const puuid = top[i].puuid;
        if (!puuid) continue;
        const ids = await fetchJson(
          `https://${r.routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?queue=420&count=3`
        );
        for (const matchId of (ids || []).slice(0, 2)) {
          const detail = await fetchJson(
            `https://${r.routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`
          );
          const me = detail?.info?.participants?.find((p) => p.puuid === puuid);
          if (!me) continue;
          const items = [me.item0, me.item1, me.item2, me.item3, me.item4, me.item5].filter((x) => x > 0);
          const bootsItem = items.find((id) => BOOTS.has(id)) || 3047;
          const coreItems = items.filter((id) => !BOOTS.has(id)).slice(0, 4);
          if (coreItems.length < 2) continue;

          const styles = me.perks?.styles || [];
          if (styles.length < 2) continue;
          const selectedPerkIds = [
            ...(styles[0].selections || []).map((s) => s.perk).slice(0, 4),
            ...(styles[1].selections || []).map((s) => s.perk).slice(0, 2),
            me.perks?.statPerks?.offense || 5008,
            me.perks?.statPerks?.flex || 5008,
            me.perks?.statPerks?.defense || 5001,
          ];
          if (selectedPerkIds.length !== 9) continue;

          const role = (me.teamPosition || 'MIDDLE').toUpperCase();
          const enemy = detail.info.participants.find(
            (p) => p.teamId !== me.teamId && (p.teamPosition || '').toUpperCase() === role
          );
          const patch = (detail.info.gameVersion || '16.24').split('.').slice(0, 2).join('.') + '.1';

          records.push({
            id: `cloud_${matchId}_${me.championId}`,
            championId: me.championId,
            championName: me.championName || '',
            role,
            playerName: me.riotIdGameName || `Challenger #${i + 1}`,
            region: r.tag,
            win: Boolean(me.win),
            kda: `${me.kills}/${me.deaths}/${me.assists}`,
            enemyChampionId: enemy?.championId ?? null,
            enemyChampionName: enemy?.championName ?? null,
            primaryStyleId: styles[0].style,
            subStyleId: styles[1].style,
            selectedPerkIds,
            bootsItem,
            coreItems,
            patch,
            playedAt: new Date(detail.info.gameEndTimestamp || Date.now()).toISOString(),
            matchId,
          });
        }
      }
    } catch (err) {
      console.error(`[worker] ${r.tag}:`, err.message);
    }
  }

  if (records.length > 0) {
    latestPayload = {
      updatedAt: new Date().toISOString(),
      patch: records[0].patch || '16.24.1',
      totalRecords: records.length,
      records,
    };
    latestTierList = buildTierStats(records);
    console.log(`[worker] Actualizado: ${records.length} builds Pro reales.`);
  }
}

async function scoutPlayer(regionInfo, rawRiotId) {
  const [gameName, tagLine] = rawRiotId.split('#');
  if (!gameName || !tagLine) return null;
  const cacheKey = `${regionInfo.platform}:${gameName.toLowerCase()}#${tagLine.toLowerCase()}`;
  const cached = scoutCache.get(cacheKey);
  if (cached && Date.now() - cached.at < SCOUT_CACHE_MS) return cached.data;

  try {
    const account = await fetchJson(
      `https://${regionInfo.routing}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`
    );
    const summoner = await fetchJson(
      `https://${regionInfo.platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(account.puuid)}`
    );
    const entries = await fetchJson(
      `https://${regionInfo.platform}.api.riotgames.com/lol/league/v4/entries/by-summoner/${encodeURIComponent(summoner.id)}`
    );
    const solo = (entries || []).find((e) => e.queueType === 'RANKED_SOLO_5x5') || null;
    const wins = solo?.wins ?? 0;
    const losses = solo?.losses ?? 0;
    const total = wins + losses;
    const data = {
      riotId: `${account.gameName}#${account.tagLine}`,
      level: summoner.summonerLevel ?? null,
      tier: solo?.tier ?? 'UNRANKED',
      rank: solo?.rank ?? null,
      lp: solo?.leaguePoints ?? 0,
      wins,
      losses,
      winRate: total > 0 ? Math.round((wins / total) * 100) : null,
      hotStreak: Boolean(solo?.hotStreak),
    };
    scoutCache.set(cacheKey, { at: Date.now(), data });
    return data;
  } catch {
    return {
      riotId: rawRiotId,
      tier: 'UNRANKED',
      rank: null,
      lp: 0,
      wins: 0,
      losses: 0,
      winRate: null,
      hotStreak: false,
    };
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  if (url.pathname === '/pro-builds.json') {
    sendJson(req, res, 200, latestPayload, 'public, max-age=300');
    return;
  }

  if (url.pathname === '/tier-list.json') {
    sendJson(req, res, 200, latestTierList, 'public, max-age=300');
    return;
  }

  if (url.pathname === '/api/scout') {
    const regionKey = (url.searchParams.get('region') || 'LA2').toUpperCase();
    const regionInfo = REGION_MAP[regionKey] || REGION_MAP.LA2;
    const rawNames = (url.searchParams.get('names') || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    if (!RIOT_API_KEY) {
      sendJson(req, res, 200, { ok: true, configured: false, region: regionKey, players: [] }, 'no-store');
      return;
    }

    const players = (
      await Promise.all(rawNames.map((n) => scoutPlayer(regionInfo, n)))
    ).filter(Boolean);

    sendJson(req, res, 200, { ok: true, configured: true, region: regionKey, players }, 'public, max-age=60');
    return;
  }

  if (url.pathname === '/health') {
    sendJson(req, res, 200, {
      ok: true,
      configured: Boolean(RIOT_API_KEY),
      totalRecords: latestPayload.totalRecords,
      tierEntries: latestTierList.entries.length,
      updatedAt: latestPayload.updatedAt,
    }, 'no-store');
    return;
  }

  sendJson(req, res, 404, { ok: false, message: 'Not found' }, 'no-store');
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[worker] Prio Cloud Meta Worker v2 escuchando en :${PORT}`);
  void refreshAllRegions();
  setInterval(() => void refreshAllRegions(), REFRESH_MS);
});

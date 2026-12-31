import http from 'node:http';

const PORT = Number(process.env.PORT || 8080);
const RIOT_API_KEY = (process.env.RIOT_API_KEY || '').trim();
const REFRESH_MS = 30 * 60 * 1000;

const REGIONS = [
  { platform: 'kr', routing: 'asia', tag: 'KR CH' },
  { platform: 'euw1', routing: 'europe', tag: 'EUW CH' },
  { platform: 'na1', routing: 'americas', tag: 'NA CH' },
  { platform: 'la2', routing: 'americas', tag: 'LAS CH' },
  { platform: 'br1', routing: 'americas', tag: 'BR CH' },
];

const BOOTS = new Set([3006, 3009, 3020, 3047, 3111, 3117, 3158, 3013]);
let latestPayload = {
  updatedAt: null,
  patch: '16.24.1',
  totalRecords: 0,
  records: [],
};

async function fetchJson(url) {
  const res = await fetch(url, { headers: { 'X-Riot-Token': RIOT_API_KEY } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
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
            player: me.riotIdGameName || `Challenger #${i + 1}`,
            region: r.tag,
            championId: me.championId,
            championKey: me.championName,
            role,
            enemyChampion: enemy?.championName || null,
            kda: `${me.kills}/${me.deaths}/${me.assists}`,
            win: Boolean(me.win),
            playedAt: new Date(detail.info.gameCreation || Date.now()).toISOString(),
            patch,
            coreItems,
            bootsItem,
            runePage: {
              name: `Prio - ${me.championName} (${me.riotIdGameName || r.tag})`,
              primaryStyleId: styles[0].style,
              subStyleId: styles[1].style,
              selectedPerkIds,
              keystoneName: 'Pro Live',
              secondaryName: r.tag,
              reason: `Partida real Challenger ${r.tag} (${me.win ? 'V' : 'D'} ${me.kills}/${me.deaths}/${me.assists}).`,
            },
            spellPair: me.summoner1Id && me.summoner2Id ? [me.summoner1Id, me.summoner2Id] : undefined,
            source: 'Cloud Feed',
          });
        }
      }
    } catch (err) {
      console.warn(`[worker] Error en ${r.platform}:`, err.message);
    }
  }

  latestPayload = {
    updatedAt: new Date().toISOString(),
    patch: records[0]?.patch || '16.24.1',
    totalRecords: records.length,
    records,
  };
  console.log(`[worker] Actualizado: ${records.length} partidas reales.`);
}

const server = http.createServer((req, res) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, totalRecords: latestPayload.totalRecords, updatedAt: latestPayload.updatedAt }));
    return;
  }
  if (req.url === '/live-pro-builds.json') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=300' });
    res.end(JSON.stringify(latestPayload));
    return;
  }
  res.writeHead(404);
  res.end();
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[worker] Prio Cloud Meta Worker activo en :${PORT}`);
  void refreshAllRegions();
  setInterval(() => void refreshAllRegions(), REFRESH_MS);
});

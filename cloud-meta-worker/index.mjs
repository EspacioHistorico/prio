import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

const PORT = Number(process.env.PORT || 8080);
const RIOT_API_KEY = (process.env.RIOT_API_KEY || '').trim();
const PRIO_DOWNLOAD_URL = (process.env.PRIO_DOWNLOAD_URL || '').trim();
const PRIO_DOWNLOAD_MAC_URL = (process.env.PRIO_DOWNLOAD_MAC_URL || '').trim();
const RIOT_VERIFY_TOKEN = (process.env.RIOT_VERIFY_TOKEN || '').trim();
const POLAR_ORGANIZATION_ID = (
  process.env.POLAR_ORGANIZATION_ID || 'ba3bea43-0481-4e7a-ab53-8ae1b6697404'
).trim();
const POLAR_FOUNDER_BENEFIT_ID = (
  process.env.POLAR_FOUNDER_BENEFIT_ID || 'e36e41c5-bf91-480e-8d88-310b41fbd5a6'
).trim();
const PRIO_CHECKOUT_MONTHLY = (
  process.env.PRIO_CHECKOUT_MONTHLY ||
  'https://buy.polar.sh/polar_cl_Jz38tZ7NYbnpjkE75UjAbSIHxWKphjuqf08400E7cpX'
).trim();
const PRIO_CHECKOUT_ANNUAL = (
  process.env.PRIO_CHECKOUT_ANNUAL ||
  'https://buy.polar.sh/polar_cl_Lkx73Xt5alJ3f9tpZdgafD69G8yewL2MzW6hi2GUT6a'
).trim();
const PRIO_CHECKOUT_FOUNDER = (
  process.env.PRIO_CHECKOUT_FOUNDER ||
  'https://buy.polar.sh/polar_cl_6cf3GVkMGPqDP81qXHC1WLIRR5cuG61DxEdjf1OjU9M'
).trim();
const PRIO_FOUNDER_KEYS = new Set(
  (process.env.PRIO_FOUNDER_KEYS || '')
    .split(',')
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean)
);
const PRIO_ADMIN_PASSWORD = (process.env.PRIO_ADMIN_PASSWORD || '').trim();
const POLAR_ACCESS_TOKEN = (process.env.POLAR_ACCESS_TOKEN || '').trim();
const PRIO_PROMO_ENDS_AT = (
  process.env.PRIO_PROMO_ENDS_AT || '2027-01-31T23:59:59-03:00'
).trim();
const FOUNDER_LIMIT = 100;
const recentActivations = [];

function recordActivation(entry) {
  recentActivations.unshift(entry);
  if (recentActivations.length > 100) recentActivations.length = 100;
}

function isValidAdminPassword(candidate) {
  if (!PRIO_ADMIN_PASSWORD || typeof candidate !== 'string') return false;
  const a = Buffer.from(PRIO_ADMIN_PASSWORD, 'utf8');
  const b = Buffer.from(candidate.trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function sendPrivateJson(req, res, statusCode, data) {
  const raw = Buffer.from(JSON.stringify(data), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex, nofollow',
    'Access-Control-Allow-Origin': '*',
  });
  res.end(raw);
}

async function fetchGithubDownloads() {
  try {
    const releases = await fetchJson(
      'https://api.github.com/repos/EspacioHistorico/prio/releases?per_page=10',
      { 'User-Agent': 'prio-admin-dashboard', Accept: 'application/vnd.github+json' }
    );
    const list = Array.isArray(releases) ? releases : [];
    let windowsDownloads = 0;
    let macDownloads = 0;
    for (const rel of list) {
      const rawAssets = Array.isArray(rel?.assets) ? rel.assets : [];
      for (const a of rawAssets) {
        const name = String(a?.name || '').toLowerCase();
        const count = Number(a?.download_count || 0);
        if (name.endsWith('.exe')) windowsDownloads += count;
        if (name.endsWith('.dmg')) macDownloads += count;
      }
    }
    const latestRel = list[0] || null;
    const latestTag = latestRel?.tag_name || '';
    const assets = (Array.isArray(latestRel?.assets) ? latestRel.assets : []).map((a) => ({
      name: latestTag ? `[${latestTag}] ${String(a?.name || '')}` : String(a?.name || ''),
      downloadCount: Number(a?.download_count || 0),
      updatedAt: a?.updated_at || null,
      sizeMb: Number(((a?.size || 0) / (1024 * 1024)).toFixed(1)),
    }));
    return {
      windowsDownloads,
      macDownloads,
      totalDownloads: windowsDownloads + macDownloads,
      assets,
      error: null,
    };
  } catch (err) {
    return {
      windowsDownloads: 0,
      macDownloads: 0,
      totalDownloads: 0,
      assets: [],
      error: err?.message || 'No se pudo leer GitHub Releases',
    };
  }
}

async function fetchPolarDashboardData() {
  if (!POLAR_ACCESS_TOKEN) {
    return {
      connected: false,
      error: null,
      orders: [],
      totalLicenseKeys: 0,
      founderSold: 0,
      grossUsd: 0,
      netUsd: 0,
      paidOrders: 0,
    };
  }
  const headers = {
    Authorization: `Bearer ${POLAR_ACCESS_TOKEN}`,
    Accept: 'application/json',
  };
  try {
    const [ordersRes, keysRes] = await Promise.allSettled([
      fetchJson(
        `https://api.polar.sh/v1/orders/?organization_id=${encodeURIComponent(POLAR_ORGANIZATION_ID)}&limit=50&sorting=-created_at`,
        headers
      ),
      fetchJson(
        `https://api.polar.sh/v1/license-keys/?organization_id=${encodeURIComponent(POLAR_ORGANIZATION_ID)}&limit=100`,
        headers
      ),
    ]);

    const rawOrders =
      ordersRes.status === 'fulfilled' && Array.isArray(ordersRes.value?.items)
        ? ordersRes.value.items
        : [];
    const rawKeys =
      keysRes.status === 'fulfilled' && Array.isArray(keysRes.value?.items)
        ? keysRes.value.items
        : [];

    let grossUsd = 0;
    let netUsd = 0;
    let paidOrders = 0;
    let founderSold = 0;

    const orders = rawOrders.map((o) => {
      const amountUsd = Number(((o?.total_amount ?? o?.amount ?? 0) / 100).toFixed(2));
      const net = Number(((o?.net_amount ?? o?.subtotal_amount ?? o?.amount ?? 0) / 100).toFixed(2));
      const productName = String(o?.product?.name || o?.description || 'Prio+');
      const status = String(o?.status || 'paid');
      const isPaid = status === 'paid' || !o?.status;
      if (isPaid) {
        paidOrders += 1;
        grossUsd += amountUsd;
        netUsd += net;
        if (/fundador|founder|lifetime|vida/i.test(productName)) founderSold += 1;
      }
      return {
        id: String(o?.id || ''),
        createdAt: o?.created_at || null,
        customerName: String(o?.customer?.name || o?.billing_name || 'Jugador'),
        customerEmail: String(o?.customer?.email || '—'),
        productName,
        amountUsd,
        netUsd: net,
        currency: String(o?.currency || 'usd').toUpperCase(),
        status,
        country: String(o?.customer?.billing_address?.country || o?.billing_address?.country || '—'),
      };
    });

    const error =
      ordersRes.status === 'rejected'
        ? `Polar API: ${ordersRes.reason?.message || 'Error leyendo pedidos'}`
        : null;

    return {
      connected: true,
      error,
      orders,
      totalLicenseKeys: rawKeys.length,
      founderSold,
      grossUsd: Number(grossUsd.toFixed(2)),
      netUsd: Number(netUsd.toFixed(2)),
      paidOrders,
    };
  } catch (err) {
    return {
      connected: true,
      error: err?.message || 'Error conectando con Polar API',
      orders: [],
      totalLicenseKeys: 0,
      founderSold: 0,
      grossUsd: 0,
      netUsd: 0,
      paidOrders: 0,
    };
  }
}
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

const MIME_MAP = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.txt': 'text/plain; charset=utf-8',
};

const NEWS_SPLASHES = {
  parche: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Heimerdinger_0.jpg',
  esports: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Azir_0.jpg',
  meta: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Aatrox_0.jpg',
  noticia: 'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ahri_0.jpg',
};

const ALT_SPLASHES = [
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Jinx_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Yasuo_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Sylas_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Lux_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Zed_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Vi_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Ekko_0.jpg',
  'https://ddragon.leagueoflegends.com/cdn/img/champion/splash/Orianna_0.jpg',
];

let activePatch = '16.24.1';
const champById = new Map();

let latestPayload = {
  updatedAt: null,
  patch: activePatch,
  totalRecords: 0,
  records: [],
};

let latestTierList = {
  updatedAt: null,
  patch: activePatch,
  sampleMatches: 0,
  entries: [],
};

let latestNews = {
  updatedAt: null,
  patch: activePatch,
  articles: [],
};

const scoutCache = new Map();

async function fetchWithTimeout(url, opts = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...opts, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, headers = {}) {
  const res = await fetchWithTimeout(url, { headers });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

function sendBody(req, res, statusCode, raw, contentType, cacheControl = 'public, max-age=300') {
  const accept = String(req.headers['accept-encoding'] || '');
  const baseHeaders = {
    'Content-Type': contentType,
    'Cache-Control': cacheControl,
    'Access-Control-Allow-Origin': '*',
    'Vary': 'Accept-Encoding',
  };

  const compressible = /text|json|javascript|svg|xml/i.test(contentType) && raw.length > 512;
  if (compressible && accept.includes('gzip')) {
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

function sendJson(req, res, statusCode, data, cacheControl = 'public, max-age=300') {
  const raw = Buffer.from(JSON.stringify(data), 'utf8');
  sendBody(req, res, statusCode, raw, 'application/json; charset=utf-8', cacheControl);
}

function enrichChamp(championId, fallbackName = '') {
  const info = champById.get(Number(championId));
  const key = info?.key || fallbackName || '';
  const name = info?.name || fallbackName || `Champ ${championId}`;
  const iconUrl = key
    ? `https://ddragon.leagueoflegends.com/cdn/${activePatch}/img/champion/${key}.png`
    : '';
  return { championKey: key, championName: name, iconUrl };
}

async function refreshDDragonMeta() {
  try {
    const versions = await fetchJson('https://ddragon.leagueoflegends.com/api/versions.json');
    if (Array.isArray(versions) && typeof versions[0] === 'string') {
      activePatch = versions[0];
    }
    const champData = await fetchJson(
      `https://ddragon.leagueoflegends.com/cdn/${activePatch}/data/es_MX/champion.json`
    );
    const data = champData?.data || {};
    champById.clear();
    for (const c of Object.values(data)) {
      const idNum = Number(c.key);
      if (Number.isFinite(idNum) && c.id) {
        champById.set(idNum, { key: c.id, name: c.name || c.id, title: c.title || '' });
      }
    }
    console.log(`[worker] Data Dragon listo: parche ${activePatch}, ${champById.size} campeones.`);
  } catch (err) {
    console.warn('[worker] DDragon fallback:', err.message);
  }
}

function decodeXml(str) {
  return String(str || '')
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)));
}

function stripHtml(str) {
  return decodeXml(str)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function classifyNews(title, summary) {
  const hay = `${title} ${summary}`.toLowerCase();
  if (/(parche|patch|notas de|nerf|buff|actualizaci|hotfix)/.test(hay)) return 'parche';
  if (/(worlds|msi|lck|lec|lcs|lla|lpl|esports|faker|t1|g2|gen\.g|torneo|final|playoffs|equipo|fichaje|roster)/.test(hay)) return 'esports';
  if (/(meta|tier|build|runas|campe[oó]n|rework|gu[ií]a|op|winrate|nuevo campe)/.test(hay)) return 'meta';
  return 'noticia';
}

function parseRssItems(xml) {
  const items = [];
  const itemRe = /<item>([\s\S]*?)<\/item>/gi;
  let match;
  while ((match = itemRe.exec(xml)) !== null) {
    const block = match[1];
    const titleRaw = (block.match(/<title>([\s\S]*?)<\/title>/i) || [])[1] || '';
    const linkRaw = (block.match(/<link>([\s\S]*?)<\/link>/i) || [])[1] || '';
    const pubRaw = (block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i) || [])[1] || '';
    const descRaw = (block.match(/<description>([\s\S]*?)<\/description>/i) || [])[1] || '';
    const sourceRaw = (block.match(/<source[^>]*>([\s\S]*?)<\/source>/i) || [])[1] || '';

    let title = stripHtml(titleRaw);
    const source = stripHtml(sourceRaw) || 'Noticias LoL';
    if (source && title.endsWith(` - ${source}`)) {
      title = title.slice(0, -(` - ${source}`.length)).trim();
    }
    const link = decodeXml(linkRaw).trim();
    const summaryRaw = stripHtml(descRaw);
    const summary = summaryRaw && summaryRaw !== title ? summaryRaw.slice(0, 180) : '';
    const publishedAt = pubRaw ? new Date(pubRaw).toISOString() : new Date().toISOString();

    if (!title || !link.startsWith('http')) continue;
    const category = classifyNews(title, summary);
    items.push({ title, link, source, summary, publishedAt, category });
  }
  return items;
}

function buildOfficialFallbackArticles() {
  const now = new Date().toISOString();
  return [
    {
      title: `Notas Oficiales del Parche ${activePatch} de League of Legends`,
      link: 'https://www.leagueoflegends.com/es-mx/news/tags/patch-notes/',
      source: 'Riot Games Oficial',
      summary: `Revisa todos los ajustes de campeones, objetos y sistema del parche activo ${activePatch}. Prio ya está sincronizado automáticamente.`,
      publishedAt: now,
      category: 'parche',
      imageUrl: NEWS_SPLASHES.parche,
    },
    {
      title: 'LoL Esports en vivo: LCK, LEC, LPL y Américas',
      link: 'https://lolesports.com/es-MX',
      source: 'LoL Esports Oficial',
      summary: 'Resultados, calendarios oficiales y las jugadas de los equipos profesionales que alimentan el meta competitivo.',
      publishedAt: now,
      category: 'esports',
      imageUrl: NEWS_SPLASHES.esports,
    },
    {
      title: 'Meta competitivo en vivo: builds Challenger en KR, EUW, NA, LAS y BR',
      link: '#meta',
      source: 'Prio Cloud Live',
      summary: 'Explora los campeones con mejor winrate real y las últimas partidas completas de jugadores Challenger.',
      publishedAt: now,
      category: 'meta',
      imageUrl: NEWS_SPLASHES.meta,
    },
  ];
}

async function refreshNews() {
  const feeds = [
    'https://news.google.com/rss/search?q=%22League+of+Legends%22&hl=es-419&gl=CL&ceid=CL:es-419',
    'https://news.google.com/rss/search?q=%22League+of+Legends%22+(parche+OR+esports+OR+LCK+OR+LEC+OR+Faker)&hl=es-419&gl=MX&ceid=MX:es-419',
  ];

  const collected = [];
  for (const feedUrl of feeds) {
    try {
      const res = await fetchWithTimeout(
        feedUrl,
        { headers: { 'User-Agent': 'Mozilla/5.0 PrioCloudNews/2.0' } },
        8000
      );
      if (!res.ok) continue;
      const xml = await res.text();
      collected.push(...parseRssItems(xml));
    } catch (err) {
      console.warn('[worker] RSS news warning:', err.message);
    }
  }

  const seen = new Set();
  const deduped = [];
  for (const art of collected) {
    const norm = art.title.toLowerCase().replace(/[^a-z0-9áéíóúñ]/g, '').slice(0, 60);
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    deduped.push(art);
  }

  deduped.sort((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt));

  const enriched = deduped.slice(0, 15).map((art, idx) => ({
    ...art,
    imageUrl: idx % 3 === 0 ? NEWS_SPLASHES[art.category] || ALT_SPLASHES[idx % ALT_SPLASHES.length] : ALT_SPLASHES[idx % ALT_SPLASHES.length],
  }));

  const pinned = buildOfficialFallbackArticles();
  const finalArticles = [
    pinned[0],
    ...enriched,
    ...(enriched.length < 4 ? pinned.slice(1) : []),
  ].slice(0, 16);

  latestNews = {
    updatedAt: new Date().toISOString(),
    patch: activePatch,
    articles: finalArticles,
  };
  console.log(`[worker] Noticias LoL actualizadas: ${finalArticles.length} artículos.`);
}

function buildTierStats(records) {
  const buckets = new Map();
  let totalGames = 0;

  for (const r of records) {
    const key = `${r.championId}::${r.role || 'MIDDLE'}`;
    if (!buckets.has(key)) {
      const info = enrichChamp(r.championId, r.championName);
      buckets.set(key, {
        championId: r.championId,
        championKey: info.championKey,
        championName: info.championName,
        iconUrl: info.iconUrl,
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
    patch: latestPayload.patch || activePatch,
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
        `https://${r.platform}.api.riotgames.com/lol/league/v4/challengerleagues/by-queue/RANKED_SOLO_5x5`,
        { 'X-Riot-Token': RIOT_API_KEY }
      );
      const top = (league.entries || [])
        .slice()
        .sort((a, b) => (b.leaguePoints || 0) - (a.leaguePoints || 0))
        .slice(0, 6);

      for (let i = 0; i < top.length; i++) {
        const puuid = top[i].puuid;
        if (!puuid) continue;
        const ids = await fetchJson(
          `https://${r.routing}.api.riotgames.com/lol/match/v5/matches/by-puuid/${encodeURIComponent(puuid)}/ids?queue=420&count=3`,
          { 'X-Riot-Token': RIOT_API_KEY }
        );
        for (const matchId of (ids || []).slice(0, 2)) {
          const detail = await fetchJson(
            `https://${r.routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
            { 'X-Riot-Token': RIOT_API_KEY }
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
          const patch = (detail.info.gameVersion || activePatch).split('.').slice(0, 2).join('.') + '.1';
          const cInfo = enrichChamp(me.championId, me.championName);

          records.push({
            id: `cloud_${matchId}_${me.championId}`,
            championId: me.championId,
            championKey: cInfo.championKey,
            championName: cInfo.championName,
            iconUrl: cInfo.iconUrl,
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
      patch: records[0].patch || activePatch,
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

  const headers = { 'X-Riot-Token': RIOT_API_KEY };
  try {
    const account = await fetchJson(
      `https://${regionInfo.routing}.api.riotgames.com/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
      headers
    );

    let entries = [];
    let summonerLevel = null;

    // Endpoint moderno league-v4/entries/by-puuid (evita problemas con encryptedSummonerId)
    try {
      entries = await fetchJson(
        `https://${regionInfo.platform}.api.riotgames.com/lol/league/v4/entries/by-puuid/${encodeURIComponent(account.puuid)}`,
        headers
      );
    } catch {
      entries = [];
    }

    try {
      const summoner = await fetchJson(
        `https://${regionInfo.platform}.api.riotgames.com/lol/summoner/v4/summoners/by-puuid/${encodeURIComponent(account.puuid)}`,
        headers
      );
      summonerLevel = summoner?.summonerLevel ?? null;
      if ((!entries || entries.length === 0) && summoner?.id) {
        entries = await fetchJson(
          `https://${regionInfo.platform}.api.riotgames.com/lol/league/v4/entries/by-summoner/${encodeURIComponent(summoner.id)}`,
          headers
        );
      }
    } catch {
      // continuar con solo entries si summoner/v4 falla
    }

    const solo = (entries || []).find((e) => e.queueType === 'RANKED_SOLO_5x5') || null;
    const wins = solo?.wins ?? 0;
    const losses = solo?.losses ?? 0;
    const total = wins + losses;
    const data = {
      riotId: `${account.gameName}#${account.tagLine}`,
      level: summonerLevel,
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

function serveStaticFile(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!safePath.startsWith(path.normalize(PUBLIC_DIR))) {
    res.writeHead(403);
    res.end();
    return true;
  }
  if (!fs.existsSync(safePath) || !fs.statSync(safePath).isFile()) {
    return false;
  }
  const ext = path.extname(safePath).toLowerCase();
  const mime = MIME_MAP[ext] || 'application/octet-stream';
  const cache = ext === '.html' || ext === '.js' || ext === '.css'
    ? 'public, max-age=120'
    : 'public, max-age=86400';
  const raw = fs.readFileSync(safePath);
  sendBody(req, res, 200, raw, mime, cache);
  return true;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://127.0.0.1:${PORT}`);

  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password, Authorization',
    });
    res.end();
    return;
  }

  if (url.pathname === '/api/license/verify' && req.method === 'POST') {
    let rawBody = '';
    for await (const chunk of req) {
      rawBody += chunk;
      if (rawBody.length > 4096) break;
    }
    let parsed = {};
    try {
      parsed = JSON.parse(rawBody || '{}');
    } catch {
      parsed = {};
    }
    const licenseKey = String(parsed.licenseKey || '').trim();
    if (licenseKey.length < 8) {
      sendJson(req, res, 400, { ok: false, valid: false, tier: 'free', message: 'Clave inválida.' }, 'no-store');
      return;
    }
    const keyMasked = `${licenseKey.slice(0, 4)}••••${licenseKey.slice(-4)}`;

    // 1. Claves Fundador configuradas en Railway (PRIO_FOUNDER_KEYS)
    if (PRIO_FOUNDER_KEYS.has(licenseKey.toUpperCase())) {
      recordActivation({
        keyMasked,
        holderEmail: 'founder@prio.gg',
        tier: 'founder',
        source: 'founder_local',
        activatedAt: new Date().toISOString(),
      });
      sendJson(req, res, 200, {
        ok: true,
        valid: true,
        tier: 'founder',
        holderEmail: 'founder@prio.gg',
        keyMasked,
        source: 'founder_local',
        message: 'Pase Fundador activado de por vida.',
      }, 'no-store');
      return;
    }

    // 2. Validación oficial con Polar.sh
    try {
      const polarRes = await fetchWithTimeout(
        'https://api.polar.sh/v1/customer-portal/license-keys/validate',
        {
          method: 'POST',
          headers: {
            Accept: 'application/json',
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            key: licenseKey,
            organization_id: POLAR_ORGANIZATION_ID,
          }),
        },
        7000
      );
      if (polarRes.ok) {
        const polar = await polarRes.json();
        if (polar?.status === 'granted') {
          const isFounder =
            (POLAR_FOUNDER_BENEFIT_ID && polar.benefit_id === POLAR_FOUNDER_BENEFIT_ID) ||
            licenseKey.toUpperCase().startsWith('PRIOF');
          const tier = isFounder ? 'founder' : 'plus';
          recordActivation({
            keyMasked: polar?.display_key || keyMasked,
            holderEmail: polar?.customer?.email || '—',
            tier,
            source: 'polar',
            activatedAt: new Date().toISOString(),
          });
          sendJson(req, res, 200, {
            ok: true,
            valid: true,
            tier,
            holderEmail: polar?.customer?.email || null,
            keyMasked: polar?.display_key || keyMasked,
            source: 'polar',
            message: isFounder
              ? 'Pase Fundador verificado en Polar.'
              : 'Prio+ verificado en Polar.',
          }, 'no-store');
          return;
        }
        sendJson(req, res, 200, {
          ok: true,
          valid: false,
          tier: 'free',
          message: 'Clave de licencia inválida, revocada o expirada.',
        }, 'no-store');
        return;
      }
      if (polarRes.status === 404 || polarRes.status === 400 || polarRes.status === 422) {
        sendJson(req, res, 200, {
          ok: true,
          valid: false,
          tier: 'free',
          message: 'Clave de licencia inválida, revocada o expirada.',
        }, 'no-store');
        return;
      }
      sendJson(req, res, 200, {
        ok: true,
        valid: false,
        tier: 'free',
        message: 'No se pudo validar con Polar. Intenta en unos segundos.',
      }, 'no-store');
      return;
    } catch {
      sendJson(req, res, 200, {
        ok: true,
        valid: false,
        tier: 'free',
        message: 'No se pudo validar con Polar. Intenta en unos segundos.',
      }, 'no-store');
      return;
    }
  }

  if (url.pathname === '/riot.txt') {
    if (!RIOT_VERIFY_TOKEN) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('RIOT_VERIFY_TOKEN not set');
      return;
    }
    sendBody(req, res, 200, Buffer.from(RIOT_VERIFY_TOKEN, 'utf8'), 'text/plain; charset=utf-8', 'no-store');
    return;
  }

  if (url.pathname === '/admin' && req.method === 'GET') {
    const adminPath = path.join(PUBLIC_DIR, 'admin.html');
    if (fs.existsSync(adminPath)) {
      const raw = fs.readFileSync(adminPath);
      res.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      });
      res.end(raw);
      return;
    }
    sendPrivateJson(req, res, 404, { ok: false, message: 'Panel no encontrado.' });
    return;
  }

  if (url.pathname === '/api/admin/dashboard' && req.method === 'GET') {
    const authHeader = String(req.headers['authorization'] || '');
    const bearer = authHeader.toLowerCase().startsWith('bearer ')
      ? authHeader.slice(7).trim()
      : '';
    const candidate = String(req.headers['x-admin-password'] || bearer || '');
    if (!isValidAdminPassword(candidate)) {
      sendPrivateJson(req, res, 401, {
        ok: false,
        message: 'Acceso denegado. Contraseña incorrecta.',
      });
      return;
    }
    const [downloads, polar] = await Promise.all([
      fetchGithubDownloads(),
      fetchPolarDashboardData(),
    ]);
    const estimatedClp = Math.round(polar.netUsd * 960);
    const founderSold = polar.founderSold;
    sendPrivateJson(req, res, 200, {
      ok: true,
      polarConnected: polar.connected,
      polarError: polar.error,
      summary: {
        totalDownloads: downloads.totalDownloads,
        windowsDownloads: downloads.windowsDownloads,
        macDownloads: downloads.macDownloads,
        totalOrders: polar.orders.length,
        paidOrders: polar.paidOrders,
        grossUsd: polar.grossUsd,
        netUsd: polar.netUsd,
        estimatedClp,
        founderSold,
        founderLimit: FOUNDER_LIMIT,
        founderRemaining: Math.max(0, FOUNDER_LIMIT - founderSold),
        totalLicenseKeys: polar.totalLicenseKeys,
      },
      downloads,
      orders: polar.orders,
      recentActivations,
      serverInfo: {
        patch: latestPayload.patch || activePatch,
        totalProBuilds: latestPayload.totalRecords,
        newsCount: latestNews.articles.length,
        promoEndsAt: PRIO_PROMO_ENDS_AT,
        uptimeSec: Math.round(process.uptime()),
      },
    });
    return;
  }

  if (url.pathname === '/api/site-config.json') {
    sendJson(req, res, 200, {
      ok: true,
      version: '0.1.1',
      patch: latestPayload.patch || activePatch,
      downloadUrl: PRIO_DOWNLOAD_URL,
      downloadMacUrl: PRIO_DOWNLOAD_MAC_URL,
      paymentProvider: 'polar',
      checkoutMonthlyUrl: PRIO_CHECKOUT_MONTHLY,
      checkoutAnnualUrl: PRIO_CHECKOUT_ANNUAL,
      checkoutFounderUrl: PRIO_CHECKOUT_FOUNDER,
      promo: {
        name: 'Promo Vacaciones 2027',
        endsAt: PRIO_PROMO_ENDS_AT,
        founderLimit: FOUNDER_LIMIT,
      },
      totalProBuilds: latestPayload.totalRecords,
      tierEntries: latestTierList.entries.length,
      newsCount: latestNews.articles.length,
      updatedAt: latestPayload.updatedAt || latestNews.updatedAt,
    }, 'public, max-age=60');
    return;
  }

  if (url.pathname === '/api/news.json') {
    sendJson(req, res, 200, { ok: true, ...latestNews }, 'public, max-age=300');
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
      patch: activePatch,
      totalRecords: latestPayload.totalRecords,
      tierEntries: latestTierList.entries.length,
      newsCount: latestNews.articles.length,
      updatedAt: latestPayload.updatedAt,
    }, 'no-store');
    return;
  }

  if (serveStaticFile(req, res, url.pathname)) {
    return;
  }

  // Fallback SPA a index.html para rutas de navegación amigables
  if (!url.pathname.startsWith('/api/') && serveStaticFile(req, res, '/index.html')) {
    return;
  }

  sendJson(req, res, 404, { ok: false, message: 'Not found' }, 'no-store');
});

async function runFullRefresh() {
  await refreshDDragonMeta();
  await Promise.all([refreshNews(), refreshAllRegions()]);
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[worker] Prio Web + Cloud Meta Worker v3 escuchando en :${PORT}`);
  void runFullRefresh();
  setInterval(() => void runFullRefresh(), REFRESH_MS);
});

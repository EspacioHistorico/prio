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

// Catálogo universal 173/173 generado por scripts/export-cloud-catalog.mjs
const CHAMPION_INTEL_PATH = path.join(__dirname, 'champion-intel.json');
const intelById = new Map();
const intelByName = new Map();
try {
  if (fs.existsSync(CHAMPION_INTEL_PATH)) {
    const rawIntel = JSON.parse(fs.readFileSync(CHAMPION_INTEL_PATH, 'utf8'));
    for (const [k, entry] of Object.entries(rawIntel?.champions || {})) {
      intelById.set(k.toLowerCase(), entry);
      if (entry?.id) intelById.set(String(entry.id).toLowerCase(), entry);
      if (entry?.name) intelByName.set(String(entry.name).toLowerCase(), entry);
    }
    console.log(`[worker] Catálogo universal cargado: ${intelById.size} entradas.`);
  }
} catch (err) {
  console.warn('[worker] No se pudo cargar champion-intel.json:', err?.message || err);
}

function getIntel(champObj) {
  if (!champObj) return null;
  return (
    intelById.get(String(champObj.id || '').toLowerCase()) ||
    intelByName.get(String(champObj.name || '').toLowerCase()) ||
    null
  );
}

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
    champByNameLower.clear();
    champMetaList.length = 0;
    for (const c of Object.values(data)) {
      const idNum = Number(c.key);
      if (Number.isFinite(idNum) && c.id) {
        const entry = {
          id: c.id,
          key: idNum,
          name: c.name || c.id,
          title: c.title || '',
          tags: Array.isArray(c.tags) ? c.tags : [],
          iconUrl: `https://ddragon.leagueoflegends.com/cdn/${activePatch}/img/champion/${c.id}.png`,
          splashUrl: `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${c.id}_0.jpg`,
        };
        champById.set(idNum, { key: c.id, name: c.name || c.id, title: c.title || '' });
        champMetaList.push(entry);
        champByNameLower.set(c.id.toLowerCase(), entry);
        champByNameLower.set((c.name || '').toLowerCase(), entry);
      }
    }
    champMetaList.sort((a, b) => a.name.localeCompare(b.name, 'es'));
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
    riotApiStatus = 'missing';
    console.log('[worker] Falta RIOT_API_KEY en variables de entorno (usando baseline Pro/OTP 24/7).');
    return;
  }
  const records = [];
  const seenMatches = new Set();
  let authFailed = false;

  for (const r of REGIONS) {
    if (authFailed) break;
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
          if (seenMatches.has(matchId)) continue;
          seenMatches.add(matchId);
          const detail = await fetchJson(
            `https://${r.routing}.api.riotgames.com/lol/match/v5/matches/${encodeURIComponent(matchId)}`,
            { 'X-Riot-Token': RIOT_API_KEY }
          );
          const participants = detail?.info?.participants || [];
          const patch = (detail?.info?.gameVersion || activePatch).split('.').slice(0, 2).join('.') + '.1';
          const playedAt = new Date(detail?.info?.gameEndTimestamp || Date.now()).toISOString();

          for (const me of participants) {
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

            const rawRole = (me.teamPosition || 'MIDDLE').toUpperCase();
            if (!['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY'].includes(rawRole)) continue;
            const enemy = participants.find(
              (p) => p.teamId !== me.teamId && (p.teamPosition || '').toUpperCase() === rawRole
            );
            const cInfo = enrichChamp(me.championId, me.championName);

            records.push({
              id: `cloud_${matchId}_${me.championId}`,
              championId: me.championId,
              championKey: cInfo.championKey,
              championName: cInfo.championName,
              iconUrl: cInfo.iconUrl,
              role: rawRole,
              playerName: me.riotIdGameName || `Challenger`,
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
              playedAt,
              matchId,
              isLiveMatch: true,
              source: 'live_challenger',
            });
          }
        }
      }
    } catch (err) {
      const msg = String(err?.message || err);
      console.error(`[worker] ${r.tag}:`, msg);
      if (msg.includes('HTTP 401') || msg.includes('HTTP 403')) {
        riotApiStatus = 'expired_401';
        authFailed = true;
        console.warn('[worker] Riot API Key expirada (401/403). Manteniendo catálogo Pro/OTP 24/7 hasta renovar clave.');
      } else {
        riotApiStatus = 'error';
      }
    }
  }

  if (records.length > 0) {
    riotApiStatus = 'ok';
    const mergedLive = mergeCumulativeRecords(liveOnlyRecords, records);
    liveOnlyRecords = mergedLive;
    const mergedAll = mergeCumulativeRecords(mergedLive, baselineProRecords);
    latestPayload = {
      updatedAt: new Date().toISOString(),
      patch: records[0].patch || activePatch,
      totalRecords: mergedAll.length,
      liveRecords: mergedLive.length,
      records: mergedAll,
    };
    const liveTier = buildTierStats(mergedLive);
    // Combinar con baseline para que ningún rol quede vacío
    const mergedTierEntries = [];
    const seenTier = new Set();
    for (const e of [...(liveTier.entries || []), ...baselineTierEntries]) {
      const key = `${e.championId}::${e.role}`;
      if (seenTier.has(key)) continue;
      seenTier.add(key);
      const base = baselineTierByKey.get(key);
      mergedTierEntries.push({
        ...e,
        coreItems: e.coreItems || base?.coreItems || [],
        bootsItem: e.bootsItem || base?.bootsItem || 0,
      });
    }
    latestTierList = {
      updatedAt: new Date().toISOString(),
      patch: records[0].patch || activePatch,
      sampleMatches: liveTier.sampleMatches || mergedTierEntries.length,
      entries: mergedTierEntries,
    };
    saveCumulativeDb(mergedLive);
    console.log(`[worker] Live Challenger OK: ${records.length} nuevas, ${mergedLive.length} live, ${mergedAll.length} total.`);
  }
}

const CLOUD_DB_PATH = '/tmp/prio-cloud-db.json';
const PRO_BASELINE_PATH = path.join(__dirname, 'pro-baseline.json');
const MAX_CUMULATIVE_RECORDS = 1500;
const champMetaList = [];
const champByNameLower = new Map();
let riotApiStatus = RIOT_API_KEY ? 'checking' : 'missing';
let baselineProRecords = [];
let baselineTierEntries = [];
const baselineTierByKey = new Map();
let liveOnlyRecords = [];

function loadProBaseline() {
  try {
    if (!fs.existsSync(PRO_BASELINE_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(PRO_BASELINE_PATH, 'utf8'));
    if (Array.isArray(raw?.records)) baselineProRecords = raw.records;
    if (Array.isArray(raw?.tierEntries)) {
      baselineTierEntries = raw.tierEntries;
      baselineTierByKey.clear();
      for (const e of baselineTierEntries) {
        baselineTierByKey.set(`${e.championId}::${e.role}`, e);
      }
    }
    if (baselineProRecords.length > 0) {
      latestPayload = {
        updatedAt: raw.generatedAt || new Date().toISOString(),
        patch: raw.patch || activePatch,
        totalRecords: baselineProRecords.length,
        liveRecords: 0,
        records: baselineProRecords,
      };
    }
    if (baselineTierEntries.length > 0) {
      latestTierList = {
        updatedAt: raw.generatedAt || new Date().toISOString(),
        patch: raw.patch || activePatch,
        sampleMatches: baselineTierEntries.reduce((s, e) => s + Number(e.games || 0), 0),
        entries: baselineTierEntries,
      };
    }
    console.log(
      `[worker] Baseline Pro/OTP cargado: ${baselineProRecords.length} builds, ${baselineTierEntries.length} tier entries.`
    );
  } catch (err) {
    console.warn('[worker] No se pudo cargar pro-baseline.json:', err?.message || err);
  }
}

function loadCumulativeDb() {
  try {
    if (!fs.existsSync(CLOUD_DB_PATH)) return;
    const raw = JSON.parse(fs.readFileSync(CLOUD_DB_PATH, 'utf8'));
    if (Array.isArray(raw?.records) && raw.records.length > 0) {
      liveOnlyRecords = raw.records;
      const mergedAll = mergeCumulativeRecords(liveOnlyRecords, baselineProRecords);
      latestPayload = {
        updatedAt: raw.updatedAt || new Date().toISOString(),
        patch: raw.patch || activePatch,
        totalRecords: mergedAll.length,
        liveRecords: liveOnlyRecords.length,
        records: mergedAll,
      };
      const liveTier = buildTierStats(liveOnlyRecords);
      const mergedTier = [];
      const seenTier = new Set();
      for (const e of [...(liveTier.entries || []), ...baselineTierEntries]) {
        const key = `${e.championId}::${e.role}`;
        if (seenTier.has(key)) continue;
        seenTier.add(key);
        mergedTier.push(e);
      }
      latestTierList = {
        updatedAt: raw.updatedAt || new Date().toISOString(),
        patch: raw.patch || activePatch,
        sampleMatches: liveTier.sampleMatches,
        entries: mergedTier,
      };
      console.log(`[worker] Base acumulativa cargada: ${liveOnlyRecords.length} partidas live.`);
    }
  } catch {
    // Ignorar caché previo corrupto
  }
}

function saveCumulativeDb(records) {
  try {
    fs.writeFileSync(
      CLOUD_DB_PATH,
      JSON.stringify({
        updatedAt: latestPayload.updatedAt,
        patch: latestPayload.patch,
        records: records.slice(0, MAX_CUMULATIVE_RECORDS),
      }),
      'utf8'
    );
  } catch {
    // Sin permisos de escritura
  }
}

function mergeCumulativeRecords(existing, incoming) {
  const seen = new Set();
  const merged = [];
  for (const r of [...incoming, ...existing]) {
    const key = `${r.matchId || r.id}_${r.championId}`;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(r);
    if (merged.length >= MAX_CUMULATIVE_RECORDS) break;
  }
  return merged;
}

const VALID_SUPPORT_AP = new Set([
  'lux', 'brand', 'xerath', 'zyra', 'velkoz', 'morgana', 'swain', 'hwei',
  'neeko', 'karma', 'seraphine', 'annie', 'heimerdinger', 'shaco', 'mel',
  'lillia', 'rumble', 'teemo', 'cassiopeia', 'karthus', 'fiddlesticks', 'aurelionsol',
]);
const SUPPORT_QUEST_ITEMS = new Set([3865, 3869, 3870, 3871, 3876, 3877]);
const JUNGLE_PET_ITEMS = new Set([1101, 1102, 1103]);
const AD_SUPPORTS = new Set(['pyke', 'senna', 'pantheon', 'ashe', 'poppy']);

function stripRoleItems(ids) {
  return (ids || []).filter((id) => Number(id) > 0 && !SUPPORT_QUEST_ITEMS.has(id) && !JUNGLE_PET_ITEMS.has(id));
}

function ensureFour(ids, fallback) {
  const out = [];
  for (const id of [...(ids || []), ...(fallback || [])]) {
    if (out.length >= 4) break;
    if (Number(id) > 0 && !out.includes(id)) out.push(id);
  }
  return out;
}

function defaultRoleForTags(tags = []) {
  if (tags.includes('Marksman')) return 'BOTTOM';
  if (tags.includes('Support')) return 'UTILITY';
  if (tags.includes('Mage')) return 'MIDDLE';
  if (tags.includes('Assassin')) return 'MIDDLE';
  if (tags.includes('Tank') || tags.includes('Fighter')) return 'TOP';
  return 'MIDDLE';
}

function buildExploreResponse(champQuery, rawRole, enemyQuery) {
  const q = String(champQuery || 'Lux').trim().toLowerCase();
  const c =
    champByNameLower.get(q) ||
    champMetaList.find((x) => x.id.toLowerCase() === q || x.name.toLowerCase().includes(q)) ||
    champMetaList[0];
  if (!c) return null;

  const intel = getIntel(c);
  const validRoles = new Set(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']);
  const role = validRoles.has(String(rawRole || '').toUpperCase())
    ? String(rawRole).toUpperCase()
    : intel?.roles?.[0] || defaultRoleForTags(c.tags);

  const eQ = String(enemyQuery || '').trim().toLowerCase();
  const enemy = eQ
    ? champByNameLower.get(eQ) ||
      champMetaList.find((x) => x.id.toLowerCase() === eQ || x.name.toLowerCase().includes(eQ)) ||
      null
    : null;
  const enemyIntel = getIntel(enemy);

  const archetype = intel?.archetype || ((c.tags || []).includes('Tank') ? 'tank' : (c.tags || []).includes('Marksman') ? 'marksman' : (c.tags || []).includes('Mage') ? 'mage' : 'bruiser');
  const damageType = intel?.damageType || ((c.tags || []).includes('Mage') ? 'AP' : 'AD');
  const tags = intel?.tags || [];
  const isAp = damageType === 'AP';
  const isTankOrEngage = archetype === 'tank' || archetype === 'engage';
  const isEnchanter = archetype === 'enchanter';
  const isMarksman = archetype === 'marksman';
  const isSupport = role === 'UTILITY';
  const cKey = c.id.toLowerCase();

  let starters = [isTankOrEngage ? 1054 : isAp ? 1056 : 1055, 2003];
  let core = intel?.coreItems?.length
    ? [...intel.coreItems]
    : isAp
      ? [6655, 4645, 3089, 3157]
      : isMarksman
        ? [3032, 3031, 3036, 3026]
        : isTankOrEngage
          ? [3068, 3075, 6665, 2504]
          : [6610, 3071, 3053, 6333];
  let boots = intel?.bootsItem || (isAp ? 3020 : isMarksman ? 3006 : isTankOrEngage ? 3047 : 3111);
  let spells = intel?.defaultSpellsByRole?.[role]
    ? [...intel.defaultSpellsByRole[role]]
    : role === 'JUNGLE' ? [4, 11] : role === 'TOP' ? [4, 12] : role === 'BOTTOM' ? [4, 21] : [4, 14];
  let runes = intel?.defaultRunes
    ? { style: intel.defaultRunes.style, keystone: intel.defaultRunes.keystone, perkIds: [...intel.defaultRunes.perkIds] }
    : isAp
      ? { style: 'Brujería', keystone: 'Cometa Arcano', perkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001] }
      : isMarksman
        ? { style: 'Precisión', keystone: 'Cadencia Letal', perkIds: [8008, 9111, 9103, 8014, 8304, 8345, 5005, 5008, 5001] }
        : { style: 'Precisión', keystone: 'Conquistador', perkIds: [8010, 9111, 9104, 8299, 8473, 8242, 5005, 5008, 5001] };
  let roleNote = `Build óptima para ${c.name} en ${role}`;

  if (isSupport) {
    starters = [3865, 2003];
    if (isEnchanter) {
      core = ensureFour([3870, 6617, 3504, 3107], stripRoleItems(core));
      boots = 3158;
      roleNote = 'Build de Soporte Enchanter: Atlas Mundial + Creador de Sueños.';
    } else if (isTankOrEngage) {
      core = ensureFour([3876, 3190, 3109, 3050], stripRoleItems(core));
      boots = boots || 3009;
      roleNote = 'Build de Soporte Engage/Tanque: Atlas Mundial + Trineo del Solsticio.';
    } else if (AD_SUPPORTS.has(cKey) || damageType === 'AD' || isMarksman) {
      core = ensureFour([3877, 3179, 3142, 3814], stripRoleItems(core));
      boots = boots || 3009;
      roleNote = 'Build de Soporte AD: Atlas Mundial + Canto de Sangre.';
    } else {
      const dotList = ['brand', 'zyra', 'swain', 'velkoz', 'malzahar', 'shaco', 'heimerdinger', 'teemo', 'rumble', 'hwei', 'lillia', 'cassiopeia', 'karthus', 'fiddlesticks', 'morgana', 'aurelionsol'];
      core = ensureFour(dotList.includes(cKey) ? [3871, 6653, 3116, 3157] : [3871, 3118, 4628, 3157], stripRoleItems(core));
      boots = 3020;
      runes = { style: 'Brujería', keystone: 'Cometa Arcano', perkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001] };
      roleNote = "Build de Soporte AP: Atlas Mundial + Zaz'Zak para presión 2v2 y visión.";
    }
  } else if (role === 'JUNGLE') {
    const cleanCore = stripRoleItems(core);
    starters = [isTankOrEngage ? 1103 : (tags.includes('ganker') || archetype === 'mage' || isEnchanter) ? 1102 : 1101, 2003];
    if (archetype === 'engage') {
      core = ensureFour([3068, 3190, 3075, 6665], cleanCore);
    } else if (isEnchanter && cKey !== 'ivern') {
      core = ensureFour([2503, 6653, 3116, 3157], cleanCore);
      boots = 3020;
    } else {
      core = ensureFour(cleanCore, [3068, 3075, 6665, 2504]);
    }
    if (!spells.includes(11)) spells = [4, 11];
    roleNote = 'Build de Jungla: Mascota de Jungla para limpiar campamentos y objetivos.';
  } else if (role === 'MIDDLE') {
    const cleanCore = stripRoleItems(core);
    if (cKey === 'lux') {
      starters = [1056, 2003];
      core = [6655, 4645, 3089, 3157];
      boots = 3020;
      spells = [4, 21];
      roleNote = 'Build de Mid Carry: Anillo de Doran + Luden + Llamasombría para burst y limpieza.';
    } else if (cKey === 'pyke') {
      starters = [1055, 2003];
      core = [3142, 6697, 6694, 3814];
      boots = 3158;
      spells = [4, 14];
      roleNote = 'Build de Mid Asesino AD: roaming agresivo y snowball.';
    } else if (isEnchanter) {
      starters = [1056, 2003];
      core = [2503, 6653, 4645, 3089];
      boots = 3020;
      runes = { style: 'Brujería', keystone: 'Cometa Arcano', perkIds: [8229, 8226, 8210, 8237, 8304, 8347, 5008, 5008, 5001] };
      roleNote = 'Build de Mid AP Carry: Anillo de Doran + escalado y limpieza de oleadas.';
    } else if (archetype === 'engage') {
      starters = [1056, 2003];
      core = [3152, 6653, 3157, 3068];
      boots = 3020;
      roleNote = 'Build de Mid AP/Tanque: presión de carril e iniciación.';
    } else {
      starters = [isAp ? 1056 : 1055, 2003];
      core = ensureFour(cleanCore, isAp ? [6655, 4645, 3089, 3157] : [6692, 3071, 6333, 3026]);
    }
  } else if (role === 'TOP') {
    const cleanCore = stripRoleItems(core);
    if (isEnchanter) {
      starters = [1056, 2003];
      core = [2503, 6653, 3116, 3157];
      boots = 3158;
      roleNote = 'Build de Top AP/Haste: utilidad y desgaste.';
    } else if (archetype === 'engage') {
      starters = [1054, 2003];
      core = [3068, 3075, 6665, 2504];
      boots = 3047;
      roleNote = 'Build de Top Tanque: aguante y frontline.';
    } else {
      starters = [isTankOrEngage || (enemyIntel?.tags || []).includes('poke') ? 1054 : isAp ? 1056 : 1055, 2003];
      core = ensureFour(cleanCore, isAp ? [6653, 4633, 3157, 3116] : [6610, 3071, 3053, 6333]);
    }
  } else if (role === 'BOTTOM') {
    const cleanCore = stripRoleItems(core);
    if (isEnchanter) {
      starters = [1056, 2003];
      core = [2503, 6653, 4645, 3089];
      boots = 3020;
      roleNote = 'Build de Bot APC: limpieza y control de línea.';
    } else if (isAp && !isMarksman) {
      starters = [1056, 2003];
      core = ensureFour(cleanCore, [6655, 4645, 3089, 3157]);
      roleNote = 'Build de Bot APC: daño mágico sostenido.';
    } else {
      starters = [1055, 2003];
      core = ensureFour(cleanCore, [3032, 3031, 3036, 3026]);
    }
  }

  let matchupTip = '';
  if (enemy) {
    const eTags = enemyIntel?.tags || [];
    const eArch = enemyIntel?.archetype || '';
    const eDmg = enemyIntel?.damageType || 'AD';
    const isAdAssEnemy = eDmg === 'AD' && (eArch === 'assassin' || eTags.includes('assassin'));
    const isApBurstOrCc = (eDmg === 'AP' && (eArch === 'assassin' || eTags.includes('assassin'))) || eTags.includes('heavyCC');

    if (eTags.includes('heavyHeal')) {
      const anti = isAp ? 3165 : isMarksman ? 3033 : isTankOrEngage ? 3075 : 6609;
      core = ensureFour([core[0], anti, ...core.slice(1)], core);
      if (role !== 'JUNGLE' && role !== 'BOTTOM') spells = [4, 14];
      matchupTip = `Vs ${enemy.name}: cortacuras temprano (${isAp ? 'Morellonomicón' : isTankOrEngage ? 'Cota de Espinas' : 'Heridas Graves'}) + Ignición.`;
    } else if (isAdAssEnemy) {
      if (isAp && !isEnchanter) core = ensureFour([core[0], 3157, ...core.slice(1)], core);
      else if (isMarksman) core = ensureFour([core[0], core[1], 3026, ...core.slice(2)], core);
      else if (isTankOrEngage) {
        core = ensureFour([core[0], 3075, ...core.slice(1)], core);
        boots = 3047;
      } else if (!isEnchanter) {
        core = ensureFour([core[0], core[1], 6333, ...core.slice(2)], core);
        boots = 3047;
      }
      if (role === 'MIDDLE') spells = [4, 21];
      if (role === 'UTILITY') spells = [4, 3];
      runes.perkIds[8] = 5001;
      matchupTip = `Vs ${enemy.name}: prioriza armadura/estasis (Zhonya / Tabi / Barrera o Extenuación) y guarda tu CC para su entrada.`;
    } else if (isApBurstOrCc) {
      if (isAp && !isEnchanter && !core.includes(3102)) {
        core = ensureFour([core[0], core[1], 3102, ...core.slice(2)], core);
      } else if (isTankOrEngage) {
        core = ensureFour([core[0], 2504, ...core.slice(1)], core);
      } else if (!isEnchanter) {
        core = ensureFour([core[0], core[1], isMarksman ? 3091 : 3156, ...core.slice(2)], core);
      }
      if (!isEnchanter && boots !== 3009) boots = 3111;
      if (role === 'UTILITY') spells = [4, 3];
      if (eTags.includes('heavyCC')) runes.perkIds[8] = 5013; // Fila 3 Defensa válida
      matchupTip = `Vs ${enemy.name}: Botas de Mercurio / ${isAp ? 'Velo de la Banshee' : 'Rukerno / Fauces'} y Tenacidad (fila 3) reducen su burst y CC.`;
    } else if (eTags.includes('shieldHeavy') && !isEnchanter && !isTankOrEngage) {
      const antiShield = isAp ? 4645 : 6695;
      core = ensureFour([core[0], core[1], antiShield, ...core.slice(2)], core);
      matchupTip = `Vs ${enemy.name}: incluye ${isAp ? 'Llamasombría' : 'Colmillo de Serpiente'} para castigar sus escudos.`;
    } else if (eTags.includes('frontline') && !isEnchanter && !isTankOrEngage) {
      const pen = isAp ? 3135 : isMarksman ? 3036 : 3071;
      core = ensureFour([core[0], core[1], pen, ...core.slice(2)], core);
      matchupTip = `Vs ${enemy.name}: incluye penetración (${isAp ? 'Báculo del Vacío' : 'Recuerdos de Lord Dominik / Cuchilla Negra'}) para derretir su armadura/MR.`;
    } else {
      matchupTip = `Vs ${enemy.name}: juega alrededor de su amenaza (${enemyIntel?.keyThreatSpell || enemyIntel?.powerspike || 'pico de nivel 6'}) y adapta botas.`;
    }
  }

  const counters = (intel?.counters || []).map((cnt) => ({
    champion: cnt.champion,
    championId: cnt.championId,
    iconUrl: `https://ddragon.leagueoflegends.com/cdn/${activePatch}/img/champion/${cnt.championId}.png`,
    roles: cnt.roles,
    reason: cnt.reason,
    counterItemIds: cnt.counterItemIds,
  }));

  const proMatches = (latestPayload.records || [])
    .filter((r) => String(r.championKey || '').toLowerCase() === cKey)
    .slice(0, 6);

  return {
    ok: true,
    patch: activePatch,
    champion: c,
    role,
    enemy,
    damageType,
    archetype,
    roles: intel?.roles || [role],
    powerspike: intel?.powerspike || '',
    keyThreatSpell: intel?.keyThreatSpell || '',
    tradeTip: intel?.tradeTip || '',
    roleNote,
    matchupTip,
    starters,
    boots,
    core,
    spells,
    runes,
    counters,
    proMatches,
  };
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
  } catch (err) {
    const msg = String(err?.message || err);
    if (msg.includes('HTTP 401') || msg.includes('HTTP 403')) {
      riotApiStatus = 'expired_401';
      return {
        riotKeyExpired: true,
        error:
          'Conexión en vivo con Riot en renovación (clave temporal 24h en espera de aprobación de Producción). Mientras tanto puedes usar el Explorador de 173 Campeones, Tier List y Pro Builds abajo.',
      };
    }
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
        liveRecords: liveOnlyRecords.length,
        riotApiStatus,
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
      version: '0.2.6',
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
      liveRecords: liveOnlyRecords.length,
      riotApiStatus,
      dataSource: liveOnlyRecords.length > 0 ? 'live_challenger' : 'pro_meta_baseline',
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

  if (url.pathname === '/api/champions/list.json') {
    sendJson(req, res, 200, { ok: true, patch: activePatch, total: champMetaList.length, champions: champMetaList }, 'public, max-age=3600');
    return;
  }

  if (url.pathname === '/api/champions/explore') {
    const champ = url.searchParams.get('champ') || 'Lux';
    const role = url.searchParams.get('role') || '';
    const enemy = url.searchParams.get('enemy') || '';
    const data = buildExploreResponse(champ, role, enemy);
    if (!data) {
      sendJson(req, res, 404, { ok: false, message: 'Campeón no encontrado.' }, 'no-store');
      return;
    }
    sendJson(req, res, 200, data, 'public, max-age=120');
    return;
  }

  if (url.pathname === '/pro-builds.json') {
    const fChamp = (url.searchParams.get('champ') || '').trim().toLowerCase();
    const fRole = (url.searchParams.get('role') || '').trim().toUpperCase();
    const fRegion = (url.searchParams.get('region') || '').trim().toUpperCase();
    if (!fChamp && !fRole && !fRegion) {
      sendJson(req, res, 200, latestPayload, 'public, max-age=300');
      return;
    }
    const filtered = (latestPayload.records || []).filter((r) => {
      if (fChamp && !String(r.championName || r.championKey || '').toLowerCase().includes(fChamp)) return false;
      if (fRole && String(r.role || '').toUpperCase() !== fRole) return false;
      if (fRegion && !String(r.region || '').toUpperCase().includes(fRegion)) return false;
      return true;
    });
    sendJson(req, res, 200, { ...latestPayload, totalRecords: filtered.length, records: filtered }, 'public, max-age=120');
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

    const results = (
      await Promise.all(rawNames.map((n) => scoutPlayer(regionInfo, n)))
    ).filter(Boolean);

    const expired = results.find((r) => r?.riotKeyExpired);
    if (expired) {
      sendJson(req, res, 200, {
        ok: false,
        configured: true,
        riotKeyExpired: true,
        message: expired.error,
        region: regionKey,
        players: [],
      }, 'no-store');
      return;
    }

    sendJson(req, res, 200, { ok: true, configured: true, region: regionKey, players: results }, 'public, max-age=60');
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
  console.log(`[worker] Prio Web + Cloud Meta Worker v4 escuchando en :${PORT}`);
  loadProBaseline();
  loadCumulativeDb();
  void runFullRefresh();
  setInterval(() => void runFullRefresh(), REFRESH_MS);
});

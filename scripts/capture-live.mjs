import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';

const agent = new https.Agent({ rejectUnauthorized: false });
const OUT_DIR = path.resolve(process.cwd(), 'data', 'captures');
const INTERVAL_MS = 30_000;

function fetchAllGameData() {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: 2999,
        path: '/liveclientdata/allgamedata',
        method: 'GET',
        agent,
        timeout: 2000,
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('timeout')));
    req.end();
  });
}

function norm(s) {
  if (typeof s !== 'string') return '';
  const idx = s.indexOf('#');
  return (idx >= 0 ? s.slice(0, idx) : s).trim().toLowerCase();
}

function anonymizeSnapshot(raw) {
  const map = new Map();
  let counter = 1;
  const register = (name) => {
    const k = norm(name);
    if (!k) return undefined;
    if (!map.has(k)) {
      map.set(k, `Jugador${counter}`);
      counter += 1;
    }
    return map.get(k);
  };
  const replaceIfKnown = (val) => {
    if (typeof val !== 'string') return val;
    const k = norm(val);
    return map.get(k) || val;
  };

  if (raw.activePlayer) {
    register(raw.activePlayer.summonerName);
    register(raw.activePlayer.riotIdGameName);
    register(raw.activePlayer.riotId);
  }
  for (const p of raw.allPlayers || []) {
    register(p.summonerName);
    register(p.riotIdGameName);
    register(p.riotId);
  }

  const clone = JSON.parse(JSON.stringify(raw));
  if (clone.activePlayer) {
    if (clone.activePlayer.summonerName) clone.activePlayer.summonerName = replaceIfKnown(clone.activePlayer.summonerName);
    if (clone.activePlayer.riotIdGameName) clone.activePlayer.riotIdGameName = replaceIfKnown(clone.activePlayer.riotIdGameName);
    if (clone.activePlayer.riotId) clone.activePlayer.riotId = replaceIfKnown(clone.activePlayer.riotId);
  }
  for (const p of clone.allPlayers || []) {
    if (p.summonerName) p.summonerName = replaceIfKnown(p.summonerName);
    if (p.riotIdGameName) p.riotIdGameName = replaceIfKnown(p.riotIdGameName);
    if (p.riotId) p.riotId = replaceIfKnown(p.riotId);
  }
  for (const ev of clone.events?.Events || []) {
    if (ev.KillerName) ev.KillerName = replaceIfKnown(ev.KillerName);
    if (ev.VictimName) ev.VictimName = replaceIfKnown(ev.VictimName);
    if (ev.Acer) ev.Acer = replaceIfKnown(ev.Acer);
    if (Array.isArray(ev.Assisters)) {
      ev.Assisters = ev.Assisters.map((a) => replaceIfKnown(a));
    }
  }
  return clone;
}

async function captureOnce() {
  try {
    const raw = await fetchAllGameData();
    const anon = anonymizeSnapshot(raw);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const gameTime = Math.round(raw.gameData?.gameTime ?? 0);
    const outPath = path.join(OUT_DIR, `live-${stamp}-${gameTime}s.json`);
    fs.writeFileSync(outPath, JSON.stringify(anon, null, 2), 'utf8');
    const count = raw.events?.Events?.length ?? 0;
    console.log(`[capture:live] Guardada ${path.basename(outPath)} (t=${gameTime}s, eventos=${count})`);
  } catch (err) {
    console.log(`[capture:live] Esperando partida en 127.0.0.1:2999 (${err?.message || 'sin respuesta'})`);
  }
}

console.log('[capture:live] Captura local anonimizada iniciada (cada 30 s). Pulsa Ctrl+C para salir.');
void captureOnce();
setInterval(() => {
  void captureOnce();
}, INTERVAL_MS);

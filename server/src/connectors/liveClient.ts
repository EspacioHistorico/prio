import https from 'node:https';
import type { LiveGameState, LiveItem, LivePlayer } from '../../../shared/types.js';
import { getChampionIconUrl, getItemById, getItemIconUrl } from '../ddragon.js';
import { resolveChampion } from '../engines/championMeta.js';

const liveAgent = new https.Agent({ rejectUnauthorized: false });

interface RawLiveItem {
  itemID: number;
  displayName: string;
  price: number;
  count: number;
  slot?: number;
}

interface RawLivePlayer {
  championName: string;
  rawChampionName?: string;
  riotIdGameName?: string;
  summonerName: string;
  team: 'ORDER' | 'CHAOS';
  position: string;
  level: number;
  scores: {
    kills: number;
    deaths: number;
    assists: number;
    creepScore: number;
  };
  items: RawLiveItem[];
}

interface RawAllGameData {
  activePlayer: {
    riotIdGameName?: string;
    summonerName: string;
    level: number;
    currentGold: number;
  };
  allPlayers: RawLivePlayer[];
  events?: { Events?: { EventName: string; EventTime: number; VictimName?: string }[] };
  gameData?: {
    gameTime: number;
    gameMode: string;
  };
}

function fetchAllGameData(): Promise<RawAllGameData> {
  return new Promise((resolve, reject) => {
    const req = https.request(
      {
        hostname: '127.0.0.1',
        port: 2999,
        path: '/liveclientdata/allgamedata',
        method: 'GET',
        agent: liveAgent,
        timeout: 1500,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c) => chunks.push(Buffer.from(c)));
        res.on('end', () => {
          if ((res.statusCode ?? 500) >= 400) {
            reject(new Error(`LiveClient HTTP ${res.statusCode}`));
            return;
          }
          try {
            resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')) as RawAllGameData);
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on('error', reject);
    req.on('timeout', () => req.destroy(new Error('LiveClient timeout')));
    req.end();
  });
}

export function normalizeItems(items: RawLiveItem[]): LiveItem[] {
  return (items || []).map((i) => {
    const info = getItemById(i.itemID);
    return {
      itemId: i.itemID,
      name: i.displayName || info.name,
      // Usar siempre coste total de DataDragon (no price de :2999)
      cost: info.cost > 0 ? info.cost : i.price,
      count: i.count,
      slot: typeof i.slot === 'number' ? i.slot : undefined,
      iconUrl: getItemIconUrl(i.itemID),
    };
  });
}

export async function pollLiveClient(): Promise<{ connected: boolean; liveGame: LiveGameState | null }> {
  try {
    const raw = await fetchAllGameData();
    const gameTime = raw.gameData?.gameTime ?? 0;
    const mins = Math.max(1, gameTime / 60);
    const activeName = raw.activePlayer.summonerName;
    const activeShort = raw.activePlayer.riotIdGameName || activeName;

    const allNormalized: LivePlayer[] = (raw.allPlayers || []).map((p) => {
      const isMe =
        p.summonerName === activeName ||
        (!!p.riotIdGameName && p.riotIdGameName === raw.activePlayer.riotIdGameName);
      const resolved =
        resolveChampion(p.rawChampionName, { warn: false }) ||
        resolveChampion(p.championName, { warn: false });
      const championName = resolved?.name || p.championName;
      const iconKey = resolved?.id || p.championName;
      return {
        championName,
        summonerName: p.riotIdGameName || p.summonerName,
        team: p.team,
        position: p.position || '',
        level: p.level || 1,
        kills: p.scores?.kills ?? 0,
        deaths: p.scores?.deaths ?? 0,
        assists: p.scores?.assists ?? 0,
        creepScore: p.scores?.creepScore ?? 0,
        items: normalizeItems(p.items),
        isActivePlayer: isMe,
        iconUrl: getChampionIconUrl(iconKey),
      };
    });

    const me = allNormalized.find((p) => p.isActivePlayer) || allNormalized[0];
    if (!me) {
      return { connected: false, liveGame: null };
    }
    const myTeam = me.team || 'ORDER';
    const allies = allNormalized.filter((p) => p.team === myTeam);
    const enemies = allNormalized.filter((p) => p.team !== myTeam);

    const allEvents = raw.events?.Events || [];
    const deathTimes = allEvents
      .filter(
        (e) =>
          e.EventName === 'ChampionKill' &&
          (e.VictimName === activeName || e.VictimName === activeShort)
      )
      .map((e) => Math.round(e.EventTime));

    const liveGame: LiveGameState = {
      gameTime,
      gameMode: raw.gameData?.gameMode || 'CLASSIC',
      activePlayer: {
        championName: me.championName,
        summonerName: activeShort,
        level: raw.activePlayer.level || me.level || 1,
        currentGold: raw.activePlayer.currentGold || 0,
        kills: me.kills,
        deaths: me.deaths,
        assists: me.assists,
        cs: me.creepScore,
        csPerMin: Number((me.creepScore / mins).toFixed(1)),
        items: me.items,
        deathTimes,
        iconUrl: me.iconUrl,
      },
      allies,
      enemies,
      events: allEvents.slice(-12).map((e) => ({
        eventName: e.EventName,
        eventTime: e.EventTime,
      })),
    };

    return { connected: true, liveGame };
  } catch {
    return { connected: false, liveGame: null };
  }
}

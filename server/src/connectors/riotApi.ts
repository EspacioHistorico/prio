import type { RiotRegion, TimelineAutopsy, UserConfig } from '../../../shared/types.js';
import {
  analyzeTimeline,
  type RiotMatchDetail,
  type RiotTimelineData,
} from '../engines/timelineEngine.js';

function getRegionalRouting(region: RiotRegion): 'americas' | 'europe' | 'asia' {
  if (region === 'EUW1') return 'europe';
  if (region === 'KR') return 'asia';
  return 'americas';
}

async function riotFetch<T>(url: string, apiKey: string): Promise<T> {
  const res = await fetch(url, {
    headers: { 'X-Riot-Token': apiKey },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    if (res.status === 401 || res.status === 403) {
      throw new Error('Riot API Key inválida o expirada (recuerda que las Development Keys duran 24h).');
    }
    if (res.status === 404) {
      throw new Error('No se encontró ese Riot ID o partida en la región seleccionada.');
    }
    throw new Error(`Riot API HTTP ${res.status}: ${body.slice(0, 120)}`);
  }
  return (await res.json()) as T;
}

export async function fetchAndAnalyzeLatestMatch(config: UserConfig): Promise<TimelineAutopsy> {
  if (!config.riotApiKey.trim()) {
    throw new Error('Configura tu Riot API Key en Ajustes antes de analizar una partida real.');
  }
  const [gameName, tagLine] = (config.summonerName || '').split('#').map((s) => s.trim());
  if (!gameName || !tagLine) {
    throw new Error('Ingresa tu Riot ID completo con formato Nombre#TAG en Ajustes.');
  }

  const routing = getRegionalRouting(config.region);
  const base = `https://${routing}.api.riotgames.com`;

  const account = await riotFetch<{ puuid: string }>(
    `${base}/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(gameName)}/${encodeURIComponent(tagLine)}`,
    config.riotApiKey.trim()
  );

  const matchIds = await riotFetch<string[]>(
    `${base}/lol/match/v5/matches/by-puuid/${encodeURIComponent(account.puuid)}/ids?start=0&count=10`,
    config.riotApiKey.trim()
  );

  if (!matchIds || matchIds.length === 0) {
    throw new Error('No se encontraron partidas recientes para esta cuenta.');
  }

  const latestId = matchIds[0];
  const [latestDetail, latestTimeline] = await Promise.all([
    riotFetch<RiotMatchDetail>(`${base}/lol/match/v5/matches/${latestId}`, config.riotApiKey.trim()),
    riotFetch<RiotTimelineData>(
      `${base}/lol/match/v5/matches/${latestId}/timeline`,
      config.riotApiKey.trim()
    ),
  ]);

  // Traer hasta 5 partidas adicionales para el análisis real de LP Guard / Tilt
  const extraIds = matchIds.slice(1, 6);
  const extraDetails = (
    await Promise.all(
      extraIds.map((id) =>
        riotFetch<RiotMatchDetail>(`${base}/lol/match/v5/matches/${id}`, config.riotApiKey.trim()).catch(
          () => null
        )
      )
    )
  ).filter((m): m is RiotMatchDetail => m !== null);

  return analyzeTimeline(
    latestDetail,
    latestTimeline,
    account.puuid,
    config.targetElo,
    [latestDetail, ...extraDetails],
    'riot_api'
  );
}

import { useCallback, useEffect, useState } from 'react';
import type {
  AppMode,
  ChampionPersonalStats,
  ChampionStatsResponse,
  MatchAutopsyResponse,
  MatchListResponse,
  MatchSummary,
  MissionCard,
} from '../../../shared/types';

export function useMatches(mode: AppMode | undefined, historyRevision: number | undefined) {
  const [matches, setMatches] = useState<MatchSummary[]>([]);
  const [totalStored, setTotalStored] = useState(0);
  const [stats, setStats] = useState<ChampionPersonalStats[]>([]);
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [queueFilter, setQueueFilter] = useState<string>('all');
  const [championFilter, setChampionFilter] = useState<number | null>(null);

  const loadData = useCallback(async () => {
    if (!mode) return;
    setLoading(true);
    setError(null);
    try {
      const mParams = new URLSearchParams({ queue: queueFilter, limit: '20' });
      if (championFilter) mParams.set('championId', String(championFilter));

      const sQueue = queueFilter === 'all' ? 'all' : queueFilter;
      const sParams = new URLSearchParams({ queue: sQueue });

      const [mRes, sRes] = await Promise.all([
        fetch(`/api/matches?${mParams.toString()}`),
        fetch(`/api/champions/stats?${sParams.toString()}`),
      ]);

      if (!mRes.ok || !sRes.ok) {
        throw new Error('No se pudo leer tu historial de partidas.');
      }

      const mJson = (await mRes.json()) as MatchListResponse;
      const sJson = (await sRes.json()) as ChampionStatsResponse;
      setMatches(mJson.matches || []);
      setTotalStored(mJson.totalStored ?? 0);
      setStats(sJson.stats || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error cargando partidas.');
    } finally {
      setLoading(false);
    }
  }, [mode, queueFilter, championFilter]);

  useEffect(() => {
    void loadData();
  }, [loadData, historyRevision]);

  const syncMatches = useCallback(async () => {
    setSyncing(true);
    setError(null);
    try {
      const res = await fetch('/api/matches/sync', { method: 'POST' });
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { message?: string } | null;
        throw new Error(body?.message || 'No se pudo sincronizar con LoL.');
      }
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error sincronizando partidas.');
    } finally {
      setSyncing(false);
    }
  }, [loadData]);

  const fetchMatchAutopsy = useCallback(async (gameId: string): Promise<MatchAutopsyResponse> => {
    const res = await fetch(`/api/matches/${encodeURIComponent(gameId)}/autopsy`);
    const body = await res.json();
    if (!res.ok || !body.ok) {
      throw new Error(body?.message || 'No se pudo abrir la Autopsia de esta partida.');
    }
    return body as MatchAutopsyResponse;
  }, []);

  const activateMission = useCallback(async (gameId: string): Promise<MissionCard> => {
    const res = await fetch('/api/mission', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ gameId }),
    });
    const body = await res.json();
    if (!res.ok || !body.ok) {
      throw new Error(body?.message || 'No se pudo activar esta misión.');
    }
    return body.activeMission as MissionCard;
  }, []);

  return {
    matches,
    totalStored,
    stats,
    loading,
    syncing,
    error,
    queueFilter,
    championFilter,
    setQueueFilter,
    setChampionFilter,
    retry: loadData,
    syncMatches,
    fetchMatchAutopsy,
    activateMission,
  };
}

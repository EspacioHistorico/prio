import { useCallback, useEffect, useState } from 'react';
import type {
  AppMode,
  AppSnapshot,
  ChampionCatalogEntry,
  DraftRecommendation,
  LoadoutPart,
  LoadoutPreview,
  PartResult,
  Role,
  RunePagePayload,
  SimulatorScenario,
  UpdateConfigRequest,
} from '../../../shared/types';

export function usePrio() {
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [wsConnected, setWsConnected] = useState(false);
  const [busy, setBusy] = useState(false);

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (res.ok) {
        const data = (await res.json()) as AppSnapshot;
        setSnapshot(data);
      }
    } catch {
      // Silencioso durante reconexión
    }
  }, []);

  useEffect(() => {
    void fetchState();

    let ws: WebSocket | null = null;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      const url = `${proto}://${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        if (!cancelled) setWsConnected(true);
      };
      ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data) as AppSnapshot;
          if (!cancelled) setSnapshot(data);
        } catch {
          // Ignorar mensajes malformados
        }
      };
      ws.onclose = () => {
        if (cancelled) return;
        setWsConnected(false);
        retryTimer = setTimeout(connect, 2000);
      };
      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      ws?.close();
    };
  }, [fetchState]);

  const setMode = useCallback(async (mode: AppMode, scenario?: SimulatorScenario) => {
    const res = await fetch('/api/mode', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mode, scenario }),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as AppSnapshot);
    }
  }, []);

  const adjustSimulatedGold = useCallback(async (payload: { delta?: number; gold?: number }) => {
    const res = await fetch('/api/simulator/gold', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as AppSnapshot);
    }
  }, []);

  const selectDemoBrainCase = useCallback(async (brainCase: string) => {
    const res = await fetch('/api/simulator/brain-case', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ case: brainCase }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; snapshot?: AppSnapshot };
      if (data.snapshot) setSnapshot(data.snapshot);
    }
  }, []);

  const selectDemoPhase = useCallback(async (phase: 'auto' | 'early' | 'mid' | 'late') => {
    const res = await fetch('/api/simulator/phase', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ phase }),
    });
    if (res.ok) {
      const data = (await res.json()) as { ok?: boolean; snapshot?: AppSnapshot };
      if (data.snapshot) setSnapshot(data.snapshot);
    }
  }, []);

  const updateConfig = useCallback(async (partial: UpdateConfigRequest) => {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partial),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as AppSnapshot);
    }
  }, []);

  const importRunes = useCallback(async (runePage: RunePagePayload) => {
    setBusy(true);
    try {
      const res = await fetch('/api/runes/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runePage }),
      });
      return (await res.json()) as { ok: boolean; message: string; simulated?: boolean };
    } finally {
      setBusy(false);
    }
  }, []);

  const hoverChampion = useCallback(async (championId: number) => {
    try {
      const res = await fetch('/api/draft/hover', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championId }),
      });
      return (await res.json()) as { ok: boolean; message: string };
    } catch {
      return { ok: false, message: 'Error comunicando con Prio local.' };
    }
  }, []);

  const analyzeLatestMatch = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/riot/analyze-latest', { method: 'POST' });
      return (await res.json()) as { ok: boolean; message?: string };
    } finally {
      setBusy(false);
    }
  }, []);

  const syncPoolFromLcu = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/lcu/sync-pool', { method: 'POST' });
      return (await res.json()) as { ok: boolean; message?: string; championPool?: string[] };
    } finally {
      setBusy(false);
    }
  }, []);

  const setDraftVariant = useCallback(async (championId: number, variantId: string) => {
    const res = await fetch('/api/draft/variant', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ championId, variantId }),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as AppSnapshot);
    }
  }, []);

  const setDraftRole = useCallback(async (role: string) => {
    setBusy(true);
    try {
      const res = await fetch('/api/draft/role', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ role }),
      });
      if (res.ok) {
        setSnapshot((await res.json()) as AppSnapshot);
      }
    } finally {
      setBusy(false);
    }
  }, []);

  const setDraftEnemy = useCallback(async (championId: number | null) => {
    const res = await fetch('/api/draft/enemy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ championId }),
    });
    if (res.ok) {
      setSnapshot((await res.json()) as AppSnapshot);
    }
  }, []);

  const fetchChampionsCatalog = useCallback(async (): Promise<ChampionCatalogEntry[]> => {
    try {
      const res = await fetch('/api/champions');
      if (!res.ok) return [];
      return (await res.json()) as ChampionCatalogEntry[];
    } catch {
      return [];
    }
  }, []);

  const fetchChampionBuilds = useCallback(
    async (
      championRef: string | number,
      opts?: { role?: Role; enemy?: string | number | null; variant?: string | null }
    ): Promise<{
      recommendation: DraftRecommendation;
      role: Role;
      enemyLaner: { champId: number; champName: string; championKey: string; iconUrl: string } | null;
    } | null> => {
      try {
        const params = new URLSearchParams();
        if (opts?.role) params.set('role', opts.role);
        if (opts?.enemy) params.set('enemy', String(opts.enemy));
        if (opts?.variant) params.set('variant', opts.variant);
        const qs = params.toString();
        const res = await fetch(
          `/api/champions/${encodeURIComponent(String(championRef))}/builds${qs ? `?${qs}` : ''}`
        );
        if (!res.ok) return null;
        return (await res.json()) as {
          recommendation: DraftRecommendation;
          role: Role;
          enemyLaner: { champId: number; champName: string; championKey: string; iconUrl: string } | null;
        };
      } catch {
        return null;
      }
    },
    []
  );

  const fetchLoadoutPreview = useCallback(async (): Promise<LoadoutPreview | null> => {
    try {
      const res = await fetch('/api/loadout/preview');
      if (!res.ok) return null;
      const data = (await res.json()) as { ok?: boolean; preview?: LoadoutPreview };
      return data.preview ?? null;
    } catch {
      return null;
    }
  }, []);

  const importLoadout = useCallback(async (parts?: LoadoutPart[]) => {
    setBusy(true);
    try {
      const res = await fetch('/api/loadout/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parts ? { parts } : {}),
      });
      return (await res.json()) as { ok: boolean; results: PartResult[] };
    } finally {
      setBusy(false);
    }
  }, []);

  const restoreItemSets = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/item-sets/restore', { method: 'POST' });
      return (await res.json()) as { ok: boolean; message: string };
    } finally {
      setBusy(false);
    }
  }, []);

  const removePrioItemSet = useCallback(async () => {
    setBusy(true);
    try {
      const res = await fetch('/api/item-sets/prio', { method: 'DELETE' });
      return (await res.json()) as { ok: boolean; message: string };
    } finally {
      setBusy(false);
    }
  }, []);

  return {
    snapshot,
    wsConnected,
    busy,
    setMode,
    adjustSimulatedGold,
    selectDemoBrainCase,
    selectDemoPhase,
    updateConfig,
    importRunes,
    hoverChampion,
    analyzeLatestMatch,
    syncPoolFromLcu,
    setDraftVariant,
    setDraftRole,
    setDraftEnemy,
    fetchChampionsCatalog,
    fetchChampionBuilds,
    fetchLoadoutPreview,
    importLoadout,
    restoreItemSets,
    removePrioItemSet,
  };
}

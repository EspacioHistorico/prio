import { useCallback, useEffect, useState } from 'react';
import type { AppSnapshot } from '../../../shared/types';

export function MobileDeckView() {
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token') || '';
  const [snapshot, setSnapshot] = useState<AppSnapshot | null>(null);
  const [tab, setTab] = useState<'draft' | 'live'>('live');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const authHeaders = {
    'Content-Type': 'application/json',
    'x-prio-mobile-token': token,
  };

  const fetchState = useCallback(async () => {
    try {
      const res = await fetch(`/api/state?token=${encodeURIComponent(token)}`, {
        headers: { 'x-prio-mobile-token': token },
      });
      if (res.status === 401) {
        setError('PIN móvil inválido. Escanea de nuevo el código QR desde Ajustes en tu PC.');
        return;
      }
      if (!res.ok) throw new Error('Sin conexión con el PC');
      setError(null);
      setSnapshot((await res.json()) as AppSnapshot);
    } catch {
      setError('No se puede conectar con Prio en el PC. Revisa que ambos estén en el mismo Wi-Fi.');
    }
  }, [token]);

  useEffect(() => {
    void fetchState();
    const id = setInterval(() => void fetchState(), 2500);
    return () => clearInterval(id);
  }, [fetchState]);

  useEffect(() => {
    if (snapshot?.phase === 'ReadyCheck') {
      try {
        navigator.vibrate?.([220, 100, 220]);
      } catch {
        // Dispositivo sin soporte de vibración
      }
    }
  }, [snapshot?.phase]);

  const sendPost = async (url: string, body: unknown, okMsg: string) => {
    const res = await fetch(`${url}?token=${encodeURIComponent(token)}`, {
      method: 'POST',
      headers: authHeaders,
      body: JSON.stringify(body),
    });
    if (res.ok) {
      setNotice(okMsg);
      setTimeout(() => setNotice(null), 2000);
      await fetchState();
    }
  };

  const pick =
    snapshot?.draftAnalysis?.lockedPick ||
    snapshot?.draftAnalysis?.hoveredPick ||
    snapshot?.draftAnalysis?.recommendations?.[0] ||
    null;

  return (
    <div className="min-h-screen bg-[#06090F] p-3 text-[#F0F6FC]">
      <header className="mb-3 flex items-center justify-between rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] px-3 py-2">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
            Prio Mobile Deck
          </p>
          <p className="text-[12px] text-[#94ADC7]">
            {snapshot?.connection.summonerDisplay || 'Control remoto Android'}
          </p>
        </div>
        <div className="flex gap-1.5">
          {(['draft', 'live'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`min-h-[34px] rounded-[2px] px-3 text-[12px] font-bold uppercase ${
                tab === t ? 'bg-[#22D3EE] text-[#050910]' : 'border border-[#1E3048] text-[#94ADC7]'
              }`}
            >
              {t === 'draft' ? 'Draft' : 'En Vivo'}
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="mb-3 rounded-[2px] border border-[#FB7185] bg-[#24101A] p-3 text-[13px] text-[#FB7185]">
          {error}
        </div>
      )}
      {notice && (
        <div className="mb-3 rounded-[2px] border border-[#34D399] bg-[#0B1E1A] p-2 text-center text-[12px] font-bold text-[#34D399]">
          {notice}
        </div>
      )}

      {snapshot?.phase === 'ReadyCheck' && (
        <div className="mb-3 animate-pulse rounded-[3px] border border-[#E9B949] bg-[#211A0A] p-3 text-center">
          <p className="text-[14px] font-bold uppercase tracking-[0.06em] text-[#E9B949]">
            ¡Partida encontrada!
          </p>
          <p className="text-[12px] text-[#F0F6FC]">Vuelve al PC para aceptar la cola.</p>
        </div>
      )}

      {tab === 'draft' && snapshot && (
        <div className="space-y-3">
          {pick ? (
            <>
              <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <img src={pick.iconUrl} alt={pick.champName} className="h-11 w-11 rounded-[2px] border border-[#22D3EE]/50" />
                    <div>
                      <p className="text-[18px] font-bold leading-none">{pick.champName}</p>
                      <p className="text-[11.5px] text-[#22D3EE]">{pick.runePage.keystoneName}</p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => void sendPost('/api/loadout/apply', { parts: ['runes', 'spells', 'itemSet'] }, 'Aplicado en LoL')}
                    className="rounded-[2px] bg-[#22D3EE] px-3 py-2 text-[12px] font-bold text-[#050910]"
                  >
                    Aplicar todo
                  </button>
                </div>

                <div className="mt-3 flex items-center gap-2">
                  <span className="text-[12px] text-[#94ADC7]">Destello:</span>
                  {(['D', 'F'] as const).map((k) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => void sendPost('/api/config', { flashKey: k }, `Destello en ${k}`)}
                      className={`min-h-[34px] min-w-[44px] rounded-[2px] border text-[13px] font-bold ${
                        snapshot.config.flashKey === k
                          ? 'border-[#E9B949] bg-[#E9B949] text-[#050910]'
                          : 'border-[#1E3048] text-[#94ADC7]'
                      }`}
                    >
                      {k}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                  Builds Meta · Win · Pro & OTP
                </p>
                {(pick.buildCatalog || []).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() =>
                      void sendPost('/api/draft/variant', { championId: pick.champId, variantId: b.id }, `Build ${b.label}`)
                    }
                    className={`flex w-full items-center justify-between rounded-[2px] border p-2.5 text-left ${
                      pick.activeBuildId === b.id
                        ? 'border-[#22D3EE] bg-[#0C2234]'
                        : 'border-[#1B2A3E] bg-[#0B121E]'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-bold">{b.badge} · {b.label}</p>
                      <p className="truncate text-[11px] text-[#94ADC7]">{b.runePage.keystoneName} · {b.subtitle}</p>
                    </div>
                  </button>
                ))}
              </div>
            </>
          ) : (
            <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-4 text-center text-[13px] text-[#94ADC7]">
              Esperando Champ Select en tu PC...
            </div>
          )}
        </div>
      )}

      {tab === 'live' && snapshot && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => void sendPost('/api/config', { zenMode: !snapshot.config.zenMode }, 'Modo Zen actualizado')}
              className={`min-h-[42px] rounded-[2px] border text-[12px] font-bold uppercase ${
                snapshot.config.zenMode
                  ? 'border-[#34D399] bg-[#0B1E1A] text-[#34D399]'
                  : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7]'
              }`}
            >
              Modo Zen: {snapshot.config.zenMode ? 'ON' : 'OFF'}
            </button>
            <button
              type="button"
              onClick={() =>
                void sendPost(
                  '/api/config',
                  {
                    overlay: {
                      ...snapshot.config.overlay,
                      tabHudMode: snapshot.config.overlay.tabHudMode === 'soloq' ? 'team' : 'soloq',
                    },
                  },
                  'Modo táctico cambiado'
                )
              }
              className="min-h-[42px] rounded-[2px] border border-[#22D3EE]/60 bg-[#0B2234] text-[12px] font-bold uppercase text-[#22D3EE]"
            >
              {snapshot.config.overlay.tabHudMode === 'soloq' ? 'Solo Q' : 'Equipo'}
            </button>
          </div>

          {snapshot.proStrategist && (
            <div className="rounded-[2px] border border-[#E9B949]/60 bg-[#0B121E] p-3">
              <p className="text-[10.5px] font-bold uppercase text-[#E9B949]">
                Estrategia {snapshot.proStrategist.activePhase.toUpperCase()} · {snapshot.proStrategist.formation.code}
              </p>
              <p className="mt-1 text-[14px] font-bold">{snapshot.proStrategist.formation.name}</p>
              <p className="mt-1 text-[12px] text-[#94ADC7]">{snapshot.proStrategist.formation.why}</p>
            </div>
          )}

          {snapshot.adaptiveBuild && (
            <div className="rounded-[2px] border border-[#22D3EE]/50 bg-[#0B121E] p-3">
              <p className="text-[11px] font-bold uppercase text-[#22D3EE]">
                Próximo Back · {snapshot.adaptiveBuild.nextBack.currentGold}g
              </p>
              <p className="mt-1 text-[13px] font-bold">
                {snapshot.adaptiveBuild.nextBack.recommendedBuys.map((b) => b.name).join(' + ') || 'Ahorrar para siguiente ítem'}
              </p>
            </div>
          )}

          {snapshot.tacticalBrain?.primaryPlay && (
            <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
              <p className="text-[11px] font-bold uppercase text-[#34D399]">Cerebro Táctico</p>
              <p className="mt-1 text-[15px] font-bold">{snapshot.tacticalBrain.primaryPlay.title}</p>
              <p className="mt-0.5 text-[12px] text-[#94ADC7]">{snapshot.tacticalBrain.primaryPlay.reason}</p>
            </div>
          )}

          {snapshot.epicTimers && snapshot.epicTimers.length > 0 && (
            <div className="grid grid-cols-2 gap-1.5">
              {snapshot.epicTimers.map((obj) => (
                <div
                  key={obj.id}
                  className="flex items-center justify-between rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] px-2.5 py-2 text-[12px]"
                >
                  <span className="font-bold uppercase text-[#94ADC7]">{obj.label}</span>
                  <span
                    className={`font-bold tabular-nums ${
                      obj.status === 'alive'
                        ? 'text-[#34D399]'
                        : obj.status === 'gone'
                          ? 'text-[#64748B]'
                          : 'text-[#E9B949]'
                    }`}
                  >
                    {obj.status === 'alive'
                      ? 'VIVO'
                      : obj.status === 'gone'
                        ? 'FIN'
                        : `${Math.floor(obj.remainingSec / 60)}:${String(obj.remainingSec % 60).padStart(2, '0')}`}
                  </span>
                </div>
              ))}
            </div>
          )}

          {snapshot.liveGame && snapshot.liveGame.enemies.length > 0 && (
            <div className="space-y-1.5 rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
              <p className="text-[11px] font-bold uppercase text-[#22D3EE]">
                Tracker Enemigo (1 toque)
              </p>
              {snapshot.liveGame.enemies.slice(0, 5).map((en) => {
                const fActive = (snapshot.enemySpellTimers || []).find(
                  (t) =>
                    t.championName.toLowerCase() === en.championName.toLowerCase() &&
                    t.spell === 'flash'
                );
                const tpActive = (snapshot.enemySpellTimers || []).find(
                  (t) =>
                    t.championName.toLowerCase() === en.championName.toLowerCase() &&
                    t.spell === 'tp'
                );
                return (
                  <div key={en.championName} className="flex items-center justify-between gap-2">
                    <span className="truncate text-[13px] font-bold">{en.championName}</span>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void sendPost(
                            '/api/live/spell-timer',
                            { championName: en.championName, spell: 'flash' },
                            `${en.championName} F marcado`
                          )
                        }
                        className={`min-h-[34px] min-w-[54px] rounded-[2px] border px-2 text-[11px] font-bold tabular-nums ${
                          fActive
                            ? 'border-[#FB7185] bg-[#FB7185]/20 text-[#FB7185]'
                            : 'border-[#1E3048] text-[#CBD5E1]'
                        }`}
                      >
                        {fActive ? fActive.readyClock : 'F'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void sendPost(
                            '/api/live/spell-timer',
                            { championName: en.championName, spell: 'tp' },
                            `${en.championName} TP marcado`
                          )
                        }
                        className={`min-h-[34px] min-w-[54px] rounded-[2px] border px-2 text-[11px] font-bold tabular-nums ${
                          tpActive
                            ? 'border-[#FB7185] bg-[#FB7185]/20 text-[#FB7185]'
                            : 'border-[#1E3048] text-[#CBD5E1]'
                        }`}
                      >
                        {tpActive ? tpActive.readyClock : 'TP'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

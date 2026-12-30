import { useEffect, useState } from 'react';
import type { TabHudSnapshot } from '../../../shared/types';

function stateAccent(gameState: TabHudSnapshot['gameState']): {
  bg: string;
  text: string;
  border: string;
} {
  if (gameState === 'ahead') {
    return { bg: 'bg-[#58BD90]', text: 'text-[#101314]', border: 'border-[#58BD90]' };
  }
  if (gameState === 'behind') {
    return { bg: 'bg-[#F0646A]', text: 'text-[#101314]', border: 'border-[#F0646A]' };
  }
  return { bg: 'bg-[#E9B949]', text: 'text-[#101314]', border: 'border-[#E9B949]' };
}

function threatPill(level: 'EXTREMA' | 'ALTA' | 'MEDIA' | 'BAJA'): string {
  if (level === 'EXTREMA') return 'bg-[#F0646A] text-[#101314]';
  if (level === 'ALTA') return 'bg-[#F0803C] text-[#101314]';
  if (level === 'MEDIA') return 'bg-[#E9B949] text-[#101314]';
  return 'bg-[#2C3437] text-[#E9EEEC]';
}

export function TabHudView() {
  const [data, setData] = useState<TabHudSnapshot | null>(null);

  useEffect(() => {
    void fetch('/api/tab-hud/state')
      .then((r) => (r.ok ? r.json() : null))
      .then((json: TabHudSnapshot | null) => {
        if (json) setData(json);
      })
      .catch(() => {});

    let ws: WebSocket | null = null;
    let retry: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const connect = () => {
      if (cancelled) return;
      const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
      ws = new WebSocket(`${proto}://${window.location.host}/ws?view=tab-hud`);
      ws.onmessage = (ev) => {
        try {
          const next = JSON.parse(ev.data) as TabHudSnapshot;
          if (!cancelled) setData(next);
        } catch {
          // Ignorar
        }
      };
      ws.onclose = () => {
        if (!cancelled) retry = setTimeout(connect, 2000);
      };
      ws.onerror = () => ws?.close();
    };

    connect();
    return () => {
      cancelled = true;
      if (retry) clearTimeout(retry);
      ws?.close();
    };
  }, []);

  if (!data || !data.liveAllowed) {
    return null;
  }

  const accent = stateAccent(data.gameState);
  const { scoreSummary, macroPlan, allySynergy, enemyCounters, personalBack } = data;
  const split = macroPlan.enemyDamageSplit;

  return (
    <div className="pointer-events-none fixed inset-0 select-none overflow-hidden text-[#E9EEEC]">
      {/* ALA SUPERIOR: Macro, estado de partida y plan para cerrar / remontar */}
      <div
        className={`fixed left-1/2 top-[2vh] w-[min(860px,76vw)] -translate-x-1/2 border ${accent.border}/60 bg-[#101314]/[0.93]`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#2C3437] bg-[#E9EEEC] px-3.5 py-1.5 text-[#101314]">
          <div className="flex items-center gap-2">
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                data.mode === 'soloq'
                  ? 'bg-[#101314] text-[#E9B949]'
                  : 'bg-[#101314] text-[#6AA8F7]'
              }`}
            >
              {data.mode === 'soloq' ? 'SOLO Q' : 'EQUIPO'}
            </span>
            <span className={`${accent.bg} ${accent.text} px-2 py-0.5 text-[11px] font-bold uppercase tracking-wide`}>
              {macroPlan.badge}
            </span>
            <span className="font-display text-[19px] font-bold leading-none">
              {macroPlan.phaseLabel}
            </span>
          </div>

          <div className="flex items-center gap-3 text-[12px] font-bold tabular-nums">
            <span>
              Kills <span className="text-[#156C4A]">{scoreSummary.allyKills}</span>–<span className="text-[#B4232A]">{scoreSummary.enemyKills}</span>
            </span>
            <span>
              Drag <span className="text-[#156C4A]">{scoreSummary.allyDragons}</span>–<span className="text-[#B4232A]">{scoreSummary.enemyDragons}</span>
            </span>
            <span>
              Torres <span className="text-[#156C4A]">{scoreSummary.allyTowers}</span>–<span className="text-[#B4232A]">{scoreSummary.enemyTowers}</span>
            </span>
            {(scoreSummary.allyBarons > 0 || scoreSummary.enemyBarons > 0) && (
              <span>
                Barón <span className="text-[#156C4A]">{scoreSummary.allyBarons}</span>–<span className="text-[#B4232A]">{scoreSummary.enemyBarons}</span>
              </span>
            )}
            <span className="border-l border-[#101314]/25 pl-3 text-[11px]">
              Rival: <span className="text-[#C85A17]">{split.ad}% AD</span> · <span className="text-[#2863B8]">{split.ap}% AP</span>
            </span>
          </div>
        </div>

        <div className="px-3.5 py-2">
          <p className="text-[13px] font-bold leading-snug text-[#E9EEEC]">
            {macroPlan.headline}
          </p>
          {macroPlan.directives.length > 0 && (
            <div className="mt-1.5 grid gap-2 sm:grid-cols-2">
              {macroPlan.directives.map((d, i) => (
                <p key={i} className="border-l-2 border-[#E9B949] pl-2 text-[12px] leading-snug text-[#C9D2D1]">
                  {d}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ALA IZQUIERDA: Tu equipo y sinergias */}
      <div className="fixed left-[1.2vw] top-1/2 w-[min(310px,20.5vw)] -translate-y-1/2 border border-[#2C3437] bg-[#101314]/[0.93]">
        <div className="border-b border-[#2C3437] bg-[#181D1F] px-3 py-1.5">
          <p
            className={`text-[10px] font-bold uppercase tracking-wider ${
              allySynergy.pure1v9 ? 'text-[#E9B949]' : 'text-[#58BD90]'
            }`}
          >
            {data.mode === 'soloq'
              ? allySynergy.pure1v9
                ? 'Modo 1v9 · Carry individual'
                : 'Solo Q · Con quién jugar'
              : 'Tu equipo · Sinergias'}
          </p>
          <p className="font-display text-[19px] font-bold leading-tight text-[#E9EEEC]">
            {allySynergy.winConditionTitle}
          </p>
        </div>

        <div className="space-y-2.5 p-3">
          {allySynergy.carryHighlight && (
            <div className="border border-[#2C3437] bg-[#181D1F]/80 p-2">
              <div className="flex items-center gap-2">
                <img
                  src={allySynergy.carryHighlight.iconUrl}
                  alt={allySynergy.carryHighlight.championName}
                  className="h-8 w-8 shrink-0 border border-[#58BD90]/70 object-cover"
                />
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[13px] font-bold text-[#E9EEEC]">
                      {allySynergy.carryHighlight.championName}
                    </span>
                    <span className="text-[11px] font-semibold text-[#58BD90] tabular-nums">
                      {allySynergy.carryHighlight.kda}
                    </span>
                  </div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-[#9BA8A8]">
                    {allySynergy.carryHighlight.isPlayer ? 'Tu momento clave' : 'Aliado más fuerte'}
                  </p>
                </div>
              </div>
              <p className="mt-1.5 text-[11px] leading-snug text-[#C9D2D1]">
                {allySynergy.carryHighlight.note}
              </p>
            </div>
          )}

          {allySynergy.tips.length > 0 && (
            <ul className="space-y-1.5">
              {allySynergy.tips.map((tip, i) => (
                <li
                  key={i}
                  className="border-l-2 border-[#58BD90]/80 pl-2 text-[12px] leading-snug text-[#E9EEEC]"
                >
                  {tip}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ALA DERECHA: Rivales y contramedidas */}
      <div className="fixed right-[1.2vw] top-1/2 w-[min(310px,20.5vw)] -translate-y-1/2 border border-[#2C3437] bg-[#101314]/[0.93]">
        <div className="border-b border-[#2C3437] bg-[#181D1F] px-3 py-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#F0646A]">
            Rivales · Contramedidas
          </p>
          <p className="font-display text-[19px] font-bold leading-tight text-[#E9EEEC]">
            Amenazas prioritarias
          </p>
        </div>

        <div className="space-y-2 p-3">
          {enemyCounters.threats.length > 0 ? (
            enemyCounters.threats
              .slice(0, data.mode === 'soloq' && enemyCounters.exploitableEnemy ? 2 : 3)
              .map((t) => (
                <div key={t.championName} className="border border-[#2C3437] bg-[#181D1F]/80 p-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={t.iconUrl}
                        alt={t.championName}
                        className="h-7 w-7 shrink-0 border border-[#2C3437] object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[12px] font-bold text-[#E9EEEC]">
                          {t.championName}{' '}
                          <span className="font-normal text-[#9BA8A8] tabular-nums">{t.kda}</span>
                        </p>
                        <p className="text-[10px] font-semibold">
                          <span className={t.damageType === 'AP' ? 'text-[#6AA8F7]' : t.damageType === 'AD' ? 'text-[#F0803C]' : 'text-[#9BA8A8]'}>
                            {t.damageType}
                          </span>{' '}
                          <span className="text-[#9BA8A8]">· Nv {t.level}</span>
                        </p>
                      </div>
                    </div>
                    <span className={`shrink-0 px-1.5 py-0.5 text-[9px] font-bold uppercase ${threatPill(t.threatLevel)}`}>
                      {t.threatLevel}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[11px] leading-snug text-[#C9D2D1]">{t.counterTip}</p>
                  {t.recommendedItem && (
                    <p className="mt-1 text-[10px] font-semibold text-[#E9B949]">
                      Opción: {t.recommendedItem}
                    </p>
                  )}
                </div>
              ))
          ) : (
            <p className="text-[12px] text-[#9BA8A8]">Sin amenazas registradas aún.</p>
          )}

          {data.mode === 'soloq' && enemyCounters.exploitableEnemy && (
            <div className="border border-[#58BD90]/70 bg-[#181D1F]/90 p-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <img
                    src={enemyCounters.exploitableEnemy.iconUrl}
                    alt={enemyCounters.exploitableEnemy.championName}
                    className="h-7 w-7 shrink-0 border border-[#58BD90]/60 object-cover"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#58BD90]">
                      Rival explotable
                    </p>
                    <p className="truncate text-[12px] font-bold text-[#E9EEEC]">
                      {enemyCounters.exploitableEnemy.championName}{' '}
                      <span className="font-normal text-[#9BA8A8] tabular-nums">
                        {enemyCounters.exploitableEnemy.kda} · Nv {enemyCounters.exploitableEnemy.level}
                      </span>
                    </p>
                  </div>
                </div>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#C9D2D1]">
                {enemyCounters.exploitableEnemy.note}
              </p>
            </div>
          )}

          {enemyCounters.compAlerts.length > 0 && (
            <div className="space-y-1 border-t border-[#2C3437] pt-2">
              {enemyCounters.compAlerts.map((alert, i) => (
                <p
                  key={i}
                  className="border-l-2 border-[#E9B949] pl-2 text-[11px] leading-snug text-[#E9EEEC]"
                >
                  {alert}
                </p>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ALA INFERIOR: Tu próximo back, ruta de build y misión */}
      {personalBack && (
        <div className="fixed bottom-[2.2vh] left-1/2 flex w-[min(780px,68vw)] -translate-x-1/2 items-center justify-between gap-4 border border-[#2C3437] bg-[#101314]/[0.94] px-3.5 py-2">
          <div className="flex min-w-0 items-center gap-3">
            <img
              src={personalBack.championIconUrl}
              alt={personalBack.championName}
              className="h-8 w-8 shrink-0 border border-[#E9EEEC]/40 object-cover"
            />
            <div className="shrink-0 leading-tight tabular-nums">
              <p className="font-display text-[20px] font-bold leading-none text-[#E9B949]">
                {personalBack.currentGold.toLocaleString('es-ES')} oro
              </p>
              <p className="text-[10px] text-[#9BA8A8]">{personalBack.championName}</p>
            </div>

            <div className="flex shrink-0 items-center gap-0.5 border-l border-[#2C3437] pl-3">
              {personalBack.buildTrack.slice(0, 5).map((item, idx) => (
                <div key={item.itemId} className="flex items-center gap-0.5">
                  {idx > 0 && <span className="text-[10px] text-[#4A5658]">›</span>}
                  <div
                    className={`relative h-[28px] w-[28px] bg-[#181D1F] ${
                      item.status === 'next' ? 'ring-2 ring-[#E9B949]' : 'border border-[#2C3437]'
                    }`}
                  >
                    <img
                      src={item.iconUrl}
                      alt={item.name}
                      className={`h-full w-full object-cover ${item.status === 'owned' ? 'opacity-45' : ''}`}
                    />
                    {item.status === 'owned' && (
                      <span className="absolute bottom-0 right-0 flex h-[11px] w-[11px] items-center justify-center bg-[#101314] text-[9px] font-bold text-[#58BD90]">
                        ✓
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="min-w-0 border-l border-[#2C3437] pl-3 leading-tight">
              {personalBack.topOption ? (
                <div className="flex items-center gap-2">
                  <div className="flex shrink-0 items-center gap-0.5">
                    {personalBack.topOption.buys.map((b, i) => (
                      <img
                        key={`${b.itemId}-${i}`}
                        src={b.iconUrl}
                        alt={b.name}
                        className="h-6 w-6 border border-[#2C3437] object-cover"
                      />
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-[#E9EEEC]">
                      {personalBack.topOption.buys.map((b) => b.name).join(' + ')}
                    </p>
                    <p className="text-[10px] font-bold text-[#E9B949] tabular-nums">
                      {personalBack.topOption.totalSpend}g ({personalBack.topOption.label})
                    </p>
                  </div>
                </div>
              ) : personalBack.nextTarget ? (
                <div className="flex items-center gap-2">
                  <img
                    src={personalBack.nextTarget.iconUrl}
                    alt={personalBack.nextTarget.name}
                    className="h-6 w-6 shrink-0 border border-[#E9B949]/60 object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[11px] font-semibold text-[#E9EEEC]">
                      {personalBack.nextTarget.name}
                    </p>
                    <p className="text-[10px] text-[#E9B949] tabular-nums">
                      Faltan {Math.max(0, personalBack.nextTarget.payNow - personalBack.currentGold)}g
                    </p>
                  </div>
                </div>
              ) : (
                <p className="text-[11px] text-[#9BA8A8]">
                  {personalBack.buildComplete ? 'Build completa' : 'Sigue farmeando'}
                </p>
              )}
            </div>
          </div>

          <div className="shrink-0 border-l border-[#2C3437] pl-3 text-right leading-tight">
            {personalBack.mission && (
              <p className={`text-[11px] font-semibold ${personalBack.mission.onTrack ? 'text-[#58BD90]' : 'text-[#E9B949]'}`}>
                {personalBack.mission.statusText}
              </p>
            )}
            <p className="text-[10px] text-[#9BA8A8]">Suelta Tab para ocultar</p>
          </div>
        </div>
      )}
    </div>
  );
}

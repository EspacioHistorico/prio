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
  const maxThreats = data.mode === 'soloq' && enemyCounters.exploitableEnemy ? 2 : 3;

  return (
    <div className="pointer-events-none fixed inset-0 select-none overflow-hidden text-[#E9EEEC]">
      {/*
        Zonas seguras 1920x1080 (SIN tocar abajo: habilidades, vida, chat, minimapa ni retratos):
        - Superior: 1.2vh .. ~13vh (arriba del marcador de Riot)
        - Izquierda: 1vw, 19vh .. ~62vh (arriba del chat y a la izquierda del marcador)
        - Derecha: 1vw, 19vh .. ~60vh (arriba del minimapa y a la derecha del marcador)
      */}

      {/* ALA SUPERIOR: Macro + Estado + Tu próximo back integrado */}
      <div
        className={`fixed left-1/2 top-[1.2vh] w-[min(860px,68vw)] -translate-x-1/2 border ${accent.border}/60 bg-[#101314]/[0.94]`}
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#2C3437] bg-[#E9EEEC] px-3 py-1 text-[#101314]">
          <div className="flex min-w-0 items-center gap-1.5">
            <span
              className={`px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                data.mode === 'soloq'
                  ? 'bg-[#101314] text-[#E9B949]'
                  : 'bg-[#101314] text-[#6AA8F7]'
              }`}
            >
              {data.mode === 'soloq' ? 'SOLO Q' : 'EQUIPO'}
            </span>
            <span className={`${accent.bg} ${accent.text} px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide`}>
              {macroPlan.badge}
            </span>
            <span className="font-display text-[17px] font-bold leading-none">
              {macroPlan.phaseLabel}
            </span>
          </div>

          <div className="flex shrink-0 items-center gap-2.5 text-[11px] font-bold tabular-nums">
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
            <span className="border-l border-[#101314]/25 pl-2.5 text-[10px]">
              <span className="text-[#C85A17]">{split.ad}% AD</span> · <span className="text-[#2863B8]">{split.ap}% AP</span>
            </span>
            <span className="border-l border-[#101314]/25 pl-2 text-[10px] font-semibold text-[#4A5658]">
              Suelta Tab
            </span>
          </div>
        </div>

        <div className="px-3 py-1.5">
          <p className="truncate text-[12px] font-bold leading-snug text-[#E9EEEC]">
            {macroPlan.headline}
          </p>
          {macroPlan.directives.length > 0 && (
            <div className="mt-1 grid gap-2 sm:grid-cols-2">
              {macroPlan.directives.map((d, i) => (
                <p key={i} className="truncate border-l-2 border-[#E9B949] pl-2 text-[11px] leading-snug text-[#C9D2D1]" title={d}>
                  {d}
                </p>
              ))}
            </div>
          )}
        </div>

        {/* Tu próximo back integrado arriba (la zona inferior queda 100% libre para el HUD de LoL) */}
        {personalBack && (
          <div className="flex items-center justify-between gap-3 border-t border-[#2C3437] bg-[#181D1F]/90 px-3 py-1">
            <div className="flex min-w-0 items-center gap-2.5">
              <img
                src={personalBack.championIconUrl}
                alt={personalBack.championName}
                className="h-[22px] w-[22px] shrink-0 border border-[#E9EEEC]/40 object-cover"
              />
              <span className="font-display text-[17px] font-bold leading-none text-[#E9B949] tabular-nums">
                {personalBack.currentGold.toLocaleString('es-ES')} oro
              </span>

              <div className="flex shrink-0 items-center gap-0.5 border-l border-[#2C3437] pl-2.5">
                {personalBack.buildTrack.slice(0, 5).map((item, idx) => (
                  <div key={item.itemId} className="flex items-center gap-0.5">
                    {idx > 0 && <span className="text-[9px] text-[#4A5658]">›</span>}
                    <div
                      className={`relative h-[22px] w-[22px] bg-[#101314] ${
                        item.status === 'next' ? 'ring-1 ring-[#E9B949]' : 'border border-[#2C3437]'
                      }`}
                    >
                      <img
                        src={item.iconUrl}
                        alt={item.name}
                        className={`h-full w-full object-cover ${item.status === 'owned' ? 'opacity-45' : ''}`}
                      />
                      {item.status === 'owned' && (
                        <span className="absolute bottom-0 right-0 flex h-[9px] w-[9px] items-center justify-center bg-[#101314] text-[8px] font-bold leading-none text-[#58BD90]">
                          ✓
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              <div className="min-w-0 border-l border-[#2C3437] pl-2.5 text-[11px] leading-none">
                {personalBack.topOption ? (
                  <div className="flex items-center gap-1.5">
                    {personalBack.topOption.buys.map((b, i) => (
                      <img
                        key={`${b.itemId}-${i}`}
                        src={b.iconUrl}
                        alt={b.name}
                        className="h-[18px] w-[18px] border border-[#2C3437] object-cover"
                      />
                    ))}
                    <span className="truncate font-semibold text-[#E9EEEC]">
                      {personalBack.topOption.buys.map((b) => b.name).join(' + ')}
                    </span>
                    <span className="shrink-0 font-bold text-[#E9B949] tabular-nums">
                      {personalBack.topOption.totalSpend}g
                    </span>
                  </div>
                ) : personalBack.nextTarget ? (
                  <div className="flex items-center gap-1.5">
                    <img
                      src={personalBack.nextTarget.iconUrl}
                      alt={personalBack.nextTarget.name}
                      className="h-[18px] w-[18px] shrink-0 border border-[#E9B949]/60 object-cover"
                    />
                    <span className="truncate font-semibold text-[#E9EEEC]">
                      {personalBack.nextTarget.name}
                    </span>
                    <span className="shrink-0 text-[#E9B949] tabular-nums">
                      -{Math.max(0, personalBack.nextTarget.payNow - personalBack.currentGold)}g
                    </span>
                  </div>
                ) : (
                  <span className="text-[#9BA8A8]">
                    {personalBack.buildComplete ? 'Build completa (6/6)' : 'Sigue farmeando'}
                  </span>
                )}
              </div>
            </div>

            {personalBack.mission && (
              <span
                className={`shrink-0 text-[11px] font-semibold ${
                  personalBack.mission.onTrack ? 'text-[#58BD90]' : 'text-[#E9B949]'
                }`}
              >
                {personalBack.mission.statusText}
              </span>
            )}
          </div>
        )}
      </div>

      {/* ALA IZQUIERDA: zona media-alta (arriba del chat y fuera del marcador) */}
      <div className="fixed left-[1vw] top-[19vh] max-h-[44vh] w-[min(272px,19.5vw)] overflow-hidden border border-[#2C3437] bg-[#101314]/[0.93]">
        <div className="border-b border-[#2C3437] bg-[#181D1F] px-2.5 py-1.5">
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
          <p className="font-display text-[17px] font-bold leading-tight text-[#E9EEEC]">
            {allySynergy.winConditionTitle}
          </p>
        </div>

        <div className="space-y-1.5 p-2">
          {allySynergy.carryHighlight && (
            <div className="border border-[#2C3437] bg-[#181D1F]/80 p-1.5">
              <div className="flex items-center gap-2">
                <img
                  src={allySynergy.carryHighlight.iconUrl}
                  alt={allySynergy.carryHighlight.championName}
                  className="h-7 w-7 shrink-0 border border-[#58BD90]/70 object-cover"
                />
                <div className="min-w-0 leading-tight">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[12px] font-bold text-[#E9EEEC]">
                      {allySynergy.carryHighlight.championName}
                    </span>
                    <span className="text-[10px] font-semibold text-[#58BD90] tabular-nums">
                      {allySynergy.carryHighlight.kda}
                    </span>
                  </div>
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-[#9BA8A8]">
                    {allySynergy.carryHighlight.isPlayer ? 'Tu momento clave' : 'Aliado más fuerte'}
                  </p>
                </div>
              </div>
              <p className="mt-1 text-[11px] leading-snug text-[#C9D2D1]">
                {allySynergy.carryHighlight.note}
              </p>
            </div>
          )}

          {allySynergy.tips.length > 0 && (
            <ul className="space-y-1">
              {allySynergy.tips.slice(0, 3).map((tip, i) => (
                <li
                  key={i}
                  className="border-l-2 border-[#58BD90]/80 pl-2 text-[11px] leading-snug text-[#E9EEEC]"
                >
                  {tip}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {/* ALA DERECHA: zona media-alta (arriba de retratos/minimapa y fuera del marcador) */}
      <div className="fixed right-[1vw] top-[19vh] max-h-[42vh] w-[min(272px,19.5vw)] overflow-hidden border border-[#2C3437] bg-[#101314]/[0.93]">
        <div className="border-b border-[#2C3437] bg-[#181D1F] px-2.5 py-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-[#F0646A]">
            Rivales · Contramedidas
          </p>
          <p className="font-display text-[17px] font-bold leading-tight text-[#E9EEEC]">
            Amenazas prioritarias
          </p>
        </div>

        <div className="space-y-1.5 p-2">
          {enemyCounters.threats.length > 0 ? (
            enemyCounters.threats.slice(0, maxThreats).map((t) => (
              <div key={t.championName} className="border border-[#2C3437] bg-[#181D1F]/80 p-1.5">
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <img
                      src={t.iconUrl}
                      alt={t.championName}
                      className="h-6 w-6 shrink-0 border border-[#2C3437] object-cover"
                    />
                    <div className="min-w-0 leading-tight">
                      <p className="truncate text-[11px] font-bold text-[#E9EEEC]">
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
                  <span className={`shrink-0 px-1 py-0.5 text-[9px] font-bold uppercase ${threatPill(t.threatLevel)}`}>
                    {t.threatLevel}
                  </span>
                </div>

                <p className="mt-1 line-clamp-2 text-[11px] leading-snug text-[#C9D2D1]">
                  {t.counterTip}
                </p>
                {t.recommendedItem && (
                  <p className="mt-0.5 truncate text-[10px] font-semibold text-[#E9B949]">
                    Opción: {t.recommendedItem}
                  </p>
                )}
              </div>
            ))
          ) : (
            <p className="text-[11px] text-[#9BA8A8]">Sin amenazas registradas aún.</p>
          )}

          {data.mode === 'soloq' && enemyCounters.exploitableEnemy && (
            <div className="border border-[#58BD90]/70 bg-[#181D1F]/90 p-1.5">
              <div className="flex items-center gap-1.5">
                <img
                  src={enemyCounters.exploitableEnemy.iconUrl}
                  alt={enemyCounters.exploitableEnemy.championName}
                  className="h-6 w-6 shrink-0 border border-[#58BD90]/60 object-cover"
                />
                <div className="min-w-0 leading-tight">
                  <p className="text-[9px] font-bold uppercase tracking-wider text-[#58BD90]">
                    Rival explotable
                  </p>
                  <p className="truncate text-[11px] font-bold text-[#E9EEEC]">
                    {enemyCounters.exploitableEnemy.championName}{' '}
                    <span className="font-normal text-[#9BA8A8] tabular-nums">
                      {enemyCounters.exploitableEnemy.kda}
                    </span>
                  </p>
                </div>
              </div>
              <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[#C9D2D1]">
                {enemyCounters.exploitableEnemy.note}
              </p>
            </div>
          )}

          {enemyCounters.compAlerts.length > 0 && (
            <div className="border-t border-[#2C3437] pt-1.5">
              <p className="border-l-2 border-[#E9B949] pl-2 text-[10px] leading-snug text-[#E9EEEC]">
                {enemyCounters.compAlerts[0]}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

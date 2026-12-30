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
  const tabScale = Math.max(0.8, Math.min(1.3, data.tabHudScale ?? 1.05));
  const isWaiting = !personalBack && enemyCounters.threats.length === 0;

  return (
    <div className="pointer-events-none fixed inset-0 select-none overflow-hidden text-[#E9EEEC]">
      {/*
        Layout de 2 columnas laterales puras (1920x1080):
        - Centro SUPERIOR (x: 24%..76%, y: 0%..74%): 100% LIBRE para objetivos/reloj y el marcador Tab de Riot.
        - Parte INFERIOR (y: 66%..100%): 100% LIBRE para chat, habilidades, vida, retratos y minimapa.
      */}

      {/* COLUMNA IZQUIERDA: Plan Macro + Con quién jugar + Tu próximo back */}
      <div
        className="fixed left-[14px] top-[20px] w-[336px] space-y-2.5"
        style={{ transform: `scale(${tabScale})`, transformOrigin: 'top left' }}
      >
        {/* Tarjeta 1: Plan Macro */}
        <div className={`border ${accent.border}/70 bg-[#101314]/[0.95]`}>
          <div className="flex items-center justify-between gap-2 border-b border-[#2C3437] bg-[#E9EEEC] px-3 py-1.5 text-[#101314]">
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
              <span className={`${accent.bg} ${accent.text} truncate px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide`}>
                {macroPlan.badge}
              </span>
            </div>
            <span className="shrink-0 font-display text-[17px] font-bold leading-none">
              {macroPlan.phaseLabel}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-[#2C3437] bg-[#181D1F] px-3 py-1 text-[11px] font-bold tabular-nums text-[#C9D2D1]">
            <span>
              Kills <span className="text-[#58BD90]">{scoreSummary.allyKills}</span>–<span className="text-[#F0646A]">{scoreSummary.enemyKills}</span>
            </span>
            <span>
              Drag <span className="text-[#58BD90]">{scoreSummary.allyDragons}</span>–<span className="text-[#F0646A]">{scoreSummary.enemyDragons}</span>
            </span>
            <span>
              Torres <span className="text-[#58BD90]">{scoreSummary.allyTowers}</span>–<span className="text-[#F0646A]">{scoreSummary.enemyTowers}</span>
            </span>
            {(scoreSummary.allyBarons > 0 || scoreSummary.enemyBarons > 0) && (
              <span>
                Barón <span className="text-[#58BD90]">{scoreSummary.allyBarons}</span>–<span className="text-[#F0646A]">{scoreSummary.enemyBarons}</span>
              </span>
            )}
          </div>

          <div className="space-y-2 p-3">
            <p className="text-[14px] font-bold leading-snug text-[#E9EEEC]">
              {isWaiting
                ? 'Vista previa — en partida verás aquí tu plan macro para cerrar o remontar.'
                : macroPlan.headline}
            </p>
            {macroPlan.directives.length > 0 && (
              <div className="space-y-1.5">
                {macroPlan.directives.map((d, i) => (
                  <p
                    key={i}
                    className="border-l-2 border-[#E9B949] pl-2.5 text-[12.5px] leading-snug text-[#C9D2D1]"
                  >
                    {d}
                  </p>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Tarjeta 2: Con quién jugar + Próximo back */}
        <div className="border border-[#2C3437] bg-[#101314]/[0.95]">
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
            <p className="font-display text-[20px] font-bold leading-tight text-[#E9EEEC]">
              {allySynergy.winConditionTitle}
            </p>
          </div>

          <div className="space-y-2 p-3">
            {allySynergy.carryHighlight ? (
              <div className="border border-[#2C3437] bg-[#181D1F]/80 p-2">
                <div className="flex items-center gap-2.5">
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
                <p className="mt-1.5 text-[12px] leading-snug text-[#C9D2D1]">
                  {allySynergy.carryHighlight.note}
                </p>
              </div>
            ) : isWaiting ? (
              <p className="text-[12.5px] leading-snug text-[#C9D2D1]">
                Aquí verás a tu aliado más fiable (o aviso de Modo 1v9) y cómo jugar con tu rol.
              </p>
            ) : null}

            {allySynergy.tips.length > 0 && (
              <ul className="space-y-1.5">
                {allySynergy.tips.slice(0, 2).map((tip, i) => (
                  <li
                    key={i}
                    className="border-l-2 border-[#58BD90]/80 pl-2.5 text-[12.5px] leading-snug text-[#E9EEEC]"
                  >
                    {tip}
                  </li>
                ))}
              </ul>
            )}
          </div>

          {personalBack && (
            <div className="flex items-center justify-between gap-2 border-t border-[#2C3437] bg-[#181D1F] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={personalBack.championIconUrl}
                  alt={personalBack.championName}
                  className="h-6 w-6 shrink-0 border border-[#E9EEEC]/40 object-cover"
                />
                <span className="shrink-0 font-display text-[19px] font-bold leading-none text-[#E9B949] tabular-nums">
                  {personalBack.currentGold.toLocaleString('es-ES')}g
                </span>
                {personalBack.topOption ? (
                  <div className="flex min-w-0 items-center gap-1.5 border-l border-[#2C3437] pl-2">
                    <img
                      src={personalBack.topOption.buys[0]?.iconUrl}
                      alt={personalBack.topOption.buys[0]?.name}
                      className="h-5 w-5 shrink-0 border border-[#2C3437] object-cover"
                    />
                    <span className="truncate text-[12px] font-semibold text-[#E9EEEC]">
                      {personalBack.topOption.buys.map((b) => b.name).join(' + ')}
                    </span>
                  </div>
                ) : personalBack.nextTarget ? (
                  <div className="flex min-w-0 items-center gap-1.5 border-l border-[#2C3437] pl-2">
                    <img
                      src={personalBack.nextTarget.iconUrl}
                      alt={personalBack.nextTarget.name}
                      className="h-5 w-5 shrink-0 border border-[#E9B949]/60 object-cover"
                    />
                    <span className="truncate text-[12px] text-[#C9D2D1]">
                      -{Math.max(0, personalBack.nextTarget.payNow - personalBack.currentGold)}g
                    </span>
                  </div>
                ) : null}
              </div>
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#9BA8A8]">
                Suelta Tab
              </span>
            </div>
          )}
        </div>
      </div>

      {/* COLUMNA DERECHA: Rivales, Contramedidas y Rival Explotable */}
      <div
        className="fixed right-[14px] top-[56px] w-[336px]"
        style={{ transform: `scale(${tabScale})`, transformOrigin: 'top right' }}
      >
        <div className="border border-[#2C3437] bg-[#101314]/[0.95]">
          <div className="flex items-center justify-between gap-2 border-b border-[#2C3437] bg-[#181D1F] px-3 py-1.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#F0646A]">
                Rivales · Contramedidas
              </p>
              <p className="font-display text-[20px] font-bold leading-tight text-[#E9EEEC]">
                Amenazas prioritarias
              </p>
            </div>
            <div className="shrink-0 text-right text-[11px] font-bold tabular-nums leading-tight">
              <p className="text-[#F0803C]">{split.ad}% AD</p>
              <p className="text-[#6AA8F7]">{split.ap}% AP</p>
            </div>
          </div>

          <div className="space-y-2 p-3">
            {enemyCounters.threats.length > 0 ? (
              enemyCounters.threats.slice(0, 2).map((t) => (
                <div key={t.championName} className="border border-[#2C3437] bg-[#181D1F]/80 p-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2">
                      <img
                        src={t.iconUrl}
                        alt={t.championName}
                        className="h-8 w-8 shrink-0 border border-[#2C3437] object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <p className="truncate text-[13.5px] font-bold text-[#E9EEEC]">
                          {t.championName}{' '}
                          <span className="font-normal text-[#9BA8A8] tabular-nums">{t.kda}</span>
                        </p>
                        <p className="text-[11px] font-semibold">
                          <span className={t.damageType === 'AP' ? 'text-[#6AA8F7]' : t.damageType === 'AD' ? 'text-[#F0803C]' : 'text-[#9BA8A8]'}>
                            {t.damageType}
                          </span>{' '}
                          <span className="text-[#9BA8A8]">· Nv {t.level}</span>
                        </p>
                      </div>
                    </div>
                    <span className={`shrink-0 px-1.5 py-0.5 text-[10px] font-bold uppercase ${threatPill(t.threatLevel)}`}>
                      {t.threatLevel}
                    </span>
                  </div>

                  <p className="mt-1.5 text-[12.5px] leading-snug text-[#C9D2D1]">
                    {t.counterTip}
                  </p>
                  {t.recommendedItem && (
                    <p className="mt-1 text-[11.5px] font-semibold text-[#E9B949]">
                      Opción: {t.recommendedItem}
                    </p>
                  )}
                </div>
              ))
            ) : (
              <p className="text-[12.5px] leading-snug text-[#C9D2D1]">
                {isWaiting
                  ? 'Aquí verás cómo jugar contra las 2 mayores amenazas rivales y el rival más explotable en tiempo real.'
                  : 'Sin amenazas registradas aún.'}
              </p>
            )}

            {data.mode === 'soloq' && enemyCounters.exploitableEnemy && (
              <div className="border border-[#58BD90]/75 bg-[#181D1F]/90 p-2.5">
                <div className="flex items-center gap-2">
                  <img
                    src={enemyCounters.exploitableEnemy.iconUrl}
                    alt={enemyCounters.exploitableEnemy.championName}
                    className="h-7 w-7 shrink-0 border border-[#58BD90]/70 object-cover"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-wider text-[#58BD90]">
                      Rival explotable
                    </p>
                    <p className="truncate text-[13px] font-bold text-[#E9EEEC]">
                      {enemyCounters.exploitableEnemy.championName}{' '}
                      <span className="font-normal text-[#9BA8A8] tabular-nums">
                        {enemyCounters.exploitableEnemy.kda} · Nv {enemyCounters.exploitableEnemy.level}
                      </span>
                    </p>
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-[#C9D2D1]">
                  {enemyCounters.exploitableEnemy.note}
                </p>
              </div>
            )}

            {enemyCounters.compAlerts.length > 0 && (
              <div className="border-t border-[#2C3437] pt-2">
                <p className="border-l-2 border-[#E9B949] pl-2.5 text-[12px] leading-snug text-[#E9EEEC]">
                  {enemyCounters.compAlerts[0]}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

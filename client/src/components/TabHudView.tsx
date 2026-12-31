import { useEffect, useState } from 'react';
import type { TabHudSnapshot } from '../../../shared/types';

function stateAccent(gameState: TabHudSnapshot['gameState']): {
  bg: string;
  text: string;
  border: string;
} {
  if (gameState === 'ahead') {
    return { bg: 'bg-[#34D399]', text: 'text-[#050910]', border: 'border-[#34D399]/70' };
  }
  if (gameState === 'behind') {
    return { bg: 'bg-[#FB7185]', text: 'text-[#050910]', border: 'border-[#FB7185]/70' };
  }
  return { bg: 'bg-[#E9B949]', text: 'text-[#050910]', border: 'border-[#E9B949]/70' };
}

function threatPill(level: 'EXTREMA' | 'ALTA' | 'MEDIA' | 'BAJA'): string {
  if (level === 'EXTREMA') return 'bg-[#FB7185] text-[#050910]';
  if (level === 'ALTA') return 'bg-[#F97316] text-[#050910]';
  if (level === 'MEDIA') return 'bg-[#E9B949] text-[#050910]';
  return 'bg-[#1E3048] text-[#F0F6FC]';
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
  const isWaiting = !personalBack && enemyCounters.threats.length === 0 && !data.practiceCoach;
  const urgentAlert = (data.liveAlerts || []).find((a) => a.severity === 'urgent') || null;
  const activeComboLine = data.comboGuide
    ? data.gameTimeSec < 360
      ? data.comboGuide.comboLv3
      : data.gameTimeSec < 960
        ? data.comboGuide.comboLv6
        : data.comboGuide.comboTeamfight
    : null;

  return (
    <div className="pointer-events-none fixed inset-0 select-none overflow-hidden text-[#F0F6FC]">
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
        <div className={`overflow-hidden rounded-[2px] border ${accent.border} bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)]`}>
          <div className="h-[2px] w-full bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]" />
          <div className="flex items-center justify-between gap-2 border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
            <div className="flex min-w-0 items-center gap-1.5">
              <span
                className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  data.mode === 'soloq'
                    ? 'bg-[#E9B949] text-[#050910]'
                    : 'bg-[#22D3EE] text-[#050910]'
                }`}
              >
                {data.mode === 'soloq' ? 'SOLO Q' : 'EQUIPO'}
              </span>
              <span className={`${accent.bg} ${accent.text} truncate rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide`}>
                {macroPlan.badge}
              </span>
            </div>
            <span className="shrink-0 font-display text-[17px] font-bold leading-none text-[#22D3EE]">
              {macroPlan.phaseLabel}
            </span>
          </div>

          <div className="flex items-center justify-between border-b border-[#1B2A3E] bg-[#09111D] px-3 py-1 text-[11px] font-bold tabular-nums text-[#C9D7E8]">
            <span>
              Kills <span className="text-[#34D399]">{scoreSummary.allyKills}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyKills}</span>
            </span>
            <span>
              {scoreSummary.epicKnown === false ? (
                <>Drag <span className="text-[#8BA0B8]">–</span></>
              ) : (
                <>Drag <span className="text-[#34D399]">{scoreSummary.allyDragons}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyDragons}</span></>
              )}
            </span>
            <span>
              Torres <span className="text-[#34D399]">{scoreSummary.allyTowers}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyTowers}</span>
            </span>
            {(scoreSummary.allyBarons > 0 || scoreSummary.enemyBarons > 0) && (
              <span>
                Barón <span className="text-[#34D399]">{scoreSummary.allyBarons}</span>–<span className="text-[#FB7185]">{scoreSummary.enemyBarons}</span>
              </span>
            )}
          </div>

          {/* Tira compacta de Objetivos Épicos + Hechizos en recarga */}
          {((data.epicTimers && data.epicTimers.length > 0) ||
            (data.enemySpellTimers && data.enemySpellTimers.length > 0)) && (
            <div className="space-y-1 border-b border-[#1B2A3E] bg-[#070E1A] px-2.5 py-1.5 text-[10px] tabular-nums">
              {data.epicTimers && data.epicTimers.length > 0 && (
                <div className="flex items-center justify-between gap-1">
                  {data.epicTimers.map((obj) => (
                    <span key={obj.id} className="truncate">
                      <span className="text-[#8BA0B8]">{obj.label.slice(0, 4)}:</span>{' '}
                      <strong
                        className={
                          obj.status === 'alive'
                            ? 'text-[#34D399]'
                            : obj.status === 'gone'
                              ? 'text-[#64748B]'
                              : 'text-[#E9B949]'
                        }
                      >
                        {obj.status === 'alive'
                          ? 'VIVO'
                          : obj.status === 'gone'
                            ? 'FIN'
                            : `${Math.floor(obj.remainingSec / 60)}:${String(obj.remainingSec % 60).padStart(2, '0')}`}
                      </strong>
                    </span>
                  ))}
                </div>
              )}
              {data.enemySpellTimers && data.enemySpellTimers.length > 0 && (
                <div className="flex flex-wrap gap-1 pt-0.5">
                  {data.enemySpellTimers.slice(0, 4).map((st) => (
                    <span
                      key={`${st.championName}-${st.spell}`}
                      className="rounded-[2px] border border-[#FB7185]/50 bg-[#FB7185]/15 px-1 py-0 text-[9.5px] font-bold text-[#FB7185]"
                    >
                      {st.championName} {st.label} {st.readyClock}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="space-y-1.5 p-3">
            {data.brain ? (
              <>
                <div className="flex items-center justify-between gap-2 text-[12px] font-bold tabular-nums">
                  <div className="min-w-0 truncate text-[#22D3EE]">
                    {data.brain.numbers &&
                    data.brain.numbers.allyAlive !== data.brain.numbers.enemyAlive ? (
                      <>
                        <span className="text-[#F0F6FC]">{data.brain.numbers.label}</span>
                        {data.brain.numbers.windowBucketSec !== null && (
                          <span className="ml-1 text-[#94ADC7]">
                            · ~{data.brain.numbers.windowBucketSec} s
                          </span>
                        )}
                      </>
                    ) : null}
                  </div>
                  {data.brain.alert ? (
                    <span
                      className={`inline-flex shrink-0 items-center gap-1 rounded-[2px] px-1.5 py-0.5 text-[11px] font-bold ${
                        data.brain.alert.tone === 'good'
                          ? 'bg-[#34D399]/20 text-[#34D399] border border-[#34D399]/50'
                          : 'bg-[#FB7185]/20 text-[#FB7185] border border-[#FB7185]/50'
                      }`}
                    >
                      <span aria-hidden="true">{data.brain.alert.tone === 'good' ? '★' : '▲'}</span>
                      {data.brain.alert.text}
                    </span>
                  ) : (
                    <span
                      className={`shrink-0 text-[12px] font-bold ${
                        data.brain.momentumScore >= 20
                          ? 'text-[#34D399]'
                          : data.brain.momentumScore <= -20
                            ? 'text-[#FB7185]'
                            : 'text-[#E9B949]'
                      }`}
                    >
                      {data.brain.momentumScore >= 20
                        ? '▲ Ventaja'
                        : data.brain.momentumScore <= -20
                          ? '▼ Desventaja'
                          : '◆ Parejo'}
                    </span>
                  )}
                </div>

                {data.brain.level === 'options' && data.brain.primaryPlay && (
                  <>
                    <p className="text-[17px] font-bold leading-tight text-[#F0F6FC]">
                      {data.brain.primaryPlay.title}
                    </p>
                    <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
                      {data.brain.playerDead ? 'Al reaparecer · ' : ''}
                      {data.brain.primaryPlay.reason}
                    </p>
                    {data.brain.alternatives.length > 0 && (
                      <p className="text-[12px] leading-snug text-[#8BA0B8]">
                        También: {data.brain.alternatives.map((a) => a.title).join(' · ')}
                      </p>
                    )}
                    {data.formation && (
                      <p className="truncate border-t border-[#1B2A3E] pt-1 text-[11px] leading-tight text-[#D6E2F0]">
                        <span className="mr-1.5 rounded-[2px] bg-[#22D3EE]/20 px-1 py-0.5 text-[10px] font-bold text-[#22D3EE]">
                          {data.formation.code}
                        </span>
                        {data.formation.roleDuty}
                      </p>
                    )}
                  </>
                )}
              </>
            ) : data.practiceCoach ? (
              <div className="space-y-1">
                <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  Modo Práctica · {data.practiceCoach.championName} Nv {data.practiceCoach.level}
                </p>
                <p className="text-[14.5px] font-bold leading-snug text-[#F0F6FC]">
                  {data.practiceCoach.stageLabel}: {data.practiceCoach.activeCombo}
                </p>
                <p className="text-[12px] leading-snug text-[#94ADC7]">
                  {data.practiceCoach.bronzeToPlatTip}
                </p>
              </div>
            ) : (
              <>
                <p className="text-[14px] font-bold leading-snug text-[#F0F6FC]">
                  {isWaiting
                    ? 'Vista previa — en partida verás aquí tu plan macro para cerrar o remontar.'
                    : macroPlan.headline}
                </p>
                {macroPlan.directives.length > 0 && (
                  <div className="space-y-1.5">
                    {macroPlan.directives.map((d, i) => (
                      <p
                        key={i}
                        className="border-l-2 border-[#E9B949] pl-2.5 text-[12.5px] leading-snug text-[#D6E2F0]"
                      >
                        {d}
                      </p>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>

        {/* Alerta reactiva urgente (ej. muertes repetidas vs el mismo campeón) */}
        {urgentAlert && (
          <div className="overflow-hidden rounded-[2px] border border-[#FB7185] bg-[#1A0C14]/[0.96] p-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.85)]">
            <div className="flex items-center gap-2">
              {urgentAlert.iconUrl && (
                <img
                  src={urgentAlert.iconUrl}
                  alt={urgentAlert.championName || ''}
                  className="h-7 w-7 shrink-0 rounded-[2px] border border-[#FB7185]/80 object-cover"
                />
              )}
              <p className="text-[12.5px] font-bold leading-tight text-[#FB7185]">
                ▲ {urgentAlert.title}
              </p>
            </div>
            <p className="mt-1 text-[11.5px] leading-snug text-[#F0F6FC]">
              {urgentAlert.detail}
            </p>
          </div>
        )}

        {/* Tarjeta 2: Con quién jugar + Próximo back */}
        <div className="overflow-hidden rounded-[2px] border border-[#22D3EE]/35 bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)]">
          <div className="border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
            <p
              className={`text-[10px] font-bold uppercase tracking-[0.1em] ${
                allySynergy.pure1v9 ? 'text-[#E9B949]' : 'text-[#34D399]'
              }`}
            >
              {data.mode === 'soloq'
                ? allySynergy.pure1v9
                  ? 'Modo 1v9 · Carry individual'
                  : 'Solo Q · Con quién jugar'
                : 'Tu equipo · Sinergias'}
            </p>
            <p className="font-display text-[20px] font-bold leading-tight text-[#F0F6FC]">
              {allySynergy.winConditionTitle}
            </p>
          </div>

          <div className="space-y-2 p-3">
            {allySynergy.carryHighlight ? (
              <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0D1624]/90 p-2">
                <div className="flex items-center gap-2.5">
                  <img
                    src={allySynergy.carryHighlight.iconUrl}
                    alt={allySynergy.carryHighlight.championName}
                    className="h-8 w-8 shrink-0 rounded-[2px] border border-[#34D399]/70 object-cover"
                  />
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[13px] font-bold text-[#F0F6FC]">
                        {allySynergy.carryHighlight.championName}
                      </span>
                      <span className="text-[11px] font-bold text-[#34D399] tabular-nums">
                        {allySynergy.carryHighlight.kda}
                      </span>
                    </div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#94ADC7]">
                      {allySynergy.carryHighlight.isPlayer ? 'Tu momento clave' : 'Aliado más fuerte'}
                    </p>
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-[#D6E2F0]">
                  {allySynergy.carryHighlight.note}
                </p>
              </div>
            ) : isWaiting ? (
              <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
                Aquí verás a tu aliado más fiable (o aviso de Modo 1v9) y cómo jugar con tu rol.
              </p>
            ) : null}

            {allySynergy.tips.length > 0 && (
              <ul className="space-y-1.5">
                {allySynergy.tips.slice(0, 2).map((tip, i) => (
                  <li
                    key={i}
                    className="border-l-2 border-[#22D3EE]/85 pl-2.5 text-[12.5px] leading-snug text-[#F0F6FC]"
                  >
                    {tip}
                  </li>
                ))}
              </ul>
            )}
            {activeComboLine && data.comboGuide && (
              <div className="rounded-[2px] border-t border-[#1B2A3E] pt-1.5 text-[11.5px] leading-snug">
                <span className="font-bold uppercase tracking-[0.06em] text-[#E9B949]">
                  Combo {data.comboGuide.championName}:{' '}
                </span>
                <span className="text-[#D6E2F0]">{activeComboLine}</span>
              </div>
            )}
          </div>

          {personalBack && (
            <div className="flex items-center justify-between gap-2 border-t border-[#1B2A3E] bg-[#0B1422] px-3 py-2">
              <div className="flex min-w-0 items-center gap-2">
                <img
                  src={personalBack.championIconUrl}
                  alt={personalBack.championName}
                  className="h-6 w-6 shrink-0 rounded-[2px] border border-[#22D3EE]/45 object-cover"
                />
                <span className="shrink-0 font-display text-[19px] font-bold leading-none text-[#E9B949] tabular-nums">
                  {personalBack.currentGold.toLocaleString('es-ES')}g
                </span>
                {personalBack.topOption ? (
                  <div className="flex min-w-0 items-center gap-1.5 border-l border-[#1B2A3E] pl-2">
                    <img
                      src={personalBack.topOption.buys[0]?.iconUrl}
                      alt={personalBack.topOption.buys[0]?.name}
                      className="h-5 w-5 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                    />
                    <span className="truncate text-[12px] font-semibold text-[#F0F6FC]">
                      {personalBack.topOption.buys.map((b) => b.name).join(' + ')}
                    </span>
                  </div>
                ) : personalBack.nextTarget ? (
                  <div className="flex min-w-0 items-center gap-1.5 border-l border-[#1B2A3E] pl-2">
                    <img
                      src={personalBack.nextTarget.iconUrl}
                      alt={personalBack.nextTarget.name}
                      className="h-5 w-5 shrink-0 rounded-[2px] border border-[#E9B949]/60 object-cover"
                    />
                    <span className="truncate text-[12px] text-[#D6E2F0]">
                      -{Math.max(0, personalBack.nextTarget.payNow - personalBack.currentGold)}g
                    </span>
                  </div>
                ) : null}
              </div>
              <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide text-[#8BA0B8]">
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
        <div className="overflow-hidden rounded-[2px] border border-[#FB7185]/40 bg-[#070C14]/[0.95] shadow-[0_10px_28px_rgba(0,0,0,0.8)]">
          <div className="h-[2px] w-full bg-gradient-to-r from-[#FB7185] via-[#F97316] to-[#E9B949]" />
          <div className="flex items-center justify-between gap-2 border-b border-[#1B2A3E] bg-[#0B1422] px-3 py-1.5">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#FB7185]">
                Rivales · Contramedidas ({enemyCounters.threats.length}/5)
              </p>
              <p className="font-display text-[19px] font-bold leading-tight text-[#F0F6FC]">
                Los 5 enemigos en vivo
              </p>
            </div>
            <div className="shrink-0 text-right text-[11px] font-bold tabular-nums leading-tight">
              <p className="text-[#F97316]">{split.ad}% AD</p>
              <p className="text-[#38BDF8]">{split.ap}% AP</p>
            </div>
          </div>

          <div className="space-y-1.5 p-2.5">
            {enemyCounters.threats.length > 0 ? (
              enemyCounters.threats.slice(0, 5).map((t, idx) => {
                const isTop = idx < 2;
                const repeated = (t.killedPlayerCount ?? 0) >= 2;
                return (
                  <div
                    key={t.championName}
                    className={`rounded-[2px] border bg-[#0D1624]/92 ${
                      repeated
                        ? 'border-[#FB7185] bg-[#1A0D16]/95'
                        : 'border-[#1B2A3E]'
                    } ${isTop ? 'p-2' : 'px-2 py-1.5'}`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <img
                          src={t.iconUrl}
                          alt={t.championName}
                          className={`${
                            isTop ? 'h-7 w-7' : 'h-6 w-6'
                          } shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover`}
                        />
                        <div className="min-w-0 leading-tight">
                          <p className={`truncate ${isTop ? 'text-[13px]' : 'text-[12px]'} font-bold text-[#F0F6FC]`}>
                            {t.championName}{' '}
                            <span className="font-normal text-[#94ADC7] tabular-nums">{t.kda}</span>
                            <span
                              className={`ml-1.5 text-[10px] font-bold ${
                                t.damageType === 'AP'
                                  ? 'text-[#38BDF8]'
                                  : t.damageType === 'AD'
                                    ? 'text-[#F97316]'
                                    : 'text-[#8BA0B8]'
                              }`}
                            >
                              {t.damageType}
                            </span>
                          </p>
                          {t.signatureSpell && (
                            <p className="truncate text-[10.5px] font-semibold text-[#22D3EE]">
                              {t.signatureSpell}
                            </p>
                          )}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        {repeated && (
                          <span className="rounded-[2px] bg-[#FB7185] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#050910]">
                            Te mató {t.killedPlayerCount}x
                          </span>
                        )}
                        <span className={`rounded-[2px] px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${threatPill(t.threatLevel)}`}>
                          {t.threatLevel}
                        </span>
                      </div>
                    </div>

                    <p className={`mt-1 ${isTop ? 'text-[11.5px]' : 'text-[11px]'} leading-snug text-[#D6E2F0]`}>
                      {t.counterTip}
                    </p>
                    {isTop && t.recommendedItem && (
                      <p className="mt-0.5 text-[10.5px] font-bold text-[#E9B949]">
                        Opción: {t.recommendedItem}
                      </p>
                    )}
                  </div>
                );
              })
            ) : (
              <p className="text-[12.5px] leading-snug text-[#D6E2F0]">
                {isWaiting
                  ? 'Aquí verás cómo jugar contra los 5 rivales con su habilidad clave y contrajugada en tiempo real.'
                  : 'Sin amenazas registradas aún.'}
              </p>
            )}

            {data.mode === 'soloq' && enemyCounters.exploitableEnemy && (
              <div className="rounded-[2px] border border-[#34D399]/65 bg-[#0D1A1D]/90 p-2.5">
                <div className="flex items-center gap-2">
                  <img
                    src={enemyCounters.exploitableEnemy.iconUrl}
                    alt={enemyCounters.exploitableEnemy.championName}
                    className="h-7 w-7 shrink-0 rounded-[2px] border border-[#34D399]/70 object-cover"
                  />
                  <div className="min-w-0 leading-tight">
                    <p className="text-[10px] font-bold uppercase tracking-[0.1em] text-[#34D399]">
                      Rival explotable
                    </p>
                    <p className="truncate text-[13px] font-bold text-[#F0F6FC]">
                      {enemyCounters.exploitableEnemy.championName}{' '}
                      <span className="font-normal text-[#94ADC7] tabular-nums">
                        {enemyCounters.exploitableEnemy.kda} · Nv {enemyCounters.exploitableEnemy.level}
                      </span>
                    </p>
                  </div>
                </div>
                <p className="mt-1.5 text-[12px] leading-snug text-[#D6E2F0]">
                  {enemyCounters.exploitableEnemy.note}
                </p>
              </div>
            )}

            {enemyCounters.compAlerts.length > 0 && (
              <div className="border-t border-[#1B2A3E] pt-2">
                <p className="border-l-2 border-[#E9B949] pl-2.5 text-[12px] leading-snug text-[#F0F6FC]">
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

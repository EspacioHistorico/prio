import { useState } from 'react';
import { getChampionCounterplay } from '../../../shared/championCoaching';
import { PrioritySlab } from './PrioritySlab';
import { ProStrategistPanel } from './ProStrategistPanel';
import type {
  AdaptiveBuildAdvice,
  AppMode,
  ChampionComboGuide,
  EnemySpellTimer,
  EpicObjectiveTimer,
  LiveCoachAlert,
  LiveGameState,
  ProStrategistSnapshot,
  TacticalBrainSnapshot,
} from '../../../shared/types';

interface LiveCoachViewProps {
  liveGame: LiveGameState | null;
  adaptiveBuild: AdaptiveBuildAdvice | null;
  brain?: TacticalBrainSnapshot | null;
  proStrategist?: ProStrategistSnapshot | null;
  liveCoachAlerts?: LiveCoachAlert[];
  comboGuide?: ChampionComboGuide | null;
  epicTimers?: EpicObjectiveTimer[];
  enemySpellTimers?: EnemySpellTimer[];
  mode: AppMode;
  onAdjustGold: (payload: { delta?: number; gold?: number }) => void;
  onSelectBrainCase?: (brainCase: string) => void;
  onSelectDemoPhase?: (phase: 'auto' | 'early' | 'mid' | 'late') => void;
}

const DEMO_BRAIN_CASES: { id: string; label: string }[] = [
  { id: 'parejo', label: 'Parejo' },
  { id: 'ventaja_5v4', label: 'Ventaja 5v4' },
  { id: 'remontada', label: 'Remontada' },
  { id: 'baron_activo', label: 'Barón activo' },
  { id: 'alma_rival', label: 'Alma rival' },
  { id: 'inferioridad', label: 'Inferioridad' },
];

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LiveCoachView({
  liveGame,
  adaptiveBuild,
  brain,
  proStrategist = null,
  liveCoachAlerts = [],
  comboGuide = null,
  epicTimers = [],
  enemySpellTimers = [],
  mode,
  onAdjustGold,
  onSelectBrainCase,
  onSelectDemoPhase,
}: LiveCoachViewProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<'spike' | 'respuesta' | 'flexible'>('spike');
  const [itemsTab, setItemsTab] = useState<'adaptive' | 'default'>('adaptive');
  const [activeDemoCase, setActiveDemoCase] = useState<string | null>(null);
  const [copiedTimers, setCopiedTimers] = useState(false);

  const toggleSpellTimer = async (championName: string, spell: 'flash' | 'tp' | 'ignite') => {
    const existing = enemySpellTimers.find(
      (t) => t.championName.toLowerCase() === championName.toLowerCase() && t.spell === spell
    );
    try {
      await fetch('/api/live/spell-timer', {
        method: existing ? 'DELETE' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ championName, spell }),
      });
    } catch {
      // Silencioso
    }
  };

  const copyTimersToChat = () => {
    if (!enemySpellTimers.length) return;
    const text = enemySpellTimers.map((t) => `${t.championName} ${t.label} ${t.readyClock}`).join(' | ');
    void navigator.clipboard?.writeText(text).then(() => {
      setCopiedTimers(true);
      setTimeout(() => setCopiedTimers(false), 1800);
    });
  };

  if (!liveGame || !adaptiveBuild) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="En vivo">
          <h2 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[42px]">
            Esperando partida en vivo
          </h2>
          <p className="mt-2 text-[15px] text-[#94ADC7]">
            Entra a una partida o a la Herramienta de Práctica en LoL. Prio leerá tu oro e ítems reales cada 2.5 segundos.
          </p>
        </PrioritySlab>
      </div>
    );
  }

  const {
    nextBack,
    enemyThreats,
    enemyDamageSplit,
    antiHealNeeded,
    antiHealReason,
    penetrationNeeded,
    penetrationReason,
    adaptiveItemOrder,
    activeMissionProgress,
  } = adaptiveBuild;

  const topThreat = enemyThreats[0];
  const options = nextBack.options || [];
  const activeOption =
    options.find((o) => o.id === selectedOptionId) || options[0] || null;
  const displayedBuys = activeOption ? activeOption.buys : nextBack.recommendedBuys;
  const primaryBuy = displayedBuys[0];

  return (
    <div className="space-y-5">
      {/* === POR ENCIMA DEL PLIEGUE (SIN splash para escaneo instantáneo) === */}

      {/* Objetivos Épicos (100% legal desde Riot :2999) */}
      {epicTimers.length > 0 && (
        <div
          className="grid grid-cols-2 gap-2 sm:grid-cols-4"
          aria-label="Timers de objetivos épicos"
        >
          {epicTimers.map((obj) => (
            <div
              key={obj.id}
              className={`hex-panel flex items-center justify-between rounded-[3px] px-3 py-2 text-[12px] ${
                obj.status === 'alive'
                  ? 'border-[#34D399]/50'
                  : obj.status === 'gone'
                    ? 'opacity-55'
                    : ''
              }`}
            >
              <span className="font-bold uppercase tracking-[0.06em] text-[#CBD5E1]">
                {obj.label}
              </span>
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
                    : formatClock(obj.remainingSec)}
              </span>
            </div>
          ))}
        </div>
      )}

      {/* Benchmarks en vivo (estilo Blitz + Porofessor) */}
      {adaptiveBuild.liveBenchmarks && (() => {
        const bm = adaptiveBuild.liveBenchmarks!;
        return (
          <div className="grid gap-2 sm:grid-cols-3" aria-label="Benchmarks en vivo">
            <div className="hex-panel flex items-center justify-between rounded-[2px] px-3 py-2 text-[12px]">
              <span className="font-bold uppercase tracking-[0.06em] text-[#94ADC7]">CS / min</span>
              <span
                className={`font-bold tabular-nums ${
                  bm.csStatus === 'ahead'
                    ? 'text-[#34D399]'
                    : bm.csStatus === 'on_track'
                      ? 'text-[#E9B949]'
                      : 'text-[#FB7185]'
                }`}
              >
                {bm.csPerMin.toFixed(1)} / {bm.targetCsPerMin.toFixed(1)}
              </span>
            </div>
            <div className="hex-panel flex items-center justify-between rounded-[2px] px-3 py-2 text-[12px]">
              <span className="truncate font-bold uppercase tracking-[0.06em] text-[#94ADC7]">
                Ítems vs {bm.enemyLanerName || 'rival'}
              </span>
              <span
                className={`font-bold tabular-nums ${
                  (bm.itemGoldDiff ?? 0) >= 0 ? 'text-[#34D399]' : 'text-[#FB7185]'
                }`}
              >
                {bm.itemGoldDiff !== null
                  ? `${bm.itemGoldDiff >= 0 ? '+' : ''}${bm.itemGoldDiff}g`
                  : `${bm.playerItemsGold}g`}
              </span>
            </div>
            <div className="hex-panel flex items-center justify-between rounded-[2px] px-3 py-2 text-[12px]">
              <span className="font-bold uppercase tracking-[0.06em] text-[#94ADC7]">Visión</span>
              <span className="truncate font-semibold text-[#22D3EE]">{bm.wardReminder}</span>
            </div>
          </div>
        );
      })()}

      {/* Tracker clicable de Hechizos Enemigos (100% legal: accionado por el jugador) */}
      {liveGame.enemies.length > 0 && (
        <section className="hex-panel rounded-[3px] p-3" aria-label="Tracker de hechizos enemigos">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
                Tracker de Hechizos Enemigos
              </p>
              <p className="text-[11px] text-[#94ADC7]">
                Toca F, TP o IG cuando un rival lo gaste (clic de nuevo para limpiar).
              </p>
            </div>
            {enemySpellTimers.length > 0 && (
              <button
                type="button"
                onClick={copyTimersToChat}
                className="hex-btn-ghost rounded-[3px] px-2.5 py-1 text-[11px] font-bold text-[#E9B949]"
              >
                {copiedTimers ? 'Copiado ✓' : 'Copiar al chat'}
              </button>
            )}
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-5">
            {liveGame.enemies.slice(0, 5).map((en) => (
              <div
                key={en.championName}
                className="flex flex-col gap-1.5 rounded-[3px] border border-white/[0.08] bg-[#060C16]/75 p-2"
              >
                <div className="flex items-center gap-2">
                  {en.iconUrl && (
                    <img
                      src={en.iconUrl}
                      alt={en.championName}
                      className="h-6 w-6 rounded-[2px] border border-white/[0.14] object-cover"
                    />
                  )}
                  <span className="truncate text-[12px] font-bold text-[#F0F6FC]">
                    {en.championName}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {([
                    ['flash', 'F'],
                    ['tp', 'TP'],
                    ['ignite', 'IG'],
                  ] as const).map(([spellKey, label]) => {
                    const active = enemySpellTimers.find(
                      (t) =>
                        t.championName.toLowerCase() === en.championName.toLowerCase() &&
                        t.spell === spellKey
                    );
                    return (
                      <button
                        key={spellKey}
                        type="button"
                        onClick={() => void toggleSpellTimer(en.championName, spellKey)}
                        className={`rounded-[2px] border py-1 text-[10.5px] font-bold tabular-nums transition ${
                          active
                            ? 'border-[#FB7185] bg-[#FB7185]/20 text-[#FB7185]'
                            : 'border-[#1E3048] bg-[#0A1322] text-[#94ADC7] hover:border-[#22D3EE] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {active ? formatClock(active.remainingSec) : label}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* La Losa (única): Opciones para tu próximo back */}
      <PrioritySlab
        label={
          nextBack.buildComplete
            ? 'Build completa'
            : options.length > 0
              ? 'Opciones para tu próximo back'
              : 'Siguiente paso'
        }
      >
        {nextBack.buildComplete ? (
          <div>
            <h2 className="font-display text-[36px] font-bold leading-none text-[#34D399] sm:text-[42px]">
              Build completa
            </h2>
            <p className="mt-1 text-[15px] text-[#94ADC7]">
              Tus 6 espacios están completos.
            </p>
          </div>
        ) : primaryBuy ? (
          <div className="space-y-3">
            {options.length > 1 && (
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Opciones de compra">
                {options.map((opt) => {
                  const selected = activeOption?.id === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setSelectedOptionId(opt.id)}
                      className={`min-h-[34px] rounded-[2px] border px-3 text-[12px] font-bold uppercase tracking-[0.04em] tabular-nums transition ${
                        selected
                          ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910] shadow-[0_0_12px_-2px_rgba(34,211,238,0.5)]'
                          : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7] hover:border-[#22D3EE]/50 hover:text-[#F0F6FC]'
                      }`}
                    >
                      {opt.label} · {opt.totalSpend}g
                    </button>
                  );
                })}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-4">
                {displayedBuys.map((buy) => (
                  <div key={buy.itemId} className="flex items-center gap-3">
                    <img
                      src={buy.iconUrl}
                      alt={buy.name}
                      className="h-14 w-14 shrink-0 rounded-[2px] border border-[#E9B949]/60 bg-[#06090F] object-cover shadow-[0_0_16px_-4px_rgba(233,185,73,0.45)]"
                    />
                    <div>
                      <p className="font-display text-[34px] font-bold leading-none text-[#F0F6FC] sm:text-[40px]">
                        {buy.name}
                        <span className="ml-2.5 text-[#E9B949] tabular-nums">{buy.payNow}g</span>
                      </p>
                      {buy.discount > 0 ? (
                        <p className="mt-0.5 text-[13px] font-semibold text-[#34D399] tabular-nums">
                          {buy.cost}g en total · ya tienes {buy.discount}g
                        </p>
                      ) : !nextBack.discountAvailable ? (
                        <p className="mt-0.5 text-[12px] text-[#8BA0B8]">
                          sin descuento calculado
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[13px] text-[#94ADC7]">{buy.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
              {nextBack.urgentPivot && (
                <p className="w-full rounded-[2px] border-l-2 border-[#FB7185] bg-[#FB7185]/10 px-3 py-1.5 text-[13px] font-semibold text-[#FB7185]">
                  {nextBack.urgentPivot}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div>
            <h2 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[40px]">
              Sigue farmeando: te faltan{' '}
              <span className="text-[#E9B949]">{nextBack.goldNeededForSpike.toLocaleString('es-ES')}</span>{' '}
              de oro para {nextBack.spikeItemName}
            </h2>
          </div>
        )}
      </PrioritySlab>

      {/* Tarjeta compacta del Cerebro Táctico (debajo de la Losa, encima del oro) */}
      {brain && (
        <section
          aria-label="Cerebro táctico en vivo"
          className="hex-panel overflow-hidden rounded-[2px] border-l-2 border-l-[#22D3EE]"
        >
          <div className="grid items-center gap-3 px-4 py-3 md:grid-cols-12">
            {/* Izquierda: hechos y alerta */}
            <div className="flex flex-wrap items-center gap-2 md:col-span-3 md:flex-col md:items-start md:gap-1">
              <div className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.06em]">
                <span
                  className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold ${
                    brain.mode === 'soloq'
                      ? 'bg-[#E9B949] text-[#050910]'
                      : 'bg-[#22D3EE] text-[#050910]'
                  }`}
                >
                  {brain.mode === 'soloq' ? 'SOLO Q' : 'EQUIPO'}
                </span>
                {brain.numbers && brain.numbers.allyAlive !== brain.numbers.enemyAlive && (
                  <span className="text-[#F0F6FC] tabular-nums">
                    {brain.numbers.label}
                    {brain.numbers.windowBucketSec !== null && (
                      <span className="ml-1 text-[#94ADC7]">
                        · ~{brain.numbers.windowBucketSec} s
                      </span>
                    )}
                  </span>
                )}
              </div>

              {brain.alert ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-[2px] border px-2 py-0.5 text-[12px] font-bold ${
                    brain.alert.tone === 'good'
                      ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#34D399]'
                      : 'border-[#FB7185]/50 bg-[#FB7185]/15 text-[#FB7185]'
                  }`}
                >
                  <span aria-hidden="true">{brain.alert.tone === 'good' ? '★' : '▲'}</span>
                  {brain.alert.text}
                </span>
              ) : (
                <span
                  className={`text-[12.5px] font-bold ${
                    brain.momentumScore >= 20
                      ? 'text-[#34D399]'
                      : brain.momentumScore <= -20
                        ? 'text-[#FB7185]'
                        : 'text-[#E9B949]'
                  }`}
                >
                  {brain.momentumScore >= 20
                    ? '▲ Ventaja'
                    : brain.momentumScore <= -20
                      ? '▼ Desventaja'
                      : '◆ Parejo'}
                </span>
              )}
            </div>

            {/* Centro: opción principal */}
            <div className="min-w-0 md:col-span-5">
              {brain.level === 'options' && brain.primaryPlay ? (
                <>
                  <p className="truncate text-[17px] font-bold leading-tight text-[#F0F6FC]">
                    {brain.primaryPlay.title}
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-[#94ADC7]">
                    {brain.playerDead ? 'Al reaparecer · ' : ''}
                    {brain.primaryPlay.reason}
                  </p>
                </>
              ) : (
                <p className="text-[13px] font-semibold text-[#94ADC7]">
                  Modo hechos en vivo
                </p>
              )}
            </div>

            {/* Derecha: alternativas */}
            <div className="min-w-0 md:col-span-4 md:border-l md:border-[#1B2A3E] md:pl-3.5">
              {brain.level === 'options' && brain.alternatives.length > 0 && (
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                    También
                  </p>
                  <p className="mt-0.5 text-[12.5px] leading-snug text-[#C9D7E8]">
                    {brain.alternatives.map((a) => a.title).join(' · ')}
                  </p>
                </div>
              )}
            </div>
          </div>

          {mode === 'simulator' && onSelectBrainCase && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-[#1B2A3E] bg-[#080E18]/90 px-4 py-2">
              <span className="mr-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
                Escenario Demo:
              </span>
              {DEMO_BRAIN_CASES.map((c) => {
                const active = activeDemoCase === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => {
                      setActiveDemoCase(c.id);
                      onSelectBrainCase(c.id);
                    }}
                    className={`rounded-[2px] border px-2.5 py-1 text-[12px] font-semibold transition ${
                      active
                        ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
                        : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7] hover:border-[#22D3EE]/50 hover:text-[#F0F6FC]'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Alertas reactivas en tiempo real (muertes repetidas, picos de ítem, CS, práctica) */}
      {liveCoachAlerts.length > 0 && (
        <section aria-label="Alertas reactivas del coach" className="grid gap-2.5 md:grid-cols-2">
          {liveCoachAlerts.map((alert) => {
            const borderCls =
              alert.severity === 'urgent'
                ? 'border-l-[#FB7185] bg-[#1A0D16]/90'
                : alert.severity === 'warn'
                  ? 'border-l-[#E9B949] bg-[#15120A]/90'
                  : 'border-l-[#22D3EE] bg-[#0B1522]/90';
            const titleCls =
              alert.severity === 'urgent'
                ? 'text-[#FB7185]'
                : alert.severity === 'warn'
                  ? 'text-[#E9B949]'
                  : 'text-[#22D3EE]';
            const badge =
              alert.severity === 'urgent' ? '▲ URGENTE' : alert.severity === 'warn' ? '◆ ALERTA' : '★ COACH';
            return (
              <div
                key={alert.id}
                className={`hex-panel rounded-[2px] border-l-2 p-3 ${borderCls}`}
              >
                <div className="flex items-start gap-2.5">
                  {alert.iconUrl && (
                    <img
                      src={alert.iconUrl}
                      alt={alert.championName || ''}
                      className="h-9 w-9 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`text-[10px] font-bold uppercase tracking-[0.08em] ${titleCls}`}>
                        {badge}
                      </span>
                      <span className="text-[13.5px] font-bold text-[#F0F6FC]">
                        {alert.title}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[12px] leading-snug text-[#D6E2F0]">
                      {alert.detail}
                    </p>
                    <p className="mt-1 text-[11.5px] font-semibold text-[#94ADC7]">
                      Ajuste: <span className="text-[#F0F6FC]">{alert.action}</span>
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Oro gigante + Daño enemigo AD/AP + Mayor amenaza */}
      <div className="space-y-4">
        <div className="hex-panel flex flex-wrap items-end justify-between gap-4 rounded-[2px] p-4">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 tabular-nums">
            <span className="font-display text-[56px] font-bold leading-none text-[#E9B949] drop-shadow-[0_0_18px_rgba(233,185,73,0.3)] md:text-[72px]">
              {nextBack.currentGold.toLocaleString('es-ES')} oro
            </span>
            <span className="text-[14px] text-[#94ADC7]">
              {nextBack.buildComplete
                ? 'build completa'
                : nextBack.goldNeededForSpike > 0
                  ? `faltan ${nextBack.goldNeededForSpike.toLocaleString('es-ES')} para ${nextBack.spikeItemName}`
                  : `te alcanza para ${nextBack.spikeItemName}`}
            </span>
          </div>

          {mode === 'simulator' && (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onAdjustGold({ delta: 300 })}
                className="hex-btn-ghost min-h-[34px] rounded-[2px] px-3 text-[12px] font-bold"
              >
                +300 oro
              </button>
              <button
                type="button"
                onClick={() => onAdjustGold({ delta: 800 })}
                className="hex-btn-ghost min-h-[34px] rounded-[2px] px-3 text-[12px] font-bold"
              >
                +800 oro
              </button>
              <button
                type="button"
                onClick={() => onAdjustGold({ gold: 1350 })}
                className="hex-btn-ghost min-h-[34px] rounded-[2px] px-3 text-[12px] font-bold text-[#E9B949]"
              >
                1350
              </button>
            </div>
          )}
        </div>

        {/* Barra de daño enemigo */}
        <div className="hex-panel rounded-[2px] p-4">
          <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2 text-[14px] font-bold tabular-nums">
            <span>
              <span className="text-[#F97316]">AD {enemyDamageSplit.ad}%</span>
              <span className="mx-2 text-[#8BA0B8]">/</span>
              <span className="text-[#38BDF8]">AP {enemyDamageSplit.ap}%</span>
            </span>
            <span className="text-[12px] font-medium text-[#94ADC7]">
              {liveGame.activePlayer.championName} · Nv {liveGame.activePlayer.level} ·{' '}
              {liveGame.activePlayer.cs} CS ({liveGame.activePlayer.csPerMin}/min) · {formatClock(liveGame.gameTime)}
            </span>
          </div>
          <div className="flex h-3 overflow-hidden rounded-[1px] bg-[#06090F]">
            <div className="bg-[#F97316]" style={{ width: `${enemyDamageSplit.ad}%` }} />
            <div className="bg-[#38BDF8]" style={{ width: `${enemyDamageSplit.ap}%` }} />
          </div>
        </div>

        {/* Mayor amenaza */}
        {topThreat && (
          <div className="hex-panel flex flex-wrap items-center justify-between gap-4 rounded-[2px] border-l-2 border-l-[#FB7185] p-4">
            <div className="flex items-center gap-3">
              <img
                src={topThreat.iconUrl}
                alt={topThreat.championName}
                className="h-12 w-12 shrink-0 rounded-[2px] border border-[#FB7185]/60 object-cover"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                  <span className="text-[18px] font-bold text-[#F0F6FC]">
                    {topThreat.championName}
                  </span>
                  <span className="text-[14px] text-[#94ADC7]">{topThreat.kda}</span>
                  <span
                    className={`rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                      topThreat.threatLevel === 'EXTREMA'
                        ? 'bg-[#FB7185] text-[#06090F]'
                        : topThreat.threatLevel === 'ALTA'
                          ? 'bg-[#F97316] text-[#06090F]'
                          : 'bg-[#1E3048] text-[#F0F6FC]'
                    }`}
                  >
                    {topThreat.threatLevel}
                  </span>
                  <span
                    className={`text-[12px] font-bold ${
                      topThreat.damageType === 'AP'
                        ? 'text-[#38BDF8]'
                        : topThreat.damageType === 'AD'
                          ? 'text-[#F97316]'
                          : 'text-[#8BA0B8]'
                    }`}
                  >
                    {topThreat.damageType}
                  </span>
                </div>
                <p className="text-[13px] text-[#94ADC7]">{topThreat.reason}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {topThreat.keyItems.map((it, idx) => (
                <img
                  key={`${it.itemId}-${idx}`}
                  src={it.iconUrl}
                  alt={it.name}
                  title={it.name}
                  className="h-8 w-8 rounded-[2px] border border-[#1B2A3E] bg-[#06090F] object-cover"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* === ESTRATEGA PRO · EARLY / MID / LATE + FORMACIONES === */}
      {proStrategist && (
        <ProStrategistPanel
          strategist={proStrategist}
          mode={mode}
          onSelectDemoPhase={onSelectDemoPhase}
        />
      )}

      {/* === DEBAJO DEL PLIEGUE === */}
      <div className="grid gap-5 pt-1 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7" aria-label="Otras amenazas y alertas">
          {(antiHealNeeded || penetrationNeeded) && (
            <div className="space-y-2">
              {antiHealNeeded && (
                <p className="hex-panel rounded-[2px] border-l-2 border-l-[#E9B949] px-3.5 py-2.5 text-[13px] text-[#F0F6FC]">
                  <strong className="text-[#E9B949]">Cortacuras:</strong> {antiHealReason}
                </p>
              )}
              {penetrationNeeded && (
                <p className="hex-panel rounded-[2px] border-l-2 border-l-[#38BDF8] px-3.5 py-2.5 text-[13px] text-[#F0F6FC]">
                  <strong className="text-[#38BDF8]">Penetración:</strong> {penetrationReason}
                </p>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-2 border-b border-[#1B2A3E] pb-2 text-[15px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
              Los 5 enemigos · Contrajugadas ({enemyThreats.length}/5)
            </h3>
            <ul className="space-y-2">
              {enemyThreats.map((t) => {
                const cp = getChampionCounterplay(t.championName, {
                  name: t.championName,
                  damageType: t.damageType,
                });
                return (
                  <li
                    key={t.championName}
                    className="hex-panel rounded-[2px] p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <img
                          src={t.iconUrl}
                          alt={t.championName}
                          className="h-9 w-9 rounded-[2px] border border-[#1B2A3E] object-cover"
                        />
                        <div>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="text-[15px] font-bold text-[#F0F6FC]">
                              {t.championName}
                            </span>
                            <span className="text-[13px] text-[#94ADC7]">{t.kda}</span>
                            <span
                              className={`text-[12px] font-bold ${
                                t.damageType === 'AP'
                                  ? 'text-[#38BDF8]'
                                  : t.damageType === 'AD'
                                    ? 'text-[#F97316]'
                                    : 'text-[#8BA0B8]'
                              }`}
                            >
                              {t.damageType}
                            </span>
                          </div>
                          <p className="text-[11.5px] font-semibold text-[#22D3EE]">
                            {cp.signatureSpell}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        {t.keyItems.map((it, idx) => (
                          <img
                            key={`${it.itemId}-${idx}`}
                            src={it.iconUrl}
                            alt={it.name}
                            title={it.name}
                            className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] bg-[#06090F] object-cover"
                          />
                        ))}
                      </div>
                    </div>
                    <p className="mt-1.5 text-[12px] leading-snug text-[#D6E2F0]">
                      {cp.howToAvoid}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </section>

        <section className="space-y-4 lg:col-span-5" aria-label="Ruta de ítems y misión">
          {comboGuide && (
            <div className="hex-panel rounded-[2px] border-t-2 border-t-[#22D3EE] p-4">
              <div className="flex items-baseline justify-between gap-2">
                <h3 className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
                  Combos y mecánicas · {comboGuide.championName}
                </h3>
                <span className="text-[11px] font-semibold text-[#8BA0B8]">
                  Nv {liveGame.activePlayer.level}
                </span>
              </div>
              <p className="mt-0.5 text-[12px] text-[#94ADC7]">{comboGuide.identity}</p>
              <div className="mt-2.5 space-y-1.5 text-[12.5px]">
                <div
                  className={`rounded-[2px] border px-2.5 py-1.5 ${
                    liveGame.activePlayer.level <= 5
                      ? 'border-[#22D3EE]/70 bg-[#22D3EE]/10 text-[#F0F6FC]'
                      : 'border-[#1B2A3E] text-[#94ADC7]'
                  }`}
                >
                  <strong className="text-[#22D3EE]">Nv 3:</strong> {comboGuide.comboLv3}
                </div>
                <div
                  className={`rounded-[2px] border px-2.5 py-1.5 ${
                    liveGame.activePlayer.level >= 6 && liveGame.activePlayer.level <= 10
                      ? 'border-[#E9B949]/70 bg-[#E9B949]/10 text-[#F0F6FC]'
                      : 'border-[#1B2A3E] text-[#94ADC7]'
                  }`}
                >
                  <strong className="text-[#E9B949]">Nv 6 All-In:</strong> {comboGuide.comboLv6}
                </div>
                <div
                  className={`rounded-[2px] border px-2.5 py-1.5 ${
                    liveGame.activePlayer.level >= 11
                      ? 'border-[#34D399]/70 bg-[#34D399]/10 text-[#F0F6FC]'
                      : 'border-[#1B2A3E] text-[#94ADC7]'
                  }`}
                >
                  <strong className="text-[#34D399]">Teamfight:</strong> {comboGuide.comboTeamfight}
                </div>
              </div>
              <p className="mt-2.5 border-l-2 border-[#E9B949] pl-2.5 text-[12px] text-[#D6E2F0]">
                <strong className="text-[#E9B949]">Bronce → Platino:</strong>{' '}
                {comboGuide.bronzeToPlatTip}
              </p>
            </div>
          )}

          <div className="hex-panel rounded-[2px] border-t-2 border-t-[#34D399] p-4">
            <h3 className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#34D399]">
              Tu misión en vivo
            </h3>
            <p className="mt-1 text-[15px] font-bold text-[#F0F6FC]">
              {activeMissionProgress.title}
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
              <span
                className={`font-display text-[38px] font-bold leading-none ${
                  activeMissionProgress.onTrack ? 'text-[#34D399]' : 'text-[#FB7185]'
                }`}
              >
                {activeMissionProgress.current} / {activeMissionProgress.target}
              </span>
              <span className="text-[12px] text-[#94ADC7]">
                {activeMissionProgress.statusText}
              </span>
            </div>
          </div>

          <div className="hex-panel rounded-[2px] p-4">
            <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2 border-b border-[#1B2A3E] pb-2">
              <div className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]" role="tablist" aria-label="Objetos adaptativos en vivo u objetos recomendados estándar">
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemsTab === 'adaptive'}
                  onClick={() => setItemsTab('adaptive')}
                  className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
                    itemsTab === 'adaptive'
                      ? 'bg-[#22D3EE] text-[#050910]'
                      : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  Objetos Adaptativos (En Vivo)
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={itemsTab === 'default'}
                  onClick={() => setItemsTab('default')}
                  className={`px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
                    itemsTab === 'default'
                      ? 'bg-[#E9B949] text-[#050910]'
                      : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                  }`}
                >
                  Objetos Recomendados (Estándar)
                </button>
              </div>
              <span className="text-[11px] text-[#94ADC7]">
                {itemsTab === 'adaptive'
                  ? adaptiveBuild.adaptiveSummary || 'Ajustada al equipo rival'
                  : 'Build recomendada estándar para tu campeón y rol'}
              </span>
            </div>
            <ul className="divide-y divide-[#1B2A3E]">
              {(itemsTab === 'default' && adaptiveBuild.defaultItemOrder && adaptiveBuild.defaultItemOrder.length > 0
                ? adaptiveBuild.defaultItemOrder
                : adaptiveItemOrder
              ).map((slot) => (
                <li
                  key={`${itemsTab}-${slot.slot}-${slot.itemId}`}
                  className={`flex items-center gap-3 py-2 ${
                    slot.status === 'owned' ? 'opacity-55' : ''
                  }`}
                >
                  <img
                    src={slot.iconUrl}
                    alt={slot.name}
                    className={`h-9 w-9 shrink-0 rounded-[2px] border bg-[#06090F] object-cover ${
                      slot.status === 'next' ? 'border-[#E9B949]' : 'border-[#1B2A3E]'
                    }`}
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px] font-bold text-[#F0F6FC]">
                      {slot.name}
                      {slot.pivoted && (
                        <span className="ml-2 rounded-[2px] bg-[#E9B949]/20 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#E9B949]">
                          pivote en vivo
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[12px] text-[#8BA0B8]">{slot.reason}</p>
                  </div>
                  <span className="shrink-0 text-[12px] font-semibold text-[#94ADC7] tabular-nums">
                    {slot.status === 'owned'
                      ? 'Comprado'
                      : slot.discount > 0
                        ? `${slot.payNow}g (${slot.cost}g)`
                        : `${slot.payNow}g`}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </section>
      </div>
    </div>
  );
}

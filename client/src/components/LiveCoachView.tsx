import { useState } from 'react';
import type { AdaptiveBuildAdvice, AppMode, LiveGameState } from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';

interface LiveCoachViewProps {
  liveGame: LiveGameState | null;
  adaptiveBuild: AdaptiveBuildAdvice | null;
  mode: AppMode;
  onAdjustGold: (payload: { delta?: number; gold?: number }) => void;
}

function formatClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

export function LiveCoachView({
  liveGame,
  adaptiveBuild,
  mode,
  onAdjustGold,
}: LiveCoachViewProps) {
  const [selectedOptionId, setSelectedOptionId] = useState<'spike' | 'respuesta' | 'flexible'>('spike');

  if (!liveGame || !adaptiveBuild) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="En vivo">
          <h2 className="font-display text-[36px] font-bold leading-none sm:text-[40px]">
            Esperando partida en vivo
          </h2>
          <p className="mt-2 text-[15px] text-[#4A5658]">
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
  const otherThreats = enemyThreats.slice(1);
  const options = nextBack.options || [];
  const activeOption =
    options.find((o) => o.id === selectedOptionId) || options[0] || null;
  const displayedBuys = activeOption ? activeOption.buys : nextBack.recommendedBuys;
  const primaryBuy = displayedBuys[0];

  return (
    <div className="space-y-6">
      {/* === POR ENCIMA DEL PLIEGUE (legible en 2 segundos, SIN splash) === */}

      {/* La Losa (única): Opciones para tu próximo back o Build completa */}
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
            <h2 className="font-display text-[36px] font-bold leading-none text-[#101314] sm:text-[40px]">
              Build completa
            </h2>
            <p className="mt-1 text-[15px] text-[#4A5658]">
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
                      className={`min-h-[34px] rounded-[4px] border px-3 text-[13px] font-semibold tabular-nums transition ${
                        selected
                          ? 'border-[#101314] bg-[#101314] text-[#E9EEEC]'
                          : 'border-[#4A5658]/50 bg-transparent text-[#101314] hover:border-[#101314]'
                      }`}
                    >
                      {opt.label} · {opt.totalSpend}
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
                      className="h-12 w-12 shrink-0 rounded-[4px] bg-[#101314] object-cover"
                    />
                    <div>
                      <p className="font-display text-[32px] font-bold leading-none text-[#101314] sm:text-[38px]">
                        {buy.name}
                        <span className="ml-2.5 text-[#4A5658] tabular-nums">{buy.payNow}</span>
                      </p>
                      {buy.discount > 0 ? (
                        <p className="mt-0.5 text-[13px] font-medium text-[#101314] tabular-nums">
                          {buy.cost} en total · ya tienes {buy.discount}
                        </p>
                      ) : !nextBack.discountAvailable ? (
                        <p className="mt-0.5 text-[13px] text-[#4A5658]">
                          sin descuento calculado
                        </p>
                      ) : null}
                      <p className="mt-0.5 text-[14px] text-[#4A5658]">{buy.reason}</p>
                    </div>
                  </div>
                ))}
              </div>
              {nextBack.urgentPivot && (
                <p className="w-full text-[14px] font-semibold text-[#B4232A]">
                  {nextBack.urgentPivot}
                </p>
              )}
            </div>
          </div>
        ) : (
          <div>
            <h2 className="font-display text-[36px] font-bold leading-none text-[#101314] sm:text-[40px]">
              Sigue farmeando: te faltan {nextBack.goldNeededForSpike.toLocaleString('es-ES')} de oro para {nextBack.spikeItemName}
            </h2>
          </div>
        )}
      </PrioritySlab>

      {/* Oro gigante + Daño enemigo AD/AP + Mayor amenaza */}
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#2C3437] pb-4">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 tabular-nums">
            <span className="font-display text-[56px] font-bold leading-none text-[#E9B949] md:text-[72px]">
              {nextBack.currentGold.toLocaleString('es-ES')} oro
            </span>
            <span className="text-[15px] text-[#9BA8A8]">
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
                className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#181D1F] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
              >
                +300 oro
              </button>
              <button
                type="button"
                onClick={() => onAdjustGold({ delta: 800 })}
                className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#181D1F] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
              >
                +800 oro
              </button>
              <button
                type="button"
                onClick={() => onAdjustGold({ gold: 1350 })}
                className="min-h-[36px] rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#9BA8A8] hover:text-[#E9EEEC]"
              >
                1350
              </button>
            </div>
          )}
        </div>

        {/* Barra de daño enemigo */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[14px] font-semibold tabular-nums">
            <span>
              <span className="text-[#F0803C]">AD {enemyDamageSplit.ad}%</span>
              <span className="mx-2 text-[#4A5658]">/</span>
              <span className="text-[#6AA8F7]">AP {enemyDamageSplit.ap}%</span>
            </span>
            <span className="text-[13px] font-normal text-[#9BA8A8]">
              {liveGame.activePlayer.championName} · Nv {liveGame.activePlayer.level} ·{' '}
              {liveGame.activePlayer.cs} CS ({liveGame.activePlayer.csPerMin}/min) · {formatClock(liveGame.gameTime)}
            </span>
          </div>
          <div className="flex h-3 overflow-hidden bg-[#181D1F]">
            <div className="bg-[#F0803C]" style={{ width: `${enemyDamageSplit.ad}%` }} />
            <div className="bg-[#6AA8F7]" style={{ width: `${enemyDamageSplit.ap}%` }} />
          </div>
        </div>

        {/* Mayor amenaza */}
        {topThreat && (
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#2C3437] pb-4">
            <div className="flex items-center gap-3">
              <img
                src={topThreat.iconUrl}
                alt={topThreat.championName}
                className="h-11 w-11 shrink-0 rounded-[4px] object-cover"
              />
              <div>
                <div className="flex flex-wrap items-center gap-2.5 tabular-nums">
                  <span className="text-[18px] font-semibold text-[#E9EEEC]">
                    {topThreat.championName}
                  </span>
                  <span className="text-[15px] text-[#9BA8A8]">{topThreat.kda}</span>
                  <span
                    className={`text-[13px] font-bold ${
                      topThreat.threatLevel === 'EXTREMA'
                        ? 'text-[#F0646A]'
                        : topThreat.threatLevel === 'ALTA'
                          ? 'text-[#F0803C]'
                          : 'text-[#9BA8A8]'
                    }`}
                  >
                    {topThreat.threatLevel}
                  </span>
                  <span
                    className={`text-[13px] font-semibold ${
                      topThreat.damageType === 'AP'
                        ? 'text-[#6AA8F7]'
                        : topThreat.damageType === 'AD'
                          ? 'text-[#F0803C]'
                          : 'text-[#9BA8A8]'
                    }`}
                  >
                    {topThreat.damageType}
                  </span>
                </div>
                <p className="text-[13px] text-[#9BA8A8]">{topThreat.reason}</p>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {topThreat.keyItems.map((it, idx) => (
                <img
                  key={`${it.itemId}-${idx}`}
                  src={it.iconUrl}
                  alt={it.name}
                  title={it.name}
                  className="h-8 w-8 rounded-[4px] bg-[#181D1F] object-cover"
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* === DEBAJO DEL PLIEGUE === */}
      <div className="grid gap-10 pt-2 lg:grid-cols-12">
        <section className="space-y-4 lg:col-span-7" aria-label="Otras amenazas y alertas">
          {(antiHealNeeded || penetrationNeeded) && (
            <div className="space-y-2">
              {antiHealNeeded && (
                <p className="border-l-2 border-[#E9B949] pl-3 text-[14px] text-[#E9EEEC]">
                  <strong>Cortacuras:</strong> {antiHealReason}
                </p>
              )}
              {penetrationNeeded && (
                <p className="border-l-2 border-[#6AA8F7] pl-3 text-[14px] text-[#E9EEEC]">
                  <strong>Penetración:</strong> {penetrationReason}
                </p>
              )}
            </div>
          )}

          <div>
            <h3 className="mb-2 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
              Resto del equipo enemigo
            </h3>
            <ul className="divide-y divide-[#2C3437]">
              {otherThreats.map((t) => (
                <li
                  key={t.championName}
                  className="flex flex-wrap items-center justify-between gap-3 py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <img
                      src={t.iconUrl}
                      alt={t.championName}
                      className="h-9 w-9 rounded-[4px] object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-2 tabular-nums">
                        <span className="text-[15px] font-semibold text-[#E9EEEC]">
                          {t.championName}
                        </span>
                        <span className="text-[14px] text-[#9BA8A8]">{t.kda}</span>
                        <span
                          className={`text-[13px] font-medium ${
                            t.damageType === 'AP'
                              ? 'text-[#6AA8F7]'
                              : t.damageType === 'AD'
                                ? 'text-[#F0803C]'
                                : 'text-[#9BA8A8]'
                          }`}
                        >
                          {t.damageType}
                        </span>
                      </div>
                      <p className="text-[13px] text-[#9BA8A8]">{t.reason}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    {t.keyItems.map((it, idx) => (
                      <img
                        key={`${it.itemId}-${idx}`}
                        src={it.iconUrl}
                        alt={it.name}
                        title={it.name}
                        className="h-7 w-7 rounded-[4px] bg-[#181D1F] object-cover"
                      />
                    ))}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section className="space-y-6 lg:col-span-5" aria-label="Ruta de ítems y misión">
          <div>
            <h3 className="mb-2 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
              Tu misión en vivo
            </h3>
            <p className="text-[15px] font-semibold text-[#E9EEEC]">
              {activeMissionProgress.title}
            </p>
            <div className="mt-1 flex items-baseline justify-between gap-2 tabular-nums">
              <span
                className={`font-display text-[36px] font-bold leading-none ${
                  activeMissionProgress.onTrack ? 'text-[#58BD90]' : 'text-[#F0646A]'
                }`}
              >
                {activeMissionProgress.current} / {activeMissionProgress.target}
              </span>
              <span className="text-[13px] text-[#9BA8A8]">
                {activeMissionProgress.statusText}
              </span>
            </div>
          </div>

          <div>
            <h3 className="mb-2 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
              Ruta adaptativa
            </h3>
            <ul className="divide-y divide-[#2C3437]">
              {adaptiveItemOrder.map((slot) => (
                <li
                  key={slot.slot}
                  className={`flex items-center gap-3 py-2 ${
                    slot.status === 'owned' ? 'opacity-60' : ''
                  }`}
                >
                  <img
                    src={slot.iconUrl}
                    alt={slot.name}
                    className="h-9 w-9 shrink-0 rounded-[4px] bg-[#181D1F] object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[15px] font-semibold text-[#E9EEEC]">
                      {slot.name}
                      {slot.pivoted && (
                        <span className="ml-2 text-[13px] font-normal text-[#E9B949]">
                          pivote
                        </span>
                      )}
                    </p>
                    <p className="truncate text-[13px] text-[#9BA8A8]">{slot.reason}</p>
                  </div>
                  <span className="shrink-0 text-[13px] text-[#9BA8A8] tabular-nums">
                    {slot.status === 'owned'
                      ? 'Comprado'
                      : slot.discount > 0
                        ? `${slot.payNow} (${slot.cost})`
                        : `${slot.payNow}`}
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

import type { Gameplan30s, ScoutPlayerCard } from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';
import { SkillOrderMatrix } from './SkillOrderMatrix';

interface GameplanViewProps {
  gameplan: Gameplan30s | null;
}

const ROLE_SHORT: Record<string, string> = {
  TOP: 'TOP',
  JUNGLE: 'JG',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUP',
};

function dmgColor(type: 'AD' | 'AP' | 'MIXED'): string {
  if (type === 'AP') return 'text-[#38BDF8]';
  if (type === 'AD') return 'text-[#F97316]';
  return 'text-[#E9B949]';
}

function ScoutRow({ card, side }: { card: ScoutPlayerCard; side: 'ally' | 'enemy' }) {
  const isPlayer = Boolean(card.isPlayer);
  const isOpponent = Boolean(card.isLaneOpponent);
  const borderClass = isPlayer
    ? 'border-[#22D3EE]/70 bg-[#0D1E2E]/95'
    : isOpponent
      ? 'border-[#FB7185]/70 bg-[#23121E]/92'
      : side === 'ally'
        ? 'border-[#1B2A3E] bg-[#0B1422]/90'
        : 'border-[#2A1E2B] bg-[#140F1A]/90';

  return (
    <div className={`rounded-[2px] border p-3 transition ${borderClass}`}>
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          {card.iconUrl ? (
            <img
              src={card.iconUrl}
              alt={card.championName}
              className={`h-11 w-11 shrink-0 rounded-[2px] border object-cover ${
                isPlayer ? 'border-[#22D3EE]' : isOpponent ? 'border-[#FB7185]' : 'border-[#1B2A3E]'
              }`}
            />
          ) : (
            <div className="h-11 w-11 shrink-0 rounded-[2px] bg-[#101927]" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
                {ROLE_SHORT[card.role] || card.role || '—'}
              </span>
              <span className="truncate text-[15px] font-bold text-[#F0F6FC]">
                {card.championName}
              </span>
              <span className={`text-[10px] font-bold uppercase ${dmgColor(card.damageType)}`}>
                {card.damageType}
              </span>
            </div>
            <p className="truncate text-[12px] text-[#94ADC7] tabular-nums">
              {card.summonerName ? `${card.summonerName} · ` : ''}
              {card.statText}
            </p>
          </div>
        </div>

        <span
          className={`shrink-0 rounded-[2px] px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.05em] ${
            isPlayer
              ? 'bg-[#22D3EE] text-[#050910]'
              : isOpponent
                ? 'bg-[#FB7185] text-[#050910]'
                : card.threatLevel === 'ALTA'
                  ? 'bg-[#F97316]/20 text-[#F97316] border border-[#F97316]/50'
                  : card.hiddenByZen
                    ? 'bg-[#101927] text-[#22D3EE] border border-[#22D3EE]/35'
                    : card.tag === 'Buen momento'
                      ? 'bg-[#34D399]/18 text-[#34D399] border border-[#34D399]/40'
                      : 'bg-[#101927] text-[#8BA0B8] border border-[#1B2A3E]'
          }`}
        >
          {card.tag}
        </span>
      </div>

      <div className="mt-2 space-y-1 border-t border-[#1B2A3E]/80 pt-2 text-[12px]">
        {card.tacticalTags && card.tacticalTags.length > 0 && (
          <div className="mb-1.5 flex flex-wrap gap-1">
            {card.tacticalTags.map((t, idx) => (
              <span
                key={`${t.label}-${idx}`}
                className={`rounded-[2px] border px-1.5 py-0 text-[9.5px] font-bold uppercase tracking-[0.04em] ${
                  t.tone === 'good'
                    ? 'border-[#34D399]/50 bg-[#34D399]/12 text-[#34D399]'
                    : t.tone === 'warn'
                      ? 'border-[#FB7185]/50 bg-[#FB7185]/12 text-[#FB7185]'
                      : 'border-[#22D3EE]/45 bg-[#22D3EE]/10 text-[#22D3EE]'
                }`}
              >
                {t.label}
              </span>
            ))}
          </div>
        )}
        <p className="text-[#94ADC7]">
          <span className="font-semibold text-[#E9B949]">Pico:</span> {card.powerspike}
        </p>
        {card.keyThreat && (
          <p className="text-[#FB7185]">
            <span className="font-semibold">Amenaza:</span> {card.keyThreat}
          </p>
        )}
        {card.tip && (
          <p className="text-[#C9D7E8]">{card.tip}</p>
        )}
      </div>
    </div>
  );
}

export function GameplanView({ gameplan }: GameplanViewProps) {
  if (!gameplan) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="Plan y Pantalla de Carga">
          <h2 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[42px]">
            Plan de 30 segundos en espera
          </h2>
          <p className="mt-2 text-[15px] text-[#94ADC7]">
            Se activa automáticamente al confirmarse los campeones de la partida con el Scouting 5v5 completo de tu equipo y tus rivales.
          </p>
        </PrioritySlab>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Splash dual de ambos campeones enfrentados */}
      <ChampionSplash
        championKey={gameplan.playerChampionKey}
        secondaryChampionKey={gameplan.enemyChampionKey}
        heightClass="h-[210px] sm:h-[245px]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-[#94ADC7]">
              Plan de línea · Parche {gameplan.patch}
              {gameplan.enemyLaner && gameplan.enemyLanerConfidence === 'likely' && (
                <span className="ml-2 font-semibold text-[#E9B949]">· Rival probable</span>
              )}
            </p>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#F0F6FC] sm:text-[56px]">
              {gameplan.playerChampion}
              {gameplan.enemyLaner && (
                <>
                  <span className="mx-2 text-[#22D3EE]">vs</span>
                  {gameplan.enemyLaner}
                </>
              )}
            </h2>
          </div>
          <span className="rounded-[2px] border border-[#22D3EE]/40 bg-[#0A1320]/90 px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.06em] text-[#22D3EE]">
            Modo Zen {gameplan.zenModeActive ? 'ON' : 'OFF'}
          </span>
        </div>
      </ChampionSplash>

      {/* La Losa (única): la regla de línea */}
      <PrioritySlab label="Tu regla de línea">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
              Cómo jugarlo
            </p>
            <p className="mt-1.5 text-[16px] font-semibold leading-snug text-[#F0F6FC]">
              {gameplan.laneBriefing.playTip}
            </p>
          </div>
          <div className="border-t border-[#1B2A3E] pt-4 md:border-l md:border-t-0 md:pl-5 md:pt-0">
            <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#E9B949]">
              Cómo enfrentarlo
            </p>
            <p className="mt-1.5 text-[16px] font-semibold leading-snug text-[#F0F6FC]">
              {gameplan.laneBriefing.tradeRule}
            </p>
          </div>
        </div>
      </PrioritySlab>

      {/* Orden compacto de habilidades */}
      <SkillOrderMatrix championName={gameplan.playerChampion} compact />

      {/* === SCOUTING 5v5 DE PANTALLA DE CARGA === */}
      {gameplan.scoutingBoard && (
        <section aria-label="Scouting 5v5 de pantalla de carga" className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1B2A3E] pb-2">
            <h3 className="text-[16px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
              Scouting 5v5 · Pantalla de Carga
            </h3>
            <span className="text-[12px] text-[#8BA0B8]">
              Estadísticas tuyas, de tu equipo y contrincantes
            </span>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2.5">
              <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
                Tu equipo ({gameplan.scoutingBoard.allies.length})
              </p>
              {gameplan.scoutingBoard.allies.map((a, idx) => (
                <ScoutRow key={`ally-${a.championName}-${idx}`} card={a} side="ally" />
              ))}
            </div>
            <div className="space-y-2.5">
              <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-[#FB7185]">
                Equipo rival ({gameplan.scoutingBoard.enemies.length})
              </p>
              {gameplan.scoutingBoard.enemies.map((e, idx) => (
                <ScoutRow key={`enemy-${e.championName}-${idx}`} card={e} side="enemy" />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Detalles tácticos */}
      <div className="grid gap-4 md:grid-cols-3">
        <section className="hex-panel space-y-3 rounded-[2px] border-t-2 border-t-[#22D3EE] p-4">
          <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
            Powerspikes y amenaza
          </h3>
          <div className="space-y-2.5 text-[14px]">
            <div>
              <p className="text-[12px] text-[#8BA0B8]">Tu pico</p>
              <p className="font-semibold text-[#F0F6FC]">{gameplan.laneBriefing.powerspike}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#8BA0B8]">Pico del rival</p>
              <p className="font-semibold text-[#F0F6FC]">{gameplan.laneBriefing.enemyPowerspike}</p>
            </div>
            <div>
              <p className="text-[12px] text-[#8BA0B8]">Habilidad clave</p>
              <p className="font-bold text-[#FB7185]">{gameplan.laneBriefing.keyThreat}</p>
            </div>
          </div>
        </section>

        <section className="hex-panel space-y-3 rounded-[2px] border-t-2 border-t-[#E9B949] p-4">
          {gameplan.compIdentity ? (
            (() => {
              const ci = gameplan.compIdentity;
              const edgeLabel =
                Math.abs(ci.edge) < 2
                  ? 'Emparejamiento parejo'
                  : ci.edge > 4
                    ? 'Ventaja clara de estilo aliada'
                    : ci.edge >= 2
                      ? 'Ligera ventaja de estilo aliada'
                      : ci.edge < -4
                        ? 'Ventaja clara de estilo rival'
                        : 'Ligera ventaja de estilo rival';
              const clockLabel =
                ci.clock === 'favors_ally'
                  ? 'El reloj te favorece'
                  : ci.clock === 'favors_enemy'
                    ? 'El reloj favorece al rival'
                    : 'Curva equilibrada';
              const clockClass =
                ci.clock === 'favors_ally'
                  ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#34D399]'
                  : ci.clock === 'favors_enemy'
                    ? 'border-[#FB7185]/50 bg-[#FB7185]/15 text-[#FB7185]'
                    : 'border-[#E9B949]/40 bg-[#E9B949]/10 text-[#E9B949]';
              const phases: { label: string; ally: number; enemy: number }[] = [
                { label: 'Early', ally: ci.ally.curve.early, enemy: ci.enemy.curve.early },
                { label: 'Mid', ally: ci.ally.curve.mid, enemy: ci.enemy.curve.mid },
                { label: 'Late', ally: ci.ally.curve.late, enemy: ci.enemy.curve.late },
              ];
              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                      Guerra de composiciones
                    </h3>
                    {ci.confidence === 'low' && (
                      <span className="rounded-[2px] border border-[#E9B949]/40 bg-[#E9B949]/12 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#E9B949]">
                        Estimado
                      </span>
                    )}
                  </div>
                  <p className="font-display text-[28px] font-bold leading-tight text-[#F0F6FC]">
                    {ci.headline}
                  </p>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#94ADC7]">{edgeLabel}</span>
                    <span className={`rounded-[2px] border px-1.5 py-0.5 text-[10.5px] font-bold ${clockClass}`}>
                      {clockLabel}
                    </span>
                  </div>

                  {/* Reloj de escalado */}
                  <div className="space-y-2 border-y border-[#1B2A3E] py-2.5">
                    {phases.map((p) => (
                      <div key={p.label} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
                          <span className="uppercase tracking-[0.06em] text-[#94ADC7]">
                            {p.label}
                          </span>
                          <span>
                            <span className="text-[#22D3EE]">{Math.round(p.ally)}</span>
                            <span className="mx-1 text-[#8BA0B8]">vs</span>
                            <span className="text-[#FB7185]">{Math.round(p.enemy)}</span>
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-1">
                          <div className="h-1.5 overflow-hidden rounded-[1px] bg-[#06090F]">
                            <div
                              className="h-full bg-[#22D3EE]"
                              style={{ width: `${Math.max(4, Math.min(100, p.ally))}%` }}
                            />
                          </div>
                          <div className="h-1.5 overflow-hidden rounded-[1px] bg-[#06090F]">
                            <div
                              className="h-full bg-[#FB7185]"
                              style={{ width: `${Math.max(4, Math.min(100, p.enemy))}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="space-y-1.5 text-[12.5px] leading-snug text-[#D6E2F0]">
                    <p>
                      <span className="font-bold text-[#22D3EE]">Early:</span> {ci.plan.early}
                    </p>
                    <p>
                      <span className="font-bold text-[#E9B949]">Mid:</span> {ci.plan.mid}
                    </p>
                    <p>
                      <span className="font-bold text-[#34D399]">Cierre:</span> {ci.plan.close}
                    </p>
                  </div>
                </>
              );
            })()
          ) : (
            <>
              <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                Condición de victoria
              </h3>
              <p className="font-display text-[32px] font-bold leading-none text-[#F0F6FC]">
                {gameplan.teamWinCondition.headline}
              </p>
              <p className="text-[12px] font-semibold text-[#94ADC7]">
                Tú: {gameplan.teamWinCondition.allyStyle} · Rival: {gameplan.teamWinCondition.enemyStyle}
              </p>
              <p className="text-[14px] text-[#F0F6FC]">{gameplan.teamWinCondition.detail}</p>
            </>
          )}
        </section>

        <section className="hex-panel space-y-3 rounded-[2px] border-t-2 border-t-[#FB7185] p-4">
          <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#FB7185]">
            Alertas
          </h3>
          {gameplan.criticalAlerts.length === 0 ? (
            <p className="text-[14px] text-[#8BA0B8]">Sin alertas críticas detectadas.</p>
          ) : (
            <ul className="space-y-2.5">
              {gameplan.criticalAlerts.map((a, idx) => (
                <li
                  key={idx}
                  className={`border-l-2 pl-3 text-[13px] ${
                    a.severity === 'high' ? 'border-[#FB7185]' : 'border-[#E9B949]'
                  }`}
                >
                  <p className="font-bold text-[#F0F6FC]">{a.title}</p>
                  <p className="text-[#94ADC7]">{a.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}

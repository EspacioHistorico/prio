import type { Gameplan30s } from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';

interface GameplanViewProps {
  gameplan: Gameplan30s | null;
}

export function GameplanView({ gameplan }: GameplanViewProps) {
  if (!gameplan) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="Plan">
          <h2 className="font-display text-[36px] font-bold leading-none sm:text-[40px]">
            Plan de 30 segundos en espera
          </h2>
          <p className="mt-2 text-[15px] text-[#4A5658]">
            Se activa automáticamente al confirmarse los campeones de la partida.
          </p>
        </PrioritySlab>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Splash dual de ambos campeones enfrentados */}
      <ChampionSplash
        championKey={gameplan.playerChampionKey}
        secondaryChampionKey={gameplan.enemyChampionKey}
        heightClass="h-[220px] sm:h-[260px]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-[#9BA8A8]">
              Plan de línea · Parche {gameplan.patch}
              {gameplan.enemyLaner && gameplan.enemyLanerConfidence === 'likely' && (
                <span className="ml-2 text-[#E9B949]">· Rival probable</span>
              )}
            </p>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#E9EEEC] sm:text-[56px]">
              {gameplan.playerChampion}
              {gameplan.enemyLaner && (
                <>
                  <span className="mx-2 text-[#9BA8A8]">vs</span>
                  {gameplan.enemyLaner}
                </>
              )}
            </h2>
          </div>
          <span className="text-[13px] text-[#9BA8A8]">
            Modo Zen {gameplan.zenModeActive ? 'activo' : 'desactivado'}
          </span>
        </div>
      </ChampionSplash>

      {/* La Losa (única): la regla de línea */}
      <PrioritySlab label="Tu regla de línea">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <p className="text-[13px] font-semibold text-[#4A5658]">Cómo jugarlo</p>
            <p className="mt-1 text-[16px] font-semibold leading-snug text-[#101314]">
              {gameplan.laneBriefing.playTip}
            </p>
          </div>
          <div>
            <p className="text-[13px] font-semibold text-[#4A5658]">Cómo enfrentarlo</p>
            <p className="mt-1 text-[16px] font-semibold leading-snug text-[#101314]">
              {gameplan.laneBriefing.tradeRule}
            </p>
          </div>
        </div>
      </PrioritySlab>

      {/* Detalles tácticos */}
      <div className="grid gap-8 md:grid-cols-3">
        <section className="space-y-3 border-t border-[#2C3437] pt-4">
          <h3 className="text-[18px] font-semibold text-[#E9EEEC]">Powerspikes y amenaza</h3>
          <div className="space-y-2.5 text-[15px]">
            <div>
              <p className="text-[13px] text-[#9BA8A8]">Tu pico</p>
              <p className="text-[#E9EEEC]">{gameplan.laneBriefing.powerspike}</p>
            </div>
            <div>
              <p className="text-[13px] text-[#9BA8A8]">Pico del rival</p>
              <p className="text-[#E9EEEC]">{gameplan.laneBriefing.enemyPowerspike}</p>
            </div>
            <div>
              <p className="text-[13px] text-[#9BA8A8]">Habilidad clave</p>
              <p className="font-semibold text-[#F0646A]">{gameplan.laneBriefing.keyThreat}</p>
            </div>
          </div>
        </section>

        <section className="space-y-3 border-t border-[#2C3437] pt-4">
          <h3 className="text-[18px] font-semibold text-[#E9EEEC]">Condición de victoria</h3>
          <p className="font-display text-[32px] font-bold leading-none text-[#E9EEEC]">
            {gameplan.teamWinCondition.headline}
          </p>
          <p className="text-[13px] text-[#9BA8A8]">
            Tú: {gameplan.teamWinCondition.allyStyle} · Rival: {gameplan.teamWinCondition.enemyStyle}
          </p>
          <p className="text-[15px] text-[#E9EEEC]">{gameplan.teamWinCondition.detail}</p>
        </section>

        <section className="space-y-3 border-t border-[#2C3437] pt-4">
          <h3 className="text-[18px] font-semibold text-[#E9EEEC]">Alertas</h3>
          {gameplan.criticalAlerts.length === 0 ? (
            <p className="text-[15px] text-[#9BA8A8]">Sin alertas críticas detectadas.</p>
          ) : (
            <ul className="space-y-2.5">
              {gameplan.criticalAlerts.map((a, idx) => (
                <li
                  key={idx}
                  className={`border-l-2 pl-3 text-[14px] ${
                    a.severity === 'high' ? 'border-[#F0646A]' : 'border-[#E9B949]'
                  }`}
                >
                  <p className="font-semibold text-[#E9EEEC]">{a.title}</p>
                  <p className="text-[#9BA8A8]">{a.detail}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      {/* Equipo filtrado por Modo Zen */}
      <section className="border-t border-[#2C3437] pt-4" aria-label="Tu equipo">
        <h3 className="mb-3 text-[18px] font-semibold text-[#E9EEEC]">
          Tu equipo
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {gameplan.zenFilteredAllies.map((a, idx) => (
            <div key={`${a.championName}-${idx}`} className="flex items-center gap-3 py-1.5">
              {a.iconUrl ? (
                <img
                  src={a.iconUrl}
                  alt={a.championName}
                  className="h-9 w-9 shrink-0 rounded-[4px] object-cover"
                />
              ) : (
                <div className="h-9 w-9 shrink-0 rounded-[4px] bg-[#181D1F]" />
              )}
              <div className="min-w-0">
                <p className="truncate text-[15px] font-semibold text-[#E9EEEC]">
                  {a.championName}
                </p>
                <p className="truncate text-[13px] text-[#9BA8A8]">{a.statText}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

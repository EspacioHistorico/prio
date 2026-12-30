import { useEffect, useState } from 'react';
import type {
  ChampSelectState,
  DraftAnalysisResult,
  RunePagePayload,
} from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';

interface DraftViewProps {
  champSelect: ChampSelectState | null;
  draftAnalysis: DraftAnalysisResult | null;
  zenMode: boolean;
  onImportRunes: (runePage: RunePagePayload) => void;
  onSelectVariant?: (championId: number, variantId: string) => void;
  onSyncPool?: () => void;
  lcuConnected?: boolean;
  summonerDisplay?: string;
  clientPhase?: string;
  topMasteryChampions?: string[];
  busy: boolean;
}

export function DraftView({
  champSelect,
  draftAnalysis,
  zenMode,
  onImportRunes,
  onSelectVariant,
  onSyncPool,
  lcuConnected,
  summonerDisplay,
  clientPhase,
  topMasteryChampions,
  busy,
}: DraftViewProps) {
  const [remainingSec, setRemainingSec] = useState<number | null>(null);

  useEffect(() => {
    const endsAt = champSelect?.timerEndsAt;
    if (!endsAt) {
      setRemainingSec(champSelect?.timerRemainingSec ?? null);
      return;
    }
    const update = () => {
      const diff = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000));
      setRemainingSec(diff);
    };
    update();
    const id = setInterval(update, 500);
    return () => clearInterval(id);
  }, [champSelect?.timerEndsAt, champSelect?.timerRemainingSec]);

  if (
    !champSelect ||
    !draftAnalysis ||
    (!draftAnalysis.lockedPick && draftAnalysis.recommendations.length === 0)
  ) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="Draft">
          <h2 className="font-display text-[36px] font-bold leading-none sm:text-[40px]">
            {lcuConnected && summonerDisplay
              ? `${summonerDisplay} · Esperando Champ Select`
              : 'Esperando selección de campeón'}
          </h2>
          <p className="mt-2 text-[15px] text-[#4A5658]">
            {lcuConnected
              ? `Cliente conectado (fase: ${clientPhase || 'Lobby'}). Al entrar a Champ Select, Prio sugerirá tus 3 mejores opciones con runas listas.`
              : 'Al entrar a Champ Select en LoL, Prio analizará la composición y sugerirá 3 opciones de tu pool.'}
          </p>
          {lcuConnected && topMasteryChampions && topMasteryChampions.length > 0 && onSyncPool && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <p className="text-[14px] text-[#4A5658]">
                Tus campeones con más maestría:{' '}
                <strong className="text-[#101314]">{topMasteryChampions.join(', ')}</strong>
              </p>
              <button
                type="button"
                onClick={onSyncPool}
                disabled={busy}
                className="min-h-[38px] rounded-[4px] bg-[#101314] px-4 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437] disabled:opacity-50"
              >
                Sincronizar mis mains
              </button>
            </div>
          )}
        </PrioritySlab>
      </div>
    );
  }

  const { compAnalysis, recommendations, lockedPick } = draftAnalysis;
  const topPick = lockedPick ?? recommendations[0];
  const isLockedSlab = Boolean(lockedPick);
  const alternatives = lockedPick
    ? recommendations.filter((r) => r.champId !== lockedPick.champId)
    : recommendations.slice(1);

  const renderPersonal = (rec: typeof topPick, onSlab: boolean) => {
    if (!rec.personal) return null;
    if (zenMode && rec.personal.losses > rec.personal.wins) return null;
    return (
      <span className={`tabular-nums ${onSlab ? 'text-[#4A5658]' : 'text-[#9BA8A8]'}`}>
        Tu récord: {rec.personal.wins}–{rec.personal.losses}
        {rec.personal.games >= 5 && rec.personal.winrate !== null
          ? ` (${Math.round(rec.personal.winrate * 100)}%)`
          : ''}
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Splash del campeón fijado o pick #1 */}
      <ChampionSplash championKey={topPick.championKey} heightClass="h-[190px] sm:h-[230px]">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[13px] text-[#9BA8A8] tabular-nums">
              Rol {champSelect.playerRole}
              {remainingSec !== null && remainingSec > 0 ? ` · ${remainingSec}s` : ''}
            </p>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#E9EEEC] sm:text-[52px]">
              {isLockedSlab ? topPick.champName : 'Draft sugerido'}
            </h2>
          </div>
          {champSelect.bans.length > 0 && (
            <p className="text-[13px] text-[#9BA8A8]">
              Baneados: {champSelect.bans.join(' · ')}
            </p>
          )}
        </div>
      </ChampionSplash>

      {/* La Losa (única): Campeón fijado o Sugerencia 1 */}
      <PrioritySlab label={isLockedSlab ? 'Campeón fijado' : 'Sugerencia 1'}>
        <div className="flex flex-wrap items-center justify-between gap-5">
          <div className="flex min-w-0 items-start gap-4">
            <img
              src={topPick.iconUrl}
              alt={topPick.champName}
              className="h-16 w-16 shrink-0 rounded-[4px] object-cover"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-3">
                <h3 className="font-display text-[40px] font-bold leading-none text-[#101314]">
                  {topPick.champName}
                </h3>
                <span className="text-[15px] font-semibold text-[#4A5658] tabular-nums">
                  encaje {topPick.score}/100
                </span>
                {topPick.coverage !== 'curated' && (
                  <span className="text-[13px] font-medium text-[#4A5658]">
                    {topPick.coverage === 'base' ? 'Guía base' : 'Estimado'}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[15px] text-[#101314]">{topPick.rationale}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                <span className="font-medium text-[#4A5658]">
                  {topPick.runePage.keystoneName} · {topPick.runePage.secondaryName}
                </span>
                {renderPersonal(topPick, true)}
              </div>
              {topPick.variants.length > 1 && onSelectVariant && (
                <div className="mt-3 flex flex-wrap gap-2">
                  {topPick.variants.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => onSelectVariant(topPick.champId, v.id)}
                      className={`min-h-[36px] rounded-[4px] border px-3 text-[13px] font-semibold transition ${
                        topPick.variantId === v.id
                          ? 'border-[#101314] bg-[#101314] text-[#E9EEEC]'
                          : 'border-[#4A5658]/50 bg-transparent text-[#101314] hover:border-[#101314]'
                      }`}
                    >
                      {v.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onImportRunes(topPick.runePage)}
            disabled={busy}
            className="min-h-[40px] shrink-0 rounded-[4px] bg-[#101314] px-5 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437] disabled:opacity-50"
          >
            Importar runas
          </button>
        </div>
      </PrioritySlab>

      {/* Otras 2 alternativas con el mismo nivel de detalle */}
      {alternatives.length > 0 && (
        <section aria-label="Otras opciones">
          <h3 className="mb-3 border-b border-[#2C3437] pb-2 text-[18px] font-semibold text-[#E9EEEC]">
            Otras opciones
          </h3>
          <div className="divide-y divide-[#2C3437]">
            {alternatives.map((rec, idx) => (
              <div
                key={rec.champName}
                className="flex flex-wrap items-center justify-between gap-4 py-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <img
                    src={rec.iconUrl}
                    alt={rec.champName}
                    className="h-12 w-12 shrink-0 rounded-[4px] object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-[14px] text-[#9BA8A8] tabular-nums">#{idx + 2}</span>
                      <span className="text-[18px] font-semibold text-[#E9EEEC]">{rec.champName}</span>
                      <span className="text-[14px] text-[#9BA8A8] tabular-nums">
                        encaje {rec.score}/100
                      </span>
                      {rec.coverage !== 'curated' && (
                        <span className="text-[13px] text-[#9BA8A8]">
                          {rec.coverage === 'base' ? 'Guía base' : 'Estimado'}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[15px] text-[#E9EEEC]">{rec.rationale}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-[#9BA8A8]">
                      <span>
                        {rec.runePage.keystoneName} · {rec.runePage.secondaryName}
                      </span>
                      {renderPersonal(rec, false)}
                    </div>
                    {rec.variants.length > 1 && onSelectVariant && (
                      <div className="mt-2.5 flex flex-wrap gap-2">
                        {rec.variants.map((v) => (
                          <button
                            key={v.id}
                            type="button"
                            onClick={() => onSelectVariant(rec.champId, v.id)}
                            className={`min-h-[36px] rounded-[4px] border px-3 text-[13px] font-semibold transition ${
                              rec.variantId === v.id
                                ? 'border-[#E9EEEC] bg-[#181D1F] text-[#E9EEEC]'
                                : 'border-[#2C3437] text-[#9BA8A8] hover:text-[#E9EEEC]'
                            }`}
                          >
                            {v.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => onImportRunes(rec.runePage)}
                  disabled={busy}
                  className="min-h-[38px] shrink-0 rounded-[4px] border border-[#2C3437] bg-[#181D1F] px-4 text-[14px] font-semibold text-[#E9EEEC] transition hover:border-[#9BA8A8] disabled:opacity-50"
                >
                  Importar runas
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Franja de composición */}
      <section className="space-y-4 border-t border-[#2C3437] pt-5" aria-label="Composición del equipo">
        <div className="grid gap-6 md:grid-cols-4">
          <div>
            <div className="mb-1.5 flex justify-between text-[13px] font-semibold tabular-nums">
              <span className="text-[#F0803C]">AD {compAnalysis.adPct}%</span>
              <span className="text-[#6AA8F7]">AP {compAnalysis.apPct}%</span>
            </div>
            <div className="flex h-2 overflow-hidden bg-[#181D1F]">
              <div className="bg-[#F0803C]" style={{ width: `${compAnalysis.adPct}%` }} />
              <div className="bg-[#6AA8F7]" style={{ width: `${compAnalysis.apPct}%` }} />
            </div>
          </div>
          <StatLine label="Frontline" value={`${compAnalysis.frontlineScore}/100`} />
          <StatLine label="Control (CC)" value={`${compAnalysis.ccScore}/100`} />
          <StatLine label="Escalado" value={`${compAnalysis.scalingScore}/100`} />
        </div>

        {compAnalysis.warnings.length > 0 && (
          <ul className="space-y-1.5 text-[14px] text-[#E9EEEC]">
            {compAnalysis.warnings.map((w, i) => (
              <li key={i} className="border-l-2 border-[#F0803C] pl-3">
                {w}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function StatLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between border-b border-[#2C3437] pb-1.5">
      <span className="text-[13px] text-[#9BA8A8]">{label}</span>
      <span className="text-[15px] font-semibold text-[#E9EEEC] tabular-nums">{value}</span>
    </div>
  );
}

import { AlertTriangle, CheckCircle2, Shield, Sparkles, Swords } from 'lucide-react';
import type {
  ChampSelectState,
  DraftAnalysisResult,
  RunePagePayload,
} from '../../../shared/types';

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
  if (!champSelect || !draftAnalysis) {
    return (
      <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-8 text-center">
        <Swords className="mx-auto mb-3 h-10 w-10 text-[#0AC8B9]/70" />
        <h2 className="text-lg font-bold text-white">
          {lcuConnected && summonerDisplay
            ? `${summonerDisplay} · Esperando Champ Select`
            : 'Esperando Champ Select en LoL'}
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-slate-400">
          {lcuConnected
            ? `Cliente vinculado en vivo (fase actual: ${clientPhase || 'Lobby'}). Cuando entres a selección de campeón, Prio analizará tu composición y recomendará el Top 3 de tu champion pool.`
            : 'Cuando entres a selección de campeón en el cliente oficial, Prio analizará la composición y te recomendará el Top 3 de tu champion pool.'}
        </p>
        {lcuConnected && topMasteryChampions && topMasteryChampions.length > 0 && onSyncPool && (
          <div className="mt-5 flex flex-col items-center gap-2">
            <p className="text-xs text-slate-400">
              Tus campeones con más maestría:{' '}
              <strong className="text-[#C8AA6E]">{topMasteryChampions.join(', ')}</strong>
            </p>
            <button
              onClick={onSyncPool}
              disabled={busy}
              className="inline-flex items-center gap-2 rounded-lg border border-[#C8AA6E]/50 bg-[#C8AA6E]/15 px-4 py-2 text-xs font-bold text-[#C8AA6E] transition hover:bg-[#C8AA6E]/25 disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Sincronizar mis mains de LoL como Champion Pool
            </button>
          </div>
        )}
      </div>
    );
  }

  const { compAnalysis, recommendations, summary } = draftAnalysis;

  return (
    <div className="space-y-5">
      {/* Cabecera de resumen */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C8AA6E]/30 bg-gradient-to-r from-[#111827] to-[#131C2E] p-4">
        <div>
          <span className="text-[11px] font-bold uppercase tracking-wider text-[#C8AA6E]">
            Draft Inteligente · Rol {champSelect.playerRole}
          </span>
          <h2 className="mt-0.5 text-lg font-bold text-white">{summary}</h2>
        </div>
        {champSelect.bans.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-400">
            <span className="font-semibold text-slate-500">Bans:</span>
            {champSelect.bans.map((b) => (
              <span key={b} className="rounded border border-[#1F2937] bg-[#090D16] px-2 py-0.5 text-slate-300">
                {b}
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Grid principal: Selecciones + Balance de Composición */}
      <div className="grid gap-4 lg:grid-cols-3">
        {/* Equipo aliado */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#0AC8B9]">
            <Shield className="h-3.5 w-3.5" /> Tu Equipo
          </h3>
          <div className="space-y-2">
            {champSelect.allies.map((ally, i) => {
              const isNeg =
                (typeof ally.recentWinrate === 'number' && ally.recentWinrate < 49) ||
                (ally.streak ?? 0) <= -2;
              return (
                <div
                  key={`${ally.role}-${i}`}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${
                    ally.isPlayer
                      ? 'border-[#C8AA6E]/50 bg-[#C8AA6E]/10'
                      : 'border-[#1F2937] bg-[#090D16]/60'
                  }`}
                >
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {ally.isPlayer
                        ? 'TÚ (Eligiendo...)'
                        : ally.championName || 'Sin pickear'}
                    </p>
                    <p className="text-[11px] text-slate-400">{ally.role}</p>
                  </div>
                  {!ally.isPlayer && typeof ally.recentWinrate === 'number' && (
                    <span
                      className={`text-[11px] font-medium tabular-nums ${
                        zenMode && isNeg
                          ? 'text-[#0AC8B9]'
                          : ally.recentWinrate >= 55
                            ? 'text-emerald-400'
                            : isNeg
                              ? 'text-red-400'
                              : 'text-slate-400'
                      }`}
                    >
                      {zenMode && isNeg ? 'Zen ON' : `${ally.recentWinrate}% WR`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Análisis de Composición */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <h3 className="mb-3 text-xs font-bold uppercase tracking-wider text-[#C8AA6E]">
            Balance de tu Composición
          </h3>

          <div className="space-y-3">
            <div>
              <div className="mb-1 flex justify-between text-xs font-semibold tabular-nums">
                <span className="text-amber-400">AD {compAnalysis.adPct}%</span>
                <span className="text-sky-400">AP {compAnalysis.apPct}%</span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-full bg-[#090D16]">
                <div className="bg-amber-500 transition-all" style={{ width: `${compAnalysis.adPct}%` }} />
                <div className="bg-sky-400 transition-all" style={{ width: `${compAnalysis.apPct}%` }} />
              </div>
            </div>

            <MetricBar label="Frontline / Aguante" value={compAnalysis.frontlineScore} color="bg-emerald-500" />
            <MetricBar label="Control de Masas (CC)" value={compAnalysis.ccScore} color="bg-[#0AC8B9]" />
            <MetricBar label="Escalado Late-Game" value={compAnalysis.scalingScore} color="bg-[#C8AA6E]" />
          </div>

          {compAnalysis.warnings.length > 0 && (
            <div className="mt-4 space-y-2">
              {compAnalysis.warnings.map((w, idx) => (
                <div
                  key={idx}
                  className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-200"
                >
                  <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Equipo enemigo */}
        <div className="rounded-xl border border-[#1F2937] bg-[#111827] p-4">
          <h3 className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-red-400">
            <Swords className="h-3.5 w-3.5" /> Equipo Enemigo
          </h3>
          <div className="space-y-2">
            {champSelect.enemies.map((enemy, i) => (
              <div
                key={`${enemy.role}-${i}`}
                className="flex items-center justify-between rounded-lg border border-[#1F2937] bg-[#090D16]/60 px-3 py-2"
              >
                <div>
                  <p className="text-sm font-semibold text-white">
                    {enemy.championName || 'Oculto / Pendiente'}
                  </p>
                  <p className="text-[11px] text-slate-400">{enemy.role}</p>
                </div>
                <span className="rounded bg-red-500/10 px-2 py-0.5 text-[10px] font-semibold text-red-300">
                  Rival
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Top 3 Recomendaciones del pool */}
      <div>
        <h3 className="mb-3 flex items-center gap-2 text-sm font-bold text-white">
          <Sparkles className="h-4 w-4 text-[#C8AA6E]" />
          Top 3 Recomendados para esta Partida
        </h3>
        <div className="grid gap-4 md:grid-cols-3">
          {recommendations.map((rec, idx) => (
            <div
              key={rec.champName}
              className={`flex flex-col justify-between rounded-xl border p-4 transition ${
                idx === 0
                  ? 'border-[#C8AA6E]/60 bg-gradient-to-b from-[#171E2E] to-[#111827] shadow-lg shadow-[#C8AA6E]/5'
                  : 'border-[#1F2937] bg-[#111827]'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <img
                      src={rec.iconUrl}
                      alt={rec.champName}
                      className="h-12 w-12 rounded-lg border border-[#1F2937] object-cover"
                    />
                    <div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-extrabold text-[#C8AA6E]">#{idx + 1}</span>
                        <h4 className="text-base font-bold text-white">{rec.champName}</h4>
                      </div>
                      <p className="text-[11px] text-slate-400">{rec.teamNeedFilled}</p>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-xl font-black text-[#0AC8B9] tabular-nums">{rec.score}</div>
                    <div className="text-[10px] font-semibold text-slate-500">encaje /100</div>
                  </div>
                </div>

                {rec.personal && !(zenMode && rec.personal.losses > rec.personal.wins) && (
                  <p className="mt-2 text-[11px] font-semibold text-slate-300 tabular-nums">
                    Tu récord: {rec.personal.wins}–{rec.personal.losses}
                    {rec.personal.games >= 5 && rec.personal.winrate !== null
                      ? ` (${Math.round(rec.personal.winrate * 100)}%)`
                      : ''}
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className="rounded bg-[#0AC8B9]/15 px-2 py-0.5 text-[10px] font-semibold text-[#0AC8B9]">
                    {rec.winConditionTag}
                  </span>
                  <span className="rounded border border-[#1F2937] bg-[#090D16] px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                    {rec.inUserPool ? 'En tu Pool' : 'Sugerencia Extra'}
                  </span>
                  {rec.coverage !== 'curated' && (
                    <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-[10px] font-semibold text-slate-300">
                      {rec.coverage === 'base' ? 'Guía base' : 'Estimado'}
                    </span>
                  )}
                </div>

                {rec.variants.length > 1 && onSelectVariant && (
                  <div className="mt-3 flex gap-1.5">
                    {rec.variants.map((v) => (
                      <button
                        key={v.id}
                        type="button"
                        onClick={() => onSelectVariant(rec.champId, v.id)}
                        className={`rounded-md border px-2 py-1 text-[11px] font-semibold transition ${
                          rec.variantId === v.id
                            ? 'border-[#C8AA6E] bg-[#C8AA6E]/20 text-[#C8AA6E]'
                            : 'border-[#1F2937] bg-[#090D16] text-slate-400 hover:text-white'
                        }`}
                      >
                        {v.label}
                      </button>
                    ))}
                  </div>
                )}

                <p className="mt-3 text-xs leading-relaxed text-slate-300">{rec.rationale}</p>

                <div className="mt-3 rounded-lg border border-[#1F2937] bg-[#090D16]/70 p-2.5 text-[11px]">
                  <p className="font-semibold text-[#C8AA6E]">
                    {rec.runePage.keystoneName} · {rec.runePage.secondaryName}
                  </p>
                  <p className="mt-0.5 text-slate-400">{rec.runePage.reason}</p>
                </div>
              </div>

              <button
                onClick={() => onImportRunes(rec.runePage)}
                disabled={busy}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#C8AA6E] px-3 py-2 text-xs font-bold text-[#090D16] transition hover:bg-[#d8bc82] disabled:opacity-50"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                Importar Runas ({rec.runePage.keystoneName})
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function MetricBar({ label, value, color }: { label: string; value: number; color: string }) {
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="text-slate-300">{label}</span>
        <span className="font-semibold text-slate-200 tabular-nums">{value}/100</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-[#090D16]">
        <div className={`h-full transition-all ${color}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}

import { useEffect, useState } from 'react';
import { getChampionComboGuide } from '../../../shared/championCoaching';
import type {
  ChampSelectState,
  DraftAnalysisResult,
  FlashKey,
  ImportPartsConfig,
  LoadoutExecutionState,
  LoadoutPart,
  LoadoutPreview,
  Role,
  RunePagePayload,
} from '../../../shared/types';
import { ChampionSplash } from './ChampionSplash';
import { PrioritySlab } from './PrioritySlab';
import { RuneVisualPanel } from './RuneVisualPanel';
import { SkillOrderMatrix } from './SkillOrderMatrix';

interface DraftViewProps {
  champSelect: ChampSelectState | null;
  draftAnalysis: DraftAnalysisResult | null;
  zenMode: boolean;
  flashKey: FlashKey;
  autoImportOnLock: boolean;
  importParts: ImportPartsConfig;
  patchVersion: string;
  loadout: LoadoutExecutionState | null;
  onImportRunes: (runePage: RunePagePayload) => void;
  onPrepareLoadout: (parts: LoadoutPart[]) => void;
  onFetchLoadoutPreview: () => Promise<LoadoutPreview | null>;
  onChangeFlashKey: (key: 'D' | 'F') => void;
  onToggleAutoImportOnLock: () => void;
  onToggleImportPart: (part: LoadoutPart) => void;
  onSelectVariant?: (championId: number, variantId: string) => void;
  onSelectRole?: (role: Role) => void;
  onSelectEnemy?: (championId: number | null) => void;
  onImportSpells?: () => void;
  onSyncPool?: () => void;
  lcuConnected?: boolean;
  summonerDisplay?: string;
  clientPhase?: string;
  topMasteryChampions?: string[];
  busy: boolean;
}

const ROLE_LABEL: Record<Role, string> = {
  TOP: 'Top',
  JUNGLE: 'Jungla',
  MIDDLE: 'Mid',
  BOTTOM: 'ADC',
  UTILITY: 'Support',
};

export function DraftView({
  champSelect,
  draftAnalysis,
  zenMode,
  flashKey,
  autoImportOnLock,
  importParts,
  patchVersion,
  loadout,
  onImportRunes,
  onPrepareLoadout,
  onFetchLoadoutPreview,
  onChangeFlashKey,
  onToggleAutoImportOnLock,
  onToggleImportPart,
  onSelectVariant,
  onSelectRole,
  onSelectEnemy,
  onImportSpells,
  onSyncPool,
  lcuConnected,
  summonerDisplay,
  clientPhase,
  topMasteryChampions,
  busy,
}: DraftViewProps) {
  const [remainingSec, setRemainingSec] = useState<number | null>(null);
  const [preview, setPreview] = useState<LoadoutPreview | null>(null);
  const [roleFilter, setRoleFilter] = useState<'ALL' | 'AD' | 'AP' | 'CC'>('ALL');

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

  useEffect(() => {
    if (!champSelect || !draftAnalysis?.lockedPick) {
      setPreview(null);
      return;
    }
    let cancelled = false;
    void onFetchLoadoutPreview().then((p) => {
      if (!cancelled) setPreview(p);
    });
    return () => {
      cancelled = true;
    };
  }, [
    champSelect?.sessionKey,
    draftAnalysis?.lockedPick?.champId,
    draftAnalysis?.lockedPick?.variantId,
    flashKey,
    champSelect?.playerRole,
    champSelect?.enemies.length,
    onFetchLoadoutPreview,
  ]);

  if (
    !champSelect ||
    !draftAnalysis ||
    (!draftAnalysis.lockedPick && draftAnalysis.recommendations.length === 0)
  ) {
    return (
      <div className="space-y-6">
        <PrioritySlab label="Draft táctico">
          <h2 className="font-display text-[36px] font-bold leading-none text-[#F0F6FC] sm:text-[42px]">
            {lcuConnected && summonerDisplay
              ? `${summonerDisplay} · Esperando Champ Select`
              : 'Esperando selección de campeón'}
          </h2>
          <p className="mt-2 text-[15px] text-[#94ADC7]">
            {lcuConnected
              ? `Cliente conectado (fase: ${clientPhase || 'Lobby'}). Al entrar a Champ Select, Prio detectará tu rival, sugerirá counterpicks y cargará runas visuales, orden de habilidades y build completa.`
              : 'Al entrar a Champ Select en LoL, Prio analizará la composición, detectará tu rival de línea y te recomendará el mejor counterpick.'}
          </p>
          {lcuConnected && topMasteryChampions && topMasteryChampions.length > 0 && onSyncPool && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <p className="text-[14px] text-[#94ADC7]">
                Tus campeones con más maestría:{' '}
                <strong className="text-[#E9B949]">{topMasteryChampions.join(', ')}</strong>
              </p>
              <button
                type="button"
                onClick={onSyncPool}
                disabled={busy}
                className="hex-btn-primary min-h-[38px] rounded-[2px] px-4 text-[14px] disabled:opacity-50"
              >
                Sincronizar mis mains
              </button>
            </div>
          )}
        </PrioritySlab>
      </div>
    );
  }

  const { compAnalysis, enemyCompAnalysis, detectedEnemyLaner, recommendations, lockedPick } =
    draftAnalysis;
  const hoveredPick = draftAnalysis.hoveredPick ?? null;
  const topPick = lockedPick ?? hoveredPick ?? recommendations[0];
  const isLockedSlab = Boolean(lockedPick);
  const isHoveredSlab = Boolean(!lockedPick && hoveredPick);
  const alternatives = topPick
    ? recommendations.filter((r) => r.champId !== topPick.champId)
    : recommendations.slice(1);
  const subPhase = champSelect.subPhase;
  const pickedEnemies = champSelect.enemies.filter((e) => e.championId > 0 || Boolean(e.championName));
  const recommendedBans = draftAnalysis.recommendedBans || [];
  const showBansProminent = subPhase === 'PLANNING' || subPhase === 'BAN' || !subPhase;
  const showBansSection = recommendedBans.length > 0 && subPhase !== 'FINALIZATION';

  const renderPersonal = (rec: typeof topPick, onSlab: boolean) => {
    if (!rec.personal) return null;
    if (zenMode && rec.personal.losses > rec.personal.wins) return null;
    return (
      <span className={`tabular-nums ${onSlab ? 'text-[#94ADC7]' : 'text-[#8BA0B8]'}`}>
        Tu récord: {rec.personal.wins}–{rec.personal.losses}
        {rec.personal.games >= 5 && rec.personal.winrate !== null
          ? ` (${Math.round(rec.personal.winrate * 100)}%)`
          : ''}
      </span>
    );
  };

  return (
    <div className="space-y-5">
      {/* Splash del campeón fijado / sugerido VS Rival detectado */}
      <ChampionSplash
        championKey={topPick.championKey}
        secondaryChampionKey={detectedEnemyLaner?.championKey}
        heightClass="h-[190px] sm:h-[225px]"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] text-[#94ADC7] tabular-nums">
              <span className="font-semibold uppercase tracking-[0.08em] text-[#22D3EE]">Rol</span>
              {onSelectRole ? (
                <div
                  className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]/90"
                  role="group"
                  aria-label="Rol de partida"
                >
                  {([
                    ['TOP', 'Top'],
                    ['JUNGLE', 'Jungla'],
                    ['MIDDLE', 'Mid'],
                    ['BOTTOM', 'ADC'],
                    ['UTILITY', 'Support'],
                  ] as [Role, string][]).map(([r, label]) => {
                    const activeRole = (preview?.role || champSelect.playerRole) === r;
                    return (
                      <button
                        key={r}
                        type="button"
                        aria-pressed={activeRole}
                        onClick={() => onSelectRole(r)}
                        className={`min-h-[26px] px-2.5 text-[11px] font-bold uppercase tracking-[0.04em] transition ${
                          activeRole
                            ? 'bg-[#22D3EE] text-[#050910]'
                            : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <span>{champSelect.playerRole}</span>
              )}
              {remainingSec !== null && remainingSec > 0 ? (
                <span className="font-bold text-[#E9B949]">· {remainingSec}s</span>
              ) : null}
            </div>
            <h2 className="font-display text-[44px] font-bold leading-none text-[#F0F6FC] sm:text-[54px]">
              {topPick.champName}
              {detectedEnemyLaner && (
                <>
                  <span className="mx-2 text-[#22D3EE]">vs</span>
                  {detectedEnemyLaner.champName}
                </>
              )}
            </h2>
          </div>
          {champSelect.bans.length > 0 && (
            <p className="text-[12px] text-[#94ADC7]">
              Baneados: <span className="text-[#F0F6FC]">{champSelect.bans.join(' · ')}</span>
            </p>
          )}
        </div>
      </ChampionSplash>

      {/* Barra de fase de Ranked (turno de ban/pick) + Mejores Baneos */}
      {(champSelect.isMyTurn || subPhase === 'BAN' || subPhase === 'FINALIZATION') && (
        <div
          className={`flex flex-wrap items-center justify-between gap-2 rounded-[2px] border px-4 py-2 text-[12.5px] font-bold uppercase tracking-[0.06em] ${
            champSelect.isMyTurn && champSelect.myTurnType === 'ban'
              ? 'border-[#FB7185] bg-[#24101A] text-[#FB7185]'
              : champSelect.isMyTurn && champSelect.myTurnType === 'pick'
                ? 'border-[#22D3EE] bg-[#0B1E2E] text-[#22D3EE]'
                : subPhase === 'FINALIZATION'
                  ? 'border-[#34D399]/60 bg-[#0B1E1A] text-[#34D399]'
                  : 'border-[#E9B949]/60 bg-[#1B160C] text-[#E9B949]'
          }`}
        >
          <span>
            {champSelect.isMyTurn && champSelect.myTurnType === 'ban'
              ? '▲ ¡Tu turno de banear!'
              : champSelect.isMyTurn && champSelect.myTurnType === 'pick'
                ? '◆ ¡Tu turno de elegir campeón!'
                : subPhase === 'FINALIZATION'
                  ? '✓ Preparación final · Revisa runas y hechizos'
                  : 'Fase de baneo'}
          </span>
          {remainingSec !== null && remainingSec > 0 && (
            <span className="tabular-nums text-[#F0F6FC]">{remainingSec} s</span>
          )}
        </div>
      )}

      {showBansSection && (
        <section
          aria-label="Mejores baneos recomendados"
          className="hex-panel rounded-[2px] border-t-2 border-t-[#FB7185] p-3.5"
        >
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12.5px] font-bold uppercase tracking-[0.08em] text-[#FB7185]">
              Mejores baneos para {ROLE_LABEL[preview?.role || champSelect.playerRole]}
            </h3>
            <span className="text-[11px] text-[#94ADC7]">
              Counters directos a tu pick + amenazas del rol
            </span>
          </div>
          <div className={`grid gap-2 ${showBansProminent ? 'sm:grid-cols-2 lg:grid-cols-5' : 'grid-cols-2 sm:grid-cols-5'}`}>
            {recommendedBans.map((ban) => (
              <div
                key={ban.champId}
                className={`rounded-[2px] border p-2 ${
                  ban.tag === 'COUNTER A TU PICK'
                    ? 'border-[#FB7185]/60 bg-[#1A0D16]/90'
                    : 'border-[#1B2A3E] bg-[#0B121E]/90'
                }`}
              >
                <div className="flex items-center gap-2">
                  <img
                    src={ban.iconUrl}
                    alt={ban.champName}
                    className="h-8 w-8 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-bold text-[#F0F6FC]">{ban.champName}</p>
                    <p
                      className={`text-[9.5px] font-bold uppercase ${
                        ban.tag === 'COUNTER A TU PICK' ? 'text-[#FB7185]' : 'text-[#E9B949]'
                      }`}
                    >
                      {ban.tag === 'COUNTER A TU PICK' ? 'Counter' : 'Meta'}
                    </p>
                  </div>
                </div>
                {showBansProminent && (
                  <p className="mt-1.5 text-[11px] leading-snug text-[#94ADC7]">{ban.reason}</p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Selector manual de rival de línea (clave en Ranked donde LoL oculta roles rivales) */}
      {pickedEnemies.length > 0 && onSelectEnemy && (
        <div className="hex-panel flex flex-wrap items-center gap-2 rounded-[2px] px-3.5 py-2.5 text-[12px]">
          <span className="font-bold uppercase tracking-[0.08em] text-[#FB7185]">
            Rival de línea:
          </span>
          <button
            type="button"
            onClick={() => onSelectEnemy(null)}
            className={`rounded-[2px] border px-2 py-1 text-[11px] font-bold transition ${
              !draftAnalysis.enemyLanerManual
                ? 'border-[#22D3EE] bg-[#22D3EE] text-[#050910]'
                : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7] hover:text-[#F0F6FC]'
            }`}
          >
            Auto
          </button>
          {pickedEnemies.map((enemy, idx) => {
            const selected =
              Boolean(detectedEnemyLaner) &&
              ((enemy.championId > 0 && detectedEnemyLaner?.champId === enemy.championId) ||
                detectedEnemyLaner?.champName === enemy.championName);
            return (
              <button
                key={`vs-${enemy.championId || enemy.championName}-${idx}`}
                type="button"
                onClick={() => onSelectEnemy(enemy.championId > 0 ? enemy.championId : null)}
                className={`rounded-[2px] border px-2.5 py-1 text-[11.5px] font-bold transition ${
                  selected
                    ? 'border-[#FB7185] bg-[#FB7185] text-[#050910]'
                    : 'border-[#1E3048] bg-[#0B121E] text-[#D6E2F0] hover:border-[#FB7185]/60'
                }`}
              >
                vs {enemy.championName || `#${enemy.championId}`}
              </button>
            );
          })}
        </div>
      )}

      {/* La Losa (única): Pro Matchup Cockpit */}
      <PrioritySlab
        label={
          isLockedSlab
            ? detectedEnemyLaner
              ? `Campeón fijado · vs ${detectedEnemyLaner.champName}`
              : 'Campeón fijado'
            : isHoveredSlab
              ? detectedEnemyLaner
                ? `Tu preselección · vs ${detectedEnemyLaner.champName}`
                : 'Tu preselección (Hover)'
              : topPick.counterVs
                ? `Counterpick vs ${topPick.counterVs.enemyName}`
                : 'Sugerencia 1'
        }
      >
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex min-w-0 items-start gap-4">
            <img
              src={topPick.iconUrl}
              alt={topPick.champName}
              className="h-16 w-16 shrink-0 rounded-[3px] border border-[#22D3EE]/55 object-cover shadow-[0_0_16px_-4px_rgba(34,211,238,0.45)]"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h3 className="font-display text-[40px] font-bold leading-none text-[#F0F6FC]">
                  {topPick.champName}
                </h3>
                <span className="rounded-[2px] border border-[#E9B949]/50 bg-[#E9B949]/15 px-2 py-0.5 text-[12px] font-bold uppercase tracking-[0.06em] text-[#E9B949] tabular-nums">
                  Encaje {topPick.score}/100
                </span>
                {topPick.counterVs && (
                  <span className="rounded-[2px] border border-[#34D399]/60 bg-[#34D399]/15 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                    Counter vs {topPick.counterVs.enemyName}
                  </span>
                )}
              </div>
              <p className="mt-1.5 text-[14px] text-[#F0F6FC]">{topPick.rationale}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px]">
                <span className="font-semibold text-[#22D3EE]">
                  {topPick.runePage.keystoneName} · {topPick.runePage.secondaryName}
                </span>
                {renderPersonal(topPick, true)}
              </div>
            </div>
          </div>

          {isLockedSlab ? (
            <button
              type="button"
              onClick={() =>
                onPrepareLoadout(
                  (['runes', 'spells', 'itemSet'] as LoadoutPart[]).filter(
                    (p) => importParts[p]
                  )
                )
              }
              disabled={busy || (!importParts.runes && !importParts.spells && !importParts.itemSet)}
              className="hex-btn-primary min-h-[42px] shrink-0 rounded-[2px] px-5 text-[14px] disabled:opacity-50"
            >
              {busy
                ? 'Preparando...'
                : detectedEnemyLaner
                  ? `Aplicar Runas + Hechizos vs ${detectedEnemyLaner.champName}`
                  : 'Preparar partida'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onImportRunes(topPick.runePage)}
              disabled={busy}
              className="hex-btn-primary min-h-[42px] shrink-0 rounded-[2px] px-5 text-[14px] disabled:opacity-50"
            >
              Importar runas
            </button>
          )}
        </div>

        {/* === SELECTOR DE VARIANTES ESTILO BLITZ (AP / Setas / On-Hit / Riot En Vivo) === */}
        {topPick.variants.length > 1 && onSelectVariant && (
          <div
            className="mt-4 border-t border-[#1B2A3E] pt-3.5"
            role="group"
            aria-label="Variantes de build y runas"
          >
            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
                Builds disponibles · Elige tu estilo
              </span>
              <span className="rounded-[2px] border border-[#34D399]/50 bg-[#34D399]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                Meta Parche {topPick.buildPreview?.metaPatch || patchVersion}
              </span>
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {topPick.variants.map((v) => {
                const active = topPick.variantId === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => onSelectVariant(topPick.champId, v.id)}
                    className={`flex items-center justify-between gap-2.5 rounded-[2px] border px-3 py-2 text-left transition ${
                      active
                        ? 'border-[#22D3EE] bg-[#0B2234] shadow-[0_0_14px_-4px_rgba(34,211,238,0.45)]'
                        : 'border-[#1B2A3E] bg-[#070E18]/90 hover:border-[#22D3EE]/50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`truncate text-[12.5px] font-bold ${
                            active ? 'text-[#22D3EE]' : 'text-[#F0F6FC]'
                          }`}
                        >
                          {v.label}
                        </span>
                        {v.isLiveRiot && (
                          <span className="rounded-[2px] bg-[#E9B949]/20 px-1 py-0 text-[9px] font-bold uppercase text-[#E9B949]">
                            RIOT LIVE
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 truncate text-[11px] text-[#94ADC7]">
                        {v.runePage.keystoneName}
                        {v.playstyle ? ` · ${v.playstyle}` : ''}
                      </p>
                    </div>
                    {v.corePreview && v.corePreview.length > 0 && (
                      <div className="flex shrink-0 items-center gap-1">
                        {v.corePreview.slice(0, 2).map((it, idx) => (
                          <div key={`${v.id}-${it.itemId}`} className="flex items-center gap-0.5">
                            {idx > 0 && <span className="text-[9px] text-[#8BA0B8]">›</span>}
                            <img
                              src={it.iconUrl}
                              alt={it.name}
                              title={it.name}
                              className="h-6 w-6 rounded-[2px] border border-[#1B2A3E] bg-[#06090F] object-cover"
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* === PRO MATCHUP WORKBENCH (Runas Visuales | Build + Skill Order 1–18) === */}
        <div className="mt-4 grid gap-4 border-t border-[#1B2A3E] pt-4 lg:grid-cols-12">
          {/* Izquierda: Árbol visual de runas + Hechizos recomendados */}
          <div className="space-y-3 lg:col-span-6">
            <RuneVisualPanel runePage={topPick.runePage} />

            {topPick.recommendedSpells && (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-[2px] border border-[#22D3EE]/40 bg-[#070E18]/90 p-3">
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex shrink-0 items-center gap-2">
                    {[topPick.recommendedSpells.d, topPick.recommendedSpells.f].map((sp) => (
                      <div key={sp.key} className="relative">
                        <img
                          src={sp.iconUrl}
                          alt={sp.name}
                          title={`${sp.name} (${sp.key})`}
                          className="h-10 w-10 rounded-[2px] border border-[#E9B949]/60 object-cover"
                        />
                        <span className="absolute -bottom-1 -right-1 rounded-[2px] bg-[#050910] px-1 text-[10px] font-bold text-[#E9B949] ring-1 ring-[#E9B949]/60">
                          {sp.key}
                        </span>
                      </div>
                    ))}
                  </div>
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                      Hechizos recomendados
                    </p>
                    <p className="truncate text-[13px] font-bold text-[#F0F6FC]">
                      {topPick.recommendedSpells.d.name} + {topPick.recommendedSpells.f.name}
                    </p>
                    <p className="text-[11.5px] text-[#94ADC7]">
                      {topPick.recommendedSpells.reason}
                    </p>
                  </div>
                </div>
                {onImportSpells && isLockedSlab && (
                  <button
                    type="button"
                    onClick={onImportSpells}
                    disabled={busy}
                    className="hex-btn-ghost shrink-0 rounded-[2px] px-3 py-1.5 text-[12px] font-bold disabled:opacity-50"
                  >
                    Aplicar hechizos
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Derecha: Build visual + Orden de Habilidades 1–18 */}
          <div className="space-y-3 lg:col-span-6">
            {topPick.buildPreview && (
              <div className="rounded-[2px] border border-[#1B2A3E] bg-[#070E18]/90 p-3.5">
                <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#E9B949]">
                    Build recomendada{topPick.counterVs ? ` · Anti-${topPick.counterVs.enemyName}` : ''}
                  </p>
                  <span className="rounded-[2px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-[#22D3EE] tabular-nums">
                    Meta Parche {topPick.buildPreview.metaPatch || patchVersion}
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                      Salida
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {topPick.buildPreview.starters.map((it) => (
                        <img
                          key={`st-${it.itemId}`}
                          src={it.iconUrl}
                          alt={it.name}
                          title={it.name}
                          className="h-8 w-8 rounded-[2px] border border-[#1B2A3E] bg-[#06090F] object-cover"
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                      Botas
                    </p>
                    {topPick.buildPreview.boots && (
                      <img
                        src={topPick.buildPreview.boots.iconUrl}
                        alt={topPick.buildPreview.boots.name}
                        title={topPick.buildPreview.boots.name}
                        className="h-8 w-8 rounded-[2px] border border-[#22D3EE]/50 bg-[#06090F] object-cover"
                      />
                    )}
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                      Núcleo
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {topPick.buildPreview.core.map((it, idx) => (
                        <div key={`core-${it.itemId}`} className="flex items-center gap-1">
                          {idx > 0 && <span className="text-[10px] text-[#8BA0B8]">›</span>}
                          <img
                            src={it.iconUrl}
                            alt={it.name}
                            title={it.name}
                            className="h-8 w-8 rounded-[2px] border border-[#E9B949]/50 bg-[#06090F] object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-[10px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
                      Situacional / Counter
                    </p>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {topPick.buildPreview.situational.map((it) => (
                        <img
                          key={`sit-${it.itemId}`}
                          src={it.iconUrl}
                          alt={it.name}
                          title={it.name}
                          className="h-8 w-8 rounded-[2px] border border-[#34D399]/40 bg-[#06090F] object-cover"
                        />
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}

            <SkillOrderMatrix championName={topPick.champName} />

            {/* Combos clave en Champ Select / Práctica */}
            {(() => {
              const guide = getChampionComboGuide(topPick.championKey, {
                name: topPick.champName,
              });
              return (
                <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E]/90 p-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-[11px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                      Combos clave · {guide.championName}
                    </p>
                    <span className="text-[11px] text-[#8BA0B8]">{guide.identity}</span>
                  </div>
                  <div className="mt-2 grid gap-2 text-[12px] sm:grid-cols-3">
                    <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F] p-2">
                      <span className="text-[10px] font-bold uppercase text-[#22D3EE]">Nv 3</span>
                      <p className="mt-0.5 text-[#F0F6FC]">{guide.comboLv3}</p>
                    </div>
                    <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F] p-2">
                      <span className="text-[10px] font-bold uppercase text-[#E9B949]">Nv 6</span>
                      <p className="mt-0.5 text-[#F0F6FC]">{guide.comboLv6}</p>
                    </div>
                    <div className="rounded-[2px] border border-[#1B2A3E] bg-[#06090F] p-2">
                      <span className="text-[10px] font-bold uppercase text-[#34D399]">Teamfight</span>
                      <p className="mt-0.5 text-[#F0F6FC]">{guide.comboTeamfight}</p>
                    </div>
                  </div>
                  <p className="mt-2 border-l-2 border-[#E9B949] pl-2 text-[11.5px] text-[#D6E2F0]">
                    <strong className="text-[#E9B949]">Bronce → Platino:</strong>{' '}
                    {guide.bronzeToPlatTip}
                  </p>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Selector visual de Destello (D / F) y preparación automática */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#1B2A3E] pt-3.5 text-[13px] text-[#F0F6FC]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <img
                src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                alt="Destello"
                className="h-8 w-8 rounded-[2px] border border-[#E9B949]/50 object-cover"
              />
              <span className="font-semibold text-[#94ADC7]">
                {flashKey ? 'Destello:' : '¿En qué tecla usas Destello?'}
              </span>
              <div
                className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]"
                role="group"
                aria-label="Tecla de Destello"
              >
                {(['D', 'F'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={flashKey === k}
                    onClick={() => onChangeFlashKey(k)}
                    className={`min-h-[30px] min-w-[34px] px-2.5 text-[13px] font-bold transition ${
                      flashKey === k
                        ? 'bg-[#E9B949] text-[#06090F]'
                        : 'bg-transparent text-[#8BA0B8] hover:text-[#F0F6FC]'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            {isLockedSlab && preview?.spells && (
              <div className="flex items-center gap-2 border-l border-[#1B2A3E] pl-3">
                <div className="flex items-center gap-1" title={preview.spells.d.name}>
                  <img
                    src={preview.spells.d.iconUrl}
                    alt={preview.spells.d.name}
                    className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] object-cover"
                  />
                  <span className="font-bold text-[#22D3EE]">D</span>
                </div>
                <div className="flex items-center gap-1" title={preview.spells.f.name}>
                  <img
                    src={preview.spells.f.iconUrl}
                    alt={preview.spells.f.name}
                    className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] object-cover"
                  />
                  <span className="font-bold text-[#22D3EE]">F</span>
                </div>
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-[#1B2A3E] pl-3 font-semibold text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={autoImportOnLock}
                onChange={onToggleAutoImportOnLock}
                className="h-4 w-4 accent-[#22D3EE]"
              />
              Auto al fijar (Runas · Hechizos · Tienda)
            </label>
          </div>

          {isLockedSlab && (
            <div className="flex flex-wrap items-center gap-3">
              {([
                ['runes', 'Runas'],
                ['spells', 'Hechizos'],
                ['itemSet', 'Tienda'],
              ] as const).map(([part, label]) => (
                <label key={part} className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-[#F0F6FC]">
                  <input
                    type="checkbox"
                    checked={importParts[part]}
                    onChange={() => onToggleImportPart(part)}
                    className="h-4 w-4 accent-[#22D3EE]"
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </div>

        {isLockedSlab && preview?.itemSet && (
          <p className="mt-2.5 text-[13px] text-[#94ADC7]">
            Tienda de LoL: <strong className="text-[#E9B949]">{preview.itemSet.title}</strong> ({preview.itemSet.blocks.length} bloques: Salida, Primer back, Núcleo, Botas y Situacionales)
          </p>
        )}

        {isLockedSlab && loadout && loadout.championId === topPick.champId && loadout.results.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold">
            {loadout.results.map((r) => (
              <li
                key={r.part}
                className={
                  r.status === 'error'
                    ? 'text-[#FB7185]'
                    : r.status === 'applied'
                      ? 'text-[#34D399]'
                      : 'text-[#94ADC7]'
                }
              >
                {r.part === 'runes' ? 'Runas' : r.part === 'spells' ? 'Hechizos' : 'Tienda'}:{' '}
                {r.status === 'applied'
                  ? 'Listo'
                  : r.status === 'unchanged'
                    ? 'Sin cambios'
                    : r.message}
              </li>
            ))}
          </ul>
        )}
      </PrioritySlab>

      {/* Otras 2 alternativas */}
      {alternatives.length > 0 && (
        <section aria-label="Otras opciones">
          <h3 className="mb-3 border-b border-[#1B2A3E] pb-2 text-[16px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
            Otras opciones
          </h3>
          <div className="space-y-2.5">
            {alternatives.map((rec, idx) => (
              <div
                key={rec.champName}
                className="hex-panel-interactive flex flex-wrap items-center justify-between gap-4 rounded-[2px] p-4"
              >
                <div className="flex min-w-0 items-start gap-3">
                  <img
                    src={rec.iconUrl}
                    alt={rec.champName}
                    className="h-12 w-12 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                  />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <span className="text-[13px] font-bold text-[#22D3EE] tabular-nums">#{idx + 2}</span>
                      <span className="text-[18px] font-bold text-[#F0F6FC]">{rec.champName}</span>
                      <span className="text-[13px] font-semibold text-[#E9B949] tabular-nums">
                        encaje {rec.score}/100
                      </span>
                      {rec.counterVs && (
                        <span className="rounded-[2px] border border-[#34D399]/60 bg-[#34D399]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#34D399]">
                          Counter vs {rec.counterVs.enemyName}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-[14px] text-[#F0F6FC]">{rec.rationale}</p>
                    <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#94ADC7]">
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
                            className={`min-h-[32px] rounded-[2px] border px-2.5 text-[12px] font-semibold transition ${
                              rec.variantId === v.id
                                ? 'border-[#22D3EE] bg-[#22D3EE]/15 text-[#22D3EE]'
                                : 'border-[#1E3048] text-[#8BA0B8] hover:text-[#F0F6FC]'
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
                  className="hex-btn-ghost min-h-[38px] shrink-0 rounded-[2px] px-4 text-[13px] font-semibold disabled:opacity-50"
                >
                  Importar runas
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Campeones disponibles para tu rol */}
      {draftAnalysis.availableForRole && draftAnalysis.availableForRole.length > 0 && (() => {
        const activeRole = preview?.role || champSelect.playerRole;
        const filteredAvailable = draftAnalysis.availableForRole.filter((rec) => {
          if (roleFilter === 'ALL') return true;
          if (roleFilter === 'AD') return rec.damageType === 'AD';
          if (roleFilter === 'AP') return rec.damageType === 'AP';
          return Boolean(
            rec.tags?.includes('frontline') || rec.tags?.includes('heavyCC')
          );
        });
        return (
          <section
            aria-label={`Campeones disponibles para ${ROLE_LABEL[activeRole]}`}
            className="border-t border-[#1B2A3E] pt-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h3 className="text-[16px] font-bold uppercase tracking-[0.06em] text-[#F0F6FC]">
                  Campeones disponibles para {ROLE_LABEL[activeRole]}
                </h3>
                <span className="text-[12px] text-[#8BA0B8] tabular-nums">
                  {filteredAvailable.length} disponibles · sin baneados ni elegidos
                </span>
              </div>
              <div
                className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]"
                role="group"
                aria-label="Filtrar campeones disponibles"
              >
                {([
                  ['ALL', 'Todos'],
                  ['AD', 'AD'],
                  ['AP', 'AP'],
                  ['CC', 'Tank / CC'],
                ] as const).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={roleFilter === key}
                    onClick={() => setRoleFilter(key)}
                    className={`min-h-[30px] px-2.5 text-[12px] font-bold transition ${
                      roleFilter === key
                        ? 'bg-[#22D3EE] text-[#050910]'
                        : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {filteredAvailable.length > 0 ? (
              <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
                {filteredAvailable.map((rec) => (
                  <div
                    key={rec.champName}
                    className="hex-panel-interactive flex items-center justify-between gap-2.5 rounded-[2px] p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={rec.iconUrl}
                        alt={rec.champName}
                        className="h-10 w-10 shrink-0 rounded-[2px] border border-[#1B2A3E] object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-bold text-[#F0F6FC]">
                            {rec.champName}
                          </span>
                          <span className="shrink-0 text-[11px] font-bold text-[#E9B949] tabular-nums">
                            {rec.score}
                          </span>
                          {rec.counterVs && (
                            <span className="rounded-[2px] bg-[#34D399]/15 px-1 py-0 text-[9px] font-bold uppercase text-[#34D399]">
                              Counter
                            </span>
                          )}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#8BA0B8]">
                          {rec.damageType && (
                            <span
                              className={
                                rec.damageType === 'AP'
                                  ? 'font-bold text-[#38BDF8]'
                                  : rec.damageType === 'AD'
                                    ? 'font-bold text-[#F97316]'
                                    : ''
                              }
                            >
                              {rec.damageType}
                            </span>
                          )}
                          {rec.inUserPool && (
                            <span className="rounded-[2px] border border-[#34D399]/40 bg-[#34D399]/12 px-1 py-0 text-[10px] font-bold text-[#34D399]">
                              Tu pool
                            </span>
                          )}
                          <span className="truncate">{rec.runePage.keystoneName}</span>
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onImportRunes(rec.runePage)}
                      disabled={busy}
                      className="hex-btn-ghost min-h-[30px] shrink-0 rounded-[2px] px-2.5 text-[12px] font-semibold disabled:opacity-50"
                    >
                      Runas
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="hex-panel rounded-[2px] p-3 text-[13px] text-[#8BA0B8]">
                No hay campeones en este filtro para {ROLE_LABEL[activeRole]}.
              </p>
            )}
          </section>
        );
      })()}

      {/* Franja dual de daño: Tu Equipo vs Equipo Rival */}
      <section className="hex-panel space-y-4 rounded-[2px] p-4" aria-label="Composición del equipo">
        <div className="grid gap-5 md:grid-cols-2">
          <div>
            <div className="mb-1.5 flex items-center justify-between text-[12px] font-bold tabular-nums">
              <span className="uppercase tracking-[0.08em] text-[#22D3EE]">Daño de tu equipo</span>
              <span>
                <span className="text-[#F97316]">AD {compAnalysis.adPct}%</span>
                <span className="mx-1.5 text-[#8BA0B8]">/</span>
                <span className="text-[#38BDF8]">AP {compAnalysis.apPct}%</span>
              </span>
            </div>
            <div className="flex h-2.5 overflow-hidden rounded-[1px] bg-[#06090F]">
              <div className="bg-[#F97316]" style={{ width: `${compAnalysis.adPct}%` }} />
              <div className="bg-[#38BDF8]" style={{ width: `${compAnalysis.apPct}%` }} />
            </div>
          </div>

          {enemyCompAnalysis && (
            <div>
              <div className="mb-1.5 flex items-center justify-between text-[12px] font-bold tabular-nums">
                <span className="uppercase tracking-[0.08em] text-[#FB7185]">Daño del equipo rival</span>
                <span>
                  <span className="text-[#F97316]">AD {enemyCompAnalysis.adPct}%</span>
                  <span className="mx-1.5 text-[#8BA0B8]">/</span>
                  <span className="text-[#38BDF8]">AP {enemyCompAnalysis.apPct}%</span>
                </span>
              </div>
              <div className="flex h-2.5 overflow-hidden rounded-[1px] bg-[#06090F]">
                <div className="bg-[#F97316]" style={{ width: `${enemyCompAnalysis.adPct}%` }} />
                <div className="bg-[#38BDF8]" style={{ width: `${enemyCompAnalysis.apPct}%` }} />
              </div>
            </div>
          )}
        </div>

        <div className="grid gap-4 border-t border-[#1B2A3E] pt-3 sm:grid-cols-3">
          <StatLine label="Frontline" value={`${compAnalysis.frontlineScore}/100`} />
          <StatLine label="Control (CC)" value={`${compAnalysis.ccScore}/100`} />
          <StatLine label="Escalado" value={`${compAnalysis.scalingScore}/100`} />
        </div>

        {compAnalysis.warnings.length > 0 && (
          <ul className="space-y-1.5 text-[13px] text-[#F0F6FC]">
            {compAnalysis.warnings.map((w, i) => (
              <li key={i} className="border-l-2 border-[#F97316] pl-3">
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
    <div className="flex items-baseline justify-between border-b border-[#1B2A3E] pb-1.5">
      <span className="text-[12px] uppercase tracking-[0.06em] text-[#8BA0B8]">{label}</span>
      <span className="text-[15px] font-bold text-[#22D3EE] tabular-nums">{value}</span>
    </div>
  );
}

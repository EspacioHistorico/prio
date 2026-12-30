import { useEffect, useState } from 'react';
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
            <div className="mb-1 flex flex-wrap items-center gap-2 text-[13px] text-[#9BA8A8] tabular-nums">
              <span>Rol</span>
              {onSelectRole ? (
                <div className="inline-flex overflow-hidden rounded-[4px] border border-[#2C3437] bg-[#101314]/80" role="group" aria-label="Rol de partida">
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
                        className={`min-h-[26px] px-2 text-[11px] font-bold transition ${
                          activeRole
                            ? 'bg-[#E9EEEC] text-[#101314]'
                            : 'text-[#9BA8A8] hover:text-[#E9EEEC]'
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
              {remainingSec !== null && remainingSec > 0 ? ` · ${remainingSec}s` : ''}
            </div>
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
              className="min-h-[42px] shrink-0 rounded-[4px] bg-[#101314] px-5 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437] disabled:opacity-50"
            >
              {busy ? 'Preparando...' : 'Preparar partida'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onImportRunes(topPick.runePage)}
              disabled={busy}
              className="min-h-[40px] shrink-0 rounded-[4px] bg-[#101314] px-5 text-[14px] font-semibold text-[#E9EEEC] transition hover:bg-[#2C3437] disabled:opacity-50"
            >
              Importar runas
            </button>
          )}
        </div>

        {/* Selector visual de Destello (D / F) y vista previa de preparación */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-4 border-t border-[#101314]/15 pt-3.5 text-[13px] text-[#101314]">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2">
              <img
                src={`https://ddragon.leagueoflegends.com/cdn/${patchVersion}/img/spell/SummonerFlash.png`}
                alt="Destello"
                className="h-8 w-8 rounded-[4px] border border-[#101314]/20 object-cover"
              />
              <span className="font-semibold">
                {flashKey ? 'Destello:' : '¿En qué tecla usas Destello?'}
              </span>
              <div className="inline-flex overflow-hidden rounded-[4px] border border-[#101314]/30" role="group" aria-label="Tecla de Destello">
                {(['D', 'F'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    aria-pressed={flashKey === k}
                    onClick={() => onChangeFlashKey(k)}
                    className={`min-h-[30px] min-w-[34px] px-2.5 text-[13px] font-bold transition ${
                      flashKey === k
                        ? 'bg-[#101314] text-[#E9EEEC]'
                        : 'bg-transparent text-[#101314] hover:bg-[#101314]/10'
                    }`}
                  >
                    {k}
                  </button>
                ))}
              </div>
            </div>

            {isLockedSlab && preview?.spells && (
              <div className="flex items-center gap-2 border-l border-[#101314]/20 pl-3">
                <div className="flex items-center gap-1" title={preview.spells.d.name}>
                  <img src={preview.spells.d.iconUrl} alt={preview.spells.d.name} className="h-7 w-7 rounded-[3px] object-cover" />
                  <span className="font-bold">D</span>
                </div>
                <div className="flex items-center gap-1" title={preview.spells.f.name}>
                  <img src={preview.spells.f.iconUrl} alt={preview.spells.f.name} className="h-7 w-7 rounded-[3px] object-cover" />
                  <span className="font-bold">F</span>
                </div>
              </div>
            )}
            <label className="inline-flex cursor-pointer items-center gap-1.5 border-l border-[#101314]/20 pl-3 font-semibold">
              <input
                type="checkbox"
                checked={autoImportOnLock}
                onChange={onToggleAutoImportOnLock}
                className="h-4 w-4 accent-[#101314]"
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
                <label key={part} className="inline-flex cursor-pointer items-center gap-1.5 font-semibold">
                  <input
                    type="checkbox"
                    checked={importParts[part]}
                    onChange={() => onToggleImportPart(part)}
                    className="h-4 w-4 accent-[#101314]"
                  />
                  {label}
                </label>
              ))}
            </div>
          )}
        </div>

        {isLockedSlab && preview?.itemSet && (
          <p className="mt-2.5 text-[13px] font-medium text-[#4A5658]">
            Tienda de LoL: <strong className="text-[#101314]">{preview.itemSet.title}</strong> ({preview.itemSet.blocks.length} bloques: Salida, Primer back, Núcleo, Botas y Situacionales)
          </p>
        )}

        {isLockedSlab && loadout && loadout.championId === topPick.champId && loadout.results.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium">
            {loadout.results.map((r) => (
              <li
                key={r.part}
                className={
                  r.status === 'error'
                    ? 'text-[#B4232A]'
                    : r.status === 'applied'
                      ? 'text-[#156C4A]'
                      : 'text-[#4A5658]'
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

      {/* Campeones disponibles para tu rol (sin baneados ni elegidos) */}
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
            className="border-t border-[#2C3437] pt-5"
          >
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-baseline gap-2.5">
                <h3 className="text-[18px] font-semibold text-[#E9EEEC]">
                  Campeones disponibles para {ROLE_LABEL[activeRole]}
                </h3>
                <span className="text-[12px] text-[#9BA8A8] tabular-nums">
                  {filteredAvailable.length} disponibles · sin baneados ni elegidos
                </span>
              </div>
              <div
                className="inline-flex overflow-hidden rounded-[4px] border border-[#2C3437] bg-[#101314]"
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
                    className={`min-h-[30px] px-2.5 text-[12px] font-semibold transition ${
                      roleFilter === key
                        ? 'bg-[#E9EEEC] text-[#101314]'
                        : 'text-[#9BA8A8] hover:text-[#E9EEEC]'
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
                    className="flex items-center justify-between gap-2.5 border border-[#2C3437] bg-[#181D1F] p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <img
                        src={rec.iconUrl}
                        alt={rec.champName}
                        className="h-10 w-10 shrink-0 rounded-[4px] border border-[#2C3437] object-cover"
                      />
                      <div className="min-w-0 leading-tight">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-[14px] font-semibold text-[#E9EEEC]">
                            {rec.champName}
                          </span>
                          <span className="shrink-0 text-[11px] font-bold text-[#E9B949] tabular-nums">
                            {rec.score}
                          </span>
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-[#9BA8A8]">
                          {rec.damageType && (
                            <span
                              className={
                                rec.damageType === 'AP'
                                  ? 'font-semibold text-[#6AA8F7]'
                                  : rec.damageType === 'AD'
                                    ? 'font-semibold text-[#F0803C]'
                                    : ''
                              }
                            >
                              {rec.damageType}
                            </span>
                          )}
                          {rec.inUserPool && (
                            <span className="rounded-[2px] bg-[#58BD90]/15 px-1 py-0 text-[10px] font-semibold text-[#58BD90]">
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
                      className="min-h-[30px] shrink-0 rounded-[4px] border border-[#2C3437] bg-[#101314] px-2.5 text-[12px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8] disabled:opacity-50"
                    >
                      Runas
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <p className="border border-[#2C3437] bg-[#181D1F] p-3 text-[13px] text-[#9BA8A8]">
                No hay campeones en este filtro para {ROLE_LABEL[activeRole]}.
              </p>
            )}
          </section>
        );
      })()}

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

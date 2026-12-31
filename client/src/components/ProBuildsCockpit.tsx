import { useEffect, useMemo, useState } from 'react';
import { getChampionComboGuide } from '../../../shared/championCoaching';
import type {
  BuildOptionCategory,
  DraftBuildOption,
  DraftRecommendation,
  ProSyncStatus,
  RunePagePayload,
} from '../../../shared/types';
import { RuneVisualPanel } from './RuneVisualPanel';
import { SkillOrderMatrix } from './SkillOrderMatrix';

type BuildFilter = 'all' | 'meta' | 'winrate' | 'pro_otp';

interface ProBuildsCockpitProps {
  recommendation: DraftRecommendation;
  patchVersion: string;
  busy: boolean;
  isLockedInChampSelect?: boolean;
  onSelectBuild: (championId: number, buildId: string) => void;
  onImportRunes: (runePage: RunePagePayload) => void;
  onImportSpells?: () => void;
}

const BADGE_STYLE: Record<BuildOptionCategory, string> = {
  meta: 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#22D3EE]',
  winrate: 'border-[#34D399]/60 bg-[#34D399]/15 text-[#34D399]',
  matchup: 'border-[#FB7185]/60 bg-[#FB7185]/15 text-[#FB7185]',
  pro: 'border-[#E9B949]/70 bg-[#E9B949]/15 text-[#E9B949]',
  otp: 'border-[#C084FC]/70 bg-[#C084FC]/15 text-[#C084FC]',
  riot_live: 'border-[#38BDF8]/70 bg-[#38BDF8]/15 text-[#38BDF8]',
};

export function ProBuildsCockpit({
  recommendation,
  patchVersion,
  busy,
  isLockedInChampSelect,
  onSelectBuild,
  onImportRunes,
  onImportSpells,
}: ProBuildsCockpitProps) {
  const [filter, setFilter] = useState<BuildFilter>('all');
  const [proStatus, setProStatus] = useState<ProSyncStatus | null>(null);
  const [syncingPros, setSyncingPros] = useState(false);

  useEffect(() => {
    fetch('/api/pro-builds/status')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { status?: ProSyncStatus } | null) => {
        if (d?.status) setProStatus(d.status);
      })
      .catch(() => {});
  }, []);

  const handleSyncPros = async () => {
    setSyncingPros(true);
    try {
      const res = await fetch('/api/pro-builds/sync', { method: 'POST' });
      if (res.ok) {
        const d = (await res.json()) as { status?: ProSyncStatus };
        if (d.status) setProStatus(d.status);
      }
    } finally {
      setSyncingPros(false);
    }
  };
  const catalog: DraftBuildOption[] = recommendation.buildCatalog || [];
  const activeId = recommendation.activeBuildId || catalog[0]?.id;

  const filteredCatalog = useMemo(() => {
    if (filter === 'all') return catalog;
    if (filter === 'meta') return catalog.filter((b) => b.category === 'meta' || b.category === 'matchup' || b.category === 'riot_live');
    if (filter === 'winrate') return catalog.filter((b) => b.category === 'winrate');
    return catalog.filter((b) => b.category === 'pro' || b.category === 'otp');
  }, [catalog, filter]);

  const activeBuild = useMemo(
    () => catalog.find((b) => b.id === activeId) || catalog[0] || null,
    [catalog, activeId]
  );

  // Hasta 3 accesos rápidos de piedra angular distinta (estilo Blitz)
  const quickRunes = useMemo(() => {
    const seen = new Set<number>();
    const out: DraftBuildOption[] = [];
    for (const opt of catalog) {
      const ks = opt.runePage.selectedPerkIds[0];
      if (!ks || seen.has(ks)) continue;
      seen.add(ks);
      out.push(opt);
      if (out.length >= 3) break;
    }
    return out;
  }, [catalog]);

  const activeRunes = activeBuild?.runePage || recommendation.runePage;
  const activeStarters = activeBuild?.starters || recommendation.buildPreview?.starters || [];
  const activeBoots = activeBuild?.bootsItem ?? recommendation.buildPreview?.boots ?? null;
  const activeCore = activeBuild?.coreItems || recommendation.buildPreview?.core || [];
  const activeSit = activeBuild?.situational || recommendation.buildPreview?.situational || [];
  const metaPatch = recommendation.buildPreview?.metaPatch || patchVersion;
  const guide = getChampionComboGuide(recommendation.championKey, { name: recommendation.champName });
  const heroSplashKey =
    recommendation.championKey === 'Fiddlesticks' ? 'FiddleSticks' : recommendation.championKey;

  return (
    <div className="sss-fade-in space-y-3">
      {/* === SSS Champion Hero Strip === */}
      <div className="relative flex h-[84px] items-center justify-between gap-4 overflow-hidden rounded-[4px] border border-white/[0.11] bg-[#060C18]/80 px-4 shadow-[0_12px_32px_-16px_rgba(0,0,0,0.9),inset_0_1px_0_rgba(255,255,255,0.12)]">
        <img
          src={`https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${heroSplashKey}_0.jpg`}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-[center_22%] opacity-[0.42]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#050A14]/92 via-[#050A14]/70 to-[#050A14]/88"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-[#22D3EE] via-[#38BDF8]/60 to-[#E9B949]/85"
        />

        <div className="relative z-10 flex min-w-0 items-center gap-3.5">
          <img
            src={recommendation.iconUrl}
            alt={recommendation.champName}
            className="h-14 w-14 shrink-0 rounded-[4px] border border-[#22D3EE]/70 object-cover shadow-[0_0_20px_-6px_rgba(34,211,238,0.65)]"
          />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-display text-[32px] font-bold leading-none tracking-[0.02em] text-[#F0F6FC]">
                {recommendation.champName}
              </h3>
              <span className="rounded-[2px] border border-[#34D399]/55 bg-[#34D399]/14 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                Pro & OTP 100% Libre
              </span>
            </div>
            <p className="mt-0.5 truncate text-[12px] text-[#B7C8DC]">
              {activeBuild?.proTag || activeBuild?.label || 'Meta Principal'} ·{' '}
              <span className="text-[#22D3EE]">{activeRunes.keystoneName}</span>
            </p>
          </div>
        </div>

        <div className="relative z-10 hidden shrink-0 text-right sm:block">
          <span className="rounded-[2px] border border-[#22D3EE]/40 bg-[#050A14]/75 px-2.5 py-1 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE] tabular-nums">
            Parche {metaPatch}
          </span>
          <p className="mt-1 text-[10.5px] text-[#94ADC7]">{catalog.length} builds disponibles</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
      {/* === COLUMNA IZQUIERDA: Navegador compacto de Builds (100% DESBLOQUEADO) === */}
      <aside
        aria-label="Builds disponibles del campeón"
        className="flex flex-col rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)] lg:col-span-3"
      >
        <div className="mb-2 flex items-center justify-between gap-1.5">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.09em] text-[#22D3EE]">
            Builds ({catalog.length})
          </span>
          <span className="rounded-[2px] border border-[#34D399]/50 bg-[#34D399]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-[0.06em] text-[#34D399]">
            Pro & OTP Libre
          </span>
        </div>

        {/* Mini-tabs de filtro */}
        <div
          className="mb-2 grid grid-cols-4 overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#050910]"
          role="group"
          aria-label="Filtrar builds"
        >
          {([
            ['all', 'Todas'],
            ['meta', 'Meta'],
            ['winrate', 'Win'],
            ['pro_otp', 'Pro'],
          ] as [BuildFilter, string][]).map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={filter === key}
              onClick={() => setFilter(key)}
              className={`min-h-[26px] px-1 text-[10px] font-bold uppercase tracking-[0.04em] transition ${
                filter === key
                  ? 'bg-[#22D3EE] text-[#050910]'
                  : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Lista compacta de builds */}
        <div className="max-h-[420px] space-y-1.5 overflow-y-auto pr-0.5">
          {filteredCatalog.map((opt) => {
            const isActive = opt.id === activeBuild?.id;
            return (
              <button
                key={opt.id}
                type="button"
                aria-pressed={isActive}
                onClick={() => onSelectBuild(recommendation.champId, opt.id)}
                className={`flex w-full items-center justify-between gap-2 rounded-[2px] border px-2 py-2 text-left transition ${
                  isActive
                    ? 'border-[#22D3EE] bg-[#0C2234] shadow-[0_0_12px_-4px_rgba(34,211,238,0.5)]'
                    : 'border-[#1B2A3E] bg-[#09111E]/90 hover:border-[#22D3EE]/45'
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1">
                    <span
                      className={`rounded-[2px] border px-1 py-0 text-[8.5px] font-bold uppercase leading-[14px] ${BADGE_STYLE[opt.category]}`}
                    >
                      {opt.badge}
                    </span>
                    <span
                      className={`truncate text-[11.5px] font-bold ${
                        isActive ? 'text-[#22D3EE]' : 'text-[#F0F6FC]'
                      }`}
                    >
                      {opt.label}
                    </span>
                    {opt.region && (
                      <span className="text-[9px] font-semibold text-[#8BA0B8]">
                        {opt.region}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[10px] text-[#94ADC7]">
                    {opt.runePage.keystoneName} · {opt.subtitle}
                  </p>
                </div>

                {opt.coreItems.length > 0 && (
                  <div className="flex shrink-0 items-center gap-0.5">
                    {opt.coreItems.slice(0, 2).map((it) => (
                      <img
                        key={`${opt.id}-${it.itemId}`}
                        src={it.iconUrl}
                        alt={it.name}
                        title={it.name}
                        className="h-6 w-6 rounded-[2px] border border-[#1B2A3E] bg-[#050910] object-cover"
                      />
                    ))}
                  </div>
                )}
              </button>
            );
          })}
          {filteredCatalog.length === 0 && (
            <p className="py-4 text-center text-[11px] text-[#8BA0B8]">
              Sin builds en este filtro.
            </p>
          )}
        </div>

        {/* Auto-sync silencioso + Enlaces directos a trackers globales */}
        <div className="mt-2.5 space-y-1.5 border-t border-[#1B2A3E] pt-2">
          <div className="flex items-center justify-between gap-2 text-[10px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-[#34D399]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#34D399]" />
              Auto-sync Parche {metaPatch}
            </span>
            <button
              type="button"
              onClick={() => void handleSyncPros()}
              disabled={syncingPros}
              title="Actualizar builds ahora"
              className="rounded-[2px] border border-[#1E3048] px-1.5 py-0.5 text-[9.5px] font-bold text-[#94ADC7] hover:border-[#22D3EE] hover:text-[#22D3EE] disabled:opacity-50"
            >
              {syncingPros ? 'Actualizando...' : '↻ Actualizar'}
            </button>
          </div>
          {proStatus && proStatus.lastMessage && (
            <p className="text-[9.5px] leading-snug text-[#94ADC7]">{proStatus.lastMessage}</p>
          )}
          <div className="flex flex-wrap items-center gap-1 text-[9.5px]">
            <span className="text-[#8BA0B8]">Ver en vivo:</span>
            {[
              ['DPM', `https://dpm.lol/es/champions/${recommendation.championKey}/build`],
              ['Onetricks', `https://www.onetricks.gg/champions/builds/${recommendation.championKey}`],
              ['DeepLOL', `https://www.deeplol.gg/champions/${recommendation.championKey}/build`],
              ['LoLalytics', `https://lolalytics.com/lol/${recommendation.championKey.toLowerCase()}/build/`],
            ].map(([name, url]) => (
              <a
                key={name}
                href={url}
                target="_blank"
                rel="noreferrer"
                className="rounded-[2px] border border-[#1E3048] px-1.5 py-0.5 font-semibold text-[#22D3EE] hover:border-[#22D3EE]"
              >
                {name}
              </a>
            ))}
          </div>
        </div>
      </aside>

      {/* === COLUMNA CENTRAL: 3 Pills de Runas + Árbol compacto + Skill Order 1–18 === */}
      <div className="space-y-2.5 lg:col-span-5">
        {quickRunes.length > 1 && (
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Accesos rápidos de runas">
            {quickRunes.map((opt) => {
              const selected = activeRunes.selectedPerkIds[0] === opt.runePage.selectedPerkIds[0];
              return (
                <button
                  key={`qr-${opt.id}`}
                  type="button"
                  onClick={() => onSelectBuild(recommendation.champId, opt.id)}
                  className={`rounded-[2px] border px-2 py-1.5 text-left transition ${
                    selected
                      ? 'border-[#E9B949] bg-[#1A160C] text-[#E9B949]'
                      : 'border-[#1B2A3E] bg-[#070E18] text-[#94ADC7] hover:border-[#E9B949]/50 hover:text-[#F0F6FC]'
                  }`}
                >
                  <p className="truncate text-[11px] font-bold">{opt.runePage.keystoneName}</p>
                  <p className="truncate text-[9.5px] opacity-80">
                    {opt.proTag || opt.label}
                  </p>
                </button>
              );
            })}
          </div>
        )}

        <RuneVisualPanel runePage={activeRunes} compact />
        <SkillOrderMatrix championName={recommendation.champName} />
      </div>

      {/* === COLUMNA DERECHA: Hechizos + Build Parche + Combos === */}
      <div className="space-y-2.5 lg:col-span-4">
        {recommendation.recommendedSpells && (
          <div className="flex items-center justify-between gap-2.5 rounded-[2px] border border-[#22D3EE]/35 bg-[#070E18]/90 p-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex shrink-0 items-center gap-1.5">
                {[recommendation.recommendedSpells.d, recommendation.recommendedSpells.f].map((sp) => (
                  <div key={sp.key} className="relative">
                    <img
                      src={sp.iconUrl}
                      alt={sp.name}
                      title={`${sp.name} (${sp.key})`}
                      className="h-9 w-9 rounded-[2px] border border-[#E9B949]/60 object-cover"
                    />
                    <span className="absolute -bottom-1 -right-1 rounded-[2px] bg-[#050910] px-1 text-[9px] font-bold text-[#E9B949] ring-1 ring-[#E9B949]/60">
                      {sp.key}
                    </span>
                  </div>
                ))}
              </div>
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  Hechizos
                </p>
                <p className="truncate text-[12px] font-bold text-[#F0F6FC]">
                  {recommendation.recommendedSpells.d.name} + {recommendation.recommendedSpells.f.name}
                </p>
                <p className="truncate text-[10.5px] text-[#94ADC7]" title={recommendation.recommendedSpells.reason}>
                  {recommendation.recommendedSpells.reason}
                </p>
              </div>
            </div>
            {onImportSpells && isLockedInChampSelect && (
              <button
                type="button"
                onClick={onImportSpells}
                disabled={busy}
                className="hex-btn-ghost shrink-0 rounded-[2px] px-2.5 py-1 text-[11px] font-bold disabled:opacity-50"
              >
                Aplicar
              </button>
            )}
          </div>
        )}

        {/* Build recomendada compacta */}
        <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="truncate text-[10.5px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
              {activeBuild?.proTag ? `${activeBuild.proTag}` : activeBuild?.label || 'Build recomendada'}
            </span>
            <span className="shrink-0 rounded-[2px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#22D3EE] tabular-nums">
              Meta Parche {metaPatch}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Salida</p>
              <div className="flex flex-wrap items-center gap-1">
                {activeStarters.map((it) => (
                  <img
                    key={`st-${it.itemId}`}
                    src={it.iconUrl}
                    alt={it.name}
                    title={it.name}
                    className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] bg-[#050910] object-cover"
                  />
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Botas</p>
              {activeBoots && (
                <div className="flex items-center gap-1.5">
                  <img
                    src={activeBoots.iconUrl}
                    alt={activeBoots.name}
                    title={activeBoots.name}
                    className="h-7 w-7 rounded-[2px] border border-[#22D3EE]/50 bg-[#050910] object-cover"
                  />
                  <span className="truncate text-[10.5px] text-[#D6E2F0]">{activeBoots.name}</span>
                </div>
              )}
            </div>
          </div>

          <div className="mt-2.5">
            <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Núcleo (orden)</p>
            <div className="flex flex-wrap items-center gap-1">
              {activeCore.map((it, idx) => (
                <div key={`core-${it.itemId}`} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-[10px] text-[#8BA0B8]">›</span>}
                  <img
                    src={it.iconUrl}
                    alt={it.name}
                    title={it.name}
                    className="h-8 w-8 rounded-[2px] border border-[#E9B949]/50 bg-[#050910] object-cover"
                  />
                </div>
              ))}
            </div>
          </div>

          {activeSit.length > 0 && (
            <div className="mt-2.5">
              <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Situacional / Counter</p>
              <div className="flex flex-wrap items-center gap-1">
                {activeSit.map((it) => (
                  <img
                    key={`sit-${it.itemId}`}
                    src={it.iconUrl}
                    alt={it.name}
                    title={it.name}
                    className="h-7 w-7 rounded-[2px] border border-[#34D399]/40 bg-[#050910] object-cover"
                  />
                ))}
              </div>
            </div>
          )}

          {!isLockedInChampSelect && (
            <button
              type="button"
              onClick={() => onImportRunes(activeRunes)}
              disabled={busy}
              className="hex-btn-primary sss-shimmer-btn mt-2.5 w-full rounded-[3px] py-2 text-[12px] disabled:opacity-50"
            >
              Importar runas ({activeBuild?.label || recommendation.champName})
            </button>
          )}
        </div>

        {/* Combos clave compactos */}
        <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-2.5 backdrop-blur-xl shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]">
          <div className="mb-1.5 flex items-baseline justify-between gap-2">
            <span className="text-[10px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
              Combos · {guide.championName}
            </span>
            <span className="truncate text-[9.5px] text-[#8BA0B8]">{guide.identity}</span>
          </div>
          <div className="space-y-1 text-[11px]">
            <p className="text-[#D6E2F0]">
              <strong className="text-[#22D3EE]">Nv 3:</strong> {guide.comboLv3}
            </p>
            <p className="text-[#D6E2F0]">
              <strong className="text-[#E9B949]">Nv 6:</strong> {guide.comboLv6}
            </p>
            <p className="text-[#D6E2F0]">
              <strong className="text-[#34D399]">TF:</strong> {guide.comboTeamfight}
            </p>
          </div>
          <p className="mt-1.5 border-l-2 border-[#E9B949] pl-2 text-[10.5px] text-[#94ADC7]">
            {guide.bronzeToPlatTip}
          </p>
        </div>
      </div>
      </div>
    </div>
  );
}

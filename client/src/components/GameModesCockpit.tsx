import { useEffect, useState } from 'react';
import type { AramBuildGuide, ArenaBuildGuide, RunePagePayload } from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';
import { RuneVisualPanel } from './RuneVisualPanel';

export type DraftGameMode = 'classic' | 'aram' | 'arena';

interface GameModesCockpitProps {
  championKey: string;
  mode: 'aram' | 'arena';
  busy: boolean;
  onImportRunes: (runePage: RunePagePayload) => void;
}

const RARITY_STYLE: Record<'Prismático' | 'Oro' | 'Plata', string> = {
  Prismático: 'border-[#C084FC]/70 bg-[#C084FC]/15 text-[#E9D5FF]',
  Oro: 'border-[#E9B949]/70 bg-[#E9B949]/15 text-[#FDE68A]',
  Plata: 'border-[#94ADC7]/60 bg-[#94ADC7]/12 text-[#E2E8F0]',
};

export function GameModesCockpit({
  championKey,
  mode,
  busy,
  onImportRunes,
}: GameModesCockpitProps) {
  const [aram, setAram] = useState<AramBuildGuide | null>(null);
  const [arena, setArena] = useState<ArenaBuildGuide | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const url =
      mode === 'aram'
        ? `/api/modes/aram/${encodeURIComponent(championKey)}`
        : `/api/modes/arena/${encodeURIComponent(championKey)}`;

    fetch(url)
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { guide?: AramBuildGuide | ArenaBuildGuide } | null) => {
        if (cancelled) return;
        if (mode === 'aram') setAram((d?.guide as AramBuildGuide) || null);
        else setArena((d?.guide as ArenaBuildGuide) || null);
      })
      .catch(() => {})
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [championKey, mode]);

  if (loading) {
    return (
      <div className="hex-panel rounded-[3px] p-6 text-center text-[13px] text-[#94ADC7]">
        Cargando guía {mode === 'aram' ? 'ARAM' : 'Arena 2v2v2v2'} de {championKey}...
      </div>
    );
  }

  if (mode === 'aram' && aram) {
    return (
      <PrioritySlab label={`ARAM · Abismo de los Lamentos · ${aram.championName}`}>
        <div className="sss-fade-in space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={aram.iconUrl}
                alt={aram.championName}
                className="h-12 w-12 rounded-[3px] border border-[#22D3EE]/70 object-cover"
              />
              <div>
                <h3 className="font-display text-[30px] font-bold leading-none text-[#F0F6FC]">
                  {aram.championName}
                </h3>
                <p className="text-[12px] text-[#22D3EE]">
                  {aram.playstyleTag} · Parche {aram.patch}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={busy}
              onClick={() => onImportRunes(aram.runePage)}
              className="hex-btn-primary sss-shimmer-btn rounded-[3px] px-4 py-2 text-[12.5px] disabled:opacity-50"
            >
              Importar runas ARAM
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            <div className="space-y-2.5 lg:col-span-6">
              <RuneVisualPanel runePage={aram.runePage} compact />
            </div>

            <div className="space-y-2.5 lg:col-span-6">
              {/* Hechizos ARAM */}
              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  Hechizos recomendados · ARAM
                </p>
                <div className="flex items-center gap-3">
                  {[aram.spells.d, aram.spells.f].map((sp) => (
                    <div key={sp.key} className="relative">
                      <img
                        src={sp.iconUrl}
                        alt={sp.name}
                        className="h-10 w-10 rounded-[3px] border border-[#E9B949]/60 object-cover"
                      />
                      <span className="absolute -bottom-1 -right-1 rounded-[2px] bg-[#050910] px-1 text-[9.5px] font-bold text-[#E9B949] ring-1 ring-[#E9B949]/60">
                        {sp.key}
                      </span>
                    </div>
                  ))}
                  <div className="min-w-0">
                    <p className="text-[13px] font-bold text-[#F0F6FC]">
                      {aram.spells.d.name} + {aram.spells.f.name}
                    </p>
                    <p className="text-[11px] text-[#94ADC7]">{aram.spells.reason}</p>
                  </div>
                </div>
              </div>

              {/* Build ARAM */}
              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                  Build recomendada
                </p>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Salida</p>
                    <div className="flex flex-wrap gap-1">
                      {aram.starters.map((it) => (
                        <img
                          key={`as-${it.itemId}`}
                          src={it.iconUrl}
                          alt={it.name}
                          title={it.name}
                          className="h-8 w-8 rounded-[2px] border border-white/[0.12] bg-[#050910]"
                        />
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Botas</p>
                    {aram.boots && (
                      <div className="flex items-center gap-1.5">
                        <img
                          src={aram.boots.iconUrl}
                          alt={aram.boots.name}
                          title={aram.boots.name}
                          className="h-8 w-8 rounded-[2px] border border-[#22D3EE]/50 bg-[#050910]"
                        />
                        <span className="truncate text-[11px] text-[#D6E2F0]">{aram.boots.name}</span>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-2.5">
                  <p className="mb-1 text-[9.5px] font-bold uppercase text-[#8BA0B8]">Núcleo (orden)</p>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {aram.core.map((it, idx) => (
                      <div key={`ac-${it.itemId}`} className="flex items-center gap-1">
                        {idx > 0 && <span className="text-[#8BA0B8]">›</span>}
                        <img
                          src={it.iconUrl}
                          alt={it.name}
                          title={it.name}
                          className="h-9 w-9 rounded-[2px] border border-[#E9B949]/50 bg-[#050910]"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              {/* Tips ARAM */}
              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                  Claves para ganar en ARAM
                </p>
                <ul className="space-y-1 text-[11.5px] text-[#D6E2F0]">
                  {aram.aramTips.map((tip, i) => (
                    <li key={i} className="border-l-2 border-[#22D3EE]/60 pl-2">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </PrioritySlab>
    );
  }

  if (mode === 'arena' && arena) {
    return (
      <PrioritySlab label={`Arena 2v2v2v2 · ${arena.championName}`}>
        <div className="sss-fade-in space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={arena.iconUrl}
                alt={arena.championName}
                className="h-12 w-12 rounded-[3px] border border-[#C084FC]/70 object-cover"
              />
              <div>
                <h3 className="font-display text-[30px] font-bold leading-none text-[#F0F6FC]">
                  {arena.championName}
                </h3>
                <p className="text-[12px] text-[#C084FC]">
                  {arena.archetypeLabel} · Parche {arena.patch}
                </p>
              </div>
            </div>
            <span className="rounded-[2px] border border-[#C084FC]/60 bg-[#C084FC]/15 px-2.5 py-1 text-[11px] font-bold uppercase text-[#E9D5FF]">
              Aumentos + Prismáticos
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
            {/* Aumentos S+ / S / A */}
            <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl lg:col-span-7">
              <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#C084FC]">
                Mejores Aumentos recomendados
              </p>
              <div className="grid gap-2 sm:grid-cols-2">
                {arena.augments.map((aug) => (
                  <div
                    key={aug.name}
                    className="rounded-[3px] border border-white/[0.09] bg-[#060C16]/80 p-2.5"
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span className="truncate text-[12.5px] font-bold text-[#F0F6FC]">
                        {aug.name}
                      </span>
                      <span className="shrink-0 rounded-[2px] bg-[#22D3EE]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#22D3EE]">
                        {aug.tier}
                      </span>
                    </div>
                    <span
                      className={`mt-1 inline-block rounded-[2px] border px-1.5 py-0 text-[9.5px] font-bold uppercase ${RARITY_STYLE[aug.rarity]}`}
                    >
                      {aug.rarity}
                    </span>
                    <p className="mt-1 text-[11px] text-[#94ADC7]">{aug.why}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Prismáticos + Mejores dúos + Tips */}
            <div className="space-y-2.5 lg:col-span-5">
              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                  Ítems Prismáticos clave
                </p>
                <div className="space-y-1.5">
                  {arena.prismaticItems.map((it) => (
                    <div key={it.name} className="text-[11.5px]">
                      <strong className="text-[#FDE68A]">{it.name}:</strong>{' '}
                      <span className="text-[#CBD5E1]">{it.why}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-2 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                  Mejores dúos en Arena
                </p>
                <div className="space-y-2">
                  {arena.bestDuos.map((d) => (
                    <div key={d.championKey} className="flex items-center gap-2.5">
                      <img
                        src={d.iconUrl}
                        alt={d.championName}
                        className="h-9 w-9 shrink-0 rounded-[3px] border border-[#34D399]/50 object-cover"
                      />
                      <div className="min-w-0">
                        <p className="text-[12.5px] font-bold text-[#F0F6FC]">{d.championName}</p>
                        <p className="truncate text-[10.5px] text-[#94ADC7]">{d.synergy}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-[4px] border border-white/[0.1] bg-[#070E1B]/72 p-3 backdrop-blur-xl">
                <p className="mb-1.5 text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  Núcleo rápido & tips
                </p>
                <div className="mb-2 flex items-center gap-1.5">
                  {arena.core.map((it) => (
                    <img
                      key={`arc-${it.itemId}`}
                      src={it.iconUrl}
                      alt={it.name}
                      title={it.name}
                      className="h-8 w-8 rounded-[2px] border border-white/[0.14] bg-[#050910]"
                    />
                  ))}
                </div>
                <ul className="space-y-1 text-[11px] text-[#CBD5E1]">
                  {arena.arenaTips.map((tip, i) => (
                    <li key={i} className="border-l-2 border-[#C084FC]/60 pl-2">
                      {tip}
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      </PrioritySlab>
    );
  }

  return null;
}

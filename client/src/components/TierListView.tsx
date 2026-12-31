import { useEffect, useMemo, useState } from 'react';
import type { Role, TierListEntry } from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';

interface TierListViewProps {
  patchVersion: string;
  onSelectChampion: (championKey: string, role: Role) => void;
}

const ROLE_TABS: { id: Role | 'ALL'; label: string }[] = [
  { id: 'ALL', label: 'Todos' },
  { id: 'TOP', label: 'Top' },
  { id: 'JUNGLE', label: 'Jungla' },
  { id: 'MIDDLE', label: 'Mid' },
  { id: 'BOTTOM', label: 'ADC' },
  { id: 'UTILITY', label: 'Support' },
];

const TIER_STYLE: Record<TierListEntry['tier'], string> = {
  'S+': 'border-[#E9B949] bg-[#E9B949]/20 text-[#E9B949] shadow-[0_0_12px_-3px_rgba(233,185,73,0.6)]',
  S: 'border-[#22D3EE] bg-[#22D3EE]/16 text-[#22D3EE] shadow-[0_0_10px_-3px_rgba(34,211,238,0.5)]',
  A: 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]',
  B: 'border-[#64748B] bg-[#64748B]/15 text-[#94ADC7]',
};

export function TierListView({ patchVersion, onSelectChampion }: TierListViewProps) {
  const [role, setRole] = useState<Role | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [entries, setEntries] = useState<TierListEntry[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetch(`/api/tier-list?role=${role}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { entries?: TierListEntry[] } | null) => {
        if (!cancelled && data?.entries) setEntries(data.entries);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [role]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return entries;
    return entries.filter(
      (e) =>
        e.championName.toLowerCase().includes(q) ||
        e.championKey.toLowerCase().includes(q) ||
        e.keystoneName.toLowerCase().includes(q)
    );
  }, [entries, search]);

  return (
    <div className="space-y-4">
      <PrioritySlab label={`Tier List · Parche ${patchVersion}`}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-[34px] font-bold leading-none text-[#F0F6FC]">
              Tier List 173 Campeones
            </h2>
            <p className="mt-1 text-[13px] text-[#94ADC7]">
              Haz clic en cualquier campeón para abrir todas sus builds Meta, Win, Matchup y Pro / OTP desbloqueadas.
            </p>
          </div>
          <span className="rounded-[2px] border border-[#34D399]/50 bg-[#34D399]/10 px-2.5 py-1 text-[11px] font-bold uppercase text-[#34D399]">
            {filtered.length} campeones
          </span>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5">
          <div className="inline-flex overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#06090F]" role="group">
            {ROLE_TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                aria-pressed={role === t.id}
                onClick={() => setRole(t.id)}
                className={`min-h-[30px] px-3 text-[11.5px] font-bold uppercase ${
                  role === t.id
                    ? 'bg-[#22D3EE] text-[#050910]'
                    : 'text-[#8BA0B8] hover:text-[#F0F6FC]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrar campeón o runa..."
            className="min-h-[30px] w-full max-w-[260px] rounded-[2px] border border-[#1E3048] bg-[#050910] px-2.5 text-[12px] text-[#F0F6FC] outline-none focus:border-[#22D3EE]"
          />
        </div>
      </PrioritySlab>

      {loading ? (
        <div className="hex-panel rounded-[2px] p-6 text-center text-[13px] text-[#94ADC7]">
          Cargando Tier List del parche {patchVersion}...
        </div>
      ) : (
        <div className="hex-panel overflow-x-auto rounded-[2px]">
          <table className="w-full min-w-[680px] text-left text-[12.5px]">
            <thead className="border-b border-[#1B2A3E] bg-[#070E18] text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#8BA0B8]">
              <tr>
                <th className="px-3 py-2.5">Tier</th>
                <th className="px-3 py-2.5">Campeón</th>
                <th className="px-3 py-2.5">Rol</th>
                <th className="px-3 py-2.5">Runa Meta</th>
                <th className="px-3 py-2.5">Núcleo</th>
                <th className="px-3 py-2.5">Builds</th>
                <th className="px-3 py-2.5 text-right">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#132032]">
              {filtered.map((e) => (
                <tr
                  key={`${e.championKey}-${e.role}`}
                  onClick={() => onSelectChampion(e.championKey, e.role)}
                  className="cursor-pointer transition hover:bg-[#22D3EE]/[0.07]"
                >
                  <td className="px-3 py-2">
                    <span className={`inline-flex w-9 justify-center rounded-[2px] border py-0.5 text-[11px] font-bold ${TIER_STYLE[e.tier]}`}>
                      {e.tier}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2.5">
                      <img src={e.iconUrl} alt={e.championName} className="h-8 w-8 rounded-[2px] border border-[#1B2A3E] object-cover" />
                      <div>
                        <p className="font-bold text-[#F0F6FC]">{e.championName}</p>
                        <p className="text-[10.5px] text-[#8BA0B8]">{e.tag}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-3 py-2 text-[11px] font-semibold uppercase text-[#94ADC7]">{e.role}</td>
                  <td className="px-3 py-2 text-[#22D3EE]">{e.keystoneName}</td>
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-1">
                      {e.coreItems.map((it) => (
                        <img
                          key={it.itemId}
                          src={it.iconUrl}
                          alt={it.name}
                          title={it.name}
                          className="h-7 w-7 rounded-[2px] border border-[#1B2A3E] bg-[#050910] object-cover"
                        />
                      ))}
                    </div>
                  </td>
                  <td className="px-3 py-2 text-[11.5px] text-[#D6E2F0] tabular-nums">
                    {e.buildsCount} <span className="text-[#E9B949]">({e.proCount} Pro/OTP)</span>
                    {typeof e.winRate === 'number' && (
                      <span
                        className={`ml-2 rounded-[2px] border px-1.5 py-0.5 text-[10px] font-bold ${
                          e.winRate >= 52
                            ? 'border-[#34D399]/50 bg-[#34D399]/12 text-[#34D399]'
                            : e.winRate < 49
                              ? 'border-[#FB7185]/50 bg-[#FB7185]/12 text-[#FB7185]'
                              : 'border-[#22D3EE]/40 bg-[#22D3EE]/10 text-[#22D3EE]'
                        }`}
                      >
                        {e.winRate.toFixed(1)}% WR
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <span className="rounded-[2px] border border-[#22D3EE]/50 bg-[#22D3EE]/10 px-2 py-1 text-[11px] font-bold text-[#22D3EE]">
                      Abrir
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

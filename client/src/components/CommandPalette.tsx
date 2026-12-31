import { Activity, Compass, FileSearch, Map, Search, Settings, ShieldCheck, Swords, Trophy, User, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { ChampionCatalogEntry, Role } from '../../../shared/types';

export type PaletteTab = 'profile' | 'soloq' | 'draft' | 'tierlist' | 'plan' | 'live' | 'autopsy';

interface CommandPaletteProps {
  open: boolean;
  zenMode: boolean;
  onClose: () => void;
  onSelectChampion: (championKey: string, role: Role) => void;
  onNavigateTab: (tab: PaletteTab) => void;
  onToggleZen: () => void;
  onOpenSettings: () => void;
}

const ROLE_SHORT: Record<Role, string> = {
  TOP: 'TOP',
  JUNGLE: 'JG',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUPP',
};

const QUICK_ACTIONS: { id: string; label: string; hint: string; icon: typeof User; tab?: PaletteTab; action?: 'zen' | 'settings' }[] = [
  { id: 'tab-draft', label: 'Draft & Pro Builds', hint: 'Ir a sección', icon: Compass, tab: 'draft' },
  { id: 'tab-live', label: 'En Vivo · Centro Táctico', hint: 'Ir a sección', icon: Activity, tab: 'live' },
  { id: 'tab-tierlist', label: 'Tier List 173 Campeones', hint: 'Ir a sección', icon: Trophy, tab: 'tierlist' },
  { id: 'tab-plan', label: 'Plan de Partida', hint: 'Ir a sección', icon: Map, tab: 'plan' },
  { id: 'tab-soloq', label: 'Solo Q & Remontada', hint: 'Ir a sección', icon: Swords, tab: 'soloq' },
  { id: 'tab-profile', label: 'Perfil & Hexágono GPI', hint: 'Ir a sección', icon: User, tab: 'profile' },
  { id: 'tab-autopsy', label: 'Autopsia Post-Partida', hint: 'Ir a sección', icon: FileSearch, tab: 'autopsy' },
  { id: 'act-zen', label: 'Alternar Modo Zen', hint: 'Protección mental', icon: ShieldCheck, action: 'zen' },
  { id: 'act-settings', label: 'Ajustes / Conectar Android (QR)', hint: 'Configuración', icon: Settings, action: 'settings' },
];

type PaletteItem =
  | { kind: 'champion'; key: string; entry: ChampionCatalogEntry }
  | { kind: 'action'; key: string; item: (typeof QUICK_ACTIONS)[number] };

export function CommandPalette({
  open,
  zenMode,
  onClose,
  onSelectChampion,
  onNavigateTab,
  onToggleZen,
  onOpenSettings,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [catalog, setCatalog] = useState<ChampionCatalogEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fetchedRef = useRef(false);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setActiveIndex(0);
    const t = setTimeout(() => inputRef.current?.focus(), 20);
    if (!fetchedRef.current && catalog.length === 0) {
      fetchedRef.current = true;
      setLoading(true);
      fetch('/api/champions')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: ChampionCatalogEntry[] | { champions?: ChampionCatalogEntry[] } | null) => {
          const list = Array.isArray(data)
            ? data
            : Array.isArray(data?.champions)
              ? data.champions
              : [];
          if (list.length > 0) setCatalog(list);
          else fetchedRef.current = false;
        })
        .catch(() => {
          fetchedRef.current = false;
        })
        .finally(() => setLoading(false));
    }
    return () => clearTimeout(t);
  }, [open, catalog.length]);

  const items = useMemo<PaletteItem[]>(() => {
    const q = query.trim().toLowerCase();
    const out: PaletteItem[] = [];

    const matchedChamps = q
      ? catalog.filter(
          (c) =>
            c.championName.toLowerCase().includes(q) ||
            c.championKey.toLowerCase().includes(q) ||
            c.roles.some((r) => ROLE_SHORT[r].toLowerCase().includes(q) || r.toLowerCase().includes(q))
        )
      : catalog.slice(0, 6);

    for (const entry of matchedChamps.slice(0, 12)) {
      out.push({ kind: 'champion', key: `c-${entry.championKey}`, entry });
    }

    const matchedActions = q
      ? QUICK_ACTIONS.filter((a) => a.label.toLowerCase().includes(q) || a.hint.toLowerCase().includes(q))
      : QUICK_ACTIONS;

    for (const item of matchedActions) {
      out.push({ kind: 'action', key: item.id, item });
    }

    return out;
  }, [query, catalog]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  if (!open) return null;

  const activate = (picked: PaletteItem) => {
    if (picked.kind === 'champion') {
      onSelectChampion(picked.entry.championKey, picked.entry.roles[0] || 'MIDDLE');
      onClose();
      return;
    }
    if (picked.item.tab) onNavigateTab(picked.item.tab);
    else if (picked.item.action === 'zen') onToggleZen();
    else if (picked.item.action === 'settings') onOpenSettings();
    onClose();
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[activeIndex]) {
      e.preventDefault();
      activate(items[activeIndex]);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#02050B]/74 px-4 pt-[10vh] backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Buscador rápido de Prio"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onKeyDown={handleKeyDown}
    >
      <div className="hex-slab sss-fade-in w-full max-w-[640px] overflow-hidden rounded-[6px] border border-[#22D3EE]/35 shadow-[0_32px_80px_-20px_rgba(0,0,0,0.95),0_0_50px_-20px_rgba(34,211,238,0.35)]">
        {/* Top specular hairline */}
        <div
          aria-hidden="true"
          className="h-[2px] w-full bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]"
        />

        {/* Search input */}
        <div className="flex items-center gap-3 border-b border-white/[0.08] px-4 py-3.5">
          <Search className="h-4.5 w-4.5 shrink-0 text-[#22D3EE]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar 173 campeones, roles o secciones de Prio..."
            className="w-full bg-transparent text-[15px] text-[#F0F6FC] placeholder-[#7B92AC] outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar buscador"
            className="rounded-[3px] border border-white/[0.12] bg-white/[0.04] p-1 text-[#94ADC7] transition hover:border-[#22D3EE]/50 hover:text-[#F0F6FC]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>

        {/* Results */}
        <div className="max-h-[420px] overflow-y-auto p-2">
          {loading && catalog.length === 0 && (
            <p className="px-3 py-4 text-center text-[12.5px] text-[#94ADC7]">
              Cargando catálogo de campeones...
            </p>
          )}

          {!loading && items.length === 0 && (
            <p className="px-3 py-6 text-center text-[13px] text-[#94ADC7]">
              Sin resultados para &ldquo;{query}&rdquo;.
            </p>
          )}

          <div className="space-y-0.5">
            {items.map((it, idx) => {
              const selected = idx === activeIndex;
              if (it.kind === 'champion') {
                const c = it.entry;
                const roleLabel = ROLE_SHORT[c.roles[0] || 'MIDDLE'];
                return (
                  <button
                    key={it.key}
                    type="button"
                    onMouseEnter={() => setActiveIndex(idx)}
                    onClick={() => activate(it)}
                    className={`flex w-full items-center justify-between gap-3 rounded-[4px] border px-3 py-2 text-left transition ${
                      selected
                        ? 'border-[#22D3EE]/55 bg-[#22D3EE]/[0.12] text-[#F0F6FC]'
                        : 'border-transparent text-[#D6E2F0] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={c.iconUrl}
                        alt={c.championName}
                        className="h-8 w-8 shrink-0 rounded-[3px] border border-white/[0.15] object-cover"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-[13.5px] font-bold">{c.championName}</span>
                          <span className="rounded-[2px] border border-[#22D3EE]/35 bg-[#22D3EE]/10 px-1.5 py-0 text-[9.5px] font-bold text-[#22D3EE]">
                            {roleLabel}
                          </span>
                          <span
                            className={`text-[9.5px] font-bold uppercase ${
                              c.damageType === 'AP'
                                ? 'text-[#38BDF8]'
                                : c.damageType === 'AD'
                                  ? 'text-[#F97316]'
                                  : 'text-[#E9B949]'
                            }`}
                          >
                            {c.damageType}
                          </span>
                        </div>
                        <p className="truncate text-[11px] text-[#8BA0B8]">
                          Abrir Builds Pro & Runas
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-[10.5px] font-semibold text-[#E9B949]">
                      Enter ↵
                    </span>
                  </button>
                );
              }

              const Icon = it.item.icon;
              return (
                <button
                  key={it.key}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => activate(it)}
                  className={`flex w-full items-center justify-between gap-3 rounded-[4px] border px-3 py-2 text-left transition ${
                    selected
                      ? 'border-[#22D3EE]/55 bg-[#22D3EE]/[0.12] text-[#F0F6FC]'
                      : 'border-transparent text-[#CBD5E1] hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <span className="flex h-7 w-7 items-center justify-center rounded-[3px] border border-white/[0.1] bg-white/[0.04] text-[#22D3EE]">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <span className="text-[13px] font-semibold">
                      {it.item.action === 'zen'
                        ? `Modo Zen: ${zenMode ? 'Desactivar' : 'Activar'}`
                        : it.item.label}
                    </span>
                  </div>
                  <span className="text-[10.5px] text-[#8BA0B8]">{it.item.hint}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer hints */}
        <div className="flex items-center justify-between border-t border-white/[0.08] bg-[#040812]/80 px-4 py-2 text-[10.5px] text-[#7B92AC]">
          <div className="flex items-center gap-3">
            <span>
              <kbd className="rounded-[2px] border border-white/[0.14] bg-white/[0.05] px-1.5 py-0.5 text-[#D6E2F0]">↑↓</kbd>{' '}
              Navegar
            </span>
            <span>
              <kbd className="rounded-[2px] border border-white/[0.14] bg-white/[0.05] px-1.5 py-0.5 text-[#D6E2F0]">Enter</kbd>{' '}
              Abrir
            </span>
            <span>
              <kbd className="rounded-[2px] border border-white/[0.14] bg-white/[0.05] px-1.5 py-0.5 text-[#D6E2F0]">Esc</kbd>{' '}
              Cerrar
            </span>
          </div>
          <span className="font-semibold text-[#22D3EE]">PRO & OTP 100% LIBRE</span>
        </div>
      </div>
    </div>
  );
}

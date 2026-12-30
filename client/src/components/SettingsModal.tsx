import { Plus, Save, X } from 'lucide-react';
import { useState } from 'react';
import type { PublicUserConfig, RiotRegion, Role, UpdateConfigRequest } from '../../../shared/types';

interface SettingsModalProps {
  config: PublicUserConfig;
  onSave: (partial: UpdateConfigRequest) => Promise<void>;
  onClose: () => void;
}

const REGIONS: RiotRegion[] = ['LA2', 'LA1', 'BR1', 'NA1', 'EUW1', 'KR'];
const ROLES: { value: Role; label: string }[] = [
  { value: 'TOP', label: 'Top' },
  { value: 'JUNGLE', label: 'Jungla' },
  { value: 'MIDDLE', label: 'Mid' },
  { value: 'BOTTOM', label: 'ADC' },
  { value: 'UTILITY', label: 'Support' },
];
const ELOS = ['Plata', 'Oro', 'Platino', 'Esmeralda', 'Diamante', 'Master'];

export function SettingsModal({ config, onSave, onClose }: SettingsModalProps) {
  const [lolInstallPath, setLolInstallPath] = useState(config.lolInstallPath);
  const [riotApiKey, setRiotApiKey] = useState('');
  const [clearKey, setClearKey] = useState(false);
  const [region, setRegion] = useState<RiotRegion>(config.region);
  const [summonerName, setSummonerName] = useState(config.summonerName);
  const [primaryRole, setPrimaryRole] = useState<Role>(config.primaryRole);
  const [targetElo, setTargetElo] = useState(config.targetElo);
  const [pool, setPool] = useState<string[]>(config.championPool);
  const [newChamp, setNewChamp] = useState('');
  const [saving, setSaving] = useState(false);

  const addChamp = () => {
    const clean = newChamp.trim();
    if (!clean || pool.some((c) => c.toLowerCase() === clean.toLowerCase())) return;
    setPool([...pool, clean]);
    setNewChamp('');
  };

  const removeChamp = (name: string) => {
    setPool(pool.filter((c) => c !== name));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const payload: UpdateConfigRequest = {
        lolInstallPath,
        region,
        summonerName,
        primaryRole,
        targetElo,
        championPool: pool,
      };
      if (clearKey) {
        payload.clearRiotApiKey = true;
      } else if (riotApiKey.trim()) {
        payload.riotApiKey = riotApiKey.trim();
      }
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#1F2937] bg-[#111827] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#1F2937] px-5 py-4">
          <h2 className="text-base font-extrabold text-white">Ajustes de Prio</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-[#1F2937] hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block font-semibold text-slate-300">Riot ID (Nombre#TAG)</span>
              <input
                value={summonerName}
                onChange={(e) => setSummonerName(e.target.value)}
                placeholder="TuNick#LAS"
                className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block font-semibold text-slate-300">Región</span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RiotRegion)}
                className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-semibold text-slate-300">Rol Principal</span>
              <select
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value as Role)}
                className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block font-semibold text-slate-300">Elo Objetivo (Curva de Oro)</span>
              <select
                value={targetElo}
                onChange={(e) => setTargetElo(e.target.value)}
                className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
              >
                {ELOS.map((e) => (
                  <option key={e} value={e}>
                    {e}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="block">
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="font-semibold text-slate-300">
                Riot API Key (Opcional — solo para Autopsia post-partida real)
              </span>
              {config.riotApiKeySet && !clearKey && (
                <button
                  type="button"
                  onClick={() => {
                    setClearKey(true);
                    setRiotApiKey('');
                  }}
                  className="text-[11px] font-semibold text-red-400 hover:text-red-300"
                >
                  Borrar clave
                </button>
              )}
            </div>
            <input
              type="password"
              value={riotApiKey}
              onChange={(e) => {
                setRiotApiKey(e.target.value);
                if (clearKey && e.target.value.trim()) setClearKey(false);
              }}
              placeholder={
                config.riotApiKeySet && !clearKey
                  ? 'Clave guardada (deja vacío para conservar)'
                  : 'RGAPI-xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx'
              }
              className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
            />
            {clearKey && (
              <span className="mt-1 block text-[11px] text-amber-300">
                Se borrará tu clave al guardar ajustes.
              </span>
            )}
            <span className="mt-1 block text-[11px] text-slate-400">
              Gratis en <span className="text-[#C8AA6E]">developer.riotgames.com</span>. Las keys de desarrollo duran 24h y nunca salen de tu PC.
            </span>
          </div>

          <label className="block">
            <span className="mb-1 block font-semibold text-slate-300">Carpeta de instalación de LoL</span>
            <input
              value={lolInstallPath}
              onChange={(e) => setLolInstallPath(e.target.value)}
              className="w-full rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
            />
          </label>

          {/* Editor de Champion Pool */}
          <div>
            <span className="mb-1.5 block font-semibold text-slate-300">
              Tu Champion Pool (el Draft Engine priorizará estos campeones)
            </span>
            <div className="mb-2 flex flex-wrap gap-1.5">
              {pool.map((c) => (
                <span
                  key={c}
                  className="inline-flex items-center gap-1 rounded-full border border-[#C8AA6E]/40 bg-[#C8AA6E]/10 px-2.5 py-1 font-semibold text-[#C8AA6E]"
                >
                  {c}
                  <button
                    onClick={() => removeChamp(c)}
                    className="text-[#C8AA6E]/70 hover:text-white"
                    aria-label={`Quitar ${c}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={newChamp}
                onChange={(e) => setNewChamp(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    addChamp();
                  }
                }}
                placeholder="Ej: Syndra, Orianna, Lee Sin..."
                className="flex-1 rounded-lg border border-[#1F2937] bg-[#090D16] px-3 py-2 text-white outline-none focus:border-[#0AC8B9]"
              />
              <button
                onClick={addChamp}
                className="inline-flex items-center gap-1 rounded-lg border border-[#1F2937] bg-[#1F2937] px-3 py-2 font-semibold text-white hover:bg-slate-700"
              >
                <Plus className="h-3.5 w-3.5" /> Añadir
              </button>
            </div>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t border-[#1F2937] px-5 py-3">
          <button
            onClick={onClose}
            className="rounded-lg border border-[#1F2937] px-4 py-2 text-xs font-semibold text-slate-300 hover:text-white"
          >
            Cancelar
          </button>
          <button
            onClick={() => void handleSave()}
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0AC8B9] px-4 py-2 text-xs font-bold text-[#090D16] hover:bg-[#1ad6c7] disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Guardando...' : 'Guardar Ajustes'}
          </button>
        </div>
      </div>
    </div>
  );
}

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
      if (clearKey) payload.clearRiotApiKey = true;
      else if (riotApiKey.trim()) payload.riotApiKey = riotApiKey.trim();
      await onSave(payload);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Ajustes de Prio"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto border border-[#2C3437] bg-[#181D1F]">
        <div className="flex items-center justify-between border-b border-[#2C3437] px-5 py-4">
          <h2 className="text-[18px] font-semibold text-[#E9EEEC]">Ajustes de Prio</h2>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex min-h-[36px] min-w-[36px] items-center justify-center rounded-[4px] border border-[#2C3437] text-[#9BA8A8] hover:text-[#E9EEEC]"
            aria-label="Cerrar ajustes"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-[14px]">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Riot ID (Nombre#TAG)</span>
              <input
                value={summonerName}
                onChange={(e) => setSummonerName(e.target.value)}
                placeholder="TuNick#LAS"
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Región</span>
              <select
                value={region}
                onChange={(e) => setRegion(e.target.value as RiotRegion)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Rol principal</span>
              <select
                value={primaryRole}
                onChange={(e) => setPrimaryRole(e.target.value as Role)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[13px] text-[#9BA8A8]">Elo de referencia</span>
              <select
                value={targetElo}
                onChange={(e) => setTargetElo(e.target.value)}
                className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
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
              <span className="text-[13px] text-[#9BA8A8]">
                Riot API Key (opcional, para completar hasta 20 partidas)
              </span>
              {config.riotApiKeySet && !clearKey && (
                <button
                  type="button"
                  onClick={() => {
                    setClearKey(true);
                    setRiotApiKey('');
                  }}
                  className="text-[13px] font-semibold text-[#F0646A] hover:underline"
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
              className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
            />
            {clearKey && (
              <p className="mt-1 text-[13px] text-[#E9B949]">
                Se borrará tu clave al guardar.
              </p>
            )}
          </div>

          <label className="block">
            <span className="mb-1 block text-[13px] text-[#9BA8A8]">Carpeta de instalación de LoL</span>
            <input
              value={lolInstallPath}
              onChange={(e) => setLolInstallPath(e.target.value)}
              className="min-h-[38px] w-full rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
            />
          </label>

          <div>
            <span className="mb-1.5 block text-[13px] text-[#9BA8A8]">Tu champion pool</span>
            <div className="mb-2 flex flex-wrap gap-2">
              {pool.map((c) => (
                <span
                  key={c}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[4px] border border-[#2C3437] bg-[#101314] px-2.5 text-[13px] text-[#E9EEEC]"
                >
                  {c}
                  <button
                    type="button"
                    onClick={() => removeChamp(c)}
                    className="text-[#9BA8A8] hover:text-[#E9EEEC]"
                    aria-label={`Quitar ${c}`}
                  >
                    <X className="h-3.5 w-3.5" />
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
                placeholder="Shaco, Teemo, Shen..."
                className="min-h-[38px] flex-1 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[#E9EEEC]"
              />
              <button
                type="button"
                onClick={addChamp}
                className="inline-flex min-h-[38px] items-center gap-1 rounded-[4px] border border-[#2C3437] bg-[#101314] px-3 text-[13px] font-semibold text-[#E9EEEC] hover:border-[#9BA8A8]"
              >
                <Plus className="h-4 w-4" /> Añadir
              </button>
            </div>
          </div>
        </div>

        <div className="space-y-3 border-t border-[#2C3437] px-5 py-4">
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[38px] rounded-[4px] border border-[#2C3437] px-4 text-[14px] font-semibold text-[#9BA8A8] hover:text-[#E9EEEC]"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[4px] bg-[#E9EEEC] px-4 text-[14px] font-semibold text-[#101314] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? 'Guardando...' : 'Guardar'}
            </button>
          </div>

          <p className="text-[13px] leading-snug text-[#9BA8A8]">
            Prio no cuenta con el respaldo de Riot Games y no refleja las opiniones ni los puntos de vista de Riot Games ni de ninguna persona involucrada oficialmente en la producción o gestión de League of Legends. League of Legends y Riot Games son marcas comerciales o marcas registradas de Riot Games, Inc.
          </p>
        </div>
      </div>
    </div>
  );
}

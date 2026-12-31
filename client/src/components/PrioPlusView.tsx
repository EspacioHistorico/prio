import { Check, Crown, KeyRound, Sparkles } from 'lucide-react';
import { useState } from 'react';
import type { AppThemeId, LicenseStatus, UpdateConfigRequest } from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';

interface PrioPlusViewProps {
  theme: AppThemeId;
  animatedBackground: boolean;
  seasonalEffects: boolean;
  license?: LicenseStatus;
  onUpdateConfig: (partial: UpdateConfigRequest) => Promise<void>;
  onRefreshState?: () => void;
}

const THEMES: { id: AppThemeId; name: string; swatch: string; desc: string }[] = [
  { id: 'hextech', name: 'Hextech Obsidiana', swatch: 'from-[#22D3EE] to-[#E9B949]', desc: 'Clásico oficial de Prio' },
  { id: 'noxus', name: 'Noxus Carmesí', swatch: 'from-[#FB7185] to-[#F97316]', desc: 'Ascuas rojas y hierro oscuro' },
  { id: 'piltover', name: 'Arcane Piltover', swatch: 'from-[#E9B949] to-[#38BDF8]', desc: 'Latón dorado y energía hex' },
  { id: 'void', name: 'Vacío Púrpura', swatch: 'from-[#C084FC] to-[#F472B6]', desc: 'Cosmos violeta abisal' },
  { id: 'ionia', name: 'Jonia Esmeralda', swatch: 'from-[#34D399] to-[#F9A8D4]', desc: 'Brisa jade y pétalos' },
];

export function PrioPlusView({
  theme,
  animatedBackground,
  seasonalEffects,
  license,
  onUpdateConfig,
}: PrioPlusViewProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const isActive = Boolean(license?.active);
  const tierLabel =
    license?.tier === 'founder'
      ? 'FUNDADOR DE POR VIDA'
      : license?.tier === 'plus'
        ? 'PRIO+ ACTIVO'
        : 'PLAN GRATIS';

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch('/api/license/activate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ licenseKey: keyInput.trim() }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      setMsg({ ok: Boolean(data.ok), text: data.message || (data.ok ? 'Licencia activada.' : 'Clave inválida.') });
      if (data.ok) setKeyInput('');
    } catch {
      setMsg({ ok: false, text: 'Error comunicando con Prio local.' });
    } finally {
      setBusy(false);
    }
  };

  const handleDeactivate = async () => {
    setBusy(true);
    try {
      await fetch('/api/license/deactivate', { method: 'POST' });
      setMsg({ ok: true, text: 'Licencia desactivada en este equipo.' });
    } finally {
      setBusy(false);
    }
  };

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({ rx: -py * 16, ry: px * 22 });
  };

  return (
    <div className="sss-fade-in space-y-6">
      {/* HERO con Pase 3D Ondeante */}
      <PrioritySlab label="Prio+ · Temas Vivos & Pase Fundador">
        <div className="grid items-center gap-6 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <div className="mb-2 inline-flex items-center gap-2 rounded-[3px] border border-[#E9B949]/50 bg-[#E9B949]/12 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
              <Crown className="h-3.5 w-3.5" />
              {tierLabel}
            </div>
            <h2 className="font-display text-[42px] font-bold leading-none text-[#F0F6FC] sm:text-[52px]">
              Mitad de precio que Blitz.<br />
              <span className="bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949] bg-clip-text text-transparent">
                Doble de potencia.
              </span>
            </h2>
            <p className="mt-2 max-w-xl text-[14px] text-[#94ADC7]">
              Las <strong className="text-[#F0F6FC]">173/173 Builds Pro y OTP siguen 100% gratis para todos</strong>.
              Prio+ desbloquea los Fondos Vivos SSS, Control Remoto Android Pro, historial ilimitado en la nube y experiencia 0% banners.
            </p>
          </div>

          {/* 3D Waving Metallic Pass */}
          <div
            className="flex justify-center"
            onMouseMove={handleMove}
            onMouseLeave={() => setTilt({ rx: 0, ry: 0 })}
          >
            <div
              className="prio-pass-3d relative h-[196px] w-[320px] select-none rounded-[12px] border border-[#E9B949]/70 p-5 shadow-[0_24px_60px_-14px_rgba(233,185,73,0.45)]"
              style={{
                transform: `perspective(900px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
              }}
            >
              <div className="prio-pass-sheen pointer-events-none absolute inset-0 rounded-[12px]" />
              <div className="relative z-10 flex h-full flex-col justify-between">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-[#FDE68A]">
                      HEXTECH EDITION
                    </p>
                    <p className="font-display text-[36px] font-bold leading-none text-[#FFFDF5]">
                      PRIO+ PASS
                    </p>
                  </div>
                  <Sparkles className="h-6 w-6 text-[#22D3EE]" />
                </div>
                <div className="flex items-end justify-between border-t border-[#E9B949]/40 pt-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.14em] text-[#E9D5A1]">
                      Acceso Global · Windows &amp; Android
                    </p>
                    <p className="text-[13px] font-bold text-[#F0F6FC]">
                      {isActive ? license?.keyMasked || 'ACTIVO' : 'Desde $1.25 / mes'}
                    </p>
                  </div>
                  <span className="rounded-[3px] border border-[#22D3EE]/70 bg-[#050910]/70 px-2 py-0.5 text-[10px] font-bold text-[#22D3EE]">
                    {license?.tier === 'founder' ? '∞ VIDA' : '2026–2027'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </PrioritySlab>

      {/* Planes que rompen el precio de Blitz ($3.99 / $2.67) */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="hex-panel flex flex-col justify-between rounded-[4px] p-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94ADC7]">
              Prio+ Mensual
            </p>
            <p className="mt-2 font-display text-[44px] font-bold leading-none text-[#F0F6FC]">
              $1.99 <span className="font-sans text-[13px] font-normal text-[#8BA0B8]">/ mes</span>
            </p>
            <p className="mt-1 text-[12px] text-[#34D399]">50% más barato que Blitz ($3.99)</p>
            <ul className="mt-4 space-y-1.5 text-[12.5px] text-[#CBD5E1]">
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> Todos los Temas Vivos SSS</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> 0% banners en App y Web</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> Control Android QR Pro</li>
            </ul>
          </div>
        </div>

        <div className="hex-slab relative flex flex-col justify-between overflow-hidden rounded-[4px] border border-[#22D3EE]/60 p-5 shadow-[0_0_32px_-12px_rgba(34,211,238,0.45)]">
          <div className="absolute right-3 top-3 rounded-[2px] bg-[#22D3EE] px-2 py-0.5 text-[10px] font-bold uppercase text-[#050910]">
            Más Popular
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
              Prio+ Anual
            </p>
            <p className="mt-2 font-display text-[44px] font-bold leading-none text-[#F0F6FC]">
              $1.25 <span className="font-sans text-[13px] font-normal text-[#8BA0B8]">/ mes</span>
            </p>
            <p className="mt-1 text-[12px] text-[#22D3EE]">$14.99 facturado al año · Ahorra 37%</p>
            <ul className="mt-4 space-y-1.5 text-[12.5px] text-[#CBD5E1]">
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#22D3EE]" /> Todo lo de Prio+ Mensual</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#22D3EE]" /> Autopsia e historial ilimitado</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#22D3EE]" /> Acceso anticipado a novedades</li>
            </ul>
          </div>
        </div>

        <div className="hex-panel flex flex-col justify-between rounded-[4px] border border-[#E9B949]/60 p-5">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
              Pase Fundador (100 cupos)
            </p>
            <p className="mt-2 font-display text-[44px] font-bold leading-none text-[#E9B949]">
              $19 <span className="font-sans text-[13px] font-normal text-[#8BA0B8]">único</span>
            </p>
            <p className="mt-1 text-[12px] text-[#FDE68A]">Prio+ de por vida · Un solo pago</p>
            <ul className="mt-4 space-y-1.5 text-[12.5px] text-[#CBD5E1]">
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Sin cuotas mensuales nunca</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Insignia dorada Fundador</li>
              <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Apoyas el desarrollo indie</li>
            </ul>
          </div>
        </div>
      </div>

      {/* Estudio de Temas Vivos (Vista previa instantánea!) */}
      <section className="hex-panel rounded-[4px] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
              Estudio de Fondos Vivos SSS
            </h3>
            <p className="text-[12px] text-[#94ADC7]">
              Prueba los temas ahora mismo. Las animaciones se pausan solas al entrar a partida (0 FPS perdidos).
            </p>
          </div>
          <div className="flex flex-wrap gap-3 text-[12px]">
            <label className="flex cursor-pointer items-center gap-2 text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={animatedBackground}
                onChange={(e) => void onUpdateConfig({ animatedBackground: e.target.checked })}
                className="h-4 w-4 accent-[#22D3EE]"
              />
              Partículas 60fps
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-[#F0F6FC]">
              <input
                type="checkbox"
                checked={seasonalEffects}
                onChange={(e) => void onUpdateConfig({ seasonalEffects: e.target.checked })}
                className="h-4 w-4 accent-[#E9B949]"
              />
              Evento de temporada
            </label>
          </div>
        </div>

        <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
          {THEMES.map((t) => {
            const active = theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => void onUpdateConfig({ theme: t.id })}
                className={`rounded-[4px] border p-3 text-left transition ${
                  active
                    ? 'border-[#22D3EE] bg-[#0C2234]/85 shadow-[0_0_18px_-6px_rgba(34,211,238,0.5)]'
                    : 'border-white/[0.1] bg-[#070E1A]/75 hover:border-[#22D3EE]/50'
                }`}
              >
                <div className={`mb-2 h-2.5 w-full rounded-[2px] bg-gradient-to-r ${t.swatch}`} />
                <p className="text-[12.5px] font-bold text-[#F0F6FC]">{t.name}</p>
                <p className="text-[10.5px] text-[#8BA0B8]">{t.desc}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Activación de Licencia (Lemon Squeezy / Fundador) */}
      <section className="hex-panel rounded-[4px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#E9B949]" />
            <div>
              <h3 className="text-[14px] font-bold text-[#F0F6FC]">Activar clave Prio+ / Fundador</h3>
              <p className="text-[12px] text-[#94ADC7]">
                Validación automática global compatible con Lemon Squeezy (Visa, Mastercard, Apple Pay, PayPal).
              </p>
            </div>
          </div>

          {isActive ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleDeactivate()}
              className="hex-btn-ghost rounded-[3px] px-3 py-1.5 text-[12px] font-bold text-[#FB7185]"
            >
              Desactivar licencia
            </button>
          ) : (
            <form onSubmit={(e) => void handleActivate(e)} className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="PRIO-XXXX-XXXX-XXXX"
                className="min-h-[36px] w-[240px] rounded-[3px] border border-white/[0.15] bg-[#050910] px-3 text-[13px] text-[#F0F6FC] outline-none focus:border-[#E9B949]"
              />
              <button
                type="submit"
                disabled={busy || keyInput.trim().length < 8}
                className="hex-btn-gold rounded-[3px] px-4 py-1.5 text-[12.5px] font-bold disabled:opacity-50"
              >
                {busy ? 'Validando...' : 'Activar'}
              </button>
            </form>
          )}
        </div>
        {msg && (
          <p className={`mt-2 text-[12.5px] font-semibold ${msg.ok ? 'text-[#34D399]' : 'text-[#FB7185]'}`}>
            {msg.text}
          </p>
        )}
      </section>
    </div>
  );
}

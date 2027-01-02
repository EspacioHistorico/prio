import { Check, Crown, ExternalLink, Eye, KeyRound, Lock, ShieldCheck, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { AppThemeId, LicenseStatus, UpdateConfigRequest } from '../../../shared/types';
import { PrioritySlab } from './PrioritySlab';

interface PrioPlusViewProps {
  theme: AppThemeId;
  savedTheme?: AppThemeId;
  previewTheme?: AppThemeId | null;
  previewSecondsLeft?: number;
  animatedBackground: boolean;
  seasonalEffects: boolean;
  license?: LicenseStatus;
  onUpdateConfig: (partial: UpdateConfigRequest) => Promise<void>;
  onStartThemePreview?: (theme: AppThemeId) => void;
  onCancelThemePreview?: () => void;
  onRefreshState?: () => void;
}

type PlanId = 'monthly' | 'annual' | 'founder';

interface SiteConfig {
  cloudUrl: string;
  checkoutMonthlyUrl: string;
  checkoutAnnualUrl: string;
  checkoutFounderUrl: string;
}

const PLAN_INFO: Record<PlanId, { name: string; price: string; detail: string }> = {
  monthly: {
    name: 'Prio+ Mensual',
    price: '$1.99 / mes',
    detail: 'Cancela cuando quieras · 50% más barato que Blitz ($3.99)',
  },
  annual: {
    name: 'Prio+ Anual',
    price: '$14.99 / año ($1.25/mes)',
    detail: 'Ahorras 37% · Incluye acceso anticipado a novedades 2027',
  },
  founder: {
    name: 'Pase Fundador (100 cupos)',
    price: '$19 pago único',
    detail: 'Prio+ de por vida · Sin cuotas mensuales nunca',
  },
};

const THEMES: {
  id: AppThemeId;
  name: string;
  swatch: string;
  cardBg: string;
  effectBadge: string;
  desc: string;
  premium: boolean;
}[] = [
  {
    id: 'hextech',
    name: 'Hextech Obsidiana',
    swatch: 'from-[#22D3EE] to-[#E9B949]',
    cardBg: 'linear-gradient(135deg, rgba(14,32,48,0.92), rgba(5,9,18,0.95))',
    effectBadge: 'Chispas cian/oro',
    desc: 'Clásico oficial de Prio',
    premium: false,
  },
  {
    id: 'noxus',
    name: 'Noxus Carmesí',
    swatch: 'from-[#FF3B5C] to-[#F97316]',
    cardBg: 'linear-gradient(135deg, rgba(64,12,24,0.92), rgba(16,5,8,0.96))',
    effectBadge: 'Brasas volcánicas',
    desc: 'Hierro oscuro y fuego carmesí',
    premium: true,
  },
  {
    id: 'piltover',
    name: 'Arcane Piltover',
    swatch: 'from-[#F5C451] to-[#38BDF8]',
    cardBg: 'linear-gradient(135deg, rgba(58,42,16,0.92), rgba(16,12,10,0.96))',
    effectBadge: 'Cristales dorados',
    desc: 'Latón real y energía hex',
    premium: true,
  },
  {
    id: 'void',
    name: 'Vacío Púrpura',
    swatch: 'from-[#C084FC] to-[#EC4899]',
    cardBg: 'linear-gradient(135deg, rgba(48,16,74,0.92), rgba(11,5,24,0.96))',
    effectBadge: 'Grietas del Vacío',
    desc: 'Ondas y cosmos violeta abisal',
    premium: true,
  },
  {
    id: 'ionia',
    name: 'Jonia Esmeralda',
    swatch: 'from-[#10B981] to-[#F9A8D4]',
    cardBg: 'linear-gradient(135deg, rgba(10,48,38,0.92), rgba(5,16,13,0.96))',
    effectBadge: 'Pétalos de cerezo',
    desc: 'Jade vivo y floración rosada',
    premium: true,
  },
];

export function PrioPlusView({
  theme,
  savedTheme,
  previewTheme,
  previewSecondsLeft = 0,
  animatedBackground,
  seasonalEffects,
  license,
  onUpdateConfig,
  onStartThemePreview,
  onCancelThemePreview,
}: PrioPlusViewProps) {
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });
  const [keyInput, setKeyInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [siteCfg, setSiteCfg] = useState<SiteConfig>({
    cloudUrl: 'https://www.priogg.com',
    checkoutMonthlyUrl: 'https://buy.polar.sh/polar_cl_Jz38tZ7NYbnpjkE75UjAbSIHxWKphjuqf08400E7cpX',
    checkoutAnnualUrl: 'https://buy.polar.sh/polar_cl_Lkx73Xt5alJ3f9tpZdgafD69G8yewL2MzW6hi2GUT6a',
    checkoutFounderUrl: 'https://buy.polar.sh/polar_cl_6cf3GVkMGPqDP81qXHC1WLIRR5cuG61DxEdjf1OjU9M',
  });
  const [checkoutModalPlan, setCheckoutModalPlan] = useState<PlanId | null>(null);
  const [promoLeft, setPromoLeft] = useState(() => {
    const diff = Math.max(0, Date.parse('2027-01-31T23:59:59-03:00') - Date.now());
    return {
      days: Math.floor(diff / 86400000),
      hours: Math.floor((diff % 86400000) / 3600000),
      mins: Math.floor((diff % 3600000) / 60000),
      secs: Math.floor((diff % 60000) / 1000),
    };
  });
  const licenseInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const endMs = Date.parse('2027-01-31T23:59:59-03:00');
    const id = setInterval(() => {
      const diff = Math.max(0, endMs - Date.now());
      setPromoLeft({
        days: Math.floor(diff / 86400000),
        hours: Math.floor((diff % 86400000) / 3600000),
        mins: Math.floor((diff % 3600000) / 60000),
        secs: Math.floor((diff % 60000) / 1000),
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    fetch('/api/cloud/site-config')
      .then((r) => (r.ok ? r.json() : null))
      .then((d: Partial<SiteConfig> | null) => {
        if (!d) return;
        setSiteCfg({
          cloudUrl: d.cloudUrl || 'https://www.priogg.com',
          checkoutMonthlyUrl:
            d.checkoutMonthlyUrl ||
            'https://buy.polar.sh/polar_cl_Jz38tZ7NYbnpjkE75UjAbSIHxWKphjuqf08400E7cpX',
          checkoutAnnualUrl:
            d.checkoutAnnualUrl ||
            'https://buy.polar.sh/polar_cl_Lkx73Xt5alJ3f9tpZdgafD69G8yewL2MzW6hi2GUT6a',
          checkoutFounderUrl:
            d.checkoutFounderUrl ||
            'https://buy.polar.sh/polar_cl_6cf3GVkMGPqDP81qXHC1WLIRR5cuG61DxEdjf1OjU9M',
        });
      })
      .catch(() => {});
  }, []);

  const isActive = Boolean(license?.active);
  const tierLabel =
    license?.tier === 'founder'
      ? 'FUNDADOR DE POR VIDA'
      : license?.tier === 'plus'
        ? 'PRIO+ ACTIVO'
        : 'PLAN GRATIS';

  const focusLicenseInput = () => {
    setCheckoutModalPlan(null);
    setTimeout(() => {
      licenseInputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      licenseInputRef.current?.focus();
    }, 80);
  };

  const handleSelectPlan = (plan: PlanId) => {
    const url =
      plan === 'monthly'
        ? siteCfg.checkoutMonthlyUrl
        : plan === 'annual'
          ? siteCfg.checkoutAnnualUrl
          : siteCfg.checkoutFounderUrl;

    if (url && url.startsWith('http')) {
      if (typeof window !== 'undefined' && window.prioDesktop?.openCheckout) {
        void window.prioDesktop.openCheckout(url);
      } else {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
      setMsg({
        ok: true,
        text: 'Ventana de pago seguro abierta. Al terminar verás tu clave PRIO-... en pantalla — cópiala y pégala aquí abajo para activar Prio+ al instante.',
      });
      focusLicenseInput();
      return;
    }

    setCheckoutModalPlan(plan);
  };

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
      setMsg({
        ok: Boolean(data.ok),
        text: data.message || (data.ok ? 'Licencia activada.' : 'Clave inválida.'),
      });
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

  const selectedPlanInfo = checkoutModalPlan ? PLAN_INFO[checkoutModalPlan] : null;

  return (
    <div className="sss-fade-in space-y-6">
      {/* HERO con Pase 3D Ondeante */}
      <PrioritySlab label="Prio+ · Edición 2027 · Temas Vivos">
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
              Prio+ desbloquea los Reinos Vivos SSS a 60fps, <strong className="text-[#F0F6FC]">3 Perfiles de HUD Tab</strong>, Control Remoto Android QR Pro, historial ilimitado y 0% banners.
            </p>
            <p className="mt-2 text-[12px] text-[#FDE68A]">
              Blitz Pro cuesta <strong>$4.99/mes ($59.88/año)</strong> · Mobalytics Plus <strong>$9.99/mes ($119.88/año)</strong>.
              Con Prio+ Fundador pagas <strong>$19 UNA sola vez</strong> de por vida.
            </p>
            {!isActive && (
              <div className="mt-4 flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handleSelectPlan('founder')}
                  className="prio-cta-magnet sss-shimmer-btn rounded-[4px] px-5 py-2.5 text-[14px] uppercase"
                >
                  🔥 ¡LO QUIERO! · Fundador $19 (Para siempre)
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPlan('annual')}
                  className="hex-btn-primary rounded-[4px] px-4 py-2.5 text-[13px] font-bold"
                >
                  ⚡ Plan Anual · $1.25/mes (-37%)
                </button>
              </div>
            )}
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
                      EDICIÓN 2027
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
                    {license?.tier === 'founder' ? '∞ VIDA' : '2027'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </PrioritySlab>

      {/* Banner Promo Vacaciones 2027 con Cuenta Regresiva */}
      <div className="hex-slab flex flex-wrap items-center justify-between gap-4 rounded-[4px] border border-[#E9B949]/55 bg-[#0D1322]/95 px-5 py-4">
        <div>
          <p className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#FDE68A]">
            🎆 ¡Feliz Año Nuevo 2027! · ☀️ Promo Vacaciones 2027
          </p>
          <p className="mt-1 text-[13px] text-[#CBD5E1]">
            Oferta de lanzamiento por <strong className="text-[#F0F6FC]">tiempo limitado</strong> — Pase Fundador PRO de por vida a <strong className="text-[#E9B949]">$19</strong>.
          </p>
        </div>
        <div className="flex flex-col items-end gap-2.5">
          <div className="flex items-center gap-2 tabular-nums">
            {([
              ['Días', promoLeft.days],
              ['Hrs', promoLeft.hours],
              ['Min', promoLeft.mins],
              ['Seg', promoLeft.secs],
            ] as const).map(([label, val]) => (
              <div
                key={label}
                className="min-w-[54px] rounded-[4px] border border-[#E9B949]/45 bg-[#050912] px-2 py-1.5 text-center"
              >
                <div className="font-display text-[26px] font-bold leading-none text-[#FDE68A]">
                  {String(val).padStart(2, '0')}
                </div>
                <div className="mt-0.5 text-[9.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                  {label}
                </div>
              </div>
            ))}
          </div>
          {!isActive && (
            <div className="flex flex-col items-end gap-1">
              <button
                type="button"
                onClick={() => handleSelectPlan('founder')}
                className="prio-cta-magnet sss-shimmer-btn rounded-[4px] px-5 py-2 text-[13.5px] uppercase"
              >
                🔥 ¡LO QUIERO! · $19 PARA SIEMPRE →
              </button>
              <span className="text-[10.5px] font-semibold text-[#FDE68A]">
                Antes $49 · Pago único · Activación instantánea
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Arsenal Exclusivo Prio+ PRO */}
      <section className="space-y-2.5">
        <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#E9B949]">
          Arsenal Exclusivo Prio+ PRO · Lo que nadie más te da por $19 de por vida
        </p>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="hex-panel rounded-[4px] border border-[#E9B949]/30 p-3.5">
            <span className="rounded-[2px] bg-[#E9B949]/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#FDE68A]">
              Visual SSS
            </span>
            <p className="mt-2 text-[13px] font-bold text-[#F0F6FC]">5 Reinos Vivos a 60fps</p>
            <p className="mt-1 text-[11.5px] text-[#94ADC7]">
              Hextech, Noxus, Piltover, Vacío y Jonia transforman toda tu app con partículas vivas.
            </p>
          </div>
          <div className="hex-panel rounded-[4px] border border-[#22D3EE]/30 p-3.5">
            <span className="rounded-[2px] bg-[#22D3EE]/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#22D3EE]">
              Exclusivo
            </span>
            <p className="mt-2 text-[13px] font-bold text-[#F0F6FC]">3 Perfiles de HUD Tab</p>
            <p className="mt-1 text-[11.5px] text-[#94ADC7]">
              Guarda posiciones distintas para Ranked, Stream / OBS y Monitor 2 y cambia al instante.
            </p>
          </div>
          <div className="hex-panel rounded-[4px] border border-[#34D399]/30 p-3.5">
            <span className="rounded-[2px] bg-[#34D399]/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#34D399]">
              Sin Alt+Tab
            </span>
            <p className="mt-2 text-[13px] font-bold text-[#F0F6FC]">Control Remoto Android QR</p>
            <p className="mt-1 text-[11.5px] text-[#94ADC7]">
              Cambia builds, Destello y revisa timers desde tu teléfono en tu Wi-Fi local.
            </p>
          </div>
          <div className="hex-panel rounded-[4px] border border-[#E9B949]/40 p-3.5">
            <span className="rounded-[2px] bg-[#FB7185]/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#FDA4AF]">
              Ahorro brutal
            </span>
            <p className="mt-2 text-[13px] font-bold text-[#F0F6FC]">$19 una vez vs $60–$120/año</p>
            <p className="mt-1 text-[11.5px] text-[#94ADC7]">
              El Pase Fundador te ahorra cientos de dólares frente a Blitz Pro y Mobalytics Plus.
            </p>
          </div>
        </div>
      </section>

      {/* Planes con botones de compra directa */}
      <div className="space-y-3">
        <div className="grid gap-4 md:grid-cols-3">
          <div className="hex-panel flex flex-col justify-between gap-4 rounded-[4px] p-5">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#94ADC7]">
                Prio+ Mensual
              </p>
              <p className="mt-2 font-display text-[44px] font-bold leading-none text-[#F0F6FC]">
                $1.99 <span className="font-sans text-[13px] font-normal text-[#8BA0B8]">/ mes</span>
              </p>
              <p className="mt-1 text-[12px] text-[#34D399]">60% más barato que Blitz ($4.99)</p>
              <ul className="mt-4 space-y-1.5 text-[12.5px] text-[#CBD5E1]">
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> 5 Reinos Vivos SSS a 60fps</li>
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> 3 Perfiles de HUD Tab (Ranked/OBS/M2)</li>
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#34D399]" /> 0% banners + Control Android QR Pro</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleSelectPlan('monthly')}
              className="hex-btn-ghost w-full rounded-[3px] py-2.5 text-[13px] font-bold"
            >
              ¡LO QUIERO! · $1.99 / mes
            </button>
          </div>

          <div className="hex-slab relative flex flex-col justify-between gap-4 overflow-hidden rounded-[4px] border border-[#22D3EE]/60 p-5 shadow-[0_0_32px_-12px_rgba(34,211,238,0.45)]">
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
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#22D3EE]" /> Acceso anticipado a novedades 2027</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleSelectPlan('annual')}
              className="hex-btn-primary sss-shimmer-btn w-full rounded-[3px] py-2.5 text-[13px] font-bold"
            >
              ⚡ ¡LO QUIERO! · $14.99 / año
            </button>
          </div>

          <div className="hex-panel relative flex flex-col justify-between gap-4 rounded-[4px] border border-[#E9B949]/60 p-5">
            <div className="absolute right-3 top-3 rounded-[2px] border border-[#E9B949]/70 bg-[#E9B949]/20 px-2 py-0.5 text-[9.5px] font-bold uppercase text-[#FDE68A]">
              🔥 Tiempo limitado
            </div>
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
                Pase Fundador (100 cupos)
              </p>
              <p className="mt-2 font-display text-[44px] font-bold leading-none text-[#E9B949]">
                <s className="mr-1.5 font-sans text-[18px] font-semibold text-[#64748B]">$49</s>
                $19 <span className="font-sans text-[13px] font-normal text-[#8BA0B8]">único</span>
              </p>
              <p className="mt-1 text-[12px] text-[#FDE68A]">Prio+ de por vida · Un solo pago</p>
              <ul className="mt-4 space-y-1.5 text-[12.5px] text-[#CBD5E1]">
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Sin cuotas mensuales nunca</li>
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Insignia dorada Fundador</li>
                <li className="flex items-center gap-2"><Check className="h-3.5 w-3.5 text-[#E9B949]" /> Todas las funciones PRO 2027 incluidas</li>
              </ul>
            </div>
            <button
              type="button"
              onClick={() => handleSelectPlan('founder')}
              className="prio-cta-magnet sss-shimmer-btn w-full rounded-[3px] py-2.5 text-[13px] uppercase"
            >
              🔥 ¡LO QUIERO PARA SIEMPRE! ($19)
            </button>
          </div>
        </div>

        {/* Tira de métodos de pago globales */}
        <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 rounded-[4px] border border-white/[0.08] bg-[#060C18]/70 px-4 py-2 text-[11.5px] text-[#94ADC7]">
          <ShieldCheck className="h-3.5 w-3.5 text-[#34D399]" />
          <span>Pago seguro global:</span>
          <strong className="text-[#F0F6FC]">Visa</strong>·
          <strong className="text-[#F0F6FC]">Mastercard</strong>·
          <strong className="text-[#F0F6FC]">Apple Pay</strong>·
          <strong className="text-[#F0F6FC]">Google Pay</strong>·
          <strong className="text-[#F0F6FC]">PayPal</strong>
          <span className="text-[#6E859E]">(procesado por Polar en 130+ países)</span>
        </div>
      </div>

      {/* Estudio de Temas Vivos */}
      <section className="hex-panel rounded-[4px] p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-[14px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
              Estudio de Reinos Vivos SSS
            </h3>
            <p className="text-[12px] text-[#94ADC7]">
              Cada tema <strong className="text-[#F0F6FC]">transforma toda la app</strong> (fondo, colores, botones y partículas 60fps).
              {isActive
                ? ' Tu Prio+ incluye los 5 reinos desbloqueados.'
                : ' Toca un reino Premium para probarlo 8 segundos en vivo.'}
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

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {THEMES.map((t) => {
            const isPreviewing = previewTheme === t.id;
            const isLocked = t.premium && !isActive;
            const active = isPreviewing || (!previewTheme && (savedTheme ?? theme) === t.id);

            const handleThemeClick = () => {
              if (isLocked) {
                onStartThemePreview?.(t.id);
                return;
              }
              onCancelThemePreview?.();
              void onUpdateConfig({ theme: t.id });
            };

            return (
              <div
                key={t.id}
                style={{ background: t.cardBg }}
                className={`flex flex-col justify-between rounded-[5px] border p-3 transition ${
                  active
                    ? 'border-[#22D3EE] shadow-[0_0_22px_-6px_rgba(var(--t-accent-rgb),0.65)]'
                    : 'border-white/[0.12] hover:border-white/[0.32]'
                }`}
              >
                <button
                  type="button"
                  onClick={handleThemeClick}
                  className="text-left"
                >
                  <div className={`mb-2.5 h-3 w-full rounded-[2px] bg-gradient-to-r ${t.swatch}`} />
                  <div className="mb-1 flex items-center justify-between gap-1">
                    {t.premium ? (
                      isActive ? (
                        <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#34D399]/18 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#34D399]">
                          <Check className="h-2.5 w-2.5" /> Desbloqueado
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-[2px] bg-[#E9B949]/18 px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#E9B949]">
                          <Lock className="h-2.5 w-2.5" /> Prio+
                        </span>
                      )
                    ) : (
                      <span className="rounded-[2px] bg-white/[0.1] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#CBD5E1]">
                        Gratis · Incluido
                      </span>
                    )}
                    {isPreviewing && (
                      <span className="text-[10px] font-bold text-[#F0F6FC] tabular-nums">
                        {previewSecondsLeft}s
                      </span>
                    )}
                  </div>
                  <p className="text-[13px] font-bold text-[#F0F6FC]">{t.name}</p>
                  <p className="text-[10.5px] text-[#CBD5E1]/80">{t.desc}</p>
                  <p className="mt-1.5 text-[10px] font-semibold uppercase tracking-[0.06em] text-[#94ADC7]">
                    ✦ {t.effectBadge}
                  </p>
                </button>

                {isLocked ? (
                  <div className="mt-3 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => onStartThemePreview?.(t.id)}
                      className="hex-btn-ghost inline-flex flex-1 items-center justify-center gap-1 rounded-[3px] px-2 py-1 text-[10.5px] font-bold"
                    >
                      <Eye className="h-3 w-3" /> Probar
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectPlan('annual')}
                      className="hex-btn-gold rounded-[3px] px-2 py-1 text-[10.5px] font-bold"
                    >
                      Prio+
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={handleThemeClick}
                    className={`mt-3 w-full rounded-[3px] py-1 text-[10.5px] font-bold transition ${
                      active ? 'hex-btn-primary' : 'hex-btn-ghost'
                    }`}
                  >
                    {active ? 'Activo' : 'Aplicar tema'}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      {/* Activación de Licencia */}
      <section className="hex-panel rounded-[4px] p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="h-5 w-5 text-[#E9B949]" />
            <div>
              <h3 className="text-[14px] font-bold text-[#F0F6FC]">Activar clave Prio+ / Fundador</h3>
              <p className="text-[12px] text-[#94ADC7]">
                ¿Ya tienes tu clave? Pégala aquí para desbloquear tu cuenta en 2 segundos.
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
                ref={licenseInputRef}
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

      {/* Modal de Checkout dentro de la App */}
      {checkoutModalPlan && selectedPlanInfo && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#02050B]/76 p-4 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-label="Checkout Prio+"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCheckoutModalPlan(null);
          }}
        >
          <div className="hex-slab sss-fade-in w-full max-w-[460px] rounded-[6px] border border-[#22D3EE]/45 p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[10.5px] font-bold uppercase tracking-[0.14em] text-[#E9B949]">
                  CHECKOUT SEGURO · PRIO+
                </p>
                <h3 className="font-display text-[32px] font-bold leading-none text-[#F0F6FC]">
                  {selectedPlanInfo.name}
                </h3>
                <p className="mt-1 text-[15px] font-bold text-[#22D3EE]">{selectedPlanInfo.price}</p>
              </div>
              <button
                type="button"
                onClick={() => setCheckoutModalPlan(null)}
                aria-label="Cerrar"
                className="rounded-[3px] border border-white/[0.14] p-1 text-[#94ADC7] hover:text-[#F0F6FC]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-3 text-[12.5px] text-[#CBD5E1]">{selectedPlanInfo.detail}</p>

            <div className="mt-4 space-y-1.5 rounded-[4px] border border-white/[0.08] bg-[#050A14]/75 p-3 text-[12px] text-[#94ADC7]">
              <p className="font-bold text-[#F0F6FC]">Cómo funciona el pago (3 pasos):</p>
              <p>1. Paga de forma segura con Visa, Mastercard, Apple Pay o PayPal.</p>
              <p>2. Recibes tu clave <code className="text-[#E9B949]">PRIO-XXXX</code> al instante en tu correo.</p>
              <p>3. Pégala aquí en Prio y tu cuenta se desbloquea en 2 segundos.</p>
            </div>

            <p className="mt-3 text-[11.5px] text-[#E9B949]">
              El enlace directo de cobro seguro de Polar está listo. Si la ventana no se abrió, usa el botón de abajo.
            </p>

            <div className="mt-5 flex flex-wrap gap-2">
              <a
                href={`${siteCfg.cloudUrl}/#precios`}
                target="_blank"
                rel="noreferrer"
                className="hex-btn-primary inline-flex flex-1 items-center justify-center gap-1.5 rounded-[3px] px-4 py-2 text-[12.5px] font-bold"
              >
                Abrir portal oficial
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
              <button
                type="button"
                onClick={focusLicenseInput}
                className="hex-btn-gold flex-1 rounded-[3px] px-4 py-2 text-[12.5px] font-bold"
              >
                Ya tengo mi clave
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import type { AppThemeId, Role } from '../../../shared/types';

interface AmbientBackdropProps {
  championKey: string | null | undefined;
  role?: Role | null;
  activeTab: string;
  theme?: AppThemeId;
  animated?: boolean;
  seasonal?: boolean;
  inMatch?: boolean;
}

const SPECIAL_SPLASH_KEYS: Record<string, string> = {
  fiddlesticks: 'FiddleSticks',
  wukong: 'MonkeyKing',
  monkeyking: 'MonkeyKing',
  chogath: 'Chogath',
  khazix: 'Khazix',
  belveth: 'Belveth',
  velkoz: 'Velkoz',
  reksai: 'RekSai',
  ksante: 'KSante',
  leblanc: 'Leblanc',
  renata: 'Renata',
  renataglasc: 'Renata',
  nunu: 'Nunu',
  nunuwillump: 'Nunu',
  drmundo: 'DrMundo',
  kaisa: 'Kaisa',
  leesin: 'LeeSin',
  jarvaniv: 'JarvanIV',
  kogmaw: 'KogMaw',
  masteryi: 'MasterYi',
  missfortune: 'MissFortune',
  tahmkench: 'TahmKench',
  twistedfate: 'TwistedFate',
  xinzhao: 'XinZhao',
  aurelionsol: 'AurelionSol',
};

export function normalizeSplashKey(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const compact = trimmed.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (SPECIAL_SPLASH_KEYS[compact]) return SPECIAL_SPLASH_KEYS[compact];
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(trimmed)) return trimmed;
  const cleaned = trimmed
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
  return cleaned || null;
}

const THEME_PALETTE: Record<
  AppThemeId,
  { orb1: string; orb2: string; sparks: string[]; gridColor: string }
> = {
  hextech: {
    orb1: 'rgba(34, 211, 238, 0.17)',
    orb2: 'rgba(233, 185, 73, 0.14)',
    sparks: ['#22d3ee', '#38bdf8', '#e9b949', '#fde68a'],
    gridColor: 'rgba(34, 211, 238, 0.032)',
  },
  noxus: {
    orb1: 'rgba(244, 63, 94, 0.19)',
    orb2: 'rgba(249, 115, 22, 0.14)',
    sparks: ['#fb7185', '#ef4444', '#f97316', '#fde047'],
    gridColor: 'rgba(244, 63, 94, 0.035)',
  },
  piltover: {
    orb1: 'rgba(233, 185, 73, 0.2)',
    orb2: 'rgba(56, 189, 248, 0.16)',
    sparks: ['#e9b949', '#f59e0b', '#38bdf8', '#fef08a'],
    gridColor: 'rgba(233, 185, 73, 0.036)',
  },
  void: {
    orb1: 'rgba(168, 85, 247, 0.22)',
    orb2: 'rgba(236, 72, 153, 0.13)',
    sparks: ['#c084fc', '#a855f7', '#f472b6', '#22d3ee'],
    gridColor: 'rgba(192, 132, 252, 0.036)',
  },
  ionia: {
    orb1: 'rgba(52, 211, 153, 0.19)',
    orb2: 'rgba(244, 114, 182, 0.14)',
    sparks: ['#34d399', '#2dd4bf', '#f9a8d4', '#fde68a'],
    gridColor: 'rgba(52, 211, 153, 0.034)',
  },
};

function isNewYearWindow(): boolean {
  const now = new Date();
  const m = now.getMonth(); // 11 = dic, 0 = ene
  const d = now.getDate();
  return (m === 11 && d >= 28) || (m === 0 && d <= 3);
}

/**
 * Full-viewport atmospheric SSS backdrop with 60fps Canvas embers & seasonal fireworks.
 * Auto-pauses automatically during live LoL matches (0 FPS impact) and never mounts on overlays.
 */
export function AmbientBackdrop({
  championKey,
  activeTab,
  theme = 'hextech',
  animated = true,
  seasonal = true,
  inMatch = false,
}: AmbientBackdropProps) {
  const splashKey = useMemo(() => normalizeSplashKey(championKey), [championKey]);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (splashKey && splashKey !== failedKey) {
      setLoadedKey((prev) => (prev === splashKey ? prev : null));
    }
  }, [splashKey, failedKey]);

  const palette = THEME_PALETTE[theme] || THEME_PALETTE.hextech;
  const shouldAnimate =
    animated &&
    !inMatch &&
    activeTab !== 'live' &&
    typeof window !== 'undefined' &&
    !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!shouldAnimate) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }

    let raf = 0;
    let width = (canvas.width = window.innerWidth);
    let height = (canvas.height = window.innerHeight);

    const onResize = () => {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', onResize);

    const embers = Array.from({ length: 46 }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: 0.7 + Math.random() * 1.9,
      vx: (Math.random() - 0.5) * 0.22,
      vy: -0.14 - Math.random() * 0.36,
      alpha: 0.18 + Math.random() * 0.5,
      color: palette.sparks[Math.floor(Math.random() * palette.sparks.length)],
    }));

    const sparks: { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string }[] = [];
    const allowFireworks = seasonal && isNewYearWindow();
    let nextBurstAt = performance.now() + 900;

    const spawnBurst = () => {
      // Disparar solo en márgenes izquierdo/derecho para no distraer el centro
      const leftSide = Math.random() > 0.5;
      const cx = leftSide
        ? width * (0.06 + Math.random() * 0.16)
        : width * (0.78 + Math.random() * 0.16);
      const cy = height * (0.14 + Math.random() * 0.34);
      const color = palette.sparks[Math.floor(Math.random() * palette.sparks.length)];
      const count = 18;
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.18;
        const speed = 0.7 + Math.random() * 1.5;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 52 + Math.random() * 28,
          color,
        });
      }
    };

    const tick = (now: number) => {
      if (document.hidden) {
        raf = requestAnimationFrame(tick);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Chispas ambientales flotantes
      for (const p of embers) {
        p.x += p.vx;
        p.y += p.vy;
        if (p.y < -8) {
          p.y = height + 8;
          p.x = Math.random() * width;
        }
        if (p.x < -8) p.x = width + 8;
        if (p.x > width + 8) p.x = -8;
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fuegos artificiales sutiles de temporada (Año Nuevo)
      if (allowFireworks && now >= nextBurstAt && sparks.length < 80) {
        spawnBurst();
        nextBurstAt = now + 2600 + Math.random() * 2600;
      }

      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.x += s.vx;
        s.y += s.vy;
        s.vy += 0.012;
        s.vx *= 0.985;
        s.life += 1;
        if (s.life >= s.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = (1 - s.life / s.maxLife) * 0.55;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
    };
  }, [shouldAnimate, palette, seasonal]);

  const showChampion = Boolean(splashKey && failedKey !== splashKey);
  const splashUrl = showChampion
    ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${splashKey}_0.jpg`
    : null;

  const artOpacityClass =
    activeTab === 'live'
      ? 'opacity-[0.22]'
      : showChampion
        ? 'opacity-[0.34]'
        : 'opacity-[0.58]';

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none bg-[#04070E]"
    >
      {/* Bespoke 4K Hextech Obsidian Wallpaper base layer */}
      <img
        src="/prio-sss-backdrop.jpg"
        alt=""
        className={`absolute inset-0 h-full w-full object-cover object-center transition-opacity duration-700 ${
          showChampion && loadedKey === splashKey ? 'opacity-[0.24]' : 'opacity-[0.58]'
        }`}
      />

      {/* Living Champion Splash Art crossfade layer */}
      {splashUrl && (
        <img
          key={splashUrl}
          src={splashUrl}
          alt=""
          onLoad={() => setLoadedKey(splashKey)}
          onError={() => setFailedKey(splashKey)}
          className={`${shouldAnimate ? 'sss-ambient-drift' : ''} absolute inset-0 h-full w-full object-cover object-[center_18%] transition-opacity duration-700 ${
            loadedKey === splashKey ? artOpacityClass : 'opacity-0'
          }`}
        />
      )}

      {/* Theme-reactive volumetric glow orbs */}
      <div
        className="absolute -left-[12%] -top-[18%] h-[680px] w-[880px] rounded-full blur-[120px] transition-colors duration-700"
        style={{ background: `radial-gradient(circle, ${palette.orb1} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -right-[10%] top-[6%] h-[620px] w-[780px] rounded-full blur-[130px] transition-colors duration-700"
        style={{ background: `radial-gradient(circle, ${palette.orb2} 0%, transparent 70%)` }}
      />

      {/* Living 60fps Canvas embers & seasonal fireworks */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Top-fade Hextech micro-grid */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage: `linear-gradient(to right, ${palette.gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${palette.gridColor} 1px, transparent 1px)`,
          backgroundSize: '42px 42px',
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
        }}
      />

      {/* Cinematic obsidian vignette */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 18%, rgba(4,7,14,0.14) 0%, rgba(4,7,14,0.64) 64%, rgba(4,7,14,0.93) 100%), linear-gradient(180deg, rgba(4,7,14,0.38) 0%, rgba(4,7,14,0.62) 48%, rgba(4,7,14,0.9) 100%)',
        }}
      />
    </div>
  );
}

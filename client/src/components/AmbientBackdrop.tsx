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
  { orb1: string; orb2: string; orb3: string; vignetteTint: string; sparks: string[]; gridColor: string }
> = {
  hextech: {
    orb1: 'rgba(34, 211, 238, 0.2)',
    orb2: 'rgba(233, 185, 73, 0.16)',
    orb3: 'rgba(14, 165, 233, 0.1)',
    vignetteTint: 'rgba(4, 7, 14, 0.93)',
    sparks: ['#22d3ee', '#38bdf8', '#e9b949', '#fde68a'],
    gridColor: 'rgba(34, 211, 238, 0.04)',
  },
  noxus: {
    orb1: 'rgba(255, 59, 92, 0.3)',
    orb2: 'rgba(249, 115, 22, 0.24)',
    orb3: 'rgba(185, 28, 28, 0.2)',
    vignetteTint: 'rgba(14, 4, 7, 0.93)',
    sparks: ['#ff3b5c', '#ef4444', '#f97316', '#fde047'],
    gridColor: 'rgba(255, 59, 92, 0.055)',
  },
  piltover: {
    orb1: 'rgba(245, 196, 81, 0.28)',
    orb2: 'rgba(56, 189, 248, 0.22)',
    orb3: 'rgba(217, 119, 6, 0.16)',
    vignetteTint: 'rgba(12, 9, 6, 0.92)',
    sparks: ['#f5c451', '#fb923c', '#38bdf8', '#fef08a'],
    gridColor: 'rgba(245, 196, 81, 0.052)',
  },
  void: {
    orb1: 'rgba(192, 132, 252, 0.32)',
    orb2: 'rgba(236, 72, 153, 0.22)',
    orb3: 'rgba(109, 40, 217, 0.22)',
    vignetteTint: 'rgba(8, 4, 18, 0.94)',
    sparks: ['#c084fc', '#a855f7', '#f472b6', '#818cf8'],
    gridColor: 'rgba(192, 132, 252, 0.055)',
  },
  ionia: {
    orb1: 'rgba(16, 185, 129, 0.28)',
    orb2: 'rgba(249, 168, 212, 0.24)',
    orb3: 'rgba(45, 212, 191, 0.16)',
    vignetteTint: 'rgba(4, 14, 11, 0.93)',
    sparks: ['#34d399', '#2dd4bf', '#f9a8d4', '#fbcfe8'],
    gridColor: 'rgba(16, 185, 129, 0.048)',
  },
};

function isNewYearWindow(): boolean {
  const now = new Date();
  const m = now.getMonth();
  const d = now.getDate();
  return (m === 11 && d >= 28) || (m === 0 && d <= 3);
}

/**
 * Full-viewport atmospheric SSS backdrop with realm-specific wallpaper transform,
 * volumetric orbs, and unique 60fps Canvas effects per theme.
 * Auto-pauses automatically during live LoL matches (0 FPS impact).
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

    const particleCount = theme === 'noxus' ? 64 : theme === 'ionia' ? 52 : 48;
    const particles = Array.from({ length: particleCount }, () => {
      const isPetal = theme === 'ionia' && Math.random() > 0.42;
      return {
        x: Math.random() * width,
        y: Math.random() * height,
        r: isPetal ? 3 + Math.random() * 3.5 : 0.9 + Math.random() * 2.2,
        vx:
          theme === 'noxus'
            ? 0.28 + Math.random() * 0.48
            : theme === 'ionia' && isPetal
              ? 0.35 + Math.random() * 0.55
              : (Math.random() - 0.5) * 0.28,
        vy:
          theme === 'ionia' && isPetal
            ? 0.42 + Math.random() * 0.65
            : theme === 'noxus'
              ? -0.55 - Math.random() * 0.9
              : -0.18 - Math.random() * 0.42,
        alpha: 0.25 + Math.random() * 0.55,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.04,
        phase: Math.random() * Math.PI * 2,
        isPetal,
        color: isPetal
          ? Math.random() > 0.5
            ? '#f9a8d4'
            : '#fbcfe8'
          : palette.sparks[Math.floor(Math.random() * palette.sparks.length)],
      };
    });

    const rings: { x: number; y: number; r: number; maxR: number; color: string }[] = [];
    const sparks: { x: number; y: number; vx: number; vy: number; life: number; maxLife: number; color: string }[] = [];
    const allowFireworks = seasonal && isNewYearWindow();
    let nextBurstAt = performance.now() + 900;
    let nextRingAt = performance.now() + 600;

    const spawnBurst = () => {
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

      // Void expanding rift rings
      if (theme === 'void' && now >= nextRingAt && rings.length < 4) {
        rings.push({
          x: width * (0.15 + Math.random() * 0.7),
          y: height * (0.15 + Math.random() * 0.65),
          r: 8,
          maxR: 130 + Math.random() * 90,
          color: Math.random() > 0.5 ? '#c084fc' : '#f472b6',
        });
        nextRingAt = now + 1800 + Math.random() * 1600;
      }
      for (let i = rings.length - 1; i >= 0; i--) {
        const ring = rings[i];
        ring.r += 0.65;
        if (ring.r >= ring.maxR) {
          rings.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = (1 - ring.r / ring.maxR) * 0.24;
        ctx.strokeStyle = ring.color;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Realm particles
      for (const p of particles) {
        p.phase += 0.03;
        p.x += p.vx + (p.isPetal ? Math.sin(p.phase) * 0.45 : 0);
        p.y += p.vy;
        p.rot += p.vRot;

        if (p.y < -16) {
          p.y = height + 14;
          p.x = Math.random() * width;
        } else if (p.y > height + 16) {
          p.y = -14;
          p.x = Math.random() * width;
        }
        if (p.x > width + 16) p.x = -14;
        if (p.x < -16) p.x = width + 14;

        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (theme === 'ionia' && p.isPetal) {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.beginPath();
          ctx.ellipse(0, 0, p.r, p.r * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (theme === 'piltover') {
          // Cristales/rombos hextech dorados
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(Math.PI / 4 + p.rot * 0.4);
          ctx.fillRect(-p.r, -p.r, p.r * 2, p.r * 2);
          ctx.restore();
        } else if (theme === 'noxus') {
          // Brasas ardientes con pequeña estela diagonal
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = p.alpha * 0.35;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(0.8, p.r * 0.7);
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - p.vx * 8, p.y - p.vy * 8);
          ctx.stroke();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        }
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
  }, [shouldAnimate, palette, seasonal, theme]);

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
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden select-none transition-colors duration-500"
      style={{ backgroundColor: 'var(--t-bg)' }}
    >
      {/* Bespoke 4K Hextech Obsidian Wallpaper transformed per realm */}
      <img
        src="/prio-sss-backdrop.jpg"
        alt=""
        style={{ filter: 'var(--t-wallpaper-filter)' }}
        className={`absolute inset-0 h-full w-full object-cover object-center transition-[opacity,filter] duration-700 ${
          showChampion && loadedKey === splashKey ? 'opacity-[0.3]' : 'opacity-[0.68]'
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
        className="absolute -left-[12%] -top-[18%] h-[740px] w-[960px] rounded-full blur-[120px] transition-all duration-700"
        style={{ background: `radial-gradient(circle, ${palette.orb1} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -right-[10%] top-[6%] h-[680px] w-[860px] rounded-full blur-[130px] transition-all duration-700"
        style={{ background: `radial-gradient(circle, ${palette.orb2} 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-[-16%] left-[24%] h-[520px] w-[820px] rounded-full blur-[140px] transition-all duration-700"
        style={{ background: `radial-gradient(circle, ${palette.orb3} 0%, transparent 70%)` }}
      />

      {/* Living 60fps Canvas effects per realm */}
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />

      {/* Top-fade Hextech micro-grid */}
      <div
        className="absolute inset-0 opacity-[0.48]"
        style={{
          backgroundImage: `linear-gradient(to right, ${palette.gridColor} 1px, transparent 1px), linear-gradient(to bottom, ${palette.gridColor} 1px, transparent 1px)`,
          backgroundSize: '42px 42px',
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
        }}
      />

      {/* Cinematic realm vignette */}
      <div
        className="absolute inset-0 transition-all duration-500"
        style={{
          background: `radial-gradient(120% 90% at 50% 18%, rgba(4,7,14,0.08) 0%, rgba(4,7,14,0.52) 64%, ${palette.vignetteTint} 100%), linear-gradient(180deg, rgba(4,7,14,0.26) 0%, rgba(4,7,14,0.52) 48%, ${palette.vignetteTint} 100%)`,
        }}
      />
    </div>
  );
}

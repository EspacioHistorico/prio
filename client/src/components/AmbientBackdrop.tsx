import { useEffect, useMemo, useState } from 'react';
import type { Role } from '../../../shared/types';

interface AmbientBackdropProps {
  championKey: string | null | undefined;
  role?: Role | null;
  activeTab: string;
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
  // If already a DataDragon key (no spaces/punctuation), preserve capitalization
  if (/^[A-Za-z][A-Za-z0-9]*$/.test(trimmed)) return trimmed;
  // Otherwise strip non-alphanumerics and capitalize first character
  const cleaned = trimmed
    .split(/[^A-Za-z0-9]+/)
    .filter(Boolean)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
    .join('');
  return cleaned || null;
}

const ROLE_AURA: Record<string, { primary: string; secondary: string }> = {
  TOP: {
    primary: 'rgba(249, 115, 22, 0.16)',
    secondary: 'rgba(34, 211, 238, 0.14)',
  },
  JUNGLE: {
    primary: 'rgba(52, 211, 153, 0.16)',
    secondary: 'rgba(34, 211, 238, 0.13)',
  },
  MIDDLE: {
    primary: 'rgba(34, 211, 238, 0.18)',
    secondary: 'rgba(139, 92, 246, 0.15)',
  },
  BOTTOM: {
    primary: 'rgba(233, 185, 73, 0.16)',
    secondary: 'rgba(34, 211, 238, 0.13)',
  },
  UTILITY: {
    primary: 'rgba(56, 189, 248, 0.18)',
    secondary: 'rgba(45, 212, 191, 0.14)',
  },
  DEFAULT: {
    primary: 'rgba(34, 211, 238, 0.15)',
    secondary: 'rgba(233, 185, 73, 0.12)',
  },
};

/**
 * Full-viewport atmospheric SSS backdrop behind the main Prio window.
 * Never mounted on transparent overlay routes (/?view=overlay, /?view=tab-hud).
 */
export function AmbientBackdrop({ championKey, role, activeTab }: AmbientBackdropProps) {
  const splashKey = useMemo(() => normalizeSplashKey(championKey), [championKey]);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  useEffect(() => {
    if (splashKey && splashKey !== failedKey) {
      setLoadedKey((prev) => (prev === splashKey ? prev : null));
    }
  }, [splashKey, failedKey]);

  const showChampion = Boolean(splashKey && failedKey !== splashKey);
  const splashUrl = showChampion
    ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${splashKey}_0.jpg`
    : null;
  const aura = (role && ROLE_AURA[role]) || ROLE_AURA.DEFAULT;

  // Slightly dimmer in live match for instant glanceability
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
          className={`sss-ambient-drift absolute inset-0 h-full w-full object-cover object-[center_18%] transition-opacity duration-700 ${
            loadedKey === splashKey ? artOpacityClass : 'opacity-0'
          }`}
        />
      )}

      {/* Role-reactive volumetric glow orbs */}
      <div
        className="absolute -left-[12%] -top-[18%] h-[680px] w-[880px] rounded-full blur-[120px] transition-colors duration-700"
        style={{ background: `radial-gradient(circle, ${aura.primary} 0%, transparent 70%)` }}
      />
      <div
        className="absolute -right-[10%] top-[6%] h-[620px] w-[780px] rounded-full blur-[130px] transition-colors duration-700"
        style={{ background: `radial-gradient(circle, ${aura.secondary} 0%, transparent 70%)` }}
      />
      <div
        className="absolute bottom-[-16%] left-[24%] h-[480px] w-[760px] rounded-full blur-[140px]"
        style={{ background: 'radial-gradient(circle, rgba(14, 165, 233, 0.08) 0%, transparent 70%)' }}
      />

      {/* Top-fade Hextech micro-grid */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            'linear-gradient(to right, rgba(34, 211, 238, 0.032) 1px, transparent 1px), linear-gradient(to bottom, rgba(34, 211, 238, 0.032) 1px, transparent 1px)',
          backgroundSize: '42px 42px',
          maskImage: 'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(180deg, rgba(0,0,0,0.85) 0%, rgba(0,0,0,0.22) 55%, transparent 100%)',
        }}
      />

      {/* Cinematic obsidian vignette for guaranteed >= 10:1 foreground contrast */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(120% 90% at 50% 18%, rgba(4,7,14,0.18) 0%, rgba(4,7,14,0.68) 64%, rgba(4,7,14,0.94) 100%), linear-gradient(180deg, rgba(4,7,14,0.42) 0%, rgba(4,7,14,0.64) 48%, rgba(4,7,14,0.92) 100%)',
        }}
      />

      {/* Ultra-fine film grain for tactile luxury depth */}
      <svg className="absolute inset-0 h-full w-full opacity-[0.028]" xmlns="http://www.w3.org/2000/svg">
        <filter id="prio-sss-grain">
          <feTurbulence type="fractalNoise" baseFrequency="0.82" numOctaves="3" stitchTiles="stitch" />
        </filter>
        <rect width="100%" height="100%" filter="url(#prio-sss-grain)" />
      </svg>
    </div>
  );
}

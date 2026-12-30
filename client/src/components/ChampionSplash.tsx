import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';

interface ChampionSplashProps {
  championKey: string | null | undefined;
  secondaryChampionKey?: string | null;
  heightClass?: string;
  children?: ReactNode;
}

function splashKeyFor(key: string): string {
  return key === 'Fiddlesticks' ? 'FiddleSticks' : key;
}

function SingleSplashLayer({
  champKey,
  className = '',
}: {
  champKey: string;
  className?: string;
}) {
  const [stage, setStage] = useState<'centered' | 'splash' | 'none'>('centered');
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setStage('centered');
    setLoaded(false);
  }, [champKey]);

  const safeKey = splashKeyFor(champKey);
  const src =
    stage === 'centered'
      ? `https://ddragon.leagueoflegends.com/cdn/img/champion/centered/${safeKey}_0.jpg`
      : stage === 'splash'
        ? `https://ddragon.leagueoflegends.com/cdn/img/champion/splash/${safeKey}_0.jpg`
        : null;

  if (!src) {
    return <div className={`bg-[#0B111B] ${className}`} aria-hidden="true" />;
  }

  return (
    <img
      key={src}
      src={src}
      alt=""
      aria-hidden="true"
      onLoad={() => setLoaded(true)}
      onError={() => {
        setLoaded(false);
        setStage((prev) => (prev === 'centered' ? 'splash' : 'none'));
      }}
      className={`h-full w-full object-cover object-[center_25%] transition-opacity duration-[250ms] motion-reduce:transition-none ${
        loaded ? 'opacity-100' : 'opacity-0'
      } ${className}`}
    />
  );
}

/**
 * Splash Art Hextech con retícula táctica y velo obsidiana hacia #06090F
 * para garantizar contraste ≥ 4.5 en todo el texto superpuesto.
 */
export function ChampionSplash({
  championKey,
  secondaryChampionKey,
  heightClass = 'h-[220px] sm:h-[260px] md:h-[300px]',
  children,
}: ChampionSplashProps) {
  return (
    <div
      className={`relative w-full overflow-hidden rounded-[2px] border border-[#1B2A3E] bg-[#0B111B] ${heightClass}`}
    >
      <div className="pointer-events-none absolute inset-0">
        {secondaryChampionKey ? (
          <div className="grid h-full w-full grid-cols-2">
            <div className="relative h-full w-full overflow-hidden">
              {championKey && <SingleSplashLayer champKey={championKey} />}
            </div>
            <div className="relative h-full w-full overflow-hidden border-l border-[#22D3EE]/35">
              <SingleSplashLayer champKey={secondaryChampionKey} />
            </div>
          </div>
        ) : (
          championKey && <SingleSplashLayer champKey={championKey} />
        )}
      </div>

      {/* Velo obsidiana-cian para legibilidad */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(6,9,15,0.38) 0%, rgba(8,14,24,0.72) 56%, #06090F 100%)',
        }}
      />

      {/* Línea central energética cuando hay duelo VS */}
      {secondaryChampionKey && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-1/2 w-[1px] -translate-x-1/2 bg-gradient-to-b from-[#22D3EE]/70 via-[#E9B949]/60 to-transparent"
        />
      )}

      {/* Retículas tácticas en esquinas superiores */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-2.5 top-2.5 h-3 w-3 border-l-2 border-t-2 border-[#22D3EE]/70"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute right-2.5 top-2.5 h-3 w-3 border-r-2 border-t-2 border-[#E9B949]/70"
      />

      {/* Línea inferior de energía */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[1px] bg-gradient-to-r from-[#22D3EE]/60 via-[#1B2A3E] to-[#E9B949]/60"
      />

      {children && (
        <div className="relative z-10 flex h-full flex-col justify-end px-5 pb-5 sm:px-6">
          {children}
        </div>
      )}
    </div>
  );
}

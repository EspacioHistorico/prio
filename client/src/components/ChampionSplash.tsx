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
    return <div className={`bg-[#181D1F] ${className}`} aria-hidden="true" />;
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
 * Splash Art a sangre (radio 0) con velo oscuro hacia #101314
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
      className={`relative w-full overflow-hidden rounded-none bg-[#181D1F] ${heightClass}`}
    >
      <div className="pointer-events-none absolute inset-0">
        {secondaryChampionKey ? (
          <div className="grid h-full w-full grid-cols-2">
            <div className="relative h-full w-full overflow-hidden">
              {championKey && <SingleSplashLayer champKey={championKey} />}
            </div>
            <div className="relative h-full w-full overflow-hidden border-l border-[#2C3437]">
              <SingleSplashLayer champKey={secondaryChampionKey} />
            </div>
          </div>
        ) : (
          championKey && <SingleSplashLayer champKey={championKey} />
        )}
      </div>

      {/* Velo oscuro para legibilidad (funcional, no decorativo) */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'linear-gradient(180deg, rgba(16,19,20,0.45) 0%, rgba(16,19,20,0.72) 55%, #101314 100%)',
        }}
      />

      {children && (
        <div className="relative z-10 flex h-full flex-col justify-end px-5 pb-5 sm:px-6">
          {children}
        </div>
      )}
    </div>
  );
}

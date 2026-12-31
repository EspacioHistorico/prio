import type { GpiProfile } from '../../../shared/types';

interface GpiHexagonCardProps {
  profile: GpiProfile;
  title?: string;
}

export function GpiHexagonCard({
  profile,
  title = 'Hexágono de Rendimiento (GPI)',
}: GpiHexagonCardProps) {
  const cx = 130;
  const cy = 112;
  const radius = 78;
  const count = profile.axes.length || 6;

  const pointAt = (idx: number, ratio: number) => {
    const angle = (Math.PI * 2 * idx) / count - Math.PI / 2;
    return {
      x: cx + Math.cos(angle) * radius * ratio,
      y: cy + Math.sin(angle) * radius * ratio,
    };
  };

  const ringPoints = (ratio: number) =>
    profile.axes.map((_, i) => {
      const p = pointAt(i, ratio);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    }).join(' ');

  const dataPoints = profile.axes
    .map((a, i) => {
      const p = pointAt(i, Math.max(0.12, Math.min(1, a.score / 100)));
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(' ');

  return (
    <section className="hex-panel rounded-[2px] border-t-2 border-t-[#22D3EE] p-4" aria-label={title}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-[13px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
            {title}
          </h3>
          <p className="text-[11.5px] text-[#94ADC7]">
            Basado en {profile.sampleSize} {profile.sampleSize === 1 ? 'partida' : 'partidas'} · Fuerte:{' '}
            <strong className="text-[#34D399]">{profile.strongest}</strong> · Mejorar:{' '}
            <strong className="text-[#E9B949]">{profile.weakest}</strong>
          </p>
        </div>
        <div className="text-right">
          <span className="font-display text-[28px] font-bold leading-none text-[#F0F6FC] tabular-nums">
            {profile.overall}
          </span>
          <span className="ml-2 rounded-[2px] border border-[#E9B949]/60 bg-[#E9B949]/15 px-1.5 py-0.5 text-[10px] font-bold uppercase text-[#E9B949]">
            {profile.tierLabel}
          </span>
        </div>
      </div>

      <div className="grid items-center gap-4 md:grid-cols-[260px_1fr]">
        <svg viewBox="0 0 260 224" className="mx-auto h-[210px] w-[244px] drop-shadow-[0_0_16px_rgba(34,211,238,0.22)]">
          <defs>
            <linearGradient id="prio-gpi-fill" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.34" />
              <stop offset="100%" stopColor="#E9B949" stopOpacity="0.18" />
            </linearGradient>
            <linearGradient id="prio-gpi-stroke" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#22D3EE" />
              <stop offset="100%" stopColor="#E9B949" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75, 1].map((r) => (
            <polygon
              key={r}
              points={ringPoints(r)}
              fill="none"
              stroke="rgba(148,173,199,0.2)"
              strokeWidth={r === 1 ? '1.3' : '0.8'}
            />
          ))}
          {profile.axes.map((_, i) => {
            const p = pointAt(i, 1);
            return (
              <line
                key={i}
                x1={cx}
                y1={cy}
                x2={p.x}
                y2={p.y}
                stroke="rgba(148,173,199,0.18)"
                strokeWidth="0.8"
              />
            );
          })}
          <polygon
            points={dataPoints}
            fill="url(#prio-gpi-fill)"
            stroke="url(#prio-gpi-stroke)"
            strokeWidth="2.2"
          />
          {profile.axes.map((a, i) => {
            const p = pointAt(i, Math.max(0.12, Math.min(1, a.score / 100)));
            const lp = pointAt(i, 1.24);
            return (
              <g key={a.id}>
                <circle cx={p.x} cy={p.y} r="3.2" fill="#E9B949" />
                <text
                  x={lp.x}
                  y={lp.y}
                  textAnchor="middle"
                  dominantBaseline="middle"
                  fill="#D6E2F0"
                  fontSize="9.5"
                  fontWeight="700"
                >
                  {a.label}
                </text>
              </g>
            );
          })}
        </svg>

        <div className="grid gap-2 sm:grid-cols-2">
          {profile.axes.map((axis) => (
            <div key={axis.id} className="rounded-[3px] border border-white/[0.09] bg-[#070E1B]/68 px-3 py-2 backdrop-blur-md">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-[#94ADC7]">
                  {axis.label}
                </span>
                <span
                  className={`text-[14px] font-bold tabular-nums ${
                    axis.score >= 70
                      ? 'text-[#34D399]'
                      : axis.score >= 50
                        ? 'text-[#22D3EE]'
                        : 'text-[#FB7185]'
                  }`}
                >
                  {axis.score}
                </span>
              </div>
              <div className="mt-1 h-1.5 overflow-hidden rounded-[1px] bg-[#050910]">
                <div
                  className={`h-full ${
                    axis.score >= 70
                      ? 'bg-[#34D399]'
                      : axis.score >= 50
                        ? 'bg-[#22D3EE]'
                        : 'bg-[#FB7185]'
                  }`}
                  style={{ width: `${axis.score}%` }}
                />
              </div>
              <p className="mt-1 text-[10.5px] text-[#8BA0B8]">{axis.detail}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

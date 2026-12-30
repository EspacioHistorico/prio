import { getSkillOrderPlan, type SkillLevelKey } from '../../../shared/skillOrder';

interface SkillOrderMatrixProps {
  championName: string;
  compact?: boolean;
}

const KEY_STYLES: Record<SkillLevelKey, { badge: string; cell: string }> = {
  Q: {
    badge: 'border-[#22D3EE]/60 bg-[#22D3EE]/15 text-[#22D3EE]',
    cell: 'bg-[#22D3EE] text-[#050910] shadow-[0_0_8px_-2px_rgba(34,211,238,0.8)]',
  },
  W: {
    badge: 'border-[#34D399]/60 bg-[#34D399]/15 text-[#34D399]',
    cell: 'bg-[#34D399] text-[#050910] shadow-[0_0_8px_-2px_rgba(52,211,153,0.75)]',
  },
  E: {
    badge: 'border-[#E9B949]/60 bg-[#E9B949]/15 text-[#E9B949]',
    cell: 'bg-[#E9B949] text-[#050910] shadow-[0_0_8px_-2px_rgba(233,185,73,0.75)]',
  },
  R: {
    badge: 'border-[#FB7185]/60 bg-[#FB7185]/15 text-[#FB7185]',
    cell: 'bg-[#FB7185] text-[#050910] shadow-[0_0_8px_-2px_rgba(251,113,133,0.8)]',
  },
};

const ROWS: SkillLevelKey[] = ['Q', 'W', 'E', 'R'];

export function SkillOrderMatrix({ championName, compact = false }: SkillOrderMatrixProps) {
  const plan = getSkillOrderPlan(championName);

  if (compact) {
    return (
      <div className="hex-panel flex flex-wrap items-center justify-between gap-3 rounded-[2px] px-4 py-2.5">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
          Orden de habilidades ({championName})
        </span>
        <div className="flex items-center gap-1.5">
          {plan.maxOrder.map((k, idx) => (
            <div key={k} className="flex items-center gap-1.5">
              {idx > 0 && <span className="text-[12px] font-bold text-[#8BA0B8]">›</span>}
              <span
                className={`inline-flex h-7 w-7 items-center justify-center rounded-[2px] border text-[13px] font-bold ${KEY_STYLES[k].badge}`}
              >
                {k}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="rounded-[2px] border border-[#1B2A3E] bg-[#070E18]/90 p-3.5">
      <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-[#22D3EE]">
          Orden de Habilidades (1–18)
        </span>
        <div className="flex items-center gap-1.5">
          {plan.maxOrder.map((k, idx) => (
            <div key={k} className="flex items-center gap-1">
              {idx > 0 && <span className="text-[11px] font-bold text-[#8BA0B8]">›</span>}
              <span
                className={`inline-flex h-6 w-6 items-center justify-center rounded-[2px] border text-[12px] font-bold ${KEY_STYLES[k].badge}`}
              >
                {k}
              </span>
            </div>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto">
        <div className="min-w-[400px] space-y-1">
          {/* Números de nivel */}
          <div className="grid grid-cols-[22px_repeat(18,minmax(0,1fr))] gap-0.5 text-center text-[9px] font-semibold text-[#8BA0B8] tabular-nums">
            <span />
            {plan.levels.map((_, idx) => (
              <span key={idx}>{idx + 1}</span>
            ))}
          </div>
          {ROWS.map((rowKey) => (
            <div key={rowKey} className="grid grid-cols-[22px_repeat(18,minmax(0,1fr))] items-center gap-0.5">
              <span className={`text-center text-[10px] font-bold ${KEY_STYLES[rowKey].badge.split(' ').pop()}`}>
                {rowKey}
              </span>
              {plan.levels.map((picked, idx) => {
                const isPicked = picked === rowKey;
                return (
                  <div
                    key={idx}
                    className={`flex h-4 items-center justify-center rounded-[1px] text-[9px] font-bold leading-none ${
                      isPicked ? KEY_STYLES[rowKey].cell : 'bg-[#0E1726]/80 text-transparent'
                    }`}
                  >
                    {isPicked ? rowKey : '·'}
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

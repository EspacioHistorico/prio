import type { ReactNode } from 'react';

interface PrioritySlabProps {
  label?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Hextech Command Slab — firma visual Cyber-Obsidian de Prio.
 * Una por pantalla: superficie obsidiana-titanio con línea energética cian→oro,
 * corchetes tácticos en esquinas y contraste ≥ 10:1.
 */
export function PrioritySlab({ label, children, className = '' }: PrioritySlabProps) {
  return (
    <section
      aria-label={label || 'Prioridad actual'}
      className={`hex-slab relative w-full overflow-hidden rounded-[2px] px-5 py-5 text-[#F0F6FC] sm:px-6 sm:py-6 ${className}`}
    >
      {/* Línea energética superior cian → azul → oro */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-[#22D3EE] via-[#38BDF8] to-[#E9B949]"
      />
      {/* Corchetes tácticos Hextech */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-3 w-3 border-l-2 border-t-2 border-[#22D3EE]/75"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-3 w-3 border-b-2 border-r-2 border-[#E9B949]/75"
      />

      {label && (
        <div className="mb-2 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rotate-45 bg-[#22D3EE] shadow-[0_0_8px_rgba(34,211,238,0.9)]"
          />
          <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-[#22D3EE]">
            {label}
          </p>
        </div>
      )}
      {children}
    </section>
  );
}

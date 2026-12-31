import type { ReactNode } from 'react';

interface PrioritySlabProps {
  label?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Hextech Command Slab — firma visual SSS Frosted Glass de Prio.
 * Superficie obsidiana-zafiro translúcida con línea energética cian→oro,
 * resplandor radial superior izquierdo y corchetes tácticos en esquinas.
 */
export function PrioritySlab({ label, children, className = '' }: PrioritySlabProps) {
  return (
    <section
      aria-label={label || 'Prioridad actual'}
      className={`hex-slab relative w-full overflow-hidden rounded-[3px] px-5 py-5 text-[#F0F6FC] sm:px-6 sm:py-6 ${className}`}
    >
      {/* Subtle internal radial accent wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-16 -top-16 h-48 w-72 rounded-full blur-[48px]"
        style={{ background: 'rgba(var(--t-accent-rgb), 0.14)' }}
      />
      {/* Línea energética superior del tema */}
      <div
        aria-hidden="true"
        className="theme-accent-line pointer-events-none absolute inset-x-0 top-0 h-[2px]"
      />
      {/* Corchetes tácticos */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 top-0 h-3.5 w-3.5 border-l-2 border-t-2"
        style={{ borderColor: 'rgba(var(--t-accent-rgb), 0.85)' }}
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute bottom-0 right-0 h-3.5 w-3.5 border-b-2 border-r-2"
        style={{ borderColor: 'rgba(var(--t-gold-rgb), 0.85)' }}
      />

      {label && (
        <div className="relative z-10 mb-2 flex items-center gap-2">
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 shrink-0 rotate-45"
            style={{
              backgroundColor: 'var(--t-accent)',
              boxShadow: '0 0 8px rgba(var(--t-accent-rgb), 0.9)',
            }}
          />
          <p className="theme-accent-text text-[11px] font-bold uppercase tracking-[0.14em]">
            {label}
          </p>
        </div>
      )}
      <div className="relative z-10">{children}</div>
    </section>
  );
}

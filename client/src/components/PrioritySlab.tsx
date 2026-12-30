import type { ReactNode } from 'react';

interface PrioritySlabProps {
  label?: string;
  children: ReactNode;
  className?: string;
}

/**
 * La Losa — firma visual de "Prioridad Uno".
 * Exactamente una por pantalla: fondo claro (#E9EEEC), texto oscuro (#101314),
 * radio 0, sin sombras ni degradados decorativos.
 */
export function PrioritySlab({ label, children, className = '' }: PrioritySlabProps) {
  return (
    <section
      aria-label={label || 'Prioridad actual'}
      className={`w-full rounded-none bg-[#E9EEEC] px-5 py-5 text-[#101314] sm:px-6 sm:py-6 ${className}`}
    >
      {label && (
        <p className="mb-1 text-[13px] font-semibold text-[#4A5658]">
          {label}
        </p>
      )}
      {children}
    </section>
  );
}

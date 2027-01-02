import { useEffect, useState } from 'react';
import type {
  AppMode,
  FormationLaneSlot,
  GamePhaseLabel,
  ProStrategistSnapshot,
  Role,
} from '../../../shared/types';

interface ProStrategistPanelProps {
  strategist: ProStrategistSnapshot;
  mode: AppMode;
  onSelectDemoPhase?: (phase: 'auto' | 'early' | 'mid' | 'late') => void;
}

const ROLE_SHORT: Record<Role, string> = {
  TOP: 'TOP',
  JUNGLE: 'JG',
  MIDDLE: 'MID',
  BOTTOM: 'ADC',
  UTILITY: 'SUP',
};

const PHASE_META: { id: GamePhaseLabel; label: string; range: string }[] = [
  { id: 'early', label: 'Early', range: '0–14 min' },
  { id: 'mid', label: 'Mid', range: '14–25 min' },
  { id: 'late', label: 'Late', range: '25+ min' },
];

const DEMO_PHASES: { id: 'auto' | 'early' | 'mid' | 'late'; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'early', label: 'Early 08:00' },
  { id: 'mid', label: 'Mid 18:00' },
  { id: 'late', label: 'Late 29:00' },
];

function laneCoords(lane: FormationLaneSlot['lane']): { x: number; y: number } {
  if (lane === 'TOP') return { x: 40, y: 30 };
  if (lane === 'MID') return { x: 96, y: 68 };
  if (lane === 'BOT') return { x: 148, y: 102 };
  return { x: 68, y: 94 };
}

function TacticalFormationMap({
  code,
  lanes,
}: {
  code: string;
  lanes: FormationLaneSlot[];
}) {
  return (
    <div className="relative shrink-0 overflow-hidden rounded-[2px] border border-[#1E3048] bg-[#060B14] p-2">
      <div className="mb-1 flex items-center justify-between gap-2 text-[10px] font-bold uppercase tracking-[0.08em]">
        <span className="text-[#8BA0B8]">Mapa táctico</span>
        <span className="rounded-[2px] bg-[#22D3EE]/20 px-1.5 py-0.5 text-[#22D3EE]">
          {code}
        </span>
      </div>
      <svg
        viewBox="0 0 192 140"
        className="h-[130px] w-[184px] sm:h-[136px] sm:w-[196px]"
        aria-label={`Diagrama de formación ${code}`}
      >
        {/* Fondo Grieta simplificado */}
        <rect x="4" y="4" width="184" height="132" rx="3" fill="#08111D" stroke="#1B2A3E" strokeWidth="1" />
        {/* Río diagonal */}
        <line x1="20" y1="20" x2="172" y2="120" stroke="#0F2940" strokeWidth="10" strokeLinecap="round" opacity="0.55" />
        {/* Carriles */}
        <path d="M 22 120 L 22 22 L 170 22" fill="none" stroke="#1E3048" strokeWidth="2.5" />
        <path d="M 22 120 L 170 120 L 170 22" fill="none" stroke="#1E3048" strokeWidth="2.5" />
        <path d="M 22 120 L 170 22" fill="none" stroke="#1E3048" strokeWidth="2.5" />
        {/* Base aliada / rival */}
        <circle cx="22" cy="120" r="6" fill="#22D3EE" opacity="0.85" />
        <circle cx="170" cy="22" r="6" fill="#FB7185" opacity="0.85" />
        {/* Marcadores épicos */}
        <text x="64" y="44" fontSize="8" fontWeight="bold" fill="#A855F7" opacity="0.9">B</text>
        <text x="128" y="102" fontSize="8" fontWeight="bold" fill="#E9B949" opacity="0.9">D</text>

        {/* Posiciones de la formación */}
        {lanes.map((slot) => {
          const { x, y } = laneCoords(slot.lane);
          const hasAllies = slot.alliesCount > 0 || slot.isPlayerHere;
          const fill = slot.isPlayerHere
            ? '#22D3EE'
            : hasAllies
              ? '#E9B949'
              : '#101927';
          const textFill = slot.isPlayerHere || hasAllies ? '#050910' : '#8BA0B8';
          return (
            <g key={slot.lane}>
              {slot.isPlayerHere && (
                <circle
                  cx={x}
                  cy={y}
                  r="16"
                  fill="none"
                  stroke="#22D3EE"
                  strokeWidth="1.6"
                  strokeDasharray="3 2"
                />
              )}
              <circle
                cx={x}
                cy={y}
                r="11.5"
                fill={fill}
                stroke={slot.isPlayerHere ? '#F0F6FC' : '#1E3048'}
                strokeWidth="1.2"
              />
              <text
                x={x}
                y={y + 3.5}
                textAnchor="middle"
                fontSize="10"
                fontWeight="bold"
                fill={textFill}
              >
                {slot.alliesCount}
              </text>
              <text
                x={x}
                y={y + 21}
                textAnchor="middle"
                fontSize="7.5"
                fontWeight="bold"
                fill={slot.isPlayerHere ? '#22D3EE' : '#8BA0B8'}
              >
                {slot.isPlayerHere ? `TÚ · ${slot.lane}` : slot.lane}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

export function ProStrategistPanel({
  strategist,
  mode,
  onSelectDemoPhase,
}: ProStrategistPanelProps) {
  const [selectedPhase, setSelectedPhase] = useState<GamePhaseLabel>(strategist.activePhase);
  const [demoPhase, setDemoPhase] = useState<'auto' | 'early' | 'mid' | 'late'>('auto');

  useEffect(() => {
    setSelectedPhase(strategist.activePhase);
  }, [strategist.activePhase]);

  const playbook = strategist.allPhases[selectedPhase];
  const isViewingLive = selectedPhase === strategist.activePhase;

  const verdictCls =
    strategist.gameState === 'ahead'
      ? 'border-[#34D399]/50 bg-[#34D399]/15 text-[#34D399]'
      : strategist.gameState === 'behind'
        ? 'border-[#FB7185]/50 bg-[#FB7185]/15 text-[#FB7185]'
        : 'border-[#E9B949]/50 bg-[#E9B949]/15 text-[#E9B949]';

  return (
    <section
      aria-label="Estratega Pro Early Mid Late"
      className="hex-panel overflow-hidden rounded-[2px] border-t-2 border-t-[#E9B949]"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1B2A3E] bg-[#091220] px-4 py-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h3 className="text-[13px] font-bold uppercase tracking-[0.1em] text-[#E9B949]">
            Estratega Pro · Early / Mid / Late
          </h3>
          <span className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-bold ${verdictCls}`}>
            {strategist.stateVerdict}
          </span>
          <span className="text-[12px] font-semibold text-[#8BA0B8] tabular-nums">
            Min {strategist.gameMinutes} · {strategist.mode === 'soloq' ? 'Solo Q' : 'Equipo'}
          </span>
        </div>

        {mode === 'simulator' && onSelectDemoPhase && (
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 text-[10.5px] font-bold uppercase tracking-[0.06em] text-[#8BA0B8]">
              Probar fase:
            </span>
            {DEMO_PHASES.map((p) => {
              const active = demoPhase === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setDemoPhase(p.id);
                    onSelectDemoPhase(p.id);
                  }}
                  className={`rounded-[2px] border px-2 py-0.5 text-[11px] font-semibold transition ${
                    active
                      ? 'border-[#E9B949] bg-[#E9B949] text-[#050910]'
                      : 'border-[#1E3048] bg-[#0B121E] text-[#94ADC7] hover:border-[#E9B949]/60 hover:text-[#F0F6FC]'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Stepper de 3 fases */}
      <div className="grid grid-cols-3 border-b border-[#1B2A3E] bg-[#070E18]" role="tablist" aria-label="Fases de partida">
        {PHASE_META.map((p) => {
          const isActive = strategist.activePhase === p.id;
          const isSelected = selectedPhase === p.id;
          return (
            <button
              key={p.id}
              type="button"
              role="tab"
              aria-selected={isSelected}
              onClick={() => setSelectedPhase(p.id)}
              className={`relative flex flex-wrap items-center justify-center gap-2 px-3 py-2.5 text-center transition ${
                isSelected
                  ? 'bg-[#22D3EE]/10 text-[#F0F6FC]'
                  : 'text-[#8BA0B8] hover:bg-[#0D1624] hover:text-[#F0F6FC]'
              }`}
            >
              <span className="text-[13px] font-bold uppercase tracking-[0.06em]">
                {p.label}
              </span>
              <span className="text-[11px] text-[#8BA0B8] tabular-nums">{p.range}</span>
              {isActive && (
                <span className="rounded-[2px] bg-[#22D3EE] px-1.5 py-0.5 text-[9.5px] font-bold uppercase text-[#050910]">
                  Ahora
                </span>
              )}
              {isSelected && (
                <span
                  aria-hidden="true"
                  className="absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-[#22D3EE] to-[#E9B949]"
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="space-y-4 p-4">
        {/* Coach Autónomo en Tiempo Real (cambia por minuto + aliados) */}
        {strategist.liveMomentCall && (
          <div
            className={`rounded-[3px] border p-3.5 ${
              strategist.liveMomentCall.urgency === 'high'
                ? 'border-[#FB7185]/60 bg-[#1B0E17]/85'
                : strategist.liveMomentCall.urgency === 'medium'
                  ? 'border-[#E9B949]/55 bg-[#19140B]/85'
                  : 'border-[#22D3EE]/50 bg-[#081726]/85'
            }`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-[0.09em] text-[#22D3EE]">
                Coach autónomo en tiempo real · {strategist.liveMomentCall.windowLabel}
              </span>
              <span className="rounded-[2px] border border-white/[0.14] bg-black/30 px-2 py-0.5 text-[10px] font-bold uppercase text-[#E9B949]">
                Conocimiento Pro (LCK/LPL/LEC)
              </span>
            </div>
            <p className="mt-1.5 text-[16px] font-bold leading-snug text-[#F0F6FC]">
              {strategist.liveMomentCall.headline}
            </p>
            <p className="mt-1 text-[13px] leading-snug text-[#E2ECF8]">
              {strategist.liveMomentCall.action}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-[#94ADC7]">
              <span><strong className="text-[#CBD5E1]">Por qué:</strong> {strategist.liveMomentCall.why}</span>
              <span><strong className="text-[#E9B949]">Principio:</strong> {strategist.liveMomentCall.proPrinciple}</span>
            </div>
          </div>
        )}

        {/* Evaluación de tus 4 compañeros (Strongside vs No Gankear) */}
        {strategist.allyEvaluations && strategist.allyEvaluations.length > 0 && (
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h4 className="text-[12px] font-bold uppercase tracking-[0.08em] text-[#F0F6FC]">
                Plan con tus compañeros (Strongside vs Weakside)
              </h4>
              {strategist.teamCallSummary && (
                <span className="text-[11.5px] font-semibold text-[#22D3EE]">
                  {strategist.teamCallSummary}
                </span>
              )}
            </div>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              {strategist.allyEvaluations.map((ally) => {
                const badgeCls =
                  ally.verdict === 'STRONGSIDE'
                    ? 'border-[#34D399]/60 bg-[#34D399]/18 text-[#34D399]'
                    : ally.verdict === 'NO_FORZAR'
                      ? 'border-[#FB7185]/60 bg-[#FB7185]/18 text-[#FB7185]'
                      : ally.verdict === 'WEAKSIDE'
                        ? 'border-[#E9B949]/60 bg-[#E9B949]/15 text-[#E9B949]'
                        : 'border-[#22D3EE]/50 bg-[#22D3EE]/12 text-[#22D3EE]';
                const cardCls =
                  ally.verdict === 'STRONGSIDE'
                    ? 'border-[#34D399]/45 bg-[#091815]'
                    : ally.verdict === 'NO_FORZAR'
                      ? 'border-[#FB7185]/45 bg-[#190D15]'
                      : 'border-[#1B2A3E] bg-[#0B121E]';
                return (
                  <div key={`${ally.championName}-${ally.roleLabel}`} className={`rounded-[3px] border p-2.5 ${cardCls}`}>
                    <div className="flex items-center gap-2">
                      {ally.iconUrl && (
                        <img
                          src={ally.iconUrl}
                          alt={ally.championName}
                          className="h-8 w-8 shrink-0 rounded-[2px] border border-white/[0.14] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-[12.5px] font-bold text-[#F0F6FC]">
                          {ally.championName}
                        </p>
                        <p className="text-[10.5px] text-[#94ADC7] tabular-nums">
                          {ally.roleLabel} · {ally.kda}
                        </p>
                      </div>
                    </div>
                    <span className={`mt-1.5 inline-block rounded-[2px] border px-1.5 py-0.5 text-[9.5px] font-bold uppercase ${badgeCls}`}>
                      {ally.badgeText}
                    </span>
                    <p className="mt-1.5 text-[11.5px] leading-snug text-[#D6E2F0]">
                      {ally.advice}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Formación Pro activa + Mini Mapa Táctico SVG */}
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
          <div className="min-w-0 flex-1 space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded-[2px] bg-[#22D3EE] px-2 py-0.5 font-display text-[17px] font-bold leading-none text-[#050910]">
                {strategist.formation.code}
              </span>
              <h4 className="font-display text-[24px] font-bold leading-tight text-[#F0F6FC]">
                {strategist.formation.name}
              </h4>
            </div>
            <p className="text-[13.5px] leading-snug text-[#D6E2F0]">
              {strategist.formation.why}
            </p>
            <p className="border-l-2 border-[#E9B949] pl-2.5 text-[12.5px] leading-snug text-[#E9B949]">
              <strong>Regla Pro:</strong>{' '}
              <span className="text-[#F0F6FC]">{strategist.proCoachTip}</span>
            </p>
          </div>

          <TacticalFormationMap
            code={strategist.formation.code}
            lanes={strategist.formation.lanes}
          />
        </div>

        {/* Playbook de la fase seleccionada (4 tarjetas) */}
        <div className="space-y-2 border-t border-[#1B2A3E] pt-3.5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-[13px] font-bold uppercase tracking-[0.06em] text-[#22D3EE]">
              {playbook.title} · {playbook.timeRange}
              {!isViewingLive && (
                <span className="ml-2 text-[11px] font-semibold text-[#E9B949]">
                  (Vista previa de otra fase)
                </span>
              )}
            </p>
            <p className="text-[12px] text-[#94ADC7]">
              <strong className="text-[#F0F6FC]">Enfoque:</strong> {playbook.objectiveFocus}
            </p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-[2px] border border-[#22D3EE]/40 bg-[#0B1522] p-3">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#22D3EE]">
                Tu rol ({ROLE_SHORT[strategist.role]})
              </p>
              <p className="mt-1 text-[12.5px] leading-snug text-[#F0F6FC]">
                {playbook.roleDuty}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#E9B949]">
                Oleadas y economía
              </p>
              <p className="mt-1 text-[12.5px] leading-snug text-[#D6E2F0]">
                {playbook.wavesRule}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#34D399]">
                Mapa y objetivos
              </p>
              <p className="mt-1 text-[12.5px] leading-snug text-[#D6E2F0]">
                {playbook.mapRule}
              </p>
            </div>
            <div className="rounded-[2px] border border-[#1B2A3E] bg-[#0B121E] p-3">
              <p className="text-[10.5px] font-bold uppercase tracking-[0.08em] text-[#FB7185]">
                {strategist.gameState === 'behind' ? 'Cómo remontar' : strategist.gameState === 'ahead' ? 'Cómo cerrar' : 'Peleas y ritmo'}
              </p>
              <p className="mt-1 text-[12.5px] leading-snug text-[#D6E2F0]">
                {playbook.fightRule}
              </p>
            </div>
          </div>
        </div>

        {/* Vista previa de transición */}
        <p className="border-t border-[#1B2A3E] pt-2.5 text-[12px] text-[#94ADC7]">
          <strong className="text-[#22D3EE]">Siguiente fase:</strong> {strategist.nextPhasePreview}
        </p>
      </div>
    </section>
  );
}

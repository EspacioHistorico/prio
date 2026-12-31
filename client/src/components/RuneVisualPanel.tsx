import type { RunePagePayload } from '../../../shared/types';

interface RuneVisualPanelProps {
  runePage: RunePagePayload;
  compact?: boolean;
}

interface RuneNode {
  id: number;
  label: string;
  icon: string;
}

interface RuneTreeDef {
  id: number;
  name: string;
  color: string;
  icon: string;
  keystones: RuneNode[];
  rows: [RuneNode[], RuneNode[], RuneNode[]];
}

const DDRAGON_PERK_BASE = 'https://ddragon.leagueoflegends.com/cdn/img/';

const RUNE_TREES: Record<number, RuneTreeDef> = {
  8000: {
    id: 8000,
    name: 'Precisión',
    color: '#E9B949',
    icon: 'perk-images/Styles/7201_Precision.png',
    keystones: [
      { id: 8005, label: 'Ataque Intensificado', icon: 'perk-images/Styles/Precision/PressTheAttack/PressTheAttack.png' },
      { id: 8008, label: 'Cadencia Letal', icon: 'perk-images/Styles/Precision/LethalTempo/LethalTempoTemp.png' },
      { id: 8021, label: 'Pies Veloces', icon: 'perk-images/Styles/Precision/FleetFootwork/FleetFootwork.png' },
      { id: 8010, label: 'Conquistador', icon: 'perk-images/Styles/Precision/Conqueror/Conqueror.png' },
    ],
    rows: [
      [
        { id: 9101, label: 'Absorber Vida', icon: 'perk-images/Styles/Precision/AbsorbLife/AbsorbLife.png' },
        { id: 9111, label: 'Triunfo', icon: 'perk-images/Styles/Precision/Triumph.png' },
        { id: 8009, label: 'Claridad Mental', icon: 'perk-images/Styles/Precision/PresenceOfMind/PresenceOfMind.png' },
      ],
      [
        { id: 9104, label: 'Leyenda: Presteza', icon: 'perk-images/Styles/Precision/LegendAlacrity/LegendAlacrity.png' },
        { id: 9105, label: 'Leyenda: Aceleración', icon: 'perk-images/Styles/Precision/LegendHaste/LegendHaste.png' },
        { id: 9103, label: 'Leyenda: Linaje', icon: 'perk-images/Styles/Precision/LegendBloodline/LegendBloodline.png' },
      ],
      [
        { id: 8014, label: 'Golpe de Gracia', icon: 'perk-images/Styles/Precision/CoupDeGrace/CoupDeGrace.png' },
        { id: 8017, label: 'Corte', icon: 'perk-images/Styles/Precision/CutDown/CutDown.png' },
        { id: 8299, label: 'Último Esfuerzo', icon: 'perk-images/Styles/Sorcery/LastStand/LastStand.png' },
      ],
    ],
  },
  8100: {
    id: 8100,
    name: 'Dominación',
    color: '#FB7185',
    icon: 'perk-images/Styles/7200_Domination.png',
    keystones: [
      { id: 8112, label: 'Electrocutar', icon: 'perk-images/Styles/Domination/Electrocute/Electrocute.png' },
      { id: 8128, label: 'Cosecha Oscura', icon: 'perk-images/Styles/Domination/DarkHarvest/DarkHarvest.png' },
      { id: 9923, label: 'Lluvia de Cuchillas', icon: 'perk-images/Styles/Domination/HailOfBlades/HailOfBlades.png' },
    ],
    rows: [
      [
        { id: 8126, label: 'Golpe Bajo', icon: 'perk-images/Styles/Domination/CheapShot/CheapShot.png' },
        { id: 8139, label: 'Sabor a Sangre', icon: 'perk-images/Styles/Domination/TasteOfBlood/GreenTerror_TasteOfBlood.png' },
        { id: 8143, label: 'Impacto Súbito', icon: 'perk-images/Styles/Domination/SuddenImpact/SuddenImpact.png' },
      ],
      [
        { id: 8137, label: 'Sexto Sentido', icon: 'perk-images/Styles/Domination/SixthSense/SixthSense.png' },
        { id: 8140, label: 'Recuerdos', icon: 'perk-images/Styles/Domination/GrislyMementos/GrislyMementos.png' },
        { id: 8141, label: 'Guardia Profunda', icon: 'perk-images/Styles/Domination/DeepWard/DeepWard.png' },
      ],
      [
        { id: 8135, label: 'Cazador de Tesoros', icon: 'perk-images/Styles/Domination/TreasureHunter/TreasureHunter.png' },
        { id: 8105, label: 'Cazador Implacable', icon: 'perk-images/Styles/Domination/RelentlessHunter/RelentlessHunter.png' },
        { id: 8106, label: 'Cazador Definitivo', icon: 'perk-images/Styles/Domination/UltimateHunter/UltimateHunter.png' },
      ],
    ],
  },
  8200: {
    id: 8200,
    name: 'Brujería',
    color: '#38BDF8',
    icon: 'perk-images/Styles/7202_Sorcery.png',
    keystones: [
      { id: 8214, label: 'Aery', icon: 'perk-images/Styles/Sorcery/SummonAery/SummonAery.png' },
      { id: 8229, label: 'Cometa Arcano', icon: 'perk-images/Styles/Sorcery/ArcaneComet/ArcaneComet.png' },
      { id: 8230, label: 'Fase Veloz', icon: 'perk-images/Styles/Sorcery/PhaseRush/PhaseRush.png' },
    ],
    rows: [
      [
        { id: 8224, label: 'Axioma Arcano', icon: 'perk-images/Styles/Sorcery/NullifyingOrb/Pokeshield.png' },
        { id: 8226, label: 'Anillo de Flujo', icon: 'perk-images/Styles/Sorcery/ManaflowBand/ManaflowBand.png' },
        { id: 8275, label: 'Capa del Nimbo', icon: 'perk-images/Styles/Sorcery/NimbusCloak/6361.png' },
      ],
      [
        { id: 8210, label: 'Trascendencia', icon: 'perk-images/Styles/Sorcery/Transcendence/Transcendence.png' },
        { id: 8234, label: 'Celeridad', icon: 'perk-images/Styles/Sorcery/Celerity/CelerityTemp.png' },
        { id: 8233, label: 'Concentración Absoluta', icon: 'perk-images/Styles/Sorcery/AbsoluteFocus/AbsoluteFocus.png' },
      ],
      [
        { id: 8237, label: 'Piroláser', icon: 'perk-images/Styles/Sorcery/Scorch/Scorch.png' },
        { id: 8232, label: 'Caminata sobre Agua', icon: 'perk-images/Styles/Sorcery/Waterwalking/Waterwalking.png' },
        { id: 8236, label: 'Se Avecina Tormenta', icon: 'perk-images/Styles/Sorcery/GatheringStorm/GatheringStorm.png' },
      ],
    ],
  },
  8300: {
    id: 8300,
    name: 'Inspiración',
    color: '#22D3EE',
    icon: 'perk-images/Styles/7203_Whimsy.png',
    keystones: [
      { id: 8351, label: 'Aumento Glacial', icon: 'perk-images/Styles/Inspiration/GlacialAugment/GlacialAugment.png' },
      { id: 8360, label: 'Libro de Hechizos', icon: 'perk-images/Styles/Inspiration/UnsealedSpellbook/UnsealedSpellbook.png' },
      { id: 8369, label: 'Primer Golpe', icon: 'perk-images/Styles/Inspiration/FirstStrike/FirstStrike.png' },
    ],
    rows: [
      [
        { id: 8306, label: 'Hextech Flashtraption', icon: 'perk-images/Styles/Inspiration/HextechFlashtraption/HextechFlashtraption.png' },
        { id: 8304, label: 'Calzado Mágico', icon: 'perk-images/Styles/Inspiration/MagicalFootwear/MagicalFootwear.png' },
        { id: 8321, label: 'Reembolso', icon: 'perk-images/Styles/Inspiration/CashBack/CashBack2.png' },
      ],
      [
        { id: 8313, label: 'Tónico Triple', icon: 'perk-images/Styles/Inspiration/PerfectTiming/AlchemistCabinet.png' },
        { id: 8352, label: 'Tónico de Distorsión', icon: 'perk-images/Styles/Inspiration/TimeWarpTonic/TimeWarpTonic.png' },
        { id: 8345, label: 'Entrega de Galletas', icon: 'perk-images/Styles/Inspiration/BiscuitDelivery/BiscuitDelivery.png' },
      ],
      [
        { id: 8347, label: 'Perspicacia Cósmica', icon: 'perk-images/Styles/Inspiration/CosmicInsight/CosmicInsight.png' },
        { id: 8410, label: 'Velocidad de Aproximación', icon: 'perk-images/Styles/Resolve/ApproachVelocity/ApproachVelocity.png' },
        { id: 8316, label: 'Aprendiz de Todo', icon: 'perk-images/Styles/Inspiration/JackOfAllTrades/JackofAllTrades2.png' },
      ],
    ],
  },
  8400: {
    id: 8400,
    name: 'Valor',
    color: '#34D399',
    icon: 'perk-images/Styles/7204_Resolve.png',
    keystones: [
      { id: 8437, label: 'Garras del Inmortal', icon: 'perk-images/Styles/Resolve/GraspOfTheUndying/GraspOfTheUndying.png' },
      { id: 8439, label: 'Réplica', icon: 'perk-images/Styles/Resolve/VeteranAftershock/VeteranAftershock.png' },
      { id: 8465, label: 'Guardián', icon: 'perk-images/Styles/Resolve/Guardian/Guardian.png' },
    ],
    rows: [
      [
        { id: 8446, label: 'Demoler', icon: 'perk-images/Styles/Resolve/Demolish/Demolish.png' },
        { id: 8463, label: 'Fuente de Vida', icon: 'perk-images/Styles/Resolve/FontOfLife/FontOfLife.png' },
        { id: 8401, label: 'Golpe de Escudo', icon: 'perk-images/Styles/Resolve/MirrorShell/MirrorShell.png' },
      ],
      [
        { id: 8429, label: 'Condicionamiento', icon: 'perk-images/Styles/Resolve/Conditioning/Conditioning.png' },
        { id: 8444, label: 'Segundo Aire', icon: 'perk-images/Styles/Resolve/SecondWind/SecondWind.png' },
        { id: 8473, label: 'Coraza Ósea', icon: 'perk-images/Styles/Resolve/BonePlating/BonePlating.png' },
      ],
      [
        { id: 8451, label: 'Sobrecrecimiento', icon: 'perk-images/Styles/Resolve/Overgrowth/Overgrowth.png' },
        { id: 8453, label: 'Revitalizar', icon: 'perk-images/Styles/Resolve/Revitalize/Revitalize.png' },
        { id: 8242, label: 'Inquebrantable', icon: 'perk-images/Styles/Sorcery/Unflinching/Unflinching.png' },
      ],
    ],
  },
};

const STAT_SHARD_ROWS: RuneNode[][] = [
  [
    { id: 5008, label: '+9 Fuerza Adaptable', icon: 'perk-images/StatMods/StatModsAdaptiveForceIcon.png' },
    { id: 5005, label: '+10% Vel. Ataque', icon: 'perk-images/StatMods/StatModsAttackSpeedIcon.png' },
    { id: 5007, label: '+8 Aceleración', icon: 'perk-images/StatMods/StatModsCDRScalingIcon.png' },
  ],
  [
    { id: 5008, label: '+9 Fuerza Adaptable', icon: 'perk-images/StatMods/StatModsAdaptiveForceIcon.png' },
    { id: 5010, label: '+2% Vel. Movimiento', icon: 'perk-images/StatMods/StatModsMovementSpeedIcon.png' },
    { id: 5001, label: '+Vida Escalable', icon: 'perk-images/StatMods/StatModsHealthPlusIcon.png' },
  ],
  [
    { id: 5011, label: '+65 Vida', icon: 'perk-images/StatMods/StatModsHealthScalingIcon.png' },
    { id: 5013, label: '+10% Tenacidad', icon: 'perk-images/StatMods/StatModsTenacityIcon.png' },
    { id: 5001, label: '+Vida Escalable', icon: 'perk-images/StatMods/StatModsHealthPlusIcon.png' },
  ],
];

function PerkIcon({
  node,
  active,
  size = 'md',
  accentColor,
}: {
  node: RuneNode;
  active: boolean;
  size?: 'lg' | 'md' | 'sm';
  accentColor: string;
}) {
  const dim =
    size === 'lg' ? 'h-9 w-9' : size === 'sm' ? 'h-6 w-6' : 'h-7 w-7';
  return (
    <div
      title={node.label}
      className={`flex shrink-0 items-center justify-center rounded-full border transition ${dim} ${
        active
          ? 'bg-[#08101C] opacity-100 shadow-[0_0_12px_-2px_rgba(34,211,238,0.55)]'
          : 'border-[#1B2A3E]/60 bg-[#06090F] opacity-25 grayscale'
      }`}
      style={active ? { borderColor: accentColor } : undefined}
    >
      <img
        src={`${DDRAGON_PERK_BASE}${node.icon}`}
        alt={node.label}
        className={`${size === 'lg' ? 'h-7 w-7' : size === 'sm' ? 'h-4 w-4' : 'h-5 w-5'} object-contain`}
        onError={(e) => {
          (e.currentTarget as HTMLImageElement).style.opacity = '0';
        }}
      />
    </div>
  );
}

export function RuneVisualPanel({ runePage, compact = false }: RuneVisualPanelProps) {
  const primary = RUNE_TREES[runePage.primaryStyleId];
  const secondary = RUNE_TREES[runePage.subStyleId];
  const selectedIds = runePage.selectedPerkIds || [];
  const selectedSet = new Set(selectedIds);
  const shardSelections = selectedIds.slice(6, 9);

  if (!primary || !secondary) {
    return (
      <div className="rounded-[2px] border border-[#1B2A3E] bg-[#080F1A] p-3 text-[13px] text-[#94ADC7]">
        <p className="font-bold text-[#F0F6FC]">{runePage.keystoneName}</p>
        <p>{runePage.secondaryName}</p>
      </div>
    );
  }

  return (
    <div className={`rounded-[2px] border border-[#1B2A3E] bg-[#070E18]/90 ${compact ? 'p-2.5' : 'p-3.5'}`}>
      <div className={`flex flex-wrap items-center justify-between gap-2 border-b border-[#1B2A3E] ${compact ? 'mb-2 pb-1.5' : 'mb-3 pb-2'}`}>
        <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-[#22D3EE]">
          Runas · {runePage.keystoneName}
        </span>
        <span className="text-[10.5px] text-[#8BA0B8]">{runePage.secondaryName}</span>
      </div>

      <div className={`grid sm:grid-cols-2 ${compact ? 'gap-2.5' : 'gap-4'}`}>
        {/* Árbol primario */}
        <div className={compact ? 'space-y-1.5' : 'space-y-2.5'}>
          <div className="flex items-center gap-1.5">
            <img
              src={`${DDRAGON_PERK_BASE}${primary.icon}`}
              alt={primary.name}
              className="h-4 w-4 object-contain"
            />
            <span className="text-[11px] font-bold uppercase tracking-[0.06em]" style={{ color: primary.color }}>
              {primary.name}
            </span>
          </div>

          <div className={`flex items-center justify-between gap-1 rounded-[2px] border border-[#1B2A3E]/80 bg-[#0B1422] ${compact ? 'px-2 py-1.5' : 'px-2.5 py-2'}`}>
            {primary.keystones.map((k) => (
              <PerkIcon
                key={k.id}
                node={k}
                active={selectedSet.has(k.id)}
                size={compact ? 'md' : 'lg'}
                accentColor={primary.color}
              />
            ))}
          </div>

          {primary.rows.map((row, idx) => (
            <div key={idx} className="flex items-center justify-around gap-1 px-0.5">
              {row.map((n) => (
                <PerkIcon
                  key={n.id}
                  node={n}
                  active={selectedSet.has(n.id)}
                  size={compact ? 'sm' : 'md'}
                  accentColor={primary.color}
                />
              ))}
            </div>
          ))}
        </div>

        {/* Árbol secundario + Fragmentos */}
        <div className={`border-t border-[#1B2A3E] pt-2 sm:border-l sm:border-t-0 sm:pt-0 ${compact ? 'space-y-1.5 sm:pl-2.5' : 'space-y-2.5 sm:pl-4'}`}>
          <div className="flex items-center gap-1.5">
            <img
              src={`${DDRAGON_PERK_BASE}${secondary.icon}`}
              alt={secondary.name}
              className="h-4 w-4 object-contain"
            />
            <span className="text-[11px] font-bold uppercase tracking-[0.06em]" style={{ color: secondary.color }}>
              {secondary.name}
            </span>
          </div>

          {secondary.rows.map((row, idx) => (
            <div key={idx} className="flex items-center justify-around gap-1 px-0.5">
              {row.map((n) => (
                <PerkIcon
                  key={n.id}
                  node={n}
                  active={selectedSet.has(n.id)}
                  size={compact ? 'sm' : 'md'}
                  accentColor={secondary.color}
                />
              ))}
            </div>
          ))}

          <div className="border-t border-[#1B2A3E] pt-1.5">
            <p className="mb-1 text-[9.5px] font-bold uppercase tracking-[0.1em] text-[#8BA0B8]">
              Fragmentos
            </p>
            <div className="space-y-1">
              {STAT_SHARD_ROWS.map((row, rIdx) => (
                <div key={rIdx} className="flex items-center justify-around gap-1">
                  {row.map((sh) => (
                    <PerkIcon
                      key={`${rIdx}-${sh.id}`}
                      node={sh}
                      active={shardSelections[rIdx] === sh.id}
                      size="sm"
                      accentColor="#22D3EE"
                    />
                  ))}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

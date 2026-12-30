import type { CompArchetype, CompIdentity, CompMatchup } from '../../../shared/types.js';
import { resolveChampion, type ChampionMeta } from './championMeta.js';

export const ARCHETYPE_ORDER: readonly CompArchetype[] = [
  'front_to_back',
  'dive',
  'pick',
  'poke_siege',
  'splitpush',
] as const;

export const ARCHETYPE_LABELS: Record<CompArchetype | 'mixed', string> = {
  front_to_back: 'Front-to-Back',
  dive: 'Dive',
  pick: 'Pick',
  poke_siege: 'Poke / Siege',
  splitpush: 'Splitpush',
  mixed: 'Composición mixta',
};

export const CURATED_COMP_SETS = {
  DUELISTS: new Set([
    'Fiora', 'Camille', 'Jax', 'Tryndamere', 'Yorick', 'Gwen', 'Irelia', 'Riven',
    'Trundle', 'Nasus', 'Kayle', 'Sion', 'Illaoi', 'Garen', 'Yone', 'Ambessa',
    'Quinn', 'Olaf', 'Udyr',
  ]),
  WAVECLEAR: new Set([
    'Anivia', 'Ziggs', 'Xerath', 'Hwei', 'Viktor', 'Orianna', 'Azir', 'Sivir',
    'Lux', 'Malzahar', 'AurelionSol', 'Smolder', 'Jinx', 'Caitlyn', 'Vex', 'Syndra',
    'Ahri', 'Heimerdinger', 'Karthus', 'Veigar', 'Velkoz', 'Taliyah', 'Sion',
  ]),
  HOOK_CATCH: new Set([
    'Thresh', 'Blitzcrank', 'Nautilus', 'Pyke', 'Morgana', 'Ahri', 'Ashe', 'Elise',
    'Zoe', 'TwistedFate', 'Rengar', 'Khazix', 'Evelynn', 'Neeko', 'Lissandra',
    'Bard', 'Leona', 'Vi', 'Nocturne',
  ]),
  DISENGAGE: new Set([
    'Janna', 'Gragas', 'Poppy', 'Alistar', 'Lulu', 'Milio', 'Braum', 'Anivia',
    'Ziggs', 'Xerath', 'Karma', 'Azir', 'Renata', 'Morgana', 'TahmKench', 'Nami',
    'Thresh', 'Ezreal',
  ]),
  GLOBAL: new Set([
    'Shen', 'TwistedFate', 'Nocturne', 'Galio', 'Pantheon', 'Ryze', 'TahmKench', 'Quinn',
  ]),
} as const;

// Matriz antisimétrica M[aliado][rival] (fila contra columna)
const MATCHUP_MATRIX: Record<CompArchetype, Record<CompArchetype, number>> = {
  front_to_back: { front_to_back: 0, dive: 6, pick: 6, poke_siege: -6, splitpush: -6 },
  dive: { front_to_back: -6, dive: 0, pick: 0, poke_siege: 10, splitpush: 4 },
  pick: { front_to_back: -6, dive: 0, pick: 0, poke_siege: 2, splitpush: 4 },
  poke_siege: { front_to_back: 6, dive: -10, pick: -2, poke_siege: 0, splitpush: 0 },
  splitpush: { front_to_back: 6, dive: -4, pick: -4, poke_siege: 0, splitpush: 0 },
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function sat(x: number, k: number): number {
  if (k <= 0) return 0;
  return Math.min(1, x / k);
}

function computeChampionCurve(m: ChampionMeta): { early: number; mid: number; late: number } {
  let early = 50;
  let mid = 50;
  let late = 50;

  if (m.tags.includes('earlyDominant')) {
    early += 20;
    late -= 12;
  }
  if (m.tags.includes('ganker')) {
    early += 8;
  }
  if (m.archetype === 'assassin' || m.tags.includes('assassin')) {
    early += 5;
    mid += 10;
  }
  if (m.tags.includes('scaling')) {
    early -= 15;
    late += 20;
  }
  if (m.tags.includes('dive')) {
    mid += 8;
  }
  if (m.tags.includes('poke')) {
    mid += 8;
  }
  if (m.tags.includes('heavyCC')) {
    mid += 5;
  }
  if (m.tags.includes('frontline')) {
    late += 6;
  }
  if (m.archetype === 'marksman') {
    late += 8;
  }
  if (m.archetype === 'enchanter') {
    late += 4;
  }

  return {
    early: clamp(early, 0, 100),
    mid: clamp(mid, 0, 100),
    late: clamp(late, 0, 100),
  };
}

export function computeCompIdentity(
  champions: string[],
  opts?: { teleports?: number }
): CompIdentity {
  const metas: ChampionMeta[] = [];
  for (const c of champions || []) {
    const resolved = resolveChampion(c, { warn: false });
    if (resolved) metas.push(resolved);
  }

  if (metas.length === 0) {
    return {
      scores: { front_to_back: 0, dive: 0, pick: 0, poke_siege: 0, splitpush: 0 },
      primary: 'mixed',
      secondary: null,
      curve: { early: 50, mid: 50, late: 50 },
      resolvedChampions: 0,
    };
  }

  let F = 0;
  let CC = 0;
  let SC = 0;
  let DV = 0;
  let PK = 0;
  let GA = 0;
  let ED = 0;
  let AS = 0;
  let EN = 0;
  let MK = 0;
  let DCC = 0;
  let DU = 0;
  let WC = 0;
  let HK = 0;
  let DE = 0;
  let GL = 0;

  let sumEarly = 0;
  let sumMid = 0;
  let sumLate = 0;

  for (const m of metas) {
    const hasF = m.tags.includes('frontline');
    const hasCC = m.tags.includes('heavyCC');
    const hasSC = m.tags.includes('scaling');
    const hasDV = m.tags.includes('dive');
    const hasPK = m.tags.includes('poke');
    const hasGA = m.tags.includes('ganker');
    const hasED = m.tags.includes('earlyDominant');
    const isAS = m.archetype === 'assassin' || m.tags.includes('assassin');
    const isEN = m.archetype === 'enchanter' || m.tags.includes('shieldHeavy');

    if (hasF) F += 1;
    if (hasCC) CC += 1;
    if (hasSC) SC += 1;
    if (hasDV) DV += 1;
    if (hasPK) PK += 1;
    if (hasGA) GA += 1;
    if (hasED) ED += 1;
    if (isAS) AS += 1;
    if (isEN) EN += 1;
    if (hasDV && hasCC) DCC += 1;
    if (m.archetype === 'marksman') {
      MK = Math.max(MK, hasSC ? 1 : 0.6);
    }

    if (CURATED_COMP_SETS.DUELISTS.has(m.id)) DU += 1;
    if (CURATED_COMP_SETS.WAVECLEAR.has(m.id)) WC += 1;
    if (CURATED_COMP_SETS.HOOK_CATCH.has(m.id)) HK += 1;
    if (CURATED_COMP_SETS.DISENGAGE.has(m.id)) DE += 1;
    if (CURATED_COMP_SETS.GLOBAL.has(m.id)) GL += 1;

    const c = computeChampionCurve(m);
    sumEarly += c.early;
    sumMid += c.mid;
    sumLate += c.late;
  }

  const TP = Math.max(0, opts?.teleports ?? 0);

  let f2b = (0.34 * sat(F, 2) + 0.22 * MK + 0.20 * sat(EN + 0.5 * CC, 2) + 0.14 * sat(SC, 3) + 0.10 * (1 - sat(DV, 3))) * 100;
  let dive = (0.45 * sat(DV, 3) + 0.25 * sat(AS, 2) + 0.15 * sat(DCC, 1) + 0.15 * sat(ED + GA, 3)) * 100;
  let pick = (0.35 * sat(HK, 2) + 0.25 * sat(AS, 2) + 0.25 * sat(CC, 3) + 0.15 * sat(GA, 2)) * 100;
  let poke = (0.55 * sat(PK, 3) + 0.20 * sat(WC, 2) + 0.15 * sat(DE, 1) + 0.10 * (1 - sat(DV, 3))) * 100;
  let split = (0.55 * sat(DU, 1.5) + 0.20 * sat(GL + TP, 2) + 0.15 * sat(WC, 2) + 0.10 * sat(DE, 1)) * 100;

  if (PK === 0) poke = Math.min(35, poke);
  if (DU === 0) split = Math.min(35, split);

  const scores: Record<CompArchetype, number> = {
    front_to_back: Math.round(clamp(f2b, 0, 100)),
    dive: Math.round(clamp(dive, 0, 100)),
    pick: Math.round(clamp(pick, 0, 100)),
    poke_siege: Math.round(clamp(poke, 0, 100)),
    splitpush: Math.round(clamp(split, 0, 100)),
  };

  // Ordenar manteniendo el orden de ARCHETYPE_ORDER en empates
  const sorted = ARCHETYPE_ORDER.map((key, idx) => ({ key, score: scores[key], idx })).sort(
    (a, b) => b.score - a.score || a.idx - b.idx
  );

  const first = sorted[0];
  const second = sorted[1];
  const primary: CompArchetype | 'mixed' = first.score >= 45 ? first.key : 'mixed';
  const secondary: CompArchetype | null =
    primary !== 'mixed' && second && second.score >= 45 && first.score - second.score <= 20
      ? second.key
      : null;

  const n = metas.length;
  const curve = {
    early: Math.round(clamp(50 + 1.5 * (sumEarly / n - 50), 0, 100)),
    mid: Math.round(clamp(50 + 1.5 * (sumMid / n - 50), 0, 100)),
    late: Math.round(clamp(50 + 1.5 * (sumLate / n - 50), 0, 100)),
  };

  return {
    scores,
    primary,
    secondary,
    curve,
    resolvedChampions: n,
  };
}

function weights4(scores: Record<CompArchetype, number>): Record<CompArchetype, number> {
  let sum = 0;
  const raw: Record<CompArchetype, number> = {
    front_to_back: 0,
    dive: 0,
    pick: 0,
    poke_siege: 0,
    splitpush: 0,
  };
  for (const k of ARCHETYPE_ORDER) {
    const p = Math.pow(Math.max(0, scores[k]), 4);
    raw[k] = p;
    sum += p;
  }
  if (sum <= 0) return raw;
  for (const k of ARCHETYPE_ORDER) {
    raw[k] /= sum;
  }
  return raw;
}

const CLOSE_PLAN_BY_PRIMARY: Record<CompArchetype | 'mixed', string> = {
  front_to_back: 'Peleas largas por objetivos, con tu carry detrás de la frontline.',
  dive: 'Entradas por flanco sobre su carry, todos a la vez.',
  pick: 'Visión negada y ventaja numérica antes de tocar un objetivo.',
  poke_siege: 'Desgaste antes del objetivo; evita que te acorten distancia.',
  splitpush: 'Presión lateral en el lado opuesto al objetivo.',
  mixed: 'Sigue a tu jugador más fuerte y evita peleas parejas sin visión.',
};

export function computeCompMatchup(ally: CompIdentity, enemy: CompIdentity): CompMatchup {
  const p = weights4(ally.scores);
  const q = weights4(enemy.scores);

  let rawEdge = 0;
  for (const i of ARCHETYPE_ORDER) {
    for (const j of ARCHETYPE_ORDER) {
      rawEdge += p[i] * q[j] * MATCHUP_MATRIX[i][j];
    }
  }
  const roundedEdge = Math.round(rawEdge * 10) / 10;
  const edge = roundedEdge === 0 ? 0 : roundedEdge;

  const scaleDelta = ally.curve.late - enemy.curve.late;
  const clock: CompMatchup['clock'] =
    scaleDelta >= 15 ? 'favors_ally' : scaleDelta <= -15 ? 'favors_enemy' : 'neutral';

  const early =
    clock === 'favors_ally'
      ? 'Escalas mejor: oleadas limpias y pocas peleas sin ventaja.'
      : clock === 'favors_enemy'
        ? 'El rival escala mejor: tu ventaja está en línea, río y Larvas.'
        : 'Escalado parejo: prioridad de línea y primer reset marcan el río.';

  const mid =
    clock === 'favors_ally'
      ? 'Cambia objetivos menores por torres hasta tu pico de ítems.'
      : clock === 'favors_enemy'
        ? 'Busca convertir cada baja en torre antes de su pico de ítems.'
        : 'Llega antes a la visión y elige peleas con ventaja numérica.';

  const close = CLOSE_PLAN_BY_PRIMARY[ally.primary];
  const headline = `${ARCHETYPE_LABELS[ally.primary]} vs ${ARCHETYPE_LABELS[enemy.primary]}`;
  const confidence: CompMatchup['confidence'] =
    ally.resolvedChampions === 5 && enemy.resolvedChampions === 5 ? 'high' : 'low';

  return {
    ally,
    enemy,
    edge,
    scaleDelta,
    clock,
    headline,
    plan: { early, mid, close },
    confidence,
  };
}

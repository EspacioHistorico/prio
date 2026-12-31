import type { CompAnalysis, DraftWinProbability } from '../../../shared/types.js';
import type { ChampionMeta } from './championMeta.js';
import { computeCompIdentity, computeCompMatchup } from './compIdentityEngine.js';

export function computeDraftWinProbability(params: {
  allyMetas: ChampionMeta[];
  enemyMetas: ChampionMeta[];
  allyComp: CompAnalysis;
  enemyComp: CompAnalysis;
  detectedCounterBonus?: number;
  playerName?: string;
}): DraftWinProbability {
  const { allyMetas, enemyMetas, allyComp, enemyComp, detectedCounterBonus = 0 } = params;
  let score = 50.0;
  const factors: DraftWinProbability['factors'] = [];

  // 1. Balance de daño AD/AP
  const allyBalanced = allyComp.adPct >= 25 && allyComp.adPct <= 75;
  const enemyBalanced = enemyComp.adPct >= 25 && enemyComp.adPct <= 75;
  if (allyMetas.length >= 2 && enemyMetas.length >= 2) {
    let dmgDelta = 0;
    if (allyBalanced && !enemyBalanced) dmgDelta = 2.4;
    else if (!allyBalanced && enemyBalanced) dmgDelta = -2.4;
    score += dmgDelta;
    factors.push({
      label: 'Balance AD/AP',
      delta: Number(dmgDelta.toFixed(1)),
      side: dmgDelta > 0 ? 'ally' : dmgDelta < 0 ? 'enemy' : 'even',
    });
  }

  // 2. Frontline & CC
  if (allyMetas.length >= 1 && enemyMetas.length >= 1) {
    const flDiff = (allyComp.frontlineScore - enemyComp.frontlineScore) / 100;
    const ccDiff = (allyComp.ccScore - enemyComp.ccScore) / 100;
    const utilityDelta = Math.max(-4.5, Math.min(4.5, (flDiff * 2.2 + ccDiff * 2.8)));
    score += utilityDelta;
    factors.push({
      label: 'Frontline y CC',
      delta: Number(utilityDelta.toFixed(1)),
      side: utilityDelta > 0.2 ? 'ally' : utilityDelta < -0.2 ? 'enemy' : 'even',
    });
  }

  // 3. Matchup de composiciones 5v5 (cuando hay >=3 picks por lado)
  if (allyMetas.length >= 3 && enemyMetas.length >= 3) {
    const matchup = computeCompMatchup(
      computeCompIdentity(allyMetas.map((m) => m.id)),
      computeCompIdentity(enemyMetas.map((m) => m.id))
    );
    const compDelta = Math.max(-4.0, Math.min(4.0, matchup.edge * 1.4));
    score += compDelta;
    factors.push({
      label: 'Sinergia 5v5',
      delta: Number(compDelta.toFixed(1)),
      side: compDelta > 0.2 ? 'ally' : compDelta < -0.2 ? 'enemy' : 'even',
    });
  }

  // 4. Counter de línea
  if (detectedCounterBonus !== 0) {
    const cDelta = Math.max(-3.0, Math.min(3.0, detectedCounterBonus));
    score += cDelta;
    factors.push({
      label: 'Matchup de línea',
      delta: Number(cDelta.toFixed(1)),
      side: cDelta > 0 ? 'ally' : 'enemy',
    });
  }

  const allyWinPct = Number(Math.max(35, Math.min(65, score)).toFixed(1));
  const enemyWinPct = Number((100 - allyWinPct).toFixed(1));
  const totalPicks = allyMetas.length + enemyMetas.length;
  const confidence: DraftWinProbability['confidence'] =
    totalPicks >= 8 ? 'high' : totalPicks >= 4 ? 'medium' : 'low';

  const summary =
    allyWinPct >= 52.5
      ? `Ventaja de composición (+${(allyWinPct - 50).toFixed(1)}%): aprovecha vuestra identidad.`
      : allyWinPct <= 47.5
        ? `Composición exigente (${(allyWinPct - 50).toFixed(1)}%): prioriza comodidad y visión.`
        : 'Draft parejo: la ejecución en línea y objetivos decidirá la partida.';

  const lobbyChatText = `Prio Draft: Tu equipo ${allyComp.adPct}% AD / ${allyComp.apPct}% AP · Rival ${enemyComp.adPct}% AD / ${enemyComp.apPct}% AP · Probabilidad ${allyWinPct}%`;

  return {
    allyWinPct,
    enemyWinPct,
    confidence,
    factors,
    summary,
    lobbyChatText,
  };
}

import type {
  MacroAutopsy,
  MacroFinding,
  MacroFindingKind,
  MacroVerdict,
} from '../../../shared/types.js';
import type { RiotMatchDetail, RiotTimelineData, RiotTimelineEvent } from './timelineEngine.js';

interface CandidateFinding extends MacroFinding {
  weight: number;
}

interface KillEvent {
  t: number;
  victimId: number;
  victimTeam: number | null;
  killerTeam: number | null;
}

interface EpicEvent {
  t: number;
  teamId: number;
  monsterType: 'DRAGON' | 'BARON_NASHOR' | 'RIFTHERALD' | 'HORDE';
}

interface BuildingEvent {
  t: number;
  lostTeamId: number;
  takerTeamId: number;
  isInhibitor: boolean;
  laneType?: string;
}

function formatTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function clampText(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  return text.slice(0, maxLen - 1).trimEnd() + '…';
}

function epicLabel(type: EpicEvent['monsterType']): string {
  if (type === 'BARON_NASHOR') return 'Barón Nashor';
  if (type === 'DRAGON') return 'Dragón';
  if (type === 'RIFTHERALD') return 'Heraldo';
  return 'Larvas del Vacío';
}

function isMajorEpic(type: EpicEvent['monsterType']): boolean {
  return type === 'DRAGON' || type === 'BARON_NASHOR' || type === 'RIFTHERALD';
}

export function analyzeMacro(
  match: RiotMatchDetail,
  timeline: RiotTimelineData,
  playerId: number
): MacroAutopsy | null {
  const frames = timeline?.info?.frames || [];
  const mapId = match?.info?.mapId ?? 11;
  if (mapId !== 11 || frames.length === 0) return null;

  const participants = match?.info?.participants || [];
  const player = participants.find((p) => p.participantId === playerId);
  if (!player) return null;

  const lastFrameSec = Math.round((frames[frames.length - 1]?.timestamp || 0) / 1000);
  const durationSec = match.info.gameDuration || lastFrameSec;
  if (Boolean(player.gameEndedInEarlySurrender) || durationSec < 300) return null;

  const allyTeamId = player.teamId;
  const enemyTeamId = allyTeamId === 100 ? 200 : 100;
  const cutoffSec = Math.max(0, durationSec - 60);

  const participantById = new Map(participants.map((p) => [p.participantId, p]));
  const allyIds = participants.filter((p) => p.teamId === allyTeamId).map((p) => p.participantId);
  const enemyIds = participants.filter((p) => p.teamId === enemyTeamId).map((p) => p.participantId);

  // --- Coverage checks (Section 5.2) ---
  let validGoldFrames = 0;
  if (allyIds.length === 5 && enemyIds.length === 5) {
    for (const f of frames) {
      const pf = f.participantFrames;
      if (!pf) continue;
      const allPresent = [...allyIds, ...enemyIds].every((id) => {
        const entry = pf[String(id)];
        return entry && typeof entry.totalGold === 'number' && Number.isFinite(entry.totalGold);
      });
      if (allPresent) validGoldFrames += 1;
    }
  }
  const hasTeamGold =
    allyIds.length === 5 &&
    enemyIds.length === 5 &&
    validGoldFrames / Math.max(1, frames.length) >= 0.9;

  // Build team gold curve & interpolation
  const goldSamples: { sec: number; diff: number }[] = [];
  const teamGoldDiff: { minute: number; diff: number }[] = [];
  if (hasTeamGold) {
    for (const f of frames) {
      const pf = f.participantFrames;
      if (!pf) continue;
      const ok = [...allyIds, ...enemyIds].every(
        (id) => pf[String(id)] && typeof pf[String(id)].totalGold === 'number'
      );
      if (!ok) continue;
      const allyGold = allyIds.reduce((s, id) => s + pf[String(id)].totalGold, 0);
      const enemyGold = enemyIds.reduce((s, id) => s + pf[String(id)].totalGold, 0);
      const diff = Math.round(allyGold - enemyGold);
      const sec = f.timestamp / 1000;
      goldSamples.push({ sec, diff });
      teamGoldDiff.push({ minute: Math.round(sec / 60), diff });
    }
  }

  const goldDiffAt = (sec: number): number | null => {
    if (!hasTeamGold || goldSamples.length === 0) return null;
    if (sec <= goldSamples[0].sec) return goldSamples[0].diff;
    const last = goldSamples[goldSamples.length - 1];
    if (sec >= last.sec) return last.diff;
    for (let i = 1; i < goldSamples.length; i++) {
      const prev = goldSamples[i - 1];
      const curr = goldSamples[i];
      if (sec <= curr.sec) {
        const span = Math.max(0.001, curr.sec - prev.sec);
        const ratio = (sec - prev.sec) / span;
        return prev.diff + (curr.diff - prev.diff) * ratio;
      }
    }
    return last.diff;
  };

  // Extract raw events (check coverage across ALL frames first)
  let rawHasStructures = false;
  let rawHasObjectives = false;
  const kills: KillEvent[] = [];
  const epics: EpicEvent[] = [];
  const buildings: BuildingEvent[] = [];

  for (const frame of frames) {
    for (const ev of frame.events || []) {
      const t = Math.round((ev.timestamp || 0) / 1000);
      if (ev.type === 'BUILDING_KILL' && (ev.teamId === 100 || ev.teamId === 200)) {
        rawHasStructures = true;
        if (t <= cutoffSec) {
          buildings.push({
            t,
            lostTeamId: ev.teamId,
            takerTeamId: ev.teamId === allyTeamId ? enemyTeamId : allyTeamId,
            isInhibitor: ev.buildingType === 'INHIBITOR_BUILDING',
            laneType: ev.laneType,
          });
        }
      } else if (ev.type === 'ELITE_MONSTER_KILL') {
        const killerTeam = resolveEventTeam(ev, participantById);
        if (killerTeam === 100 || killerTeam === 200) {
          rawHasObjectives = true;
          const mt = ev.monsterType;
          if (
            t <= cutoffSec &&
            (mt === 'DRAGON' || mt === 'BARON_NASHOR' || mt === 'RIFTHERALD' || mt === 'HORDE')
          ) {
            epics.push({ t, teamId: killerTeam, monsterType: mt });
          }
        }
      } else if (ev.type === 'CHAMPION_KILL' && t <= cutoffSec) {
        const victim = ev.victimId ? participantById.get(ev.victimId) : undefined;
        const killer = ev.killerId ? participantById.get(ev.killerId) : undefined;
        kills.push({
          t,
          victimId: ev.victimId ?? 0,
          victimTeam: victim?.teamId ?? null,
          killerTeam: killer?.teamId ?? ev.killerTeamId ?? null,
        });
      }
    }
  }

  const coverage = {
    teamGold: hasTeamGold,
    structures: rawHasStructures,
    objectives: rawHasObjectives,
  };

  const candidates: CandidateFinding[] = [];
  let countDeathBeforeObj = 0;
  let countLeadThrown = 0;
  let countBaronUnused = 0;
  let countNumbersUnused = 0;
  let countMissedTrade = 0;

  // --- Rule 1: death_before_objective ---
  const usedPlayerDeaths = new Set<number>();
  const playerDeaths = kills.filter((k) => k.victimId === playerId).sort((a, b) => a.t - b.t);
  for (const epic of epics) {
    if (epic.teamId !== enemyTeamId) continue;
    if (epic.monsterType !== 'DRAGON' && epic.monsterType !== 'BARON_NASHOR') continue;

    const matchingDeath = playerDeaths.find(
      (d) => !usedPlayerDeaths.has(d.t) && d.t >= epic.t - 60 && d.t < epic.t
    );
    if (!matchingDeath) continue;

    // Discard if ally team traded at least equal kills in [T-60, T+15]
    const allyKillsInWindow = kills.filter(
      (k) => k.victimTeam === enemyTeamId && k.t >= epic.t - 60 && k.t <= epic.t + 15
    ).length;
    const enemyKillsInWindow = kills.filter(
      (k) => k.victimTeam === allyTeamId && k.t >= epic.t - 60 && k.t <= epic.t + 15
    ).length;
    if (allyKillsInWindow >= enemyKillsInWindow && allyKillsInWindow > 0) continue;

    usedPlayerDeaths.add(matchingDeath.t);
    countDeathBeforeObj += 1;
    const isBaron = epic.monsterType === 'BARON_NASHOR';
    const objName = isBaron ? 'Barón Nashor' : 'Dragón';
    const deltaSec = Math.max(1, epic.t - matchingDeath.t);
    candidates.push({
      kind: 'death_before_objective',
      impact: 'negative',
      weight: isBaron ? 75 : 60,
      timestampSec: matchingDeath.t,
      timeFormatted: formatTime(matchingDeath.t),
      title: clampText(`Muerte previa a ${objName}`, 48),
      detail: clampText(
        `Caíste ${deltaSec} s antes de que el rival tomara ${objName}. Para revisar tu posición previa al objetivo.`,
        160
      ),
      goldSwing: null,
      involvesPlayer: true,
    });
  }

  // --- Rule 2: lead_thrown ---
  if (hasTeamGold && goldSamples.length >= 2) {
    const rawThrows: { startSec: number; endSec: number; drop: number }[] = [];
    for (let i = 0; i < goldSamples.length; i++) {
      const s = goldSamples[i];
      if (s.diff < 2000) continue;
      for (let j = i + 1; j < goldSamples.length; j++) {
        const e = goldSamples[j];
        if (e.sec - s.sec > 300) break;
        const drop = s.diff - e.diff;
        if (drop >= 2500) {
          rawThrows.push({ startSec: s.sec, endSec: e.sec, drop });
        }
      }
    }

    // Merge overlapping intervals keeping the largest drop
    rawThrows.sort((a, b) => b.drop - a.drop);
    const selectedThrows: { startSec: number; endSec: number; drop: number }[] = [];
    for (const rt of rawThrows) {
      const overlaps = selectedThrows.some(
        (st) => rt.startSec <= st.endSec && rt.endSec >= st.startSec
      );
      if (!overlaps) selectedThrows.push(rt);
    }

    for (const thr of selectedThrows) {
      countLeadThrown += 1;
      const anchor = findLeadThrowAnchor(thr.startSec, thr.endSec, enemyTeamId, allyTeamId, epics, buildings, kills);
      const startDiff = goldDiffAt(thr.startSec) ?? 0;
      const endDiff = goldDiffAt(thr.endSec) ?? 0;
      const swing = Math.round(endDiff - startDiff);
      candidates.push({
        kind: 'lead_thrown',
        impact: 'negative',
        weight: 100,
        timestampSec: anchor.t,
        timeFormatted: formatTime(anchor.t),
        title: clampText(`Ventaja cedida (${anchor.label})`, 48),
        detail: clampText(
          `Tu equipo pasó de +${Math.round(startDiff)}g a ${endDiff >= 0 ? '+' : ''}${Math.round(endDiff)}g en menos de 5 min.`,
          160
        ),
        goldSwing: swing,
        involvesPlayer: false,
      });
    }
  }

  // --- Rule 3 & Rule 7: missed_trade & good_trade ---
  if (coverage.objectives && coverage.structures) {
    for (const epic of epics) {
      if (epic.teamId !== enemyTeamId) continue;
      if (!isMajorEpic(epic.monsterType)) continue; // Exclude Void Grubs (HORDE)

      const allyStructure = buildings.find(
        (b) => b.takerTeamId === allyTeamId && b.t >= epic.t - 45 && b.t <= epic.t + 90
      );
      const allyEpic = epics.find(
        (e) => e.teamId === allyTeamId && e.t >= epic.t - 45 && e.t <= epic.t + 90
      );
      const objName = epicLabel(epic.monsterType);

      if (allyStructure) {
        candidates.push({
          kind: 'good_trade',
          impact: 'positive',
          weight: 40,
          timestampSec: allyStructure.t,
          timeFormatted: formatTime(allyStructure.t),
          title: clampText(`Buen intercambio por ${objName}`, 48),
          detail: clampText(
            `El rival tomó ${objName}, pero tu equipo respondió con una estructura en el otro lado.`,
            160
          ),
          goldSwing: null,
          involvesPlayer: false,
        });
      } else if (!allyEpic) {
        // Discard if >= 2 allies died in [T-30, T+15] (lost fight, not ignored trade)
        const allyDeathsInFight = kills.filter(
          (k) => k.victimTeam === allyTeamId && k.t >= epic.t - 30 && k.t <= epic.t + 15
        ).length;
        if (allyDeathsInFight >= 2) continue;

        countMissedTrade += 1;
        candidates.push({
          kind: 'missed_trade',
          impact: 'negative',
          weight: 50,
          timestampSec: epic.t,
          timeFormatted: formatTime(epic.t),
          title: clampText(`Sin respuesta ante ${objName}`, 48),
          detail: clampText(
            `El rival aseguró ${objName} sin que tu equipo cobrara estructura u objetivo a cambio.`,
            160
          ),
          goldSwing: null,
          involvesPlayer: false,
        });
      }
    }
  }

  // --- Rule 4 & Rule 6 (Baron): baron_unused & good_conversion ---
  if (coverage.objectives && coverage.structures) {
    for (const epic of epics) {
      if (epic.teamId !== allyTeamId || epic.monsterType !== 'BARON_NASHOR') continue;
      if (durationSec - epic.t < 60) continue;
      const structuresTaken = buildings.filter(
        (b) => b.takerTeamId === allyTeamId && b.t > epic.t && b.t <= epic.t + 180
      ).length;

      if (structuresTaken === 0) {
        countBaronUnused += 1;
        candidates.push({
          kind: 'baron_unused',
          impact: 'negative',
          weight: 80,
          timestampSec: epic.t,
          timeFormatted: formatTime(epic.t),
          title: 'Barón sin estructuras',
          detail:
            'Tu equipo aseguró Barón Nashor pero no derribó ninguna estructura en los 3 minutos siguientes.',
          goldSwing: null,
          involvesPlayer: false,
        });
      } else if (structuresTaken >= 2) {
        candidates.push({
          kind: 'good_conversion',
          impact: 'positive',
          weight: 40,
          timestampSec: epic.t,
          timeFormatted: formatTime(epic.t),
          title: 'Gran uso de Barón Nashor',
          detail: `Tu equipo convirtió el Barón en ${structuresTaken} estructuras en 3 minutos.`,
          goldSwing: null,
          involvesPlayer: false,
        });
      }
    }
  }

  // --- Rule 5 & Rule 6 (Numbers): numbers_unused & good_conversion ---
  if (coverage.structures) {
    const enemyKillsByTime = kills
      .filter((k) => k.victimTeam === enemyTeamId && k.t >= 840)
      .sort((a, b) => a.t - b.t);
    let lastWindowSec = -999;

    for (let i = 0; i < enemyKillsByTime.length; i++) {
      const startT = enemyKillsByTime[i].t;
      if (startT - lastWindowSec < 60) continue;
      const enemyDeadIn20 = enemyKillsByTime.filter((k) => k.t >= startT && k.t <= startT + 20).length;
      if (enemyDeadIn20 < 3) continue;
      const allyDeadIn20 = kills.filter(
        (k) => k.victimTeam === allyTeamId && k.t >= startT && k.t <= startT + 20
      ).length;
      if (allyDeadIn20 > 1) continue;

      lastWindowSec = startT;
      const convertedBaronOrInhib =
        epics.some((e) => e.teamId === allyTeamId && e.monsterType === 'BARON_NASHOR' && e.t >= startT && e.t <= startT + 80) ||
        buildings.some((b) => b.takerTeamId === allyTeamId && b.isInhibitor && b.t >= startT && b.t <= startT + 80);

      if (convertedBaronOrInhib) {
        candidates.push({
          kind: 'good_conversion',
          impact: 'positive',
          weight: 40,
          timestampSec: startT,
          timeFormatted: formatTime(startT),
          title: 'Ventaja convertida en objetivo',
          detail: 'Tu equipo aprovechó una ventaja numérica clara para tomar Barón o inhibidor.',
          goldSwing: null,
          involvesPlayer: false,
        });
        continue;
      }

      const anyConversion =
        buildings.some((b) => b.takerTeamId === allyTeamId && b.t >= startT && b.t <= startT + 80) ||
        epics.some((e) => e.teamId === allyTeamId && e.t >= startT && e.t <= startT + 80);

      if (!anyConversion) {
        countNumbersUnused += 1;
        candidates.push({
          kind: 'numbers_unused',
          impact: 'negative',
          weight: 55,
          timestampSec: startT,
          timeFormatted: formatTime(startT),
          title: 'Ventaja numérica sin objetivo',
          detail: `Tu equipo consiguió ${enemyDeadIn20} bajas en 20 s sin convertir en estructura u objetivo.`,
          goldSwing: null,
          involvesPlayer: false,
        });
      }
    }
  }

  // --- Selection (Section 5.4): max 6, max 2 per kind, reserve 1 slot for positive ---
  const sorted = [...candidates].sort((a, b) =>
    b.weight !== a.weight ? b.weight - a.weight : a.timestampSec - b.timestampSec
  );

  const bestPositive = sorted.find((c) => c.impact === 'positive') ?? null;
  const maxNegatives = bestPositive ? 5 : 6;
  const selected: CandidateFinding[] = [];
  const kindCounts = new Map<MacroFindingKind, number>();

  for (const c of sorted) {
    if (c.impact !== 'negative') continue;
    const count = kindCounts.get(c.kind) ?? 0;
    if (count >= 2) continue;
    if (selected.length >= maxNegatives) break;
    selected.push(c);
    kindCounts.set(c.kind, count + 1);
  }

  if (bestPositive) {
    const posCount = kindCounts.get(bestPositive.kind) ?? 0;
    if (posCount < 2 && selected.length < 6) {
      selected.push(bestPositive);
      kindCounts.set(bestPositive.kind, posCount + 1);
    }
  }

  // Fill remaining slots with additional positives if room remains
  for (const c of sorted) {
    if (selected.length >= 6) break;
    if (c.impact !== 'positive') continue;
    if (selected.includes(c)) continue;
    const count = kindCounts.get(c.kind) ?? 0;
    if (count >= 2) continue;
    selected.push(c);
    kindCounts.set(c.kind, count + 1);
  }

  selected.sort((a, b) => a.timestampSec - b.timestampSec);

  const findings: MacroFinding[] = selected.map(({ weight: _w, ...rest }) => rest);

  // --- Verdicts (Section 5.4) ---
  const objectivesVerdict: MacroVerdict = !coverage.objectives
    ? 'no_data'
    : countDeathBeforeObj >= 3
      ? 'critical'
      : countDeathBeforeObj >= 1
        ? 'review'
        : 'solid';

  const totalLeads = countLeadThrown + countBaronUnused + countNumbersUnused;
  const leadsVerdict: MacroVerdict =
    !coverage.teamGold && !coverage.structures
      ? 'no_data'
      : countLeadThrown > 0 || totalLeads >= 3
        ? 'critical'
        : totalLeads >= 1
          ? 'review'
          : 'solid';

  const tradesVerdict: MacroVerdict =
    !coverage.objectives || !coverage.structures
      ? 'no_data'
      : countMissedTrade >= 3
        ? 'critical'
        : countMissedTrade >= 1
          ? 'review'
          : 'solid';

  const topNegative = sorted.find((c) => c.impact === 'negative');
  const takeaway = clampText(
    topNegative
      ? `${topNegative.timeFormatted} · ${topNegative.title}: ${topNegative.detail}`
      : bestPositive
        ? `${bestPositive.timeFormatted} · ${bestPositive.title}: ${bestPositive.detail}`
        : 'Partida sin errores macro claros en los datos disponibles.',
    120
  );

  return {
    coverage,
    verdicts: {
      objectives: objectivesVerdict,
      leads: leadsVerdict,
      trades: tradesVerdict,
    },
    findings,
    teamGoldDiff: hasTeamGold ? teamGoldDiff : [],
    takeaway,
  };
}

function resolveEventTeam(
  ev: RiotTimelineEvent,
  participantById: Map<number, { teamId: number }>
): number | null {
  if (ev.killerId) {
    const p = participantById.get(ev.killerId);
    if (p && (p.teamId === 100 || p.teamId === 200)) return p.teamId;
  }
  if (ev.killerTeamId === 100 || ev.killerTeamId === 200) return ev.killerTeamId;
  return null;
}

function findLeadThrowAnchor(
  startSec: number,
  endSec: number,
  enemyTeamId: number,
  allyTeamId: number,
  epics: EpicEvent[],
  buildings: BuildingEvent[],
  kills: KillEvent[]
): { t: number; label: string } {
  // Priority: enemy Baron > ally inhib lost > >=3 ally deaths in 20 s > enemy Dragon > ally tower lost
  const enemyBaron = epics.find(
    (e) => e.teamId === enemyTeamId && e.monsterType === 'BARON_NASHOR' && e.t >= startSec && e.t <= endSec
  );
  if (enemyBaron) return { t: enemyBaron.t, label: 'Barón rival' };

  const allyInhib = buildings.find(
    (b) => b.lostTeamId === allyTeamId && b.isInhibitor && b.t >= startSec && b.t <= endSec
  );
  if (allyInhib) return { t: allyInhib.t, label: 'inhibidor perdido' };

  const allyDeaths = kills
    .filter((k) => k.victimTeam === allyTeamId && k.t >= startSec && k.t <= endSec)
    .sort((a, b) => a.t - b.t);
  for (const d of allyDeaths) {
    const cluster = allyDeaths.filter((x) => x.t >= d.t && x.t <= d.t + 20).length;
    if (cluster >= 3) return { t: d.t, label: 'pelea perdida' };
  }

  const enemyDragon = epics.find(
    (e) => e.teamId === enemyTeamId && e.monsterType === 'DRAGON' && e.t >= startSec && e.t <= endSec
  );
  if (enemyDragon) return { t: enemyDragon.t, label: 'Dragón rival' };

  const allyTower = buildings.find(
    (b) => b.lostTeamId === allyTeamId && !b.isInhibitor && b.t >= startSec && b.t <= endSec
  );
  if (allyTower) return { t: allyTower.t, label: 'torre perdida' };

  return { t: Math.round(endSec), label: 'caída de ritmo' };
}

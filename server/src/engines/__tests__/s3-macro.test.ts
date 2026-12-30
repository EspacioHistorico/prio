import { describe, expect, it } from 'vitest';
import { analyzeMacro } from '../macroAutopsyEngine.js';
import { analyzeTimeline, type RiotMatchDetail, type RiotTimelineData, type RiotTimelineEvent } from '../timelineEngine.js';

function make10Match(durationSec = 1800, mapId = 11): RiotMatchDetail {
  const champs = ['Ahri', 'Yasuo', 'Viego', 'Jinx', 'Thresh', 'Zed', 'Aatrox', 'Zac', 'Kaisa', 'Soraka'];
  return {
    metadata: { matchId: 'MACRO_TEST_1' },
    info: {
      gameDuration: durationSec,
      mapId,
      queueId: 420,
      participants: champs.map((c, idx) => ({
        puuid: idx === 0 ? 'player-puuid' : `p-${idx + 1}`,
        championName: c,
        teamPosition: ['MIDDLE', 'TOP', 'JUNGLE', 'BOTTOM', 'UTILITY'][idx % 5],
        win: idx < 5,
        kills: 3,
        deaths: 2,
        assists: 4,
        totalMinionsKilled: 180,
        neutralMinionsKilled: 0,
        participantId: idx + 1,
        teamId: idx < 5 ? 100 : 200,
      })),
    },
  };
}

function make10Frames(
  minutes: number,
  eventsByMin: Record<number, RiotTimelineEvent[]>,
  goldDiffByMin?: (min: number) => number
): RiotTimelineData {
  const frames = [];
  for (let m = 0; m <= minutes; m++) {
    const diff = goldDiffByMin ? goldDiffByMin(m) : 0;
    const perAlly = Math.round((500 + m * 400 + diff / 5));
    const perEnemy = Math.round(500 + m * 400);
    const pf: RiotTimelineData['info']['frames'][number]['participantFrames'] = {};
    for (let id = 1; id <= 5; id++) {
      pf[String(id)] = { participantId: id, totalGold: perAlly, xp: m * 400, minionsKilled: m * 6, jungleMinionsKilled: 0 };
    }
    for (let id = 6; id <= 10; id++) {
      pf[String(id)] = { participantId: id, totalGold: perEnemy, xp: m * 400, minionsKilled: m * 6, jungleMinionsKilled: 0 };
    }
    frames.push({
      timestamp: m * 60000,
      participantFrames: pf,
      events: eventsByMin[m] ?? [],
    });
  }
  return { info: { frames } };
}

describe('S3-F6 — macroAutopsyEngine (T51–T59)', () => {
  it('T51: muerte del jugador 40 s antes de Barón rival genera death_before_objective', () => {
    const match = make10Match(1800);
    const timeline = make10Frames(30, {
      22: [
        { type: 'CHAMPION_KILL', timestamp: (22 * 60 + 20) * 1000, killerId: 6, victimId: 1 },
      ],
      23: [
        { type: 'ELITE_MONSTER_KILL', timestamp: 23 * 60 * 1000, killerId: 6, monsterType: 'BARON_NASHOR' },
      ],
    });
    const macro = analyzeMacro(match, timeline, 1);
    expect(macro?.findings.some((f) => f.kind === 'death_before_objective')).toBe(true);
    expect(macro?.verdicts.objectives).toBe('review');
  });

  it('T52: si tu equipo cambió 2 por 2 alrededor del Barón, no genera death_before_objective', () => {
    const match = make10Match(1800);
    const timeline = make10Frames(30, {
      22: [
        { type: 'CHAMPION_KILL', timestamp: (22 * 60 + 20) * 1000, killerId: 6, victimId: 1 },
        { type: 'CHAMPION_KILL', timestamp: (22 * 60 + 25) * 1000, killerId: 6, victimId: 2 },
        { type: 'CHAMPION_KILL', timestamp: (22 * 60 + 30) * 1000, killerId: 3, victimId: 6 },
        { type: 'CHAMPION_KILL', timestamp: (22 * 60 + 35) * 1000, killerId: 4, victimId: 7 },
      ],
      23: [
        { type: 'ELITE_MONSTER_KILL', timestamp: 23 * 60 * 1000, killerId: 8, monsterType: 'BARON_NASHOR' },
      ],
    });
    const macro = analyzeMacro(match, timeline, 1);
    expect(macro?.findings.some((f) => f.kind === 'death_before_objective')).toBe(false);
  });

  it('T53: caída de +4000 a -500 en 4 min con Barón rival se ancla al Barón', () => {
    const match = make10Match(1800);
    const baronSec = 22 * 60 + 15;
    const timeline = make10Frames(
      30,
      {
        22: [
          { type: 'ELITE_MONSTER_KILL', timestamp: baronSec * 1000, killerId: 7, monsterType: 'BARON_NASHOR' },
        ],
      },
      (m) => (m <= 20 ? 4000 : m >= 24 ? -500 : 4000 - (m - 20) * 1125)
    );
    const macro = analyzeMacro(match, timeline, 1);
    const lt = macro?.findings.find((f) => f.kind === 'lead_thrown');
    expect(lt).toBeDefined();
    expect(lt?.timestampSec).toBe(baronSec);
    expect(lt?.goldSwing).toBeLessThanOrEqual(-2500);
    expect(macro?.verdicts.leads).toBe('critical');
  });

  it('T54: dragón rival sin respuesta da missed_trade; con torre propia a los 50 s da good_trade', () => {
    const match = make10Match(1800);
    const tlMissed = make10Frames(30, {
      15: [
        { type: 'ELITE_MONSTER_KILL', timestamp: 15 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' },
        // Include a structure far away so coverage.structures = true
        { type: 'BUILDING_KILL', timestamp: 25 * 60 * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
      ],
    });
    const macroMissed = analyzeMacro(match, tlMissed, 1);
    expect(macroMissed?.findings.some((f) => f.kind === 'missed_trade')).toBe(true);

    const tlGood = make10Frames(30, {
      15: [
        { type: 'ELITE_MONSTER_KILL', timestamp: 15 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' },
        { type: 'BUILDING_KILL', timestamp: (15 * 60 + 50) * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
      ],
    });
    const macroGood = analyzeMacro(match, tlGood, 1);
    expect(macroGood?.findings.some((f) => f.kind === 'good_trade')).toBe(true);
    expect(macroGood?.findings.some((f) => f.kind === 'missed_trade')).toBe(false);
  });

  it('T55: dragón rival tras perder 3 aliados no genera missed_trade', () => {
    const match = make10Match(1800);
    const timeline = make10Frames(30, {
      15: [
        { type: 'CHAMPION_KILL', timestamp: (15 * 60 - 20) * 1000, killerId: 6, victimId: 1 },
        { type: 'CHAMPION_KILL', timestamp: (15 * 60 - 15) * 1000, killerId: 6, victimId: 2 },
        { type: 'CHAMPION_KILL', timestamp: (15 * 60 - 10) * 1000, killerId: 6, victimId: 3 },
        { type: 'ELITE_MONSTER_KILL', timestamp: 15 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' },
        { type: 'BUILDING_KILL', timestamp: 25 * 60 * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
      ],
    });
    const macro = analyzeMacro(match, timeline, 1);
    expect(macro?.findings.some((f) => f.kind === 'missed_trade')).toBe(false);
  });

  it('T56: Barón propio con 0 estructuras da baron_unused; con 3 estructuras da good_conversion', () => {
    const match = make10Match(1800);
    const tlUnused = make10Frames(30, {
      22: [{ type: 'ELITE_MONSTER_KILL', timestamp: 22 * 60 * 1000, killerId: 3, monsterType: 'BARON_NASHOR' }],
      27: [{ type: 'BUILDING_KILL', timestamp: 27 * 60 * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' }],
    });
    expect(analyzeMacro(match, tlUnused, 1)?.findings.some((f) => f.kind === 'baron_unused')).toBe(true);

    const tlUsed = make10Frames(30, {
      22: [
        { type: 'ELITE_MONSTER_KILL', timestamp: 22 * 60 * 1000, killerId: 3, monsterType: 'BARON_NASHOR' },
        { type: 'BUILDING_KILL', timestamp: (22 * 60 + 40) * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
        { type: 'BUILDING_KILL', timestamp: (22 * 60 + 90) * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
        { type: 'BUILDING_KILL', timestamp: (22 * 60 + 130) * 1000, teamId: 200, buildingType: 'INHIBITOR_BUILDING' },
      ],
    });
    expect(analyzeMacro(match, tlUsed, 1)?.findings.some((f) => f.kind === 'good_conversion')).toBe(true);
  });

  it('T57: timeline de 2 jugadores sin estructuras da teamGold:false y leads:no_data', () => {
    const match: RiotMatchDetail = {
      metadata: { matchId: 'SHORT_MATCH' },
      info: {
        gameDuration: 1200,
        mapId: 11,
        queueId: 420,
        participants: [
          { puuid: 'p1', championName: 'Ahri', win: true, kills: 5, deaths: 2, assists: 3, totalMinionsKilled: 150, neutralMinionsKilled: 0, participantId: 1, teamId: 100 },
          { puuid: 'p6', championName: 'Zed', win: false, kills: 2, deaths: 5, assists: 1, totalMinionsKilled: 140, neutralMinionsKilled: 0, participantId: 6, teamId: 200 },
        ],
      },
    };
    const tl: RiotTimelineData = {
      info: {
        frames: Array.from({ length: 20 }, (_, m) => ({
          timestamp: m * 60000,
          participantFrames: {
            '1': { participantId: 1, totalGold: 500 + m * 400, xp: m * 400, minionsKilled: m * 7, jungleMinionsKilled: 0 },
            '6': { participantId: 6, totalGold: 500 + m * 350, xp: m * 380, minionsKilled: m * 6, jungleMinionsKilled: 0 },
          },
          events: [],
        })),
      },
    };
    const macro = analyzeMacro(match, tl, 1);
    expect(macro?.coverage.teamGold).toBe(false);
    expect(macro?.coverage.structures).toBe(false);
    expect(macro?.verdicts.leads).toBe('no_data');
    expect(macro?.teamGoldDiff).toEqual([]);
  });

  it('T58: remake, ARAM y sin frames devuelven macro null dejando Autopsia intacta', () => {
    const remake = analyzeTimeline(make10Match(240, 11), make10Frames(4, {}), 'player-puuid', 'Oro');
    expect(remake.macro).toBeNull();
    expect(remake.matchId).toBe('MACRO_TEST_1');

    const aram = analyzeTimeline(make10Match(1200, 12), make10Frames(20, {}), 'player-puuid', 'Oro');
    expect(aram.macro).toBeNull();
    expect(aram.matchId).toBe('MACRO_TEST_1');

    const noFrames = analyzeTimeline(make10Match(1200, 11), { info: { frames: [] } }, 'player-puuid', 'Oro');
    expect(noFrames.macro).toBeNull();
    expect(noFrames.hasTimeline).toBe(false);
  });

  it('T59: con >6 candidatos devuelve máx 6, máx 2 por tipo, ≥1 positivo y orden cronológico', () => {
    const match = make10Match(2700);
    const timeline = make10Frames(
      45,
      {
        10: [{ type: 'ELITE_MONSTER_KILL', timestamp: 10 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' }],
        16: [{ type: 'ELITE_MONSTER_KILL', timestamp: 16 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' }],
        21: [{ type: 'ELITE_MONSTER_KILL', timestamp: 21 * 60 * 1000, killerId: 3, monsterType: 'BARON_NASHOR' }],
        25: [
          { type: 'CHAMPION_KILL', timestamp: (25 * 60 - 30) * 1000, killerId: 6, victimId: 1 },
          { type: 'ELITE_MONSTER_KILL', timestamp: 25 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' },
        ],
        28: [{ type: 'ELITE_MONSTER_KILL', timestamp: 28 * 60 * 1000, killerId: 3, monsterType: 'BARON_NASHOR' }],
        33: [
          { type: 'CHAMPION_KILL', timestamp: (33 * 60 - 30) * 1000, killerId: 6, victimId: 1 },
          { type: 'ELITE_MONSTER_KILL', timestamp: 33 * 60 * 1000, killerId: 7, monsterType: 'BARON_NASHOR' },
        ],
        38: [
          { type: 'ELITE_MONSTER_KILL', timestamp: 38 * 60 * 1000, killerId: 7, monsterType: 'DRAGON' },
          { type: 'BUILDING_KILL', timestamp: (38 * 60 + 30) * 1000, teamId: 200, buildingType: 'TOWER_BUILDING' },
        ],
      },
      (m) => (m <= 31 ? 3500 : m >= 35 ? -500 : 3500 - (m - 31) * 1000)
    );
    const macro = analyzeMacro(match, timeline, 1);
    expect(macro).not.toBeNull();
    expect(macro!.findings.length).toBeLessThanOrEqual(6);
    expect(macro!.findings.some((f) => f.impact === 'positive')).toBe(true);

    const perKind = new Map<string, number>();
    for (let i = 0; i < macro!.findings.length; i++) {
      const f = macro!.findings[i];
      perKind.set(f.kind, (perKind.get(f.kind) ?? 0) + 1);
      expect(f.title.length).toBeLessThanOrEqual(48);
      expect(f.detail.length).toBeLessThanOrEqual(160);
      if (i > 0) {
        expect(f.timestampSec).toBeGreaterThanOrEqual(macro!.findings[i - 1].timestampSec);
      }
    }
    for (const count of perKind.values()) {
      expect(count).toBeLessThanOrEqual(2);
    }
    expect(macro!.takeaway.length).toBeLessThanOrEqual(120);
  });
});

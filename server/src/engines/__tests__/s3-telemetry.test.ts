import { describe, expect, it } from 'vitest';
import { normalizeLiveGame, type RawAllGameData } from '../../connectors/liveClient.js';
import { LiveEventLedger } from '../../connectors/liveEvents.js';
import { CLOCK, computeObjectiveClock } from '../objectiveClock.js';

function baseRaw(overrides: Partial<RawAllGameData> = {}): RawAllGameData {
  return {
    activePlayer: {
      riotIdGameName: 'AllyMid',
      summonerName: 'AllyMid#LAS',
      level: 10,
      currentGold: 1200,
    },
    allPlayers: [
      {
        championName: 'Ahri',
        riotIdGameName: 'AllyMid',
        summonerName: 'AllyMid#LAS',
        team: 'ORDER',
        position: 'MIDDLE',
        level: 10,
        scores: { kills: 2, deaths: 1, assists: 3, creepScore: 100 },
        items: [],
      },
      {
        championName: 'Darius',
        riotIdGameName: 'AllyTop',
        summonerName: 'AllyTop#LAS',
        team: 'ORDER',
        position: 'TOP',
        level: 10,
        scores: { kills: 1, deaths: 1, assists: 1, creepScore: 95 },
        items: [],
      },
      {
        championName: 'Zed',
        riotIdGameName: 'EnemyMid',
        summonerName: 'EnemyMid#LAS',
        team: 'CHAOS',
        position: 'MIDDLE',
        level: 10,
        scores: { kills: 1, deaths: 2, assists: 0, creepScore: 90 },
        items: [],
      },
    ],
    gameData: { gameTime: 600, gameMode: 'CLASSIC' },
    ...overrides,
  };
}

describe('S3-F0 — Telemetría fiable :2999 (T01–T12)', () => {
  it('T01: raw mínimo sin campos nuevos ni events no lanza y marca epicFeed unseen', () => {
    const res = normalizeLiveGame(baseRaw());
    expect(res).not.toBeNull();
    expect(res?.allies[0].isDead).toBeUndefined();
    expect(res?.telemetry?.epicFeed).toBe('unseen');
    expect(res?.telemetry?.allyWardScore).toBeNull();
  });

  it('T02: el mismo ChampionKill 4 veces con ±0,3 s y distinto EventID cuenta 1', () => {
    const raw = baseRaw({
      events: {
        Events: [
          { EventID: 1, EventName: 'ChampionKill', EventTime: 200.0, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
          { EventID: 2, EventName: 'ChampionKill', EventTime: 200.1, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
          { EventID: 3, EventName: 'ChampionKill', EventTime: 200.2, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
          { EventID: 4, EventName: 'ChampionKill', EventTime: 200.3, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
        ],
      },
    });
    const res = normalizeLiveGame(raw);
    expect(res?.telemetry?.kills).toHaveLength(1);
    expect(res?.activePlayer.deathTimes).toHaveLength(1);
  });

  it('T03: dos muertes reales de la misma víctima separadas 40 s cuentan 2', () => {
    const raw = baseRaw({
      events: {
        Events: [
          { EventID: 1, EventName: 'ChampionKill', EventTime: 200, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
          { EventID: 2, EventName: 'ChampionKill', EventTime: 240, KillerName: 'EnemyMid#LAS', VictimName: 'AllyMid#LAS' },
        ],
      },
    });
    const res = normalizeLiveGame(raw);
    expect(res?.telemetry?.kills).toHaveLength(2);
    expect(res?.activePlayer.deathTimes).toHaveLength(2);
  });

  it('T04: un evento visto en el tick 1 que falta en el tick 2 sigue contado', () => {
    const ledger = new LiveEventLedger();
    const first = normalizeLiveGame(
      baseRaw({
        gameData: { gameTime: 365, gameMode: 'CLASSIC' },
        events: {
          Events: [
            { EventID: 1, EventName: 'DragonKill', EventTime: 360, KillerName: 'AllyMid#LAS', DragonType: 'Fire', Stolen: 'False' },
          ],
        },
      }),
      ledger
    );
    expect(first?.objectives?.allyDragons).toBe(1);

    const second = normalizeLiveGame(
      baseRaw({
        gameData: { gameTime: 370, gameMode: 'CLASSIC' },
        events: { Events: [] },
      }),
      ledger
    );
    expect(second?.objectives?.allyDragons).toBe(1);
    expect(second?.telemetry?.epicFeed).toBe('seen');
  });

  it('T05: Turret_T2_L_03_A con jugador ORDER → pérdida enemy, TOP, outer, allyTowers 1', () => {
    const res = normalizeLiveGame(
      baseRaw({
        events: {
          Events: [
            { EventID: 1, EventName: 'TurretKilled', EventTime: 500, TurretKilled: 'Turret_T2_L_03_A', KillerName: 'AllyTop#LAS' },
          ],
        },
      })
    );
    expect(res?.telemetry?.turretsLost).toEqual([
      { owner: 'enemy', lane: 'TOP', tier: 'outer', time: 500 },
    ]);
    expect(res?.objectives?.allyTowers).toBe(1);
  });

  it('T06: Turret_TChaos_L1_P2_2237424422 derribada por súbdito → allyTowers 1, MID, tier null', () => {
    const res = normalizeLiveGame(
      baseRaw({
        events: {
          Events: [
            { EventID: 1, EventName: 'TurretKilled', EventTime: 520, TurretKilled: 'Turret_TChaos_L1_P2_2237424422', KillerName: 'Minion_T100L1S0' },
          ],
        },
      })
    );
    expect(res?.telemetry?.turretsLost).toEqual([
      { owner: 'enemy', lane: 'MID', tier: null, time: 520 },
    ]);
    expect(res?.objectives?.allyTowers).toBe(1);
  });

  it('T07: identificador desconocido y asesino desconocido se descartan sin excepción', () => {
    const res = normalizeLiveGame(
      baseRaw({
        events: {
          Events: [
            { EventID: 1, EventName: 'TurretKilled', EventTime: 530, TurretKilled: 'Mystery_Obj_99', KillerName: 'UnknownEntity' },
          ],
        },
      })
    );
    expect(res?.telemetry?.turretsLost).toHaveLength(0);
    expect(res?.objectives?.allyTowers).toBe(0);
    expect(res?.objectives?.enemyTowers).toBe(0);
  });

  it('T08: DragonType Elder y Stolen texto "False" / "True"', () => {
    const res = normalizeLiveGame(
      baseRaw({
        events: {
          Events: [
            { EventID: 1, EventName: 'DragonKill', EventTime: 400, KillerName: 'AllyMid', DragonType: 'Elder', Stolen: 'False' },
            { EventID: 2, EventName: 'DragonKill', EventTime: 800, KillerName: 'EnemyMid', DragonType: 'Elder', Stolen: 'True' },
          ],
        },
      })
    );
    expect(res?.telemetry?.dragons[0]).toMatchObject({ kind: 'elder', stolen: false, by: 'ally' });
    expect(res?.telemetry?.dragons[1]).toMatchObject({ kind: 'elder', stolen: true, by: 'enemy' });
  });

  it('T09: KillerName vacío y Assisters aliado se atribuye a tu equipo', () => {
    const res = normalizeLiveGame(
      baseRaw({
        events: {
          Events: [
            { EventID: 1, EventName: 'BaronKill', EventTime: 1300, KillerName: '', Assisters: ['AllyTop#LAS'], Stolen: 'False' },
          ],
        },
      })
    );
    expect(res?.telemetry?.barons[0].by).toBe('ally');
    expect(res?.objectives?.allyBarons).toBe(1);
  });

  it('T10: mismo nombre en ambos equipos es ambiguo (by: null, no suma objectives)', () => {
    const raw = baseRaw({
      allPlayers: [
        {
          championName: 'Ahri',
          riotIdGameName: 'Twin',
          summonerName: 'Twin#1',
          team: 'ORDER',
          position: 'MIDDLE',
          level: 10,
          scores: { kills: 0, deaths: 0, assists: 0, creepScore: 50 },
          items: [],
        },
        {
          championName: 'Zed',
          riotIdGameName: 'Twin',
          summonerName: 'Twin#2',
          team: 'CHAOS',
          position: 'MIDDLE',
          level: 10,
          scores: { kills: 0, deaths: 0, assists: 0, creepScore: 50 },
          items: [],
        },
      ],
      activePlayer: { riotIdGameName: 'Twin', summonerName: 'Twin#1', level: 10, currentGold: 500 },
      events: {
        Events: [
          { EventID: 1, EventName: 'DragonKill', EventTime: 400, KillerName: 'Twin', DragonType: 'Water', Stolen: 'False' },
        ],
      },
    });
    const res = normalizeLiveGame(raw);
    expect(res?.telemetry?.dragons[0].by).toBeNull();
    expect(res?.objectives?.allyDragons).toBe(0);
    expect(res?.objectives?.enemyDragons).toBe(0);
  });

  it('T11: gameTime baja de 1800 a 10 vacía el libro', () => {
    const ledger = new LiveEventLedger();
    normalizeLiveGame(
      baseRaw({
        gameData: { gameTime: 1800, gameMode: 'CLASSIC' },
        events: {
          Events: [{ EventID: 1, EventName: 'DragonKill', EventTime: 400, KillerName: 'AllyMid', DragonType: 'Air' }],
        },
      }),
      ledger
    );
    const reset = normalizeLiveGame(
      baseRaw({
        gameData: { gameTime: 10, gameMode: 'CLASSIC' },
        events: { Events: [] },
      }),
      ledger
    );
    expect(reset?.telemetry?.dragons).toHaveLength(0);
    expect(reset?.telemetry?.epicFeed).toBe('unseen');
  });

  it('T12: TP por rawDisplayName con displayName traducido, top sin TP → role_possible, wardScore rival undefined', () => {
    const raw = baseRaw({
      allPlayers: [
        {
          championName: 'Ahri',
          riotIdGameName: 'AllyMid',
          summonerName: 'AllyMid#LAS',
          team: 'ORDER',
          position: 'MIDDLE',
          level: 10,
          isDead: false,
          respawnTimer: 0,
          scores: { kills: 2, deaths: 1, assists: 3, creepScore: 100, wardScore: 12 },
          summonerSpells: {
            summonerSpellOne: { displayName: 'Teleportación', rawDisplayName: 'GeneratedTip_SummonerSpell_SummonerTeleport_DisplayName' },
            summonerSpellTwo: { displayName: 'Destello', rawDisplayName: 'GeneratedTip_SummonerSpell_SummonerFlash_DisplayName' },
          },
          items: [],
        },
        {
          championName: 'Darius',
          riotIdGameName: 'AllyTop',
          summonerName: 'AllyTop#LAS',
          team: 'ORDER',
          position: 'TOP',
          level: 10,
          scores: { kills: 1, deaths: 1, assists: 1, creepScore: 95, wardScore: 8 },
          summonerSpells: {
            summonerSpellOne: { displayName: 'Fantasma', rawDisplayName: 'GeneratedTip_SummonerSpell_SummonerHaste_DisplayName' },
            summonerSpellTwo: { displayName: 'Destello', rawDisplayName: 'GeneratedTip_SummonerSpell_SummonerFlash_DisplayName' },
          },
          items: [],
        },
        {
          championName: 'Zed',
          riotIdGameName: 'EnemyMid',
          summonerName: 'EnemyMid#LAS',
          team: 'CHAOS',
          position: 'MIDDLE',
          level: 10,
          scores: { kills: 1, deaths: 2, assists: 0, creepScore: 90, wardScore: 99 },
          items: [],
        },
      ],
    });
    const res = normalizeLiveGame(raw);
    expect(res?.allies[0].teleport).toBe('spell');
    expect(res?.allies[1].teleport).toBe('role_possible');
    expect(res?.allies[0].wardScore).toBe(12);
    expect(res?.telemetry?.allyWardScore).toBe(20);
    expect(res?.enemies[0].wardScore).toBeUndefined();
  });
});

describe('objectiveClock', () => {
  it('devuelve tiempos exactos antes de spawn, null si epicFeed unseen y cancela bufo tras 5 muertes únicas', () => {
    const early = computeObjectiveClock(
      {
        epicFeed: 'unseen',
        dragons: [],
        barons: [],
        heralds: [],
        hordes: [],
        turretsLost: [],
        inhibitorsLost: [],
        aces: [],
        kills: [],
        allyWardScore: null,
      },
      120
    );
    expect(early.dragonIn).toBe(CLOCK.dragonFirst - 120);
    expect(early.baronIn).toBe(CLOCK.baronFirst - 120);

    const lateUnseen = computeObjectiveClock(
      {
        epicFeed: 'unseen',
        dragons: [],
        barons: [],
        heralds: [],
        hordes: [],
        turretsLost: [],
        inhibitorsLost: [],
        aces: [],
        kills: [],
        allyWardScore: null,
      },
      1300
    );
    expect(lateUnseen.dragonIn).toBeNull();
    expect(lateUnseen.baronIn).toBeNull();

    const baronWiped = computeObjectiveClock(
      {
        epicFeed: 'seen',
        dragons: [],
        barons: [{ by: 'ally', stolen: false, time: 1250 }],
        heralds: [],
        hordes: [],
        turretsLost: [],
        inhibitorsLost: [],
        aces: [],
        kills: ['a1', 'a2', 'a3', 'a4', 'a5'].map((v, i) => ({
          killerName: 'e1',
          victimName: v,
          by: 'enemy' as const,
          time: 1260 + i,
        })),
        allyWardScore: null,
      },
      1300
    );
    expect(baronWiped.allyBaronBuffSec).toBe(0);
  });
});

import { describe, expect, it } from 'vitest';
import type { ChampionPersonalStats, ChampSelectState } from '../../../shared/types.js';
import { DEFAULT_CONFIG } from '../../config.js';
import { analyzeDraft, computePersonalBonus } from '../draftEngine.js';

function makeStat(overrides: Partial<ChampionPersonalStats> = {}): ChampionPersonalStats {
  const wins = overrides.wins ?? 0;
  const losses = overrides.losses ?? 0;
  const games = overrides.games ?? wins + losses;
  return {
    championId: 103,
    championKey: 'Ahri',
    championName: 'Ahri',
    championIconUrl: '',
    role: 'MIDDLE',
    games,
    wins,
    losses,
    winrate: games > 0 ? wins / games : null,
    adjustedWinrate: (wins + 5) / (games + 10),
    kda: 3.5,
    csPerMin: 6.8,
    magicShare: 0.9,
    sample: games < 5 ? 'insufficient' : games < 20 ? 'low' : 'ok',
    lastPlayedAt: '2026-12-30T10:00:00.000Z',
    ...overrides,
  };
}

const BASE_CS: ChampSelectState = {
  phase: 'FINALIZATION',
  playerRole: 'MIDDLE',
  bans: [],
  sessionKey: 'test-session-f3',
  playerSpells: { d: 14, f: 4 },
  playerLock: { championId: 0, locked: false },
  allies: [
    { championId: 157, championName: 'Yasuo', role: 'TOP' },
    { championId: 234, championName: 'Viego', role: 'JUNGLE' },
    { championId: 0, championName: '', role: 'MIDDLE', isPlayer: true },
    { championId: 222, championName: 'Jinx', role: 'BOTTOM' },
  ],
  enemies: [
    { championId: 238, championName: 'Zed', role: 'MIDDLE' },
  ],
};

describe('F3 — Draft Engine con estadísticas personales y variantes', () => {
  it('computePersonalBonus cumple los 4 ejemplos exactos y nunca sale de [-6, +6]', () => {
    expect(computePersonalBonus(makeStat({ wins: 6, losses: 2 }))).toBe(4);
    expect(computePersonalBonus(makeStat({ wins: 2, losses: 6 }))).toBe(-4);
    expect(computePersonalBonus(makeStat({ wins: 3, losses: 0 }))).toBe(0);
    expect(computePersonalBonus(makeStat({ wins: 20, losses: 0 }))).toBe(6);
    expect(computePersonalBonus(makeStat({ wins: 0, losses: 30 }))).toBe(-6);
    expect(computePersonalBonus(null)).toBe(0);
  });

  it('sin estadísticas, personalBonus es 0 y no altera el orden', () => {
    const res = analyzeDraft(BASE_CS, DEFAULT_CONFIG, []);
    expect(res.recommendations.length).toBe(3);
    for (const r of res.recommendations) {
      expect(r.personal).toBeNull();
      expect(r.personalBonus).toBe(0);
    }
    expect(res.summary).toContain('encaje');
    expect(res.summary.toLowerCase()).not.toContain('probabilidad');
  });

  it('un campeón baneado nunca aparece, incluso si se banea por nombre local distinto', () => {
    const cs: ChampSelectState = {
      ...BASE_CS,
      playerRole: 'JUNGLE',
      bans: ['Maestro Yi', 'Wukong', 'Bardo'],
    };
    const cfg = { ...DEFAULT_CONFIG, primaryRole: 'JUNGLE' as const, championPool: ['MasterYi', 'MonkeyKing', 'Shaco'] };
    const res = analyzeDraft(cs, cfg, []);
    const names = res.recommendations.map((r) => r.championKey);
    expect(names).not.toContain('MasterYi');
    expect(names).not.toContain('MonkeyKing');
    expect(names).not.toContain('Bard');
    expect(names).toContain('Shaco');
  });

  it('Shaco elige variante automáticamente según magicShare y manualVariants prevalece', () => {
    const cs: ChampSelectState = { ...BASE_CS, playerRole: 'JUNGLE' };
    const cfg = { ...DEFAULT_CONFIG, primaryRole: 'JUNGLE' as const, championPool: ['Shaco'] };

    const apStats = [
      makeStat({ championId: 35, championKey: 'Shaco', championName: 'Shaco', role: 'JUNGLE', wins: 3, losses: 1, magicShare: 0.75 }),
    ];
    const apRes = analyzeDraft(cs, cfg, apStats);
    const shacoAp = apRes.recommendations.find((r) => r.championKey === 'Shaco');
    expect(shacoAp?.variantId).toBe('ap');

    const adStats = [
      makeStat({ championId: 35, championKey: 'Shaco', championName: 'Shaco', role: 'JUNGLE', wins: 3, losses: 1, magicShare: 0.25 }),
    ];
    const adRes = analyzeDraft(cs, cfg, adStats);
    const shacoAd = adRes.recommendations.find((r) => r.championKey === 'Shaco');
    expect(shacoAd?.variantId).toBe('ad');

    const manualRes = analyzeDraft(cs, cfg, adStats, { 35: 'ap' });
    const shacoManual = manualRes.recommendations.find((r) => r.championKey === 'Shaco');
    expect(shacoManual?.variantId).toBe('ap');
  });

  it('rellena huecos del Top 3 con campeones jugados por el usuario en ese rol', () => {
    const cfg = { ...DEFAULT_CONFIG, championPool: ['Ahri'] };
    const stats = [
      makeStat({ championId: 74, championKey: 'Heimerdinger', championName: 'Heimerdinger', role: 'MIDDLE', wins: 8, losses: 2 }),
      makeStat({ championId: 134, championKey: 'Syndra', championName: 'Syndra', role: 'MIDDLE', wins: 5, losses: 3 }),
    ];
    const res = analyzeDraft(BASE_CS, cfg, stats);
    const keys = res.recommendations.map((r) => r.championKey);
    expect(keys).toContain('Ahri');
    expect(keys).toContain('Heimerdinger');
    expect(keys).toContain('Syndra');
  });

  it('si el pool del usuario es de otro rol, igual recomienda campeones reales disponibles del rol asignado', () => {
    const midOnlyPool = {
      ...DEFAULT_CONFIG,
      championPool: ['Ahri', 'Orianna', 'Syndra', 'Lux', 'Viktor'],
    };
    const jgCs: ChampSelectState = {
      ...BASE_CS,
      playerRole: 'JUNGLE',
      bans: ['Lee Sin', 'Kayn'],
      allies: [
        { championId: 0, championName: '', role: 'JUNGLE', isPlayer: true },
        { championId: 157, championName: 'Yasuo', role: 'MIDDLE' },
      ],
      enemies: [{ championId: 238, championName: 'Zed', role: 'MIDDLE' }],
    };

    const res = analyzeDraft(jgCs, midOnlyPool, []);
    expect(res.recommendations.length).toBe(3);
    expect(res.availableForRole && res.availableForRole.length >= 6).toBe(true);
    const recKeys = res.recommendations.map((r) => r.championKey);
    // No deben colarse campeones solo de mid cuando vas Jungla
    expect(recKeys).not.toContain('Orianna');
    expect(recKeys).not.toContain('Syndra');
    // Baneados fuera
    const availKeys = (res.availableForRole || []).map((r) => r.championKey);
    expect(availKeys).not.toContain('LeeSin');
    expect(availKeys).not.toContain('Kayn');
  });
});

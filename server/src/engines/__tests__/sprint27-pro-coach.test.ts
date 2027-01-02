import { describe, expect, it } from 'vitest';
import { DEFAULT_CONFIG } from '../../config.js';
import { toPublicConfig } from '../../security.js';
import { buildSimulatedGameplanLobby, buildSimulatedLiveGame } from '../../simulator/scenarios.js';
import { computeAdaptiveBuild } from '../adaptiveBuildEngine.js';
import { resolveChampion } from '../championMeta.js';
import { buildSingleChampionDraftView } from '../draftEngine.js';
import { buildOverlaySnapshot } from '../overlayBuilder.js';
import { evaluateProStrategist } from '../proStrategistEngine.js';
import { applyRoleBuildProfile } from '../roleBuildAdapter.js';
import { chooseMatchupSpellPair } from '../spellsEngine.js';

describe('Sprint 27 (v0.2.0) — Role-Aware Builds, Real-Time Teammate Coach & Dual Item Tabs', () => {
  it('Lux Support (UTILITY) y Lux Mid (MIDDLE) tienen starters, cores y hechizos distintos', () => {
    const lux = resolveChampion('Lux', { warn: false })!;
    const nautilus = resolveChampion('Nautilus', { warn: false })!;
    const fizz = resolveChampion('Fizz', { warn: false })!;

    const suppProfile = applyRoleBuildProfile(lux, 'UTILITY', nautilus);
    const midProfile = applyRoleBuildProfile(lux, 'MIDDLE', fizz);

    expect(suppProfile.starterIds[0]).toBe(3865); // Atlas Mundial
    expect(midProfile.starterIds[0]).toBe(1056); // Anillo de Doran
    expect(suppProfile.meta.coreItems[0]).toBe(3871); // Zaz'Zak
    expect(midProfile.meta.coreItems[0]).toBe(6655); // Compañero de Luden

    const suppSpells = chooseMatchupSpellPair({ championId: lux.key, role: 'UTILITY', config: DEFAULT_CONFIG, enemyMeta: nautilus });
    const midSpells = chooseMatchupSpellPair({ championId: lux.key, role: 'MIDDLE', config: DEFAULT_CONFIG, enemyMeta: fizz });
    expect(suppSpells.pair).toContain(3); // Extenuación vs Nautilus
    expect(midSpells.pair).toContain(21); // Barrera vs Fizz

    const draftSupp = buildSingleChampionDraftView({ championRef: 'Lux', role: 'UTILITY', config: DEFAULT_CONFIG, enemyRef: 'Nautilus' });
    const draftMid = buildSingleChampionDraftView({ championRef: 'Lux', role: 'MIDDLE', config: DEFAULT_CONFIG, enemyRef: 'Fizz' });
    expect(draftSupp?.recommendation.buildPreview?.starters[0]?.itemId).toBe(3865);
    expect(draftMid?.recommendation.buildPreview?.starters[0]?.itemId).toBe(1056);
    expect([5011, 5013, 5001]).toContain(draftSupp?.recommendation.runePage.selectedPerkIds[8]);
    expect([5008, 5010, 5001]).toContain(draftSupp?.recommendation.runePage.selectedPerkIds[7]);
  });

  it('evaluateProStrategist evalúa compañeros (STRONGSIDE vs NO_FORZAR) y cambia consejos según el minuto', () => {
    const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 1500);
    const live = {
      ...base,
      gameTime: 210, // 3:30 Escurridizo
      allies: [
        { ...base.allies[0], isActivePlayer: true, position: 'JUNGLE', kills: 1, deaths: 1, assists: 2 },
        { championName: 'Jinx', summonerName: 'Carry', team: 'ORDER' as const, position: 'BOTTOM', level: 6, kills: 7, deaths: 1, assists: 3, creepScore: 45, items: [] },
        { championName: 'Yasuo', summonerName: 'Cold', team: 'ORDER' as const, position: 'TOP', level: 4, kills: 0, deaths: 6, assists: 0, creepScore: 18, items: [] },
        { championName: 'Ahri', summonerName: 'Mid', team: 'ORDER' as const, position: 'MIDDLE', level: 5, kills: 2, deaths: 2, assists: 1, creepScore: 34, items: [] },
        { championName: 'Nautilus', summonerName: 'Sup', team: 'ORDER' as const, position: 'UTILITY', level: 4, kills: 0, deaths: 1, assists: 7, creepScore: 6, items: [] },
      ],
    };

    const early = evaluateProStrategist({ live, role: 'JUNGLE', mode: 'soloq' });
    const mid = evaluateProStrategist({ live: { ...live, gameTime: 960 }, role: 'JUNGLE', mode: 'soloq' });
    const late = evaluateProStrategist({ live: { ...live, gameTime: 1680 }, role: 'JUNGLE', mode: 'soloq' });

    const jinx = early.allyEvaluations?.find((a) => a.championName === 'Jinx');
    const yasuo = early.allyEvaluations?.find((a) => a.championName === 'Yasuo');
    expect(jinx?.verdict).toBe('STRONGSIDE');
    expect(yasuo?.verdict).toBe('NO_FORZAR');
    expect(early.liveMomentCall?.windowLabel).not.toBe(mid.liveMomentCall?.windowLabel);
    expect(mid.liveMomentCall?.windowLabel).not.toBe(late.liveMomentCall?.windowLabel);
    expect(early.liveMomentCall?.action).toContain('Jinx');
    expect(early.liveMomentCall?.action).toContain('Yasuo');
  });

  it('computeAdaptiveBuild y buildOverlaySnapshot exponen pestañas Base y Viva sin filtrar datos enemigos', () => {
    const lobby = buildSimulatedGameplanLobby(DEFAULT_CONFIG);
    const live = buildSimulatedLiveGame(DEFAULT_CONFIG, 1400);
    const ab = computeAdaptiveBuild(live, null);
    expect(ab.defaultItemOrder?.length).toBeGreaterThan(0);
    expect(ab.adaptiveItemOrder.length).toBeGreaterThan(0);
    expect(typeof ab.adaptiveSummary).toBe('string');

    const ov = buildOverlaySnapshot(
      {
        mode: 'simulator',
        simulatorScenario: 'live_in_game',
        phase: 'InProgress',
        connection: { lcuConnected: false, liveClientConnected: false, riotApiConfigured: false, patchVersion: '16.24.1' },
        config: toPublicConfig({ ...DEFAULT_CONFIG, overlay: { ...DEFAULT_CONFIG.overlay, liveBack: true } }),
        champSelect: lobby,
        draftAnalysis: null,
        gameplan: null,
        liveGame: live,
        adaptiveBuild: ab,
        autopsy: null,
        activeMission: null,
        profile: null,
        loadout: null,
        historyRevision: 1,
        lastUpdated: new Date().toISOString(),
      },
      true
    );
    expect(ov.liveBackData?.defaultTrack?.length).toBeGreaterThan(0);
    expect(ov.liveBackData?.adaptiveTrack?.length).toBeGreaterThan(0);
    const raw = JSON.stringify(ov);
    expect(raw).not.toContain('threatScore');
    expect(raw).not.toContain('enemyThreats');
  });

  it('Amumu Jungla vs composición AD + curación nunca duplica ítems ni botas y activa pivote táctico', () => {
    const base = buildSimulatedLiveGame(DEFAULT_CONFIG, 120);
    const live = {
      ...base,
      activePlayer: {
        ...base.activePlayer,
        championName: 'Amumu',
        currentGold: 130,
        items: [],
      },
      allies: [
        { ...base.allies[0], championName: 'Amumu', isActivePlayer: true, position: 'JUNGLE', kills: 2, deaths: 1, assists: 3 },
        ...base.allies.slice(1),
      ],
      enemies: [
        { championName: 'Aatrox', summonerName: 'E1', team: 'CHAOS' as const, position: 'TOP', level: 8, kills: 5, deaths: 1, assists: 1, creepScore: 68, items: [{ itemId: 6692, name: 'Eclipse', count: 1, cost: 2900, slot: 0, iconUrl: '' }] },
        { championName: 'Lee Sin', summonerName: 'E2', team: 'CHAOS' as const, position: 'JUNGLE', level: 7, kills: 3, deaths: 1, assists: 4, creepScore: 54, items: [{ itemId: 6610, name: 'Cielo Desgarrado', count: 1, cost: 3100, slot: 0, iconUrl: '' }] },
        { championName: 'Zed', summonerName: 'E3', team: 'CHAOS' as const, position: 'MIDDLE', level: 8, kills: 4, deaths: 2, assists: 2, creepScore: 70, items: [] },
        { championName: 'Jinx', summonerName: 'E4', team: 'CHAOS' as const, position: 'BOTTOM', level: 7, kills: 3, deaths: 2, assists: 3, creepScore: 72, items: [{ itemId: 3031, name: 'Filo del Infinito', count: 1, cost: 3400, slot: 0, iconUrl: '' }] },
        { championName: 'Soraka', summonerName: 'E5', team: 'CHAOS' as const, position: 'UTILITY', level: 6, kills: 0, deaths: 2, assists: 6, creepScore: 10, items: [{ itemId: 6617, name: 'Renovación de Piedra Lunar', count: 1, cost: 2200, slot: 0, iconUrl: '' }] },
      ],
    };

    const ab = computeAdaptiveBuild(live, null, { playerRole: 'JUNGLE' });
    const adaptiveIds = ab.adaptiveItemOrder.map((it) => it.itemId);
    const defaultIds = (ab.defaultItemOrder || []).map((it) => it.itemId);

    expect(new Set(adaptiveIds).size).toBe(adaptiveIds.length);
    expect(new Set(defaultIds).size).toBe(defaultIds.length);
    expect(ab.adaptiveItemOrder.some((it) => it.pivoted)).toBe(true);

    const ov = buildOverlaySnapshot(
      {
        mode: 'simulator',
        simulatorScenario: 'live_in_game',
        phase: 'InProgress',
        connection: { lcuConnected: false, liveClientConnected: false, riotApiConfigured: false, patchVersion: '16.24.1' },
        config: toPublicConfig({ ...DEFAULT_CONFIG, overlay: { ...DEFAULT_CONFIG.overlay, liveBack: true } }),
        champSelect: null,
        draftAnalysis: null,
        gameplan: null,
        liveGame: live,
        adaptiveBuild: ab,
        autopsy: null,
        activeMission: null,
        profile: null,
        loadout: null,
        historyRevision: 1,
        lastUpdated: new Date().toISOString(),
      },
      true
    );

    const aTrack = ov.liveBackData?.adaptiveTrack || [];
    const dTrack = ov.liveBackData?.defaultTrack || [];
    expect(aTrack.length).toBeLessThanOrEqual(5);
    expect(dTrack.length).toBeLessThanOrEqual(5);
    expect(new Set(aTrack.map((it) => it.itemId)).size).toBe(aTrack.length);
    expect(new Set(dTrack.map((it) => it.itemId)).size).toBe(dTrack.length);
    expect(ov.liveBackData?.adaptiveNextTarget).toBeTruthy();
    expect(ov.liveBackData?.defaultNextTarget).toBeTruthy();
    expect(JSON.stringify(ov)).not.toContain('threatScore');
  });
});

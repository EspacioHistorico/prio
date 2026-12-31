import type {
  AppMode,
  ChampionPersonalStats,
  ChampSelectState,
  LoadoutPart,
  LoadoutPreview,
  PartResult,
  Role,
  UserConfig,
} from '../../../shared/types.js';
import { fetchGameflowMapId, importRunePageToLcu } from '../connectors/lcu.js';
import { getItemById, getItemIconUrl, getPatchVersion } from '../ddragon.js';
import {
  resolveChampion,
  selectChampionVariant,
  type ChampionMeta,
} from '../engines/championMeta.js';
import { sanitizeMetaForActivePatch } from '../engines/metaValidator.js';
import {
  buildChampionBuildCatalog,
  findBuildOptionInCatalog,
} from '../engines/proBuildsEngine.js';
import { getCachedLcuRecommendedRunes } from './liveRuneSyncService.js';
import {
  buildPrioItemSet,
  itemSetContentHash,
  type LcuItemSet,
} from '../engines/itemSetBuilder.js';
import {
  ALTERNATIVE_SPELLS_BY_ROLE,
  chooseMatchupSpellPair,
  getSpellIconUrl,
  getSpellInfo,
  importSpellsToLcu,
  resolveSpells,
} from '../engines/spellsEngine.js';
import {
  adaptRunePageForMatchup,
  detectEnemyLanerMeta,
} from '../engines/draftEngine.js';
import type { ItemSetService } from './itemSetService.js';

export class LoadoutSessionTracker {
  private sessionKey: string | null = null;
  private openedAlreadyLocked = false;
  private prevLocked = false;
  private lastLockedChampionId = 0;
  private lastImportedKey: string | null = null;
  private appliedSpells: { d: number; f: number } | null = null;
  private manualSpellOverride = false;
  private itemSetImportedInSession = false;
  private lastItemSetHash: string | null = null;

  public resetSession(): void {
    this.sessionKey = null;
    this.openedAlreadyLocked = false;
    this.prevLocked = false;
    this.lastLockedChampionId = 0;
    this.lastImportedKey = null;
    this.appliedSpells = null;
    this.manualSpellOverride = false;
    this.itemSetImportedInSession = false;
    this.lastItemSetHash = null;
  }

  public isManualSpellOverride(): boolean {
    return this.manualSpellOverride;
  }

  public recordSpellsApplied(spells: { d: number; f: number }): void {
    this.appliedSpells = { ...spells };
    this.manualSpellOverride = false;
  }

  public recordItemSetApplied(hash: string): void {
    this.itemSetImportedInSession = true;
    this.lastItemSetHash = hash;
  }

  public onChampSelectUpdate(
    cs: ChampSelectState,
    config: Pick<UserConfig, 'autoImportOnLock'>
  ): { shouldAutoImport: boolean; shouldUpdateItemSet: boolean } {
    const isNewSession = this.sessionKey !== cs.sessionKey;
    if (isNewSession) {
      this.resetSession();
      this.sessionKey = cs.sessionKey;
      this.openedAlreadyLocked = Boolean(cs.playerLock?.locked);
      this.prevLocked = Boolean(cs.playerLock?.locked);
      this.lastLockedChampionId = cs.playerLock?.locked ? cs.playerLock.championId : 0;
      return { shouldAutoImport: false, shouldUpdateItemSet: false };
    }

    // Detectar cambio manual de hechizos después de que Prio los aplicó
    if (
      this.appliedSpells &&
      cs.playerSpells &&
      (cs.playerSpells.d !== this.appliedSpells.d || cs.playerSpells.f !== this.appliedSpells.f)
    ) {
      this.manualSpellOverride = true;
    }

    const locked = Boolean(cs.playerLock?.locked && cs.playerLock.championId > 0);
    const champId = locked ? cs.playerLock.championId : 0;
    const transitionedToLocked = !this.prevLocked && locked;
    const tradedChampion = locked && this.lastLockedChampionId > 0 && champId !== this.lastLockedChampionId;

    this.prevLocked = locked;
    if (locked) this.lastLockedChampionId = champId;

    let shouldAutoImport = false;
    if (locked && config.autoImportOnLock && !this.openedAlreadyLocked) {
      const importKey = `${cs.sessionKey}:${champId}`;
      if ((transitionedToLocked || tradedChampion) && this.lastImportedKey !== importKey) {
        shouldAutoImport = true;
        this.lastImportedKey = importKey;
      }
    }

    if (tradedChampion) {
      this.appliedSpells = null;
      this.manualSpellOverride = false;
    }

    const shouldUpdateItemSet =
      locked && this.itemSetImportedInSession && cs.phase === 'FINALIZATION';

    return { shouldAutoImport, shouldUpdateItemSet };
  }

  public shouldRewriteItemSet(nextHash: string): boolean {
    if (!this.itemSetImportedInSession) return false;
    return this.lastItemSetHash !== nextHash;
  }
}

function resolveConfirmedEnemyLaner(
  cs: ChampSelectState,
  role: Role
): string | null {
  const exact = cs.enemies.find((e) => e.role === role && (e.championId || e.championName));
  if (!exact) return null;
  const meta = resolveChampion(exact.championId || exact.championName, { warn: false });
  return meta?.name ?? null;
}

export function resolveEffectiveLoadoutRole(
  champSelect: ChampSelectState,
  championId: number | string | null | undefined,
  fallbackRole: Role,
  manualRole?: Role | null
): Role {
  if (manualRole) return manualRole;
  if (champSelect.roleAssignedByClient === true) {
    return champSelect.playerRole;
  }
  const baseRole = champSelect.playerRole || fallbackRole;
  if (championId) {
    const meta = resolveChampion(championId, { warn: false });
    if (meta && meta.roles.length > 0 && !meta.roles.includes(baseRole)) {
      return meta.roles[0];
    }
  }
  return baseRole;
}

function getActivePlayerChampRef(cs: ChampSelectState): number | string | null {
  return (
    (cs.playerLock?.championId && cs.playerLock.championId > 0
      ? cs.playerLock.championId
      : null) ||
    cs.allies.find((a) => a.isPlayer)?.championId ||
    cs.allies.find((a) => a.isPlayer)?.championName ||
    null
  );
}

function resolveActivePlayerMeta(
  cs: ChampSelectState,
  role: Role,
  manualVariants: Record<number, string>,
  personalStats: ChampionPersonalStats[]
): { meta: ChampionMeta; variantLabel?: string } | null {
  const ref = getActivePlayerChampRef(cs);
  if (!ref) return null;
  const raw = resolveChampion(ref, { warn: false });
  if (!raw) return null;
  const roleStat = personalStats.find((s) => s.championId === raw.key && s.role === role);
  const selected = selectChampionVariant(raw, role, {
    manualVariantId: manualVariants[raw.key],
    gamesInRole: roleStat?.games,
    magicShare: roleStat?.magicShare,
  });
  const variantLabel = raw.variants?.find((v) => v.id === selected.variantId)?.label;
  return { meta: selected.meta, variantLabel };
}

export function buildLoadoutPreview(params: {
  champSelect: ChampSelectState;
  config: UserConfig;
  prioUid: string;
  mapId: number | null;
  manualVariants: Record<number, string>;
  personalStats: ChampionPersonalStats[];
  manualRole?: Role | null;
  manualEnemyChampionId?: number | null;
}): { preview: LoadoutPreview; itemSetRaw: LcuItemSet } | null {
  const { champSelect, config, prioUid, mapId, manualVariants, personalStats } = params;
  const ref = getActivePlayerChampRef(champSelect);
  const role = resolveEffectiveLoadoutRole(champSelect, ref, config.primaryRole, params.manualRole);
  const resolved = resolveActivePlayerMeta(champSelect, role, manualVariants, personalStats);
  if (!resolved) return null;

  const { meta: rawValidatedMeta, variantLabel } = resolved;
  const baseMeta = sanitizeMetaForActivePatch(rawValidatedMeta).meta;
  const enemyInfo = detectEnemyLanerMeta(champSelect, role, params.manualEnemyChampionId);
  const enemyMeta = enemyInfo.meta;

  const livePatch = getPatchVersion();
  const riotLivePages = getCachedLcuRecommendedRunes(baseMeta.key, role, livePatch);
  const manualVariantId = manualVariants[baseMeta.key];
  const fullCatalog = buildChampionBuildCatalog({
    rawMeta: resolveChampion(baseMeta.key, { warn: false }) || baseMeta,
    activeMeta: baseMeta,
    role,
    enemyMeta,
    riotLivePages,
    patch: livePatch,
  });
  const selectedOpt = findBuildOptionInCatalog(fullCatalog, manualVariantId);
  const meta = selectedOpt ? selectedOpt.metaPatch : baseMeta;

  const riotLivePage =
    manualVariantId === 'riot_live'
      ? riotLivePages[0]
      : undefined;

  const baseRunePage = selectedOpt
    ? selectedOpt.runePage
    : riotLivePage
      ? { ...riotLivePage, name: `Prio - ${meta.name} (Riot En Vivo)` }
      : {
          ...meta.defaultRunes,
          name: variantLabel ? `Prio - ${meta.name} (${variantLabel})` : `Prio - ${meta.name}`,
        };
  const runePage = adaptRunePageForMatchup(baseRunePage, meta.name, enemyMeta);

  const spellChoice = chooseMatchupSpellPair({
    championId: meta.key,
    role,
    config,
    enemyMeta,
  });
  const pair = spellChoice.pair;
  let spellsPreview: LoadoutPreview['spells'] = null;
  if (config.flashKey === 'D' || config.flashKey === 'F') {
    const resolvedSpells = resolveSpells({
      desiredPair: pair,
      flashKey: config.flashKey,
      currentSpells: champSelect.playerSpells,
      role,
    });
    if (resolvedSpells.ok) {
      const dMeta = getSpellInfo(resolvedSpells.spell1Id)!;
      const fMeta = getSpellInfo(resolvedSpells.spell2Id)!;
      spellsPreview = {
        d: { id: dMeta.id, name: dMeta.name, iconUrl: getSpellIconUrl(dMeta.id), key: 'D' },
        f: { id: fMeta.id, name: fMeta.name, iconUrl: getSpellIconUrl(fMeta.id), key: 'F' },
        pair,
        alternatives: ALTERNATIVE_SPELLS_BY_ROLE[role] || [],
        warning: resolvedSpells.warning,
      };
    }
  }

  const confirmedEnemyLaner = resolveConfirmedEnemyLaner(champSelect, role);
  const itemSetRaw = buildPrioItemSet({
    uid: prioUid,
    playerMeta: meta,
    role,
    enemies: champSelect.enemies.map((e) => e.championId || e.championName),
    confirmedEnemyLaner,
  });

  const preview: LoadoutPreview = {
    championId: meta.key,
    championName: meta.name,
    championKey: meta.id,
    role,
    locked: Boolean(champSelect.playerLock?.locked),
    supportedMap: mapId === null || mapId === 11,
    flashKey: config.flashKey,
    runePage,
    spells: spellsPreview,
    itemSet: {
      title: itemSetRaw.title,
      blocks: itemSetRaw.blocks.map((b) => ({
        title: b.type,
        items: b.items.map((it) => {
          const id = Number(it.id);
          return {
            itemId: id,
            name: getItemById(id).name,
            count: it.count,
            iconUrl: getItemIconUrl(id),
          };
        }),
      })),
    },
  };

  return { preview, itemSetRaw };
}

export interface ExecuteLoadoutParams {
  mode: AppMode;
  lcuConnected: boolean;
  champSelect: ChampSelectState | null;
  config: UserConfig;
  parts?: LoadoutPart[];
  auto: boolean;
  summonerId?: number;
  summonerLevel?: number;
  prioUid: string;
  manualVariants: Record<number, string>;
  personalStats: ChampionPersonalStats[];
  manualRole?: Role | null;
  manualEnemyChampionId?: number | null;
  itemSetService: ItemSetService;
  tracker: LoadoutSessionTracker;
  deps?: {
    fetchMapIdFn?: (installPath: string) => Promise<number | null>;
    importRunesFn?: typeof importRunePageToLcu;
    importSpellsFn?: typeof importSpellsToLcu;
  };
}

export async function executeLoadoutImport(
  params: ExecuteLoadoutParams
): Promise<{ ok: boolean; results: PartResult[]; sessionKey: string; championId: number }> {
  const { champSelect, config, mode, auto, tracker } = params;
  if (!champSelect) {
    return {
      ok: false,
      sessionKey: '',
      championId: 0,
      results: [
        {
          part: 'runes',
          status: 'error',
          code: 'NOT_IN_CHAMP_SELECT',
          message: 'Entra a Champ Select para preparar tu partida.',
        },
      ],
    };
  }

  const requested: LoadoutPart[] =
    Array.isArray(params.parts) && params.parts.length > 0
      ? Array.from(new Set(params.parts))
      : (['runes', 'spells', 'itemSet'] as LoadoutPart[]).filter(
          (p) => config.importParts[p]
        );

  const fetchMapIdFn = params.deps?.fetchMapIdFn ?? fetchGameflowMapId;
  const importRunesFn = params.deps?.importRunesFn ?? importRunePageToLcu;
  const importSpellsFn = params.deps?.importSpellsFn ?? importSpellsToLcu;

  const mapId = mode === 'simulator' ? 11 : await fetchMapIdFn(config.lolInstallPath);
  const built = buildLoadoutPreview({
    champSelect,
    config,
    prioUid: params.prioUid,
    mapId,
    manualVariants: params.manualVariants,
    personalStats: params.personalStats,
    manualRole: params.manualRole,
    manualEnemyChampionId: params.manualEnemyChampionId,
  });

  if (!built) {
    return {
      ok: false,
      sessionKey: champSelect.sessionKey,
      championId: 0,
      results: [
        {
          part: 'runes',
          status: 'error',
          code: 'NOT_IN_CHAMP_SELECT',
          message: 'Aún no hay un campeón seleccionado.',
        },
      ],
    };
  }

  // En modo Demo NUNCA se escribe en LoL, aunque el cliente esté abierto (sección 5.2)
  if (mode === 'simulator') {
    const simResults: PartResult[] = requested.map((part) => ({
      part,
      status: 'skipped',
      message: '[Demo] En modo Demo no se escribe nada en tu cliente de LoL.',
    }));
    return {
      ok: true,
      sessionKey: champSelect.sessionKey,
      championId: built.preview.championId,
      results: simResults,
    };
  }

  const results: PartResult[] = [];
  const locked = Boolean(champSelect.playerLock?.locked);

  // 1. Runas
  if (requested.includes('runes')) {
    const runeRes = await importRunesFn(config.lolInstallPath, built.preview.runePage);
    results.push({
      part: 'runes',
      status: runeRes.ok ? 'applied' : 'error',
      code: runeRes.code,
      message: runeRes.message,
    });
  }

  // 2. Hechizos
  if (requested.includes('spells')) {
    if (!locked) {
      results.push({
        part: 'spells',
        status: 'skipped',
        code: 'NOT_LOCKED',
        message: 'Fija tu campeón para cambiar hechizos.',
      });
    } else if (auto && tracker.isManualSpellOverride()) {
      results.push({
        part: 'spells',
        status: 'skipped',
        message: 'Respetamos tus hechizos cambiados a mano.',
      });
    } else {
      const enemyInfo = detectEnemyLanerMeta(
        champSelect,
        built.preview.role,
        params.manualEnemyChampionId
      );
      const pair =
        built.preview.spells?.pair ??
        chooseMatchupSpellPair({
          championId: built.preview.championId,
          role: built.preview.role,
          config,
          enemyMeta: enemyInfo.meta,
        }).pair;
      const spellRes = await importSpellsFn(config.lolInstallPath, {
        desiredPair: pair,
        flashKey: config.flashKey,
        currentSpells: champSelect.playerSpells,
        role: built.preview.role,
        mapId,
        summonerLevel: params.summonerLevel,
      });
      if (spellRes.status === 'applied' || spellRes.status === 'unchanged') {
        const resolved = resolveSpells({
          desiredPair: pair,
          flashKey: config.flashKey,
          currentSpells: champSelect.playerSpells,
          role: built.preview.role,
        });
        if (resolved.ok) {
          tracker.recordSpellsApplied({ d: resolved.spell1Id, f: resolved.spell2Id });
        }
      }
      results.push(spellRes);
    }
  }

  // 3. Set de ítems en tienda
  if (requested.includes('itemSet')) {
    if (!locked) {
      results.push({
        part: 'itemSet',
        status: 'skipped',
        code: 'NOT_LOCKED',
        message: 'Fija tu campeón para guardar el set en la tienda.',
      });
    } else if (!params.summonerId) {
      results.push({
        part: 'itemSet',
        status: 'error',
        code: 'LCU_OFFLINE',
        message: 'No se pudo leer tu summonerId. Reintenta en unos segundos.',
      });
    } else {
      const setRes = await params.itemSetService.applyPrioItemSet({
        lolInstallPath: config.lolInstallPath,
        summonerId: params.summonerId,
        prioUid: params.prioUid,
        prioSet: built.itemSetRaw,
        mapId,
      });
      if (setRes.status === 'applied') {
        tracker.recordItemSetApplied(itemSetContentHash(built.itemSetRaw));
      }
      results.push(setRes);
    }
  }

  const allOk = results.every((r) => r.status !== 'error');
  return {
    ok: allOk,
    sessionKey: champSelect.sessionKey,
    championId: built.preview.championId,
    results,
  };
}

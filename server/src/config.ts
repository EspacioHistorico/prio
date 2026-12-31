import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { OverlayAnchor, UserConfig } from '../../shared/types.js';

const moduleDir =
  typeof __dirname === 'string' && __dirname.length > 0
    ? __dirname
    : path.dirname(fileURLToPath(import.meta.url));

export const DEFAULT_SPELLS_BY_ROLE: Record<UserConfig['primaryRole'], [number, number]> = {
  TOP: [4, 12],
  JUNGLE: [4, 11],
  MIDDLE: [4, 14],
  BOTTOM: [4, 21],
  UTILITY: [4, 14],
};

const VALID_OVERLAY_ANCHORS = new Set<OverlayAnchor>([
  'left-center',
  'bottom-left',
  'bottom-right',
  'top-left',
  'custom',
]);

function normalizeOverlayAnchor(raw: unknown, hasPositions: boolean): OverlayAnchor {
  if (typeof raw === 'string' && VALID_OVERLAY_ANCHORS.has(raw as OverlayAnchor)) {
    return raw as OverlayAnchor;
  }
  return hasPositions ? 'custom' : 'bottom-left';
}

export const DEFAULT_OVERLAY_CONFIG: UserConfig['overlay'] = {
  enabled: true,
  liveBack: false,
  stayVisible: false,
  tabHudEnabled: true,
  tabHudMode: 'soloq',
  tabHudScale: 1.05,
  anchor: 'bottom-left',
  hotkey: 'Alt+P',
  opacity: 0.92,
  scale: 0.88,
  locked: false,
  autoFocusChampSelect: true,
  positions: {},
};

export const DEFAULT_LOL_INSTALL_PATH =
  process.platform === 'darwin'
    ? '/Applications/League of Legends.app/Contents/LoL'
    : 'C:\\Riot Games\\League of Legends';

export const DEFAULT_CONFIG: UserConfig = {
  lolInstallPath: DEFAULT_LOL_INSTALL_PATH,
  riotApiKey: '',
  region: 'LA2',
  summonerName: '',
  primaryRole: 'MIDDLE',
  championPool: ['Ahri', 'Orianna', 'Syndra', 'Lux', 'Viktor'],
  zenMode: true,
  targetElo: 'Esmeralda',
  flashKey: null,
  autoImportOnLock: true,
  importParts: { runes: true, spells: true, itemSet: true },
  spellsByRole: { ...DEFAULT_SPELLS_BY_ROLE },
  spellsByChampion: {},
  overlay: { ...DEFAULT_OVERLAY_CONFIG, positions: {} },
  theme: 'hextech',
  animatedBackground: true,
  seasonalEffects: true,
  license: { tier: 'free', active: false, source: 'free' },
};

export function findRepoRoot(startDir: string = moduleDir): string {
  let current = path.resolve(startDir);
  for (let i = 0; i < 8; i++) {
    const pkgPath = path.join(current, 'package.json');
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as { name?: string };
        if (pkg.name === 'prio') {
          return current;
        }
      } catch {
        // Seguir buscando hacia arriba
      }
    }
    const parent = path.dirname(current);
    if (parent === current) break;
    current = parent;
  }
  return path.resolve(startDir, '../..');
}

export function resolveDataDir(startDir: string = moduleDir): string {
  const override = process.env.PRIO_DATA_DIR?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(findRepoRoot(startDir), 'data');
}

export function getDataDir(): string {
  return resolveDataDir(moduleDir);
}

export const DATA_DIR = resolveDataDir(moduleDir);

export function migrateLegacyDataIfNeeded(
  dataDir: string = getDataDir(),
  repoRoot: string = findRepoRoot(moduleDir)
): void {
  const legacyDir = path.join(repoRoot, 'server', 'dist', 'data');
  if (path.resolve(legacyDir) === path.resolve(dataDir)) return;
  if (!fs.existsSync(legacyDir)) return;

  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  for (const filename of ['config.json', 'ddragon-cache.json']) {
    const target = path.join(dataDir, filename);
    const source = path.join(legacyDir, filename);
    if (!fs.existsSync(target) && fs.existsSync(source)) {
      try {
        fs.copyFileSync(source, target);
        console.log(`[config] Migrado ${filename} desde server/dist/data hacia ${dataDir} (original conservado).`);
      } catch (err) {
        console.warn(`[config] No se pudo copiar ${filename}:`, err);
      }
    }
  }
}

export function ensureDataDir(): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function loadConfig(): UserConfig {
  const dir = getDataDir();
  migrateLegacyDataIfNeeded(dir);
  ensureDataDir();
  const configPath = path.join(dir, 'config.json');
  try {
    if (fs.existsSync(configPath)) {
      const raw = fs.readFileSync(configPath, 'utf8');
      const parsed = JSON.parse(raw) as Partial<UserConfig>;
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new Error('Esquema de config.json inválido');
      }
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        championPool:
          Array.isArray(parsed.championPool) && parsed.championPool.length > 0
            ? parsed.championPool
            : DEFAULT_CONFIG.championPool,
        flashKey:
          parsed.flashKey === 'D' || parsed.flashKey === 'F' ? parsed.flashKey : null,
        autoImportOnLock: Boolean(parsed.autoImportOnLock),
        importParts: {
          runes: parsed.importParts?.runes ?? DEFAULT_CONFIG.importParts.runes,
          spells: parsed.importParts?.spells ?? DEFAULT_CONFIG.importParts.spells,
          itemSet: parsed.importParts?.itemSet ?? DEFAULT_CONFIG.importParts.itemSet,
        },
        spellsByRole: {
          ...DEFAULT_SPELLS_BY_ROLE,
          ...(parsed.spellsByRole || {}),
        },
        spellsByChampion:
          parsed.spellsByChampion && typeof parsed.spellsByChampion === 'object'
            ? { ...parsed.spellsByChampion }
            : {},
        overlay: (() => {
          const positions =
            parsed.overlay?.positions && typeof parsed.overlay.positions === 'object'
              ? { ...parsed.overlay.positions }
              : {};
          return {
            enabled: Boolean(parsed.overlay?.enabled),
            liveBack: Boolean(parsed.overlay?.liveBack),
            stayVisible: Boolean(parsed.overlay?.stayVisible),
            tabHudEnabled:
              typeof parsed.overlay?.tabHudEnabled === 'boolean'
                ? parsed.overlay.tabHudEnabled
                : DEFAULT_OVERLAY_CONFIG.tabHudEnabled,
            tabHudMode: parsed.overlay?.tabHudMode === 'team' ? 'team' : 'soloq',
            tabHudScale:
              typeof parsed.overlay?.tabHudScale === 'number' && Number.isFinite(parsed.overlay.tabHudScale)
                ? Math.round(Math.max(0.8, Math.min(1.3, parsed.overlay.tabHudScale)) * 100) / 100
                : DEFAULT_OVERLAY_CONFIG.tabHudScale,
            anchor: normalizeOverlayAnchor(parsed.overlay?.anchor, Object.keys(positions).length > 0),
            hotkey:
              typeof parsed.overlay?.hotkey === 'string' && parsed.overlay.hotkey.trim()
                ? parsed.overlay.hotkey.trim()
                : DEFAULT_OVERLAY_CONFIG.hotkey,
            opacity:
              typeof parsed.overlay?.opacity === 'number' && Number.isFinite(parsed.overlay.opacity)
                ? Math.max(0.6, Math.min(1, parsed.overlay.opacity))
                : DEFAULT_OVERLAY_CONFIG.opacity,
            scale:
              typeof parsed.overlay?.scale === 'number' && Number.isFinite(parsed.overlay.scale)
                ? Math.round(Math.max(0.7, Math.min(1.25, parsed.overlay.scale)) * 100) / 100
                : DEFAULT_OVERLAY_CONFIG.scale,
            locked: Boolean(parsed.overlay?.locked),
            autoFocusChampSelect:
              typeof parsed.overlay?.autoFocusChampSelect === 'boolean'
                ? parsed.overlay.autoFocusChampSelect
                : true,
            positions,
          };
        })(),
        theme:
          parsed.theme && ['hextech', 'noxus', 'piltover', 'void', 'ionia'].includes(parsed.theme)
            ? parsed.theme
            : 'hextech',
        animatedBackground:
          typeof parsed.animatedBackground === 'boolean' ? parsed.animatedBackground : true,
        seasonalEffects:
          typeof parsed.seasonalEffects === 'boolean' ? parsed.seasonalEffects : true,
        license:
          parsed.license && typeof parsed.license === 'object'
            ? {
                tier:
                  parsed.license.tier === 'founder' || parsed.license.tier === 'plus'
                    ? parsed.license.tier
                    : 'free',
                active: Boolean(parsed.license.active),
                holderEmail: parsed.license.holderEmail ?? null,
                keyMasked: parsed.license.keyMasked ?? null,
                validatedAt: parsed.license.validatedAt ?? null,
                source: parsed.license.source ?? 'free',
              }
            : { tier: 'free', active: false, source: 'free' },
      };
    }
  } catch (err) {
    console.warn('[config] Error leyendo config.json, respaldando como .corrupt y usando valores por defecto:', err);
    try {
      if (fs.existsSync(configPath)) {
        const corruptPath = `${configPath}.corrupt`;
        if (fs.existsSync(corruptPath)) fs.unlinkSync(corruptPath);
        fs.renameSync(configPath, corruptPath);
      }
    } catch {
      // No bloquear arranque
    }
  }
  saveConfig(DEFAULT_CONFIG);
  return { ...DEFAULT_CONFIG };
}

export function saveConfig(next: UserConfig): UserConfig {
  const dir = getDataDir();
  ensureDataDir();
  const configPath = path.join(dir, 'config.json');
  const normalized: UserConfig = {
    ...DEFAULT_CONFIG,
    ...next,
    championPool: Array.from(
      new Set(
        (next.championPool || [])
          .map((c) => c.trim())
          .filter(Boolean)
      )
    ),
    flashKey: next.flashKey === 'D' || next.flashKey === 'F' ? next.flashKey : null,
    autoImportOnLock: Boolean(next.autoImportOnLock),
    importParts: {
      runes: next.importParts?.runes ?? DEFAULT_CONFIG.importParts.runes,
      spells: next.importParts?.spells ?? DEFAULT_CONFIG.importParts.spells,
      itemSet: next.importParts?.itemSet ?? DEFAULT_CONFIG.importParts.itemSet,
    },
    spellsByRole: {
      ...DEFAULT_SPELLS_BY_ROLE,
      ...(next.spellsByRole || {}),
    },
    spellsByChampion:
      next.spellsByChampion && typeof next.spellsByChampion === 'object'
        ? { ...next.spellsByChampion }
        : {},
    overlay: (() => {
      const positions =
        next.overlay?.positions && typeof next.overlay.positions === 'object'
          ? { ...next.overlay.positions }
          : {};
      return {
        enabled: Boolean(next.overlay?.enabled),
        liveBack: Boolean(next.overlay?.liveBack),
        stayVisible: Boolean(next.overlay?.stayVisible),
        tabHudEnabled:
          typeof next.overlay?.tabHudEnabled === 'boolean'
            ? next.overlay.tabHudEnabled
            : DEFAULT_OVERLAY_CONFIG.tabHudEnabled,
        tabHudMode: next.overlay?.tabHudMode === 'team' ? 'team' : 'soloq',
        tabHudScale:
          typeof next.overlay?.tabHudScale === 'number' && Number.isFinite(next.overlay.tabHudScale)
            ? Math.round(Math.max(0.8, Math.min(1.3, next.overlay.tabHudScale)) * 100) / 100
            : DEFAULT_OVERLAY_CONFIG.tabHudScale,
        anchor: normalizeOverlayAnchor(next.overlay?.anchor, Object.keys(positions).length > 0),
        hotkey:
          typeof next.overlay?.hotkey === 'string' && next.overlay.hotkey.trim()
            ? next.overlay.hotkey.trim()
            : DEFAULT_OVERLAY_CONFIG.hotkey,
        opacity:
          typeof next.overlay?.opacity === 'number' && Number.isFinite(next.overlay.opacity)
            ? Math.max(0.6, Math.min(1, next.overlay.opacity))
            : DEFAULT_OVERLAY_CONFIG.opacity,
        scale:
          typeof next.overlay?.scale === 'number' && Number.isFinite(next.overlay.scale)
            ? Math.round(Math.max(0.7, Math.min(1.25, next.overlay.scale)) * 100) / 100
            : DEFAULT_OVERLAY_CONFIG.scale,
        locked: Boolean(next.overlay?.locked),
        autoFocusChampSelect:
          typeof next.overlay?.autoFocusChampSelect === 'boolean'
            ? next.overlay.autoFocusChampSelect
            : true,
        positions,
      };
    })(),
  };
  const tmpPath = `${configPath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(normalized, null, 2), 'utf8');
  fs.renameSync(tmpPath, configPath);
  return normalized;
}

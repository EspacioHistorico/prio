import type { IncomingMessage } from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import { validateOverlayHotkey } from '../../shared/overlayPolicy.js';
import type {
  ApiError,
  AppThemeId,
  OverlayAnchor,
  PublicUserConfig,
  RiotRegion,
  Role,
  UserConfig,
} from '../../shared/types.js';

export const ALLOWED_ORIGINS = new Set<string>([
  'http://127.0.0.1:4747',
  'http://localhost:4747',
  'http://127.0.0.1:5173',
  'http://localhost:5173',
]);

const VALID_REGIONS = new Set<RiotRegion>(['LA1', 'LA2', 'BR1', 'NA1', 'EUW1', 'KR']);
const VALID_ROLES = new Set<Role>(['TOP', 'JUNGLE', 'MIDDLE', 'BOTTOM', 'UTILITY']);
const VALID_THEMES = new Set<AppThemeId>(['hextech', 'noxus', 'piltover', 'void', 'ionia']);
const VALID_CLASSIC_SPELLS = new Set<number>([1, 3, 4, 6, 7, 11, 12, 14, 21]);
const VALID_OVERLAY_ANCHORS = new Set<OverlayAnchor>([
  'left-center',
  'bottom-left',
  'bottom-right',
  'top-left',
  'custom',
]);
const SPELL_CHAMP_KEY_RE = /^\d+:(TOP|JUNGLE|MIDDLE|BOTTOM|UTILITY)$/;

function isValidSpellPair(val: unknown): val is [number, number] {
  return (
    Array.isArray(val) &&
    val.length === 2 &&
    typeof val[0] === 'number' &&
    typeof val[1] === 'number' &&
    val[0] !== val[1] &&
    VALID_CLASSIC_SPELLS.has(val[0]) &&
    VALID_CLASSIC_SPELLS.has(val[1])
  );
}

export function isAllowedHost(host?: string): boolean {
  if (!host) return false;
  const trimmed = host.trim().toLowerCase();
  if (trimmed === '127.0.0.1' || trimmed === 'localhost') return true;
  if (trimmed.startsWith('127.0.0.1:') || trimmed.startsWith('localhost:')) {
    const portPart = trimmed.slice(trimmed.indexOf(':') + 1);
    return /^\d{1,5}$/.test(portPart);
  }
  return false;
}

export function isAllowedOrigin(origin?: string): boolean {
  if (!origin) return true;
  const trimmed = origin.trim();
  if (ALLOWED_ORIGINS.has(trimmed)) return true;
  const envPort = process.env.PORT?.trim();
  if (envPort && /^\d{1,5}$/.test(envPort)) {
    if (trimmed === `http://127.0.0.1:${envPort}` || trimmed === `http://localhost:${envPort}`) {
      return true;
    }
  }
  return false;
}

export function isAllowedWsUpgrade(req: IncomingMessage): boolean {
  const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;
  return isAllowedHost(host) && isAllowedOrigin(origin);
}

export function securityMiddleware(req: Request, res: Response, next: NextFunction): void {
  const host = typeof req.headers.host === 'string' ? req.headers.host : undefined;
  const origin = typeof req.headers.origin === 'string' ? req.headers.origin : undefined;

  if (!isAllowedHost(host) || !isAllowedOrigin(origin)) {
    const err: ApiError = {
      ok: false,
      code: 'FORBIDDEN',
      message: 'Origen o host no permitido.',
    };
    res.status(403).json(err);
    return;
  }

  next();
}

export function toPublicConfig(config: UserConfig): PublicUserConfig {
  const { riotApiKey, ...rest } = config;
  return {
    ...rest,
    riotApiKeySet: Boolean(riotApiKey && riotApiKey.trim().length > 0),
  };
}

export function sanitizeConfigUpdate(body: unknown, current: UserConfig): UserConfig {
  if (!body || typeof body !== 'object') {
    return { ...current };
  }
  const input = body as Record<string, unknown>;
  const next: UserConfig = {
    ...current,
    championPool: [...current.championPool],
    importParts: { ...current.importParts },
    spellsByRole: { ...current.spellsByRole },
    spellsByChampion: { ...current.spellsByChampion },
    overlay: {
      ...current.overlay,
      positions: { ...(current.overlay?.positions || {}) },
    },
  };

  if (typeof input.lolInstallPath === 'string' && input.lolInstallPath.trim()) {
    next.lolInstallPath = input.lolInstallPath.trim();
  }
  if (typeof input.region === 'string' && VALID_REGIONS.has(input.region as RiotRegion)) {
    next.region = input.region as RiotRegion;
  }
  if (typeof input.summonerName === 'string') {
    next.summonerName = input.summonerName.trim();
  }
  if (typeof input.primaryRole === 'string' && VALID_ROLES.has(input.primaryRole as Role)) {
    next.primaryRole = input.primaryRole as Role;
  }
  if (typeof input.targetElo === 'string' && input.targetElo.trim()) {
    next.targetElo = input.targetElo.trim();
  }
  if (typeof input.zenMode === 'boolean') {
    next.zenMode = input.zenMode;
  }
  if (typeof input.theme === 'string' && VALID_THEMES.has(input.theme as AppThemeId)) {
    next.theme = input.theme as AppThemeId;
  }
  if (typeof input.animatedBackground === 'boolean') {
    next.animatedBackground = input.animatedBackground;
  }
  if (typeof input.seasonalEffects === 'boolean') {
    next.seasonalEffects = input.seasonalEffects;
  }
  if (Array.isArray(input.championPool)) {
    next.championPool = Array.from(
      new Set(
        input.championPool
          .filter((c): c is string => typeof c === 'string')
          .map((c) => c.trim())
          .filter(Boolean)
      )
    );
  }

  if (input.clearRiotApiKey === true) {
    next.riotApiKey = '';
  } else if (typeof input.riotApiKey === 'string' && input.riotApiKey.trim().length > 0) {
    next.riotApiKey = input.riotApiKey.trim();
  }

  if (input.flashKey === 'D' || input.flashKey === 'F' || input.flashKey === null) {
    next.flashKey = input.flashKey;
  }
  if (typeof input.autoImportOnLock === 'boolean') {
    next.autoImportOnLock = input.autoImportOnLock;
  }
  if (input.importParts && typeof input.importParts === 'object') {
    const parts = input.importParts as Record<string, unknown>;
    if (typeof parts.runes === 'boolean') next.importParts.runes = parts.runes;
    if (typeof parts.spells === 'boolean') next.importParts.spells = parts.spells;
    if (typeof parts.itemSet === 'boolean') next.importParts.itemSet = parts.itemSet;
  }
  if (input.spellsByRole && typeof input.spellsByRole === 'object') {
    for (const [role, pair] of Object.entries(input.spellsByRole as Record<string, unknown>)) {
      if (VALID_ROLES.has(role as Role) && isValidSpellPair(pair)) {
        next.spellsByRole[role as Role] = [pair[0], pair[1]];
      }
    }
  }
  if (input.spellsByChampion && typeof input.spellsByChampion === 'object') {
    for (const [key, pair] of Object.entries(input.spellsByChampion as Record<string, unknown>)) {
      if (!SPELL_CHAMP_KEY_RE.test(key)) continue;
      if (pair === null) {
        delete next.spellsByChampion[key];
      } else if (isValidSpellPair(pair)) {
        next.spellsByChampion[key] = [pair[0], pair[1]];
      }
    }
  }

  if (input.overlay && typeof input.overlay === 'object') {
    const ov = input.overlay as Record<string, unknown>;
    if (typeof ov.enabled === 'boolean') next.overlay.enabled = ov.enabled;
    if (typeof ov.liveBack === 'boolean') next.overlay.liveBack = ov.liveBack;
    if (typeof ov.stayVisible === 'boolean') next.overlay.stayVisible = ov.stayVisible;
    if (typeof ov.tabHudEnabled === 'boolean') next.overlay.tabHudEnabled = ov.tabHudEnabled;
    if (ov.tabHudMode === 'soloq' || ov.tabHudMode === 'team') {
      next.overlay.tabHudMode = ov.tabHudMode;
    }
    if (typeof ov.tabHudScale === 'number' && Number.isFinite(ov.tabHudScale)) {
      next.overlay.tabHudScale = Math.round(Math.max(0.8, Math.min(1.3, ov.tabHudScale)) * 100) / 100;
    }
    if (typeof ov.anchor === 'string' && VALID_OVERLAY_ANCHORS.has(ov.anchor as OverlayAnchor)) {
      next.overlay.anchor = ov.anchor as OverlayAnchor;
    }
    if (typeof ov.hotkey === 'string') {
      const checked = validateOverlayHotkey(ov.hotkey);
      if (checked.ok) next.overlay.hotkey = checked.normalized;
    }
    if (typeof ov.opacity === 'number' && Number.isFinite(ov.opacity)) {
      next.overlay.opacity = Math.max(0.6, Math.min(1, ov.opacity));
    }
    if (typeof ov.scale === 'number' && Number.isFinite(ov.scale)) {
      next.overlay.scale = Math.round(Math.max(0.7, Math.min(1.25, ov.scale)) * 100) / 100;
    }
    if (typeof ov.locked === 'boolean') {
      next.overlay.locked = ov.locked;
    }
    if (typeof ov.autoFocusChampSelect === 'boolean') {
      next.overlay.autoFocusChampSelect = ov.autoFocusChampSelect;
    }
    if (ov.positions && typeof ov.positions === 'object') {
      for (const [displayId, pos] of Object.entries(ov.positions as Record<string, unknown>)) {
        if (!/^[a-zA-Z0-9_-]{1,40}$/.test(displayId)) continue;
        if (!pos || typeof pos !== 'object') continue;
        const p = pos as Record<string, unknown>;
        if (
          typeof p.x === 'number' &&
          Number.isFinite(p.x) &&
          typeof p.y === 'number' &&
          Number.isFinite(p.y)
        ) {
          next.overlay.positions[displayId] = { x: Math.round(p.x), y: Math.round(p.y) };
        }
      }
    }
  }

  return next;
}

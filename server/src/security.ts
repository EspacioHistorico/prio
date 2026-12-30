import type { IncomingMessage } from 'node:http';
import type { Request, Response, NextFunction } from 'express';
import type {
  ApiError,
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
  return ALLOWED_ORIGINS.has(origin.trim());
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

  return next;
}

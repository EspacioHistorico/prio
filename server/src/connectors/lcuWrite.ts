import type { ApiErrorCode } from '../../../shared/types.js';
import { lcuRequest, type LcuCredentials } from './lcu.js';

export type LcuWriteMethod = 'POST' | 'DELETE' | 'PATCH' | 'PUT';

export class LcuWriteError extends Error {
  constructor(
    public readonly code: ApiErrorCode,
    message: string
  ) {
    super(message);
    this.name = 'LcuWriteError';
  }
}

export interface LcuWriteOptions {
  requestFn?: typeof lcuRequest;
  verifiedPrioPageId?: number;
  verifiedPrioPageName?: string;
}

const DELETE_RUNE_PAGE_RE = /^\/lol-perks\/v1\/pages\/(\d+)$/;
const PUT_RUNE_PAGE_RE = /^\/lol-perks\/v1\/pages\/(\d+)$/;
const PUT_ITEM_SETS_RE = /^\/lol-item-sets\/v1\/item-sets\/(\d+)\/sets$/;
const ALLOWED_SELECTION_KEYS = new Set(['spell1Id', 'spell2Id']);
const PATCH_ACTION_RE = /^\/lol-champ-select\/v1\/session\/actions\/(\d+)$/;

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === 'object' && !Array.isArray(val);
}

/**
 * Puerta única de escritura al LCU (SPRINT_2_SPEC.md sección 2.2).
 * Rechaza cualquier método/ruta/cuerpo fuera de la lista blanca oficial de Prio.
 */
export async function lcuWrite<T = unknown>(
  creds: LcuCredentials,
  method: LcuWriteMethod,
  endpoint: string,
  body?: unknown,
  opts?: LcuWriteOptions
): Promise<T> {
  const path = String(endpoint || '').split('?')[0];

  if (method === 'POST' && path === '/lol-perks/v1/pages') {
    if (!isPlainObject(body) || typeof body.name !== 'string' || !body.name.startsWith('Prio - ')) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: solo se permiten páginas de runas cuyo nombre empiece por "Prio - ".'
      );
    }
  } else if (method === 'PUT' && PUT_RUNE_PAGE_RE.test(path)) {
    if (
      !isPlainObject(body) ||
      typeof body.name !== 'string' ||
      !body.name.startsWith('Prio - ') ||
      typeof body.primaryStyleId !== 'number' ||
      typeof body.subStyleId !== 'number' ||
      !Array.isArray(body.selectedPerkIds)
    ) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: PUT de página de runas solo permite páginas válidas "Prio - ".'
      );
    }
  } else if (method === 'DELETE' && DELETE_RUNE_PAGE_RE.test(path)) {
    const match = path.match(DELETE_RUNE_PAGE_RE)!;
    const id = Number(match[1]);
    const verifiedId = opts?.verifiedPrioPageId;
    const verifiedName = opts?.verifiedPrioPageName;
    if (
      typeof verifiedId !== 'number' ||
      verifiedId !== id ||
      typeof verifiedName !== 'string' ||
      !verifiedName.startsWith('Prio - ')
    ) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: solo se pueden borrar páginas verificadas como propiedad de Prio.'
      );
    }
  } else if (method === 'PATCH' && path === '/lol-champ-select/v1/session/my-selection') {
    if (!isPlainObject(body)) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: cuerpo inválido para actualizar hechizos.'
      );
    }
    const keys = Object.keys(body);
    if (keys.length === 0 || keys.some((k) => !ALLOWED_SELECTION_KEYS.has(k))) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: my-selection solo acepta spell1Id y spell2Id.'
      );
    }
    for (const k of keys) {
      const v = body[k];
      if (typeof v !== 'number' || !Number.isInteger(v) || v <= 0) {
        throw new LcuWriteError(
          'FORBIDDEN',
          `Escritura bloqueada: ${k} debe ser un entero positivo.`
        );
      }
    }
  } else if (method === 'PATCH' && PATCH_ACTION_RE.test(path)) {
    // Solo se permite MARCAR (hover) un campeón en la acción propia.
    // Nunca se acepta `completed`: bloquear/banear sigue siendo un clic del jugador en LoL.
    const keys = isPlainObject(body) ? Object.keys(body) : [];
    const championId = isPlainObject(body) ? body.championId : undefined;
    if (
      keys.length !== 1 ||
      keys[0] !== 'championId' ||
      typeof championId !== 'number' ||
      !Number.isInteger(championId) ||
      championId <= 0
    ) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: las acciones de Champ Select solo aceptan { championId } para marcar un campeón. Confirmar lo hace el jugador en LoL.'
      );
    }
  } else if (method === 'PUT' && PUT_ITEM_SETS_RE.test(path)) {
    if (
      !isPlainObject(body) ||
      !Array.isArray(body.itemSets) ||
      body.accountId === undefined ||
      body.timestamp === undefined
    ) {
      throw new LcuWriteError(
        'FORBIDDEN',
        'Escritura bloqueada: estructura inválida al guardar sets de ítems.'
      );
    }
  } else {
    throw new LcuWriteError(
      'FORBIDDEN',
      `Escritura bloqueada fuera de la lista blanca: ${method} ${path}`
    );
  }

  const req = opts?.requestFn ?? lcuRequest;
  return req<T>(creds, method, path, body);
}

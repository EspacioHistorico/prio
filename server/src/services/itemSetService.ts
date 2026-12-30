import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { PartResult } from '../../../shared/types.js';
import { getDataDir } from '../config.js';
import { lcuRequest, readLockfile, type LcuCredentials } from '../connectors/lcu.js';
import { lcuWrite } from '../connectors/lcuWrite.js';
import type { LcuItemSet, LcuItemSetsPayload } from '../engines/itemSetBuilder.js';

export function validateItemSetsPayload(raw: unknown): raw is LcuItemSetsPayload {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  return (
    Array.isArray(obj.itemSets) &&
    obj.accountId !== undefined &&
    obj.accountId !== null &&
    obj.timestamp !== undefined &&
    obj.timestamp !== null
  );
}

export function isOwnedPrioSet(set: Record<string, unknown>, prioUid: string): boolean {
  if (!prioUid) return false;
  return (
    set.uid === prioUid &&
    typeof set.title === 'string' &&
    set.title.startsWith('Prio - ')
  );
}

export function mergeItemSets(
  existingSets: Record<string, unknown>[],
  prioSet: LcuItemSet | null,
  prioUid: string
): Record<string, unknown>[] {
  const foreign = existingSets.filter((s) => !isOwnedPrioSet(s, prioUid));
  if (!prioSet) return foreign;
  return [...foreign, prioSet as unknown as Record<string, unknown>];
}

export function verifyForeignSetsPreserved(
  beforeSets: Record<string, unknown>[],
  afterSets: Record<string, unknown>[],
  prioUid: string
): boolean {
  const foreignBefore = beforeSets.filter((s) => !isOwnedPrioSet(s, prioUid));
  for (const orig of foreignBefore) {
    const uid = orig.uid;
    const match = afterSets.find((candidate) => candidate.uid === uid);
    if (!match) return false;
    if (JSON.stringify(match) !== JSON.stringify(orig)) return false;
  }
  return true;
}

function getBackupsDir(): string {
  return path.join(getDataDir(), 'backups');
}

function accountHash(summonerId: number): string {
  return crypto.createHash('sha256').update(String(summonerId)).digest('hex').slice(0, 12);
}

export function writeItemSetsBackup(
  summonerId: number,
  payload: LcuItemSetsPayload
): string {
  const dir = getBackupsDir();
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const hash = accountHash(summonerId);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const filePath = path.join(dir, `item-sets-${hash}-${stamp}-${process.hrtime.bigint().toString().slice(-6)}.json`);
  const tmpPath = `${filePath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
  fs.renameSync(tmpPath, filePath);

  // Conservar SIEMPRE el primero (más antiguo) y los 5 más recientes
  const prefix = `item-sets-${hash}-`;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort();
  if (files.length > 6) {
    const first = files[0];
    const lastFive = new Set(files.slice(-5));
    for (const f of files) {
      if (f === first || lastFive.has(f)) continue;
      try {
        fs.unlinkSync(path.join(dir, f));
      } catch {
        // No bloquear flujo
      }
    }
  }

  return filePath;
}

export function findLatestItemSetsBackup(summonerId: number): LcuItemSetsPayload | null {
  const dir = getBackupsDir();
  if (!fs.existsSync(dir)) return null;
  const prefix = `item-sets-${accountHash(summonerId)}-`;
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.startsWith(prefix) && f.endsWith('.json'))
    .sort();
  if (files.length === 0) return null;
  const latestPath = path.join(dir, files[files.length - 1]);
  try {
    const parsed = JSON.parse(fs.readFileSync(latestPath, 'utf8'));
    return validateItemSetsPayload(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export interface ItemSetServiceDeps {
  readLockfileFn?: (installPath: string) => LcuCredentials | null;
  requestFn?: typeof lcuRequest;
}

export class ItemSetService {
  private queue: Promise<unknown> = Promise.resolve();
  private readonly readLockfileFn: (installPath: string) => LcuCredentials | null;
  private readonly requestFn: typeof lcuRequest;

  constructor(deps: ItemSetServiceDeps = {}) {
    this.readLockfileFn = deps.readLockfileFn ?? readLockfile;
    this.requestFn = deps.requestFn ?? lcuRequest;
  }

  private enqueue<T>(fn: () => Promise<T>): Promise<T> {
    const next = this.queue.then(fn, fn);
    this.queue = next.then(
      () => undefined,
      () => undefined
    );
    return next;
  }

  public applyPrioItemSet(params: {
    lolInstallPath: string;
    summonerId: number;
    prioUid: string;
    prioSet: LcuItemSet;
    mapId: number | null;
  }): Promise<PartResult> {
    return this.enqueue(async () => {
      if (params.mapId !== null && params.mapId !== 11) {
        return {
          part: 'itemSet',
          status: 'skipped',
          code: 'UNSUPPORTED_MAP',
          message: 'Los sets de ítems solo se escriben en la Grieta del Invocador.',
        };
      }

      const creds = this.readLockfileFn(params.lolInstallPath);
      if (!creds) {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'LCU_OFFLINE',
          message: 'Cliente de LoL no detectado. Ábrelo para guardar el set en la tienda.',
        };
      }

      const endpoint = `/lol-item-sets/v1/item-sets/${params.summonerId}/sets`;

      // 1) GET actual y 2) Validar antes de tocar nada
      let current: unknown;
      try {
        current = await this.requestFn(creds, 'GET', endpoint);
      } catch (err) {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'ITEM_SETS_UNSAFE',
          message: `No se pudieron leer tus sets de ítems: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      if (!validateItemSetsPayload(current)) {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'ITEM_SETS_UNSAFE',
          message: 'Respuesta inválida de sets de ítems en LoL. Se abortó para proteger tus sets.',
        };
      }

      // 3) Copia de seguridad en data/backups/
      writeItemSetsBackup(params.summonerId, current);

      // 4) Fusionar respetando todos los sets ajenos
      const mergedSets = mergeItemSets(current.itemSets, params.prioSet, params.prioUid);

      // 5) Comprobar antes de enviar
      if (!verifyForeignSetsPreserved(current.itemSets, mergedSets, params.prioUid)) {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'ITEM_SETS_UNSAFE',
          message: 'Verificación previa fallida: no se modificaron tus sets de ítems.',
        };
      }

      const nextPayload: LcuItemSetsPayload = {
        ...current,
        itemSets: mergedSets,
      };

      // 6) PUT y relectura para confirmar
      try {
        await lcuWrite(creds, 'PUT', endpoint, nextPayload, { requestFn: this.requestFn });
      } catch (err) {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'INTERNAL',
          message: `No se pudo guardar el set de Prio: ${err instanceof Error ? err.message : String(err)}`,
        };
      }

      let after: unknown;
      try {
        after = await this.requestFn(creds, 'GET', endpoint);
      } catch {
        return {
          part: 'itemSet',
          status: 'error',
          code: 'ITEM_SETS_UNSAFE',
          message: 'No se pudo reconfirmar tus sets de ítems tras guardar.',
        };
      }

      // 7) Si falta algún set ajeno, restaurar la copia una vez
      if (!validateItemSetsPayload(after) || !verifyForeignSetsPreserved(current.itemSets, after.itemSets, params.prioUid)) {
        try {
          await lcuWrite(creds, 'PUT', endpoint, current, { requestFn: this.requestFn });
        } catch {
          // Informar igualmente
        }
        return {
          part: 'itemSet',
          status: 'error',
          code: 'ITEM_SETS_UNSAFE',
          message: 'Se detectó un cambio inesperado en tus sets. Se restauró tu copia de seguridad.',
        };
      }

      return {
        part: 'itemSet',
        status: 'applied',
        message: `Set "${params.prioSet.title}" guardado en tu tienda.`,
      };
    });
  }

  public removePrioSet(params: {
    lolInstallPath: string;
    summonerId: number;
    prioUid: string;
  }): Promise<{ ok: boolean; message: string }> {
    return this.enqueue(async () => {
      const creds = this.readLockfileFn(params.lolInstallPath);
      if (!creds) {
        return { ok: false, message: 'Abre LoL para quitar el set de Prio.' };
      }
      const endpoint = `/lol-item-sets/v1/item-sets/${params.summonerId}/sets`;
      const current = await this.requestFn(creds, 'GET', endpoint).catch(() => null);
      if (!validateItemSetsPayload(current)) {
        return { ok: false, message: 'No se pudo validar tu lista actual de sets.' };
      }
      writeItemSetsBackup(params.summonerId, current);
      const filtered = mergeItemSets(current.itemSets, null, params.prioUid);
      if (!verifyForeignSetsPreserved(current.itemSets, filtered, params.prioUid)) {
        return { ok: false, message: 'Verificación fallida; no se modificaron tus sets.' };
      }
      await lcuWrite(
        creds,
        'PUT',
        endpoint,
        { ...current, itemSets: filtered },
        { requestFn: this.requestFn }
      );
      return { ok: true, message: 'Se quitó el set de Prio. Tus demás sets siguen intactos.' };
    });
  }

  public restoreLatestBackup(params: {
    lolInstallPath: string;
    summonerId: number;
  }): Promise<{ ok: boolean; message: string }> {
    return this.enqueue(async () => {
      const backup = findLatestItemSetsBackup(params.summonerId);
      if (!backup) {
        return { ok: false, message: 'No hay copias de seguridad de sets de ítems guardadas.' };
      }
      const creds = this.readLockfileFn(params.lolInstallPath);
      if (!creds) {
        return { ok: false, message: 'Abre LoL para restaurar tus sets de ítems.' };
      }
      const endpoint = `/lol-item-sets/v1/item-sets/${params.summonerId}/sets`;
      await lcuWrite(creds, 'PUT', endpoint, backup, { requestFn: this.requestFn });
      return { ok: true, message: 'Se restauró tu última copia de seguridad de sets de ítems.' };
    });
  }
}

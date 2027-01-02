import type {
  ApiErrorCode,
  FlashKey,
  PartResult,
  Role,
  UserConfig,
} from '../../../shared/types.js';
import {
  lcuRequest,
  readLockfile,
  type LcuCredentials,
  type RawChampSelectSession,
} from '../connectors/lcu.js';
import { lcuWrite } from '../connectors/lcuWrite.js';
import { getPatchVersion } from '../ddragon.js';

export interface SpellMeta {
  id: number;
  name: string;
  summonerLevel: number;
  iconFile: string;
}

export const CLASSIC_SPELLS: Record<number, SpellMeta> = {
  1: { id: 1, name: 'Purificación', summonerLevel: 9, iconFile: 'SummonerBoost.png' },
  3: { id: 3, name: 'Extenuación', summonerLevel: 4, iconFile: 'SummonerExhaust.png' },
  4: { id: 4, name: 'Destello', summonerLevel: 7, iconFile: 'SummonerFlash.png' },
  6: { id: 6, name: 'Fantasma', summonerLevel: 1, iconFile: 'SummonerHaste.png' },
  7: { id: 7, name: 'Curación', summonerLevel: 1, iconFile: 'SummonerHeal.png' },
  11: { id: 11, name: 'Castigo', summonerLevel: 3, iconFile: 'SummonerSmite.png' },
  12: { id: 12, name: 'Teleportación', summonerLevel: 7, iconFile: 'SummonerTeleport.png' },
  14: { id: 14, name: 'Ignición', summonerLevel: 9, iconFile: 'SummonerDot.png' },
  21: { id: 21, name: 'Barrera', summonerLevel: 4, iconFile: 'SummonerBarrier.png' },
};

export const ALTERNATIVE_SPELLS_BY_ROLE: Record<Role, [number, number][]> = {
  TOP: [[4, 14]],
  JUNGLE: [[6, 11]],
  MIDDLE: [[4, 12]],
  BOTTOM: [[4, 7]],
  UTILITY: [[4, 3]],
};

export function isClassicSpellId(id: number): boolean {
  return Boolean(CLASSIC_SPELLS[id]);
}

export function getSpellInfo(id: number): SpellMeta | null {
  return CLASSIC_SPELLS[id] ?? null;
}

export function getSpellIconUrl(id: number, patch: string = getPatchVersion()): string {
  const meta = CLASSIC_SPELLS[id];
  if (!meta) return '';
  return `https://ddragon.leagueoflegends.com/cdn/${patch}/img/spell/${meta.iconFile}`;
}

const NON_SMITE_DEFAULT_BY_ROLE: Record<Exclude<Role, 'JUNGLE'>, number> = {
  TOP: 12,
  MIDDLE: 14,
  BOTTOM: 21,
  UTILITY: 14,
};

export function sanitizeRoleSpellPair(pair: [number, number], role: Role): [number, number] {
  const [a, b] = pair;
  if (role === 'JUNGLE') {
    if (a === 11 || b === 11) return [a, b];
    if (a === 4 || b === 4) return [4, 11];
    return [a, 11];
  }
  if (a !== 11 && b !== 11) return [a, b];
  const other = a === 11 ? b : a;
  const preferred = NON_SMITE_DEFAULT_BY_ROLE[role];
  const replacement = preferred !== other ? preferred : other === 12 ? 14 : 12;
  return a === 11 ? [replacement, b] : [a, replacement];
}

export function chooseSpellPair(
  championId: number,
  role: Role,
  config: Pick<UserConfig, 'spellsByChampion' | 'spellsByRole'>
): [number, number] {
  const byChamp = config.spellsByChampion?.[`${championId}:${role}`];
  if (
    Array.isArray(byChamp) &&
    byChamp.length === 2 &&
    byChamp[0] !== byChamp[1] &&
    isClassicSpellId(byChamp[0]) &&
    isClassicSpellId(byChamp[1])
  ) {
    return sanitizeRoleSpellPair([byChamp[0], byChamp[1]], role);
  }
  const byRole = config.spellsByRole?.[role];
  if (
    Array.isArray(byRole) &&
    byRole.length === 2 &&
    byRole[0] !== byRole[1] &&
    isClassicSpellId(byRole[0]) &&
    isClassicSpellId(byRole[1])
  ) {
    return sanitizeRoleSpellPair([byRole[0], byRole[1]], role);
  }
  return role === 'JUNGLE' ? [4, 11] : role === 'TOP' ? [4, 12] : role === 'BOTTOM' ? [4, 21] : [4, 14];
}

const CLEANSE_MATCHUPS = new Set([
  'lux', 'morgana', 'lissandra', 'twistedfate', 'ahri', 'syndra', 'veigar', 'ashe', 'vex', 'annie',
]);

export const CHAMPION_DEFAULT_SPELLS: Record<
  number,
  Partial<Record<Role, { pair: [number, number]; reason: string }>>
> = {
  17: { TOP: { pair: [4, 14], reason: 'Ignición + Destello maximiza tu presión y kills en Top (meta 26.24).' } },
  86: { TOP: { pair: [4, 14], reason: 'Ignición + Destello asegura la ejecución con Q + E + R.' } },
  240: { TOP: { pair: [4, 14], reason: 'Ignición + Destello potencia tu all-in temprano al nivel 3.' } },
  875: { TOP: { pair: [4, 14], reason: 'Ignición + Destello aumenta tu letalidad en peleas cuerpo a cuerpo.' } },
  58: { TOP: { pair: [4, 14], reason: 'Ignición + Destello asegura presión de asesinato desde nivel 3.' } },
  92: { TOP: { pair: [4, 14], reason: 'Ignición + Destello potencia tu combo todo-adentro al nivel 6.' } },
  80: { TOP: { pair: [4, 14], reason: 'Ignición + Destello maximiza tu ventaja en early game.' } },
  133: { TOP: { pair: [4, 14], reason: 'Ignición + Destello castiga líneas rivales y asegura kills.' } },
  122: { TOP: { pair: [4, 6], reason: 'Fantasma + Destello es el estándar de Darius para alcanzar objetivos en peleas.' } },
  23: { TOP: { pair: [4, 6], reason: 'Fantasma + Destello te permite perseguir durante toda tu definitiva.' } },
  27: { TOP: { pair: [4, 6], reason: 'Fantasma + Destello potencia tu velocidad de flanqueo y proxy.' } },
  2: { TOP: { pair: [4, 6], reason: 'Fantasma + Destello hace imparable tu persecución con R.' } },
  120: { JUNGLE: { pair: [6, 11], reason: 'Fantasma + Castigo escala el daño y velocidad de Hecarim.' } },
  99: {
    MIDDLE: { pair: [4, 21], reason: 'Barrera + Destello protege tu línea de rango en Mid.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello asegura presión de asesinato 2v2 en Support.' },
  },
  63: {
    MIDDLE: { pair: [4, 12], reason: 'Teleportación + Destello te da ritmo de oleadas en Mid.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello potencia tu burst de soporte en bot.' },
  },
  25: {
    MIDDLE: { pair: [4, 12], reason: 'Teleportación + Destello para controlar línea y rotar.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello maximiza tu kill pressure con Q+W.' },
  },
  101: {
    MIDDLE: { pair: [4, 21], reason: 'Barrera + Destello te mantiene seguro jugando desde rango.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello asegura bajas en línea inferior.' },
  },
  143: {
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello domina intercambios 2v2 en bot.' },
  },
  161: {
    MIDDLE: { pair: [4, 21], reason: 'Barrera + Destello frente a asesinos y burst en Mid.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello potencia tu daño real en Soporte.' },
  },
  147: {
    MIDDLE: { pair: [4, 12], reason: 'Teleportación + Destello para escalar y agrupar.' },
    UTILITY: { pair: [4, 3], reason: 'Extenuación + Destello protege al tirador en peleas cortas.' },
  },
  43: {
    MIDDLE: { pair: [4, 12], reason: 'Teleportación + Destello para moverte por el mapa.' },
    UTILITY: { pair: [4, 14], reason: 'Ignición + Destello maximiza tu dominio temprano en bot.' },
  },
};

const SUPPORT_EXHAUST_THREATS = new Set([
  'zed', 'fizz', 'katarina', 'samira', 'tristana', 'yasuo', 'yone', 'pyke',
  'nautilus', 'leona', 'lucian', 'draven', 'kaisa', 'talon', 'rengar', 'khazix',
]);

export function chooseMatchupSpellPair(params: {
  championId: number;
  role: Role;
  config: Pick<UserConfig, 'spellsByChampion' | 'spellsByRole'>;
  enemyMeta?: { name: string; id?: string; archetype?: string; tags?: string[] } | null;
}): { pair: [number, number]; reason: string } {
  const { championId, role, config, enemyMeta } = params;
  const userOverride = config.spellsByChampion?.[`${championId}:${role}`];
  const hasExplicitUserOverride =
    Array.isArray(userOverride) &&
    userOverride.length === 2 &&
    userOverride[0] !== userOverride[1] &&
    isClassicSpellId(userOverride[0]) &&
    isClassicSpellId(userOverride[1]);
  const basePair = chooseSpellPair(championId, role, config);
  const champDefault = CHAMPION_DEFAULT_SPELLS[championId]?.[role];

  if (role === 'JUNGLE') {
    if (hasExplicitUserOverride) {
      return {
        pair: sanitizeRoleSpellPair([userOverride[0], userOverride[1]], 'JUNGLE'),
        reason: 'Preferencia guardada de Jungla con Castigo obligatorio.',
      };
    }
    if (champDefault) {
      return {
        pair: sanitizeRoleSpellPair(champDefault.pair, 'JUNGLE'),
        reason: champDefault.reason,
      };
    }
    return {
      pair: sanitizeRoleSpellPair([4, 11], 'JUNGLE'),
      reason: 'Castigo obligatorio en Jungla (respetando tu tecla de Destello).',
    };
  }

  if (hasExplicitUserOverride) {
    return {
      pair: basePair,
      reason: 'Tu preferencia guardada para este campeón.',
    };
  }

  if (enemyMeta) {
    const tags = enemyMeta.tags || [];
    const eNorm = (enemyMeta.id || enemyMeta.name || '').toLowerCase().replace(/[^a-z0-9]/g, '');

    if (tags.includes('heavyHeal') && (role === 'TOP' || role === 'MIDDLE' || role === 'UTILITY')) {
      return {
        pair: sanitizeRoleSpellPair([4, 14], role),
        reason: `Ignición corta la curación de ${enemyMeta.name} en trades largos.`,
      };
    }

    if (role === 'MIDDLE' && CLEANSE_MATCHUPS.has(eNorm)) {
      return {
        pair: sanitizeRoleSpellPair([4, 1], role),
        reason: `Purificación te libera del control de masas clave de ${enemyMeta.name}.`,
      };
    }

    if (
      (enemyMeta.archetype === 'assassin' || tags.includes('assassin')) &&
      role === 'MIDDLE'
    ) {
      return {
        pair: sanitizeRoleSpellPair([4, 21], role),
        reason: `Barrera absorbe el burst rápido de ${enemyMeta.name}.`,
      };
    }

    if (
      (enemyMeta.archetype === 'assassin' ||
        tags.includes('assassin') ||
        tags.includes('dive') ||
        SUPPORT_EXHAUST_THREATS.has(eNorm)) &&
      role === 'UTILITY'
    ) {
      return {
        pair: sanitizeRoleSpellPair([4, 3], role),
        reason: `Extenuación corta el all-in de ${enemyMeta.name}.`,
      };
    }

    if (
      (enemyMeta.archetype === 'assassin' || tags.includes('dive')) &&
      role === 'BOTTOM'
    ) {
      return {
        pair: sanitizeRoleSpellPair([4, 21], role),
        reason: `Barrera mejora tu supervivencia contra ${enemyMeta.name}.`,
      };
    }
  }

  if (champDefault) {
    return {
      pair: sanitizeRoleSpellPair(champDefault.pair, role),
      reason: champDefault.reason,
    };
  }

  return {
    pair: basePair,
    reason: enemyMeta
      ? `Hechizos estándar de ${role} contra ${enemyMeta.name}.`
      : `Hechizos recomendados para ${role}.`,
  };
}

export type ResolveSpellsResult =
  | {
      ok: true;
      spell1Id: number; // D
      spell2Id: number; // F
      unchanged: boolean;
      warning?: string;
    }
  | {
      ok: false;
      code: ApiErrorCode;
      message: string;
    };

export function resolveSpells(params: {
  desiredPair: [number, number];
  flashKey: FlashKey;
  currentSpells: { d: number; f: number } | null;
  role: Role;
  summonerLevel?: number;
}): ResolveSpellsResult {
  const { desiredPair, flashKey, currentSpells, role, summonerLevel } = params;

  if (flashKey !== 'D' && flashKey !== 'F') {
    return {
      ok: false,
      code: 'FLASH_KEY_REQUIRED',
      message: '¿En qué tecla usas Destello? Elige D o F para importar hechizos.',
    };
  }

  const [a, b] = desiredPair;
  if (!isClassicSpellId(a) || !isClassicSpellId(b) || a === b) {
    return {
      ok: false,
      code: 'INVALID_INPUT',
      message: 'Pareja de hechizos inválida para la Grieta del Invocador.',
    };
  }

  if (typeof summonerLevel === 'number') {
    for (const id of [a, b]) {
      const meta = CLASSIC_SPELLS[id];
      if (summonerLevel < meta.summonerLevel) {
        return {
          ok: false,
          code: 'INVALID_INPUT',
          message: `Tu nivel (${summonerLevel}) aún no desbloquea ${meta.name} (nivel ${meta.summonerLevel}).`,
        };
      }
    }
  }

  let spell1Id: number;
  let spell2Id: number;

  if (a === 4 || b === 4) {
    const other = a === 4 ? b : a;
    if (flashKey === 'D') {
      spell1Id = 4;
      spell2Id = other;
    } else {
      spell1Id = other;
      spell2Id = 4;
    }
  } else {
    // Sin Destello: conservar la tecla de cualquier hechizo que ya esté puesto
    if (currentSpells?.d === a) {
      spell1Id = a;
      spell2Id = b;
    } else if (currentSpells?.d === b) {
      spell1Id = b;
      spell2Id = a;
    } else if (currentSpells?.f === a) {
      spell1Id = b;
      spell2Id = a;
    } else if (currentSpells?.f === b) {
      spell1Id = a;
      spell2Id = b;
    } else {
      spell1Id = a;
      spell2Id = b;
    }
  }

  const unchanged =
    currentSpells !== null &&
    currentSpells.d === spell1Id &&
    currentSpells.f === spell2Id;

  const warning =
    role === 'JUNGLE' && spell1Id !== 11 && spell2Id !== 11
      ? 'Vas en jungla sin Castigo.'
      : undefined;

  return { ok: true, spell1Id, spell2Id, unchanged, warning };
}

export interface ImportSpellsDeps {
  creds?: LcuCredentials | null;
  requestFn?: typeof lcuRequest;
}

export async function importSpellsToLcu(
  lolInstallPath: string,
  params: {
    desiredPair: [number, number];
    flashKey: FlashKey;
    currentSpells: { d: number; f: number } | null;
    role: Role;
    mapId: number | null;
    summonerLevel?: number;
  },
  deps?: ImportSpellsDeps
): Promise<PartResult> {
  if (params.mapId !== null && params.mapId !== 11) {
    return {
      part: 'spells',
      status: 'skipped',
      code: 'UNSUPPORTED_MAP',
      message: 'Los hechizos solo se importan en la Grieta del Invocador.',
    };
  }

  const resolved = resolveSpells({
    desiredPair: params.desiredPair,
    flashKey: params.flashKey,
    currentSpells: params.currentSpells,
    role: params.role,
    summonerLevel: params.summonerLevel,
  });

  if (!resolved.ok) {
    return {
      part: 'spells',
      status: 'error',
      code: resolved.code,
      message: resolved.message,
    };
  }

  if (resolved.unchanged) {
    return {
      part: 'spells',
      status: 'unchanged',
      message: resolved.warning ? `Sin cambios · ${resolved.warning}` : 'Sin cambios',
    };
  }

  const creds = deps && 'creds' in deps ? deps.creds : readLockfile(lolInstallPath);
  if (!creds) {
    return {
      part: 'spells',
      status: 'error',
      code: 'LCU_OFFLINE',
      message: 'Cliente de LoL no detectado. Ábrelo para cambiar hechizos.',
    };
  }

  const req = deps?.requestFn ?? lcuRequest;

  try {
    await lcuWrite(
      creds,
      'PATCH',
      '/lol-champ-select/v1/session/my-selection',
      {
        spell1Id: resolved.spell1Id,
        spell2Id: resolved.spell2Id,
      },
      { requestFn: req }
    );
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const closed = raw.includes('404') || raw.toLowerCase().includes('not in champ select');
    return {
      part: 'spells',
      status: 'error',
      code: closed ? 'NOT_IN_CHAMP_SELECT' : 'INTERNAL',
      message: closed
        ? 'Champ Select ya cerró; cámbialos a mano la próxima vez.'
        : raw,
    };
  }

  // Confirmar releyendo la sesión
  try {
    const session = await req<RawChampSelectSession>(
      creds,
      'GET',
      '/lol-champ-select/v1/session'
    );
    const me = session?.myTeam?.find((m) => m.cellId === session.localPlayerCellId);
    if (me && (me.spell1Id !== resolved.spell1Id || me.spell2Id !== resolved.spell2Id)) {
      return {
        part: 'spells',
        status: 'error',
        code: 'INTERNAL',
        message: 'LoL no confirmó el cambio de hechizos. Revísalos antes de entrar.',
      };
    }
  } catch {
    // Si cerró justo tras PATCH, no lanzar excepción
  }

  const dName = CLASSIC_SPELLS[resolved.spell1Id]?.name ?? String(resolved.spell1Id);
  const fName = CLASSIC_SPELLS[resolved.spell2Id]?.name ?? String(resolved.spell2Id);
  const baseMsg = `Hechizos listos: D ${dName} · F ${fName}`;
  return {
    part: 'spells',
    status: 'applied',
    message: resolved.warning ? `${baseMsg} · ${resolved.warning}` : baseMsg,
  };
}

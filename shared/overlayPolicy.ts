import type { ClientPhase } from './types.js';

/**
 * Permite desactivar el Nivel 2 (datos en vivo en el overlay) en compilación pública
 * sin reescribir la interfaz ni la lógica de negocio.
 */
export const OVERLAY_LIVE_ALLOWED = true;

const GAME_PHASES = new Set<ClientPhase>(['GameStart', 'InProgress', 'Reconnect']);
const MODIFIER_MAP: Record<string, 'Alt' | 'Control' | 'Shift'> = {
  alt: 'Alt',
  ctrl: 'Control',
  control: 'Control',
  shift: 'Shift',
};
const FORBIDDEN_ALT_KEYS = new Set([
  'Q', 'W', 'E', 'R', 'D', 'F', 'V',
  '1', '2', '3', '4', '5', '6', '7',
]);
const VALID_MAIN_KEY_RE = /^(?:[A-Z]|[0-9]|F(?:[1-9]|1[0-2]))$/;

export function validateOverlayHotkey(
  raw: string
): { ok: true; normalized: string } | { ok: false; reason: string } {
  const parts = String(raw || '')
    .split('+')
    .map((p) => p.trim())
    .filter(Boolean);

  if (parts.length < 2) {
    return { ok: false, reason: 'Incluye un modificador (Alt, Ctrl o Shift) más una tecla.' };
  }

  const modifiers: ('Alt' | 'Control' | 'Shift')[] = [];
  let mainKey: string | null = null;

  for (const part of parts) {
    const mod = MODIFIER_MAP[part.toLowerCase()];
    if (mod) {
      if (!modifiers.includes(mod)) modifiers.push(mod);
      continue;
    }
    const upper = part.toUpperCase();
    if (mainKey !== null || !VALID_MAIN_KEY_RE.test(upper)) {
      return { ok: false, reason: `Tecla inválida en el atajo: "${part}".` };
    }
    mainKey = upper;
  }

  if (modifiers.length === 0 || !mainKey) {
    return { ok: false, reason: 'El atajo debe tener al menos un modificador y una tecla.' };
  }

  if (modifiers.includes('Alt') && FORBIDDEN_ALT_KEYS.has(mainKey)) {
    return {
      ok: false,
      reason: `Alt+${mainKey} ya lo usa LoL. Elige otra combinación (ej. Alt+P o Alt+Z).`,
    };
  }

  return { ok: true, normalized: [...modifiers, mainKey].join('+') };
}

export function isOverlayGamePhase(phase: ClientPhase): boolean {
  return GAME_PHASES.has(phase);
}

export function computeOverlayVisibility(params: {
  enabled: boolean;
  phase: ClientPhase;
  gameTimeSec: number;
  manualOverride: boolean | null;
}): boolean {
  if (!params.enabled) return false;
  if (!isOverlayGamePhase(params.phase)) return false;
  if (params.manualOverride !== null) return params.manualOverride;
  return params.phase === 'GameStart' || params.gameTimeSec < 90;
}

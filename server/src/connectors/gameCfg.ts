import fs from 'node:fs';
import path from 'node:path';
import type { OverlayHint } from '../../../shared/types.js';

/**
 * Lee (solo lectura) el WindowMode de Config/game.cfg en LoL.
 * 0 = Pantalla completa, 1 = Ventana, 2 = Sin bordes.
 */
export function readLolWindowMode(lolInstallPath: string): OverlayHint {
  if (!lolInstallPath) return { windowMode: null, needsBorderless: false };
  const cfgPath = path.join(lolInstallPath, 'Config', 'game.cfg');
  try {
    if (!fs.existsSync(cfgPath)) {
      return { windowMode: null, needsBorderless: false };
    }
    const content = fs.readFileSync(cfgPath, 'utf8');
    const match = content.match(/^WindowMode\s*=\s*(\d+)/m);
    if (!match) return { windowMode: null, needsBorderless: false };
    const windowMode = Number(match[1]);
    return {
      windowMode,
      needsBorderless: windowMode !== 2,
    };
  } catch {
    return { windowMode: null, needsBorderless: false };
  }
}

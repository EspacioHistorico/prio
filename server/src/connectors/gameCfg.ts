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

/**
 * Activa de forma segura el modo "Sin bordes" (WindowMode=2) en Config/game.cfg.
 * Crea un respaldo único Config/game.cfg.prio-backup (sin sobrescribir si ya existe)
 * y escribe de forma atómica con archivo temporal + rename.
 */
export function enableLolBorderlessMode(lolInstallPath: string): {
  ok: boolean;
  message: string;
  hint: OverlayHint;
  backupPath?: string;
} {
  if (!lolInstallPath || !lolInstallPath.trim()) {
    return {
      ok: false,
      message: 'No está configurada la ruta de instalación de League of Legends.',
      hint: { windowMode: null, needsBorderless: false },
    };
  }

  const cfgDir = path.join(lolInstallPath, 'Config');
  const cfgPath = path.join(cfgDir, 'game.cfg');
  const backupPath = path.join(cfgDir, 'game.cfg.prio-backup');

  if (!fs.existsSync(cfgPath)) {
    return {
      ok: false,
      message: 'No se encontró Config/game.cfg. Abre League of Legends al menos una vez primero.',
      hint: { windowMode: null, needsBorderless: false },
    };
  }

  try {
    const content = fs.readFileSync(cfgPath, 'utf8');

    // Respaldo único para permitir revertir si el usuario lo desea
    if (!fs.existsSync(backupPath)) {
      fs.copyFileSync(cfgPath, backupPath);
    }

    let nextContent: string;
    if (/^WindowMode\s*=\s*\d+/m.test(content)) {
      nextContent = content.replace(/^WindowMode\s*=\s*\d+/m, 'WindowMode=2');
    } else if (/^\[General\]\s*$/m.test(content)) {
      nextContent = content.replace(/^\[General\]\s*$/m, (m) => `${m}\nWindowMode=2`);
    } else {
      const sep = content.endsWith('\n') || content.length === 0 ? '' : '\n';
      nextContent = `${content}${sep}\n[General]\nWindowMode=2\n`;
    }

    const tmpPath = `${cfgPath}.prio-tmp-${process.pid}`;
    fs.writeFileSync(tmpPath, nextContent, 'utf8');
    fs.renameSync(tmpPath, cfgPath);

    return {
      ok: true,
      message: 'Modo Sin bordes activado en game.cfg (respaldo guardado).',
      hint: readLolWindowMode(lolInstallPath),
      backupPath,
    };
  } catch (err) {
    return {
      ok: false,
      message: `No se pudo actualizar game.cfg: ${err instanceof Error ? err.message : 'error de acceso'}.`,
      hint: readLolWindowMode(lolInstallPath),
    };
  }
}

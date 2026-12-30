import fs from 'node:fs';
import path from 'node:path';

export interface WindowBounds {
  x?: number;
  y?: number;
  width: number;
  height: number;
}

export interface PersistedDesktopState extends WindowBounds {
  trayNoticeShown?: boolean;
  firstImportPrompted?: boolean;
}

export interface DisplayWorkArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

const DEFAULT_WIDTH = 1100;
const DEFAULT_HEIGHT = 760;

export function loadDesktopState(filePath: string): PersistedDesktopState {
  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, 'utf8')) as Partial<PersistedDesktopState>;
      return {
        x: typeof parsed.x === 'number' ? parsed.x : undefined,
        y: typeof parsed.y === 'number' ? parsed.y : undefined,
        width:
          typeof parsed.width === 'number' && parsed.width >= 420
            ? Math.round(parsed.width)
            : DEFAULT_WIDTH,
        height:
          typeof parsed.height === 'number' && parsed.height >= 600
            ? Math.round(parsed.height)
            : DEFAULT_HEIGHT,
        trayNoticeShown: Boolean(parsed.trayNoticeShown),
        firstImportPrompted: Boolean(parsed.firstImportPrompted),
      };
    }
  } catch {
    // Usar valores por defecto
  }
  return { width: DEFAULT_WIDTH, height: DEFAULT_HEIGHT };
}

export function saveDesktopState(filePath: string, state: PersistedDesktopState): void {
  try {
    const dir = path.dirname(filePath);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    fs.renameSync(tmp, filePath);
  } catch {
    // No bloquear cierre
  }
}

export function ensureOnScreen(bounds: WindowBounds, workAreas: DisplayWorkArea[]): WindowBounds {
  const width = Math.max(420, Math.round(bounds.width || DEFAULT_WIDTH));
  const height = Math.max(600, Math.round(bounds.height || DEFAULT_HEIGHT));

  if (typeof bounds.x !== 'number' || typeof bounds.y !== 'number') {
    return { width, height };
  }

  const visible = workAreas.some((area) => {
    const overlapX = Math.min(bounds.x! + width, area.x + area.width) - Math.max(bounds.x!, area.x);
    const overlapY = Math.min(bounds.y! + height, area.y + area.height) - Math.max(bounds.y!, area.y);
    return overlapX >= 100 && overlapY >= 100;
  });

  return visible ? { x: bounds.x, y: bounds.y, width, height } : { width, height };
}

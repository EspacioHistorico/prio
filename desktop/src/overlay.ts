import { BrowserWindow, globalShortcut, screen } from 'electron';
import {
  computeOverlayVisibility,
  isOverlayGamePhase,
  resolveOverlayAnchorBounds,
  validateOverlayHotkey,
} from '../../shared/overlayPolicy.js';
import type { ClientPhase, OverlayConfig } from '../../shared/types.js';
import { PRIO_URL } from './serverHost.js';

export const OVERLAY_WIDTH = 276;
export const OVERLAY_HEIGHT = 126;

interface OverlaySnapshotBrief {
  phase: ClientPhase;
  enabled: boolean;
  gameTimeSec: number;
  hotkey?: string;
  positions?: Record<string, { x: number; y: number }>;
}

export class OverlayController {
  private win: BrowserWindow | null = null;
  private isPositioning = false;
  private isDragging = false;
  private isHeaderHovered = false;
  private isTabHeld = false;
  private dragTimer: ReturnType<typeof setInterval> | null = null;
  private dragStartCursor = { x: 0, y: 0 };
  private dragStartBounds = { x: 0, y: 0, width: 0, height: 0 };
  private registeredHotkey: string | null = null;
  private hotkeyError: string | null = null;
  private manualOverride: boolean | null = null;
  private currentPhase: ClientPhase = 'Disconnected';
  private gameTimeSec = 0;
  private positionSavedAt = 0;
  private overlayConfig: OverlayConfig = {
    enabled: false,
    liveBack: false,
    stayVisible: false,
    tabHudEnabled: true,
    tabHudMode: 'soloq',
    tabHudScale: 1.05,
    anchor: 'top-left',
    hotkey: 'Alt+P',
    opacity: 0.92,
    scale: 0.88,
    locked: false,
    autoFocusChampSelect: true,
    positions: {},
  };
  private pollTimer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly preloadPath: string) {}

  public start(): void {
    if (this.pollTimer) return;
    void this.syncFromServer();
    this.pollTimer = setInterval(() => {
      void this.syncFromServer();
    }, 1000);
  }

  public stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    this.isTabHeld = false;
    this.unregisterHotkey();
    this.destroyWindow();
  }

  public getStatus(): {
    visible: boolean;
    positioning: boolean;
    hotkey: string;
    hotkeyError: string | null;
    phase: ClientPhase;
  } {
    return {
      visible: Boolean(this.win && !this.win.isDestroyed() && this.win.isVisible()),
      positioning: this.isPositioning,
      hotkey: this.overlayConfig.hotkey,
      hotkeyError: this.hotkeyError,
      phase: this.currentPhase,
    };
  }

  private getScaledSize(): { width: number; height: number } {
    const s = Math.max(0.7, Math.min(1.25, this.overlayConfig.scale ?? 0.88));
    return {
      width: Math.round(OVERLAY_WIDTH * s),
      height: Math.round(OVERLAY_HEIGHT * s),
    };
  }

  private resolvePosition(): { x: number; y: number; displayId: string } {
    const primary = screen.getPrimaryDisplay();
    const allDisplays = screen.getAllDisplays();
    const positions = this.overlayConfig.positions || {};
    const anchor = this.overlayConfig.anchor || 'top-left';
    const size = this.getScaledSize();

    if (anchor === 'custom') {
      for (const d of allDisplays) {
        const saved = positions[String(d.id)];
        if (saved) {
          const coords = resolveOverlayAnchorBounds('custom', d.workArea, size, saved);
          return { x: coords.x, y: coords.y, displayId: String(d.id) };
        }
      }
    }

    const coords = resolveOverlayAnchorBounds(anchor, primary.workArea, size);
    return { x: coords.x, y: coords.y, displayId: String(primary.id) };
  }

  private clearDragTimer(): void {
    if (this.dragTimer) {
      clearInterval(this.dragTimer);
      this.dragTimer = null;
    }
  }

  private clampToDisplays(
    x: number,
    y: number,
    width: number,
    height: number
  ): { x: number; y: number } {
    const displays = screen.getAllDisplays();
    if (displays.length === 0) return { x, y };
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const d of displays) {
      minX = Math.min(minX, d.bounds.x);
      minY = Math.min(minY, d.bounds.y);
      maxX = Math.max(maxX, d.bounds.x + d.bounds.width);
      maxY = Math.max(maxY, d.bounds.y + d.bounds.height);
    }
    const clampedX = Math.max(
      minX - Math.floor(width / 2),
      Math.min(x, maxX - Math.floor(width / 2))
    );
    const clampedY = Math.max(minY, Math.min(y, maxY - Math.min(height, 36)));
    return { x: clampedX, y: clampedY };
  }

  private applyMousePassthrough(): void {
    if (!this.win || this.win.isDestroyed()) return;
    if (this.isPositioning || this.isDragging || !this.overlayConfig.locked || this.isTabHeld) {
      this.win.setIgnoreMouseEvents(false);
    } else {
      this.win.setIgnoreMouseEvents(true);
    }
  }

  public setTabHeld(held: boolean): void {
    const next = Boolean(held);
    if (this.isTabHeld === next) return;
    this.isTabHeld = next;
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('prio:overlay-tab-held', next);
    }
    this.applyMousePassthrough();
  }

  public setHeaderHover(hovering: boolean): void {
    this.isHeaderHovered = Boolean(hovering);
    this.applyMousePassthrough();
  }

  public beginDrag(): void {
    if (!this.win || this.win.isDestroyed() || (this.overlayConfig.locked && !this.isTabHeld)) {
      return;
    }
    this.clearDragTimer();
    this.isDragging = true;
    this.dragStartCursor = screen.getCursorScreenPoint();
    this.dragStartBounds = this.win.getBounds();
    this.applyMousePassthrough();

    this.dragTimer = setInterval(() => {
      if (!this.win || this.win.isDestroyed() || !this.isDragging) {
        this.clearDragTimer();
        return;
      }
      const cur = screen.getCursorScreenPoint();
      const rawX = Math.round(this.dragStartBounds.x + (cur.x - this.dragStartCursor.x));
      const rawY = Math.round(this.dragStartBounds.y + (cur.y - this.dragStartCursor.y));
      const clamped = this.clampToDisplays(
        rawX,
        rawY,
        this.dragStartBounds.width,
        this.dragStartBounds.height
      );
      this.win.setPosition(clamped.x, clamped.y);
    }, 16);
  }

  public async endDrag(): Promise<void> {
    this.clearDragTimer();
    if (!this.isDragging) return;
    this.isDragging = false;

    if (this.win && !this.win.isDestroyed()) {
      const b = this.win.getBounds();
      const display = screen.getDisplayMatching(b);
      const nextPositions = {
        ...(this.overlayConfig.positions || {}),
        [String(display.id)]: { x: Math.round(b.x), y: Math.round(b.y) },
      };
      this.positionSavedAt = Date.now();
      this.overlayConfig = {
        ...this.overlayConfig,
        anchor: 'custom',
        positions: nextPositions,
      };
      try {
        await fetch(`${PRIO_URL}/api/config`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ overlay: { anchor: 'custom', positions: nextPositions } }),
        });
        this.positionSavedAt = Date.now();
      } catch {
        // Guardar localmente aunque el servidor tarde
      }
    }

    this.applyMousePassthrough();
  }

  public async setLocked(locked: boolean): Promise<void> {
    const nextLocked = Boolean(locked);
    this.overlayConfig = { ...this.overlayConfig, locked: nextLocked };
    if (nextLocked && this.isDragging) {
      await this.endDrag();
    }
    this.applyMousePassthrough();
    try {
      await fetch(`${PRIO_URL}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overlay: { locked: nextLocked } }),
      });
    } catch {
      // Ignorar
    }
  }

  private createWindow(positioning: boolean): BrowserWindow {
    this.destroyWindow();
    const pos = this.resolvePosition();
    const size = this.getScaledSize();
    this.isPositioning = positioning;

    const win = new BrowserWindow({
      x: pos.x,
      y: pos.y,
      width: size.width,
      height: size.height,
      frame: false,
      transparent: true,
      resizable: false,
      movable: positioning,
      focusable: positioning,
      alwaysOnTop: true,
      skipTaskbar: true,
      show: false,
      hasShadow: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });

    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    this.win = win;
    this.applyMousePassthrough();

    win.on('closed', () => {
      if (this.win === win) {
        this.clearDragTimer();
        this.win = null;
        this.isPositioning = false;
        this.isDragging = false;
        this.isHeaderHovered = false;
      }
    });

    const url = positioning ? `${PRIO_URL}/?view=overlay&positioning=1` : `${PRIO_URL}/?view=overlay`;
    void win.loadURL(url);
    return win;
  }

  private destroyWindow(): void {
    this.clearDragTimer();
    this.isDragging = false;
    this.isHeaderHovered = false;
    if (!this.win) return;
    const old = this.win;
    this.win = null;
    this.isPositioning = false;
    if (!old.isDestroyed()) {
      old.destroy();
    }
  }

  private unregisterHotkey(): void {
    if (this.registeredHotkey) {
      try {
        globalShortcut.unregister(this.registeredHotkey);
      } catch {
        // Ignorar
      }
      this.registeredHotkey = null;
    }
  }

  private reconcileHotkey(): void {
    const shouldRegister = this.overlayConfig.enabled && isOverlayGamePhase(this.currentPhase);
    if (!shouldRegister) {
      this.unregisterHotkey();
      this.hotkeyError = null;
      return;
    }

    const validated = validateOverlayHotkey(this.overlayConfig.hotkey);
    if (!validated.ok) {
      this.unregisterHotkey();
      this.hotkeyError = validated.reason;
      return;
    }

    if (this.registeredHotkey === validated.normalized) return;
    this.unregisterHotkey();

    try {
      const ok = globalShortcut.register(validated.normalized, () => {
        this.toggleManual();
      });
      if (ok) {
        this.registeredHotkey = validated.normalized;
        this.hotkeyError = null;
      } else {
        this.hotkeyError = 'Otra aplicación usa ese atajo. Elige otro.';
      }
    } catch {
      this.hotkeyError = 'Otra aplicación usa ese atajo. Elige otro.';
    }
  }

  public toggleManual(): void {
    if (!this.overlayConfig.enabled || !isOverlayGamePhase(this.currentPhase)) {
      return;
    }
    const currentlyVisible = Boolean(this.win && !this.win.isDestroyed() && this.win.isVisible());
    this.manualOverride = !currentlyVisible;
    this.applyVisibility();
  }

  private applyVisibility(): void {
    if (this.isPositioning || this.isDragging) return;

    const shouldShow = computeOverlayVisibility({
      enabled: this.overlayConfig.enabled,
      phase: this.currentPhase,
      gameTimeSec: this.gameTimeSec,
      manualOverride: this.manualOverride,
      stayVisible: this.overlayConfig.stayVisible,
    });

    if (!isOverlayGamePhase(this.currentPhase) || !this.overlayConfig.enabled) {
      this.manualOverride = null;
      this.destroyWindow();
      return;
    }

    if (shouldShow) {
      if (!this.win || this.win.isDestroyed()) {
        const win = this.createWindow(false);
        win.once('ready-to-show', () => {
          if (!win.isDestroyed() && !this.isPositioning) {
            win.showInactive();
          }
        });
      } else {
        const pos = this.resolvePosition();
        const size = this.getScaledSize();
        const bounds = this.win.getBounds();
        if (bounds.width !== size.width || bounds.height !== size.height) {
          this.win.setBounds({
            x: pos.x,
            y: pos.y,
            width: size.width,
            height: size.height,
          });
        } else if (Math.abs(bounds.x - pos.x) > 2 || Math.abs(bounds.y - pos.y) > 2) {
          this.win.setPosition(pos.x, pos.y);
        }
        if (!this.win.isVisible()) {
          this.win.showInactive();
        }
        this.win.setAlwaysOnTop(true, 'screen-saver', 1);
        this.win.moveTop();
        this.applyMousePassthrough();
      }
    } else if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide();
    }
  }

  public startPositioning(): { ok: boolean; message: string } {
    if (this.overlayConfig.locked) {
      this.overlayConfig = { ...this.overlayConfig, locked: false };
    }
    const win = this.createWindow(true);
    win.once('ready-to-show', () => {
      if (!win.isDestroyed()) {
        win.show();
        win.setAlwaysOnTop(true, 'screen-saver', 1);
        win.moveTop();
      }
    });
    return { ok: true, message: 'Arrastra el panel donde quieras y pulsa "Guardar".' };
  }

  public async stopPositioning(): Promise<{ ok: boolean; message: string }> {
    if (!this.win || this.win.isDestroyed() || !this.isPositioning) {
      return { ok: true, message: 'Listo.' };
    }
    const b = this.win.getBounds();
    const display = screen.getDisplayMatching(b);
    const nextPositions = {
      ...(this.overlayConfig.positions || {}),
      [String(display.id)]: { x: Math.round(b.x), y: Math.round(b.y) },
    };
    this.positionSavedAt = Date.now();
    this.overlayConfig = {
      ...this.overlayConfig,
      anchor: 'custom',
      positions: nextPositions,
    };

    try {
      await fetch(`${PRIO_URL}/api/config`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ overlay: { anchor: 'custom', positions: nextPositions } }),
      });
      this.positionSavedAt = Date.now();
    } catch {
      // Guardar localmente aunque el servidor tarde
    }

    this.destroyWindow();
    this.applyVisibility();
    return { ok: true, message: 'Posición del overlay guardada.' };
  }

  private async syncFromServer(): Promise<void> {
    try {
      const [stateRes, ovRes] = await Promise.all([
        fetch(`${PRIO_URL}/api/state`),
        fetch(`${PRIO_URL}/api/overlay/state`),
      ]);
      if (!stateRes.ok || !ovRes.ok) return;
      const appState = (await stateRes.json()) as { config?: { overlay?: OverlayConfig } };
      const ovState = (await ovRes.json()) as OverlaySnapshotBrief;

      if (appState?.config?.overlay) {
        const keepLocalPosition = Date.now() - this.positionSavedAt < 6000;
        this.overlayConfig = keepLocalPosition
          ? {
              ...appState.config.overlay,
              anchor: this.overlayConfig.anchor,
              positions: this.overlayConfig.positions,
            }
          : appState.config.overlay;
      }

      const prevInGame = isOverlayGamePhase(this.currentPhase);
      this.currentPhase = ovState.phase;
      this.gameTimeSec = ovState.gameTimeSec ?? 0;
      const nowInGame = isOverlayGamePhase(this.currentPhase);

      if (prevInGame && !nowInGame) {
        this.manualOverride = null;
      }

      this.reconcileHotkey();
      this.applyVisibility();
    } catch {
      // Servidor aún iniciando
    }
  }
}

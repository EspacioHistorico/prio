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
  private registeredHotkey: string | null = null;
  private hotkeyError: string | null = null;
  private manualOverride: boolean | null = null;
  private currentPhase: ClientPhase = 'Disconnected';
  private gameTimeSec = 0;
  private overlayConfig: OverlayConfig = {
    enabled: false,
    liveBack: false,
    stayVisible: false,
    tabHudEnabled: true,
    tabHudMode: 'soloq',
    anchor: 'bottom-left',
    hotkey: 'Alt+P',
    opacity: 0.92,
    scale: 0.88,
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
    const anchor = this.overlayConfig.anchor || 'bottom-left';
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
    if (positioning) {
      win.setIgnoreMouseEvents(false);
    } else {
      win.setIgnoreMouseEvents(true);
    }

    win.on('closed', () => {
      if (this.win === win) {
        this.win = null;
        this.isPositioning = false;
      }
    });

    const url = positioning ? `${PRIO_URL}/?view=overlay&positioning=1` : `${PRIO_URL}/?view=overlay`;
    void win.loadURL(url);
    this.win = win;
    return win;
  }

  private destroyWindow(): void {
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
    if (this.isPositioning) return;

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
        if (
          bounds.x !== pos.x ||
          bounds.y !== pos.y ||
          bounds.width !== size.width ||
          bounds.height !== size.height
        ) {
          this.win.setBounds({
            x: pos.x,
            y: pos.y,
            width: size.width,
            height: size.height,
          });
        }
        if (!this.win.isVisible()) {
          this.win.showInactive();
        }
        this.win.setAlwaysOnTop(true, 'screen-saver', 1);
        this.win.moveTop();
      }
    } else if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
      this.win.hide();
    }
  }

  public startPositioning(): { ok: boolean; message: string } {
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
        this.overlayConfig = appState.config.overlay;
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

import { app, BrowserWindow, screen } from 'electron';
import { spawn, type ChildProcessByStdio } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import type { ClientPhase, OverlayConfig } from '../../shared/types.js';
import { PRIO_URL } from './serverHost.js';

export class TabHudController {
  private win: BrowserWindow | null = null;
  private watcher: ChildProcessByStdio<Writable, Readable, null> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private previewTimer: ReturnType<typeof setTimeout> | null = null;
  private stdoutBuffer = '';
  private currentPhase: ClientPhase = 'Disconnected';
  private tabHudEnabled = true;
  private isTabActive = false;
  private isPreviewing = false;
  private isCustomizing = false;
  private isInteractive = false;

  constructor(
    private readonly preloadPath: string,
    private readonly onTabStateChange?: (tabHeld: boolean) => void
  ) {}

  public start(): void {
    if (this.pollTimer) return;
    void this.syncFromServer();
    this.pollTimer = setInterval(() => {
      void this.syncFromServer();
    }, 1500);
  }

  public stop(): void {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
    if (this.previewTimer) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    this.isPreviewing = false;
    this.isCustomizing = false;
    this.isInteractive = false;
    this.onTabStateChange?.(false);
    this.stopWatcher();
    this.destroyWindow();
  }

  public setInteractive(interactive: boolean): void {
    this.isInteractive = Boolean(interactive);
    this.applyMousePassthrough();
  }

  public startCustomize(): { ok: boolean; message: string } {
    if (this.previewTimer) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    this.isPreviewing = false;
    this.isCustomizing = true;
    this.isInteractive = true;

    const win = this.ensureWindow(true);
    const showNow = () => {
      if (win.isDestroyed() || !this.isCustomizing) return;
      const bounds = screen.getPrimaryDisplay().bounds;
      win.setBounds(bounds);
      this.applyMousePassthrough();
      win.webContents.send('prio:tab-hud-customize', true);
      win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.moveTop();
    };
    if (win.webContents.isLoading()) {
      win.once('ready-to-show', showNow);
    } else {
      showNow();
    }

    return {
      ok: true,
      message: 'Arrastra cada bloque del Panel Tab al gusto y pulsa "Guardar y cerrar".',
    };
  }

  public stopCustomize(): { ok: boolean; message: string } {
    this.isCustomizing = false;
    this.isInteractive = false;
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('prio:tab-hud-customize', false);
      this.applyMousePassthrough();
    }
    if (!this.isTabActive) {
      if (this.tabHudEnabled && this.isInMatch()) {
        if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
          this.win.hide();
        }
      } else {
        this.destroyWindow();
      }
    }
    return { ok: true, message: 'Posiciones del Panel Tab guardadas.' };
  }

  public resetLayout(): { ok: boolean; message: string } {
    if (this.win && !this.win.isDestroyed()) {
      this.win.webContents.send('prio:tab-hud-reset-layout');
    }
    return { ok: true, message: 'Paneles Tab restablecidos a su posición inicial.' };
  }

  private applyMousePassthrough(): void {
    if (!this.win || this.win.isDestroyed()) return;
    if (this.isCustomizing || this.isInteractive) {
      this.win.setIgnoreMouseEvents(false);
    } else {
      this.win.setIgnoreMouseEvents(true, { forward: true });
    }
  }

  public preview(durationMs = 5000): { ok: boolean; message: string } {
    if (this.previewTimer) {
      clearTimeout(this.previewTimer);
      this.previewTimer = null;
    }
    this.isPreviewing = true;
    const win = this.ensureWindow();
    const showPreview = () => {
      if (win.isDestroyed() || !this.isPreviewing) return;
      const bounds = screen.getPrimaryDisplay().bounds;
      win.setBounds(bounds);
      win.showInactive();
      win.setAlwaysOnTop(true, 'screen-saver', 1);
      win.moveTop();
    };
    if (win.webContents.isLoading()) {
      win.once('ready-to-show', showPreview);
    } else {
      showPreview();
    }

    this.previewTimer = setTimeout(() => {
      this.previewTimer = null;
      this.isPreviewing = false;
      if (!this.isTabActive) {
        if (this.tabHudEnabled && this.isInMatch()) {
          if (this.win && !this.win.isDestroyed() && this.win.isVisible()) {
            this.win.hide();
          }
        } else {
          this.destroyWindow();
        }
      }
    }, durationMs);

    return { ok: true, message: 'Mostrando vista previa del Panel Tab durante 5 segundos.' };
  }

  private getWatcherPath(): string {
    return app.isPackaged
      ? path.join(process.resourcesPath, 'tab-watcher.exe')
      : path.resolve(__dirname, 'tab-watcher.exe');
  }

  private isInMatch(): boolean {
    return this.currentPhase === 'InProgress' || this.currentPhase === 'Reconnect';
  }

  private ensureWindow(customize = false): BrowserWindow {
    if (this.win && !this.win.isDestroyed()) {
      return this.win;
    }

    const bounds = screen.getPrimaryDisplay().bounds;
    const win = new BrowserWindow({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
      frame: false,
      transparent: true,
      resizable: false,
      movable: false,
      focusable: false,
      alwaysOnTop: true,
      skipTaskbar: true,
      hasShadow: false,
      show: false,
      webPreferences: {
        preload: this.preloadPath,
        contextIsolation: true,
        sandbox: true,
        nodeIntegration: false,
        webSecurity: true,
      },
    });

    this.win = win;
    this.applyMousePassthrough();
    win.setAlwaysOnTop(true, 'screen-saver', 1);
    win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });

    win.on('closed', () => {
      if (this.win === win) {
        this.win = null;
        this.isTabActive = false;
        this.isInteractive = false;
        this.isCustomizing = false;
      }
    });

    const url = customize ? `${PRIO_URL}/?view=tab-hud&customize=1` : `${PRIO_URL}/?view=tab-hud`;
    void win.loadURL(url);
    return win;
  }

  private destroyWindow(): void {
    this.isTabActive = false;
    if (!this.win) return;
    const old = this.win;
    this.win = null;
    if (!old.isDestroyed()) {
      old.destroy();
    }
  }

  private startWatcher(): void {
    if (process.platform !== 'win32') return;
    if (this.watcher) return;
    const exePath = this.getWatcherPath();
    if (!fs.existsSync(exePath)) {
      console.warn('[tabHud] No se encontró tab-watcher.exe en:', exePath);
      return;
    }

    try {
      const child = spawn(exePath, [], {
        stdio: ['pipe', 'pipe', 'ignore'],
        windowsHide: true,
      });

      this.stdoutBuffer = '';
      child.stdout.setEncoding('utf8');
      child.stdout.on('data', (chunk: string) => {
        this.stdoutBuffer += chunk;
        const lines = this.stdoutBuffer.split(/\r?\n/);
        this.stdoutBuffer = lines.pop() ?? '';
        for (const raw of lines) {
          const val = raw.trim();
          if (val === '1') this.setTabVisible(true);
          else if (val === '0') this.setTabVisible(false);
        }
      });

      child.on('exit', () => {
        if (this.watcher === child) {
          this.watcher = null;
        }
        this.setTabVisible(false);
      });

      child.on('error', () => {
        if (this.watcher === child) {
          this.watcher = null;
        }
        this.setTabVisible(false);
      });

      this.watcher = child;
    } catch (err) {
      console.warn('[tabHud] No se pudo iniciar tab-watcher.exe:', err);
    }
  }

  private stopWatcher(): void {
    this.setTabVisible(false);
    const proc = this.watcher;
    this.watcher = null;
    if (!proc) return;
    try {
      proc.stdin.end();
    } catch {
      // Ignorar
    }
    try {
      proc.kill();
    } catch {
      // Ignorar
    }
  }

  private setTabVisible(visible: boolean): void {
    if (this.isTabActive === visible) return;
    this.isTabActive = visible;
    this.onTabStateChange?.(visible);

    if (!this.win || this.win.isDestroyed()) return;

    if (visible && this.tabHudEnabled && this.isInMatch()) {
      const bounds = screen.getPrimaryDisplay().bounds;
      const cur = this.win.getBounds();
      if (
        cur.x !== bounds.x ||
        cur.y !== bounds.y ||
        cur.width !== bounds.width ||
        cur.height !== bounds.height
      ) {
        this.win.setBounds(bounds);
      }
      this.applyMousePassthrough();
      this.win.showInactive();
      this.win.setAlwaysOnTop(true, 'screen-saver', 1);
      this.win.moveTop();
    } else if (!visible && !this.isCustomizing) {
      this.isInteractive = false;
      this.applyMousePassthrough();
      this.win.webContents.send('prio:tab-hud-hidden');
      if (this.win.isVisible()) {
        this.win.hide();
      }
    }
  }

  private async syncFromServer(): Promise<void> {
    try {
      const res = await fetch(`${PRIO_URL}/api/state`);
      if (!res.ok) return;
      const data = (await res.json()) as {
        phase?: ClientPhase;
        config?: { overlay?: OverlayConfig };
      };
      this.currentPhase = data.phase ?? 'Disconnected';
      this.tabHudEnabled = Boolean(data.config?.overlay?.tabHudEnabled ?? true);

      if (this.tabHudEnabled && this.isInMatch()) {
        this.ensureWindow();
        this.startWatcher();
      } else if (!this.isPreviewing && !this.isCustomizing) {
        this.stopWatcher();
        this.destroyWindow();
      }
    } catch {
      // Servidor aún iniciando
    }
  }
}

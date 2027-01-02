import {
  app,
  BrowserWindow,
  dialog,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  session,
  shell,
  Tray,
  type IpcMainInvokeEvent,
} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import { OverlayController } from './overlay.js';
import { PRIO_URL, PRIO_VERSION, ServerHost } from './serverHost.js';
import { TabHudController } from './tabHud.js';
import { checkForUpdatesManual, initAutoUpdater } from './updater.js';
import {
  ensureOnScreen,
  loadDesktopState,
  saveDesktopState,
  type PersistedDesktopState,
} from './windowState.js';

const hasSingleInstance = app.requestSingleInstanceLock();
if (!hasSingleInstance) {
  app.quit();
}

let mainWindow: BrowserWindow | null = null;
let splashWindow: BrowserWindow | null = null;
let checkoutWindow: BrowserWindow | null = null;
let tray: Tray | null = null;
let serverHost: ServerHost | null = null;
let overlayController: OverlayController | null = null;
let tabHudController: TabHudController | null = null;
let isQuitting = false;
let isMainPinned = false;
let dockedInChampSelect = false;
let preChampSelectBounds: Electron.Rectangle | null = null;
let lastSurfacedSessionKey: string | null = null;
let lastSurfacedTurnKey = '';
let champSelectWatchTimer: ReturnType<typeof setInterval> | null = null;
let desktopState: PersistedDesktopState = { width: 1100, height: 760 };

const stateFilePath = () => path.join(app.getPath('userData'), 'window-state.json');

function getDataDir(): string {
  return app.isPackaged
    ? path.join(app.getPath('userData'), 'data')
    : path.resolve(__dirname, '../../data');
}

function getClientDir(): string {
  return app.isPackaged
    ? path.join(process.resourcesPath, 'client-dist')
    : path.resolve(__dirname, '../../client/dist');
}

function getIconPath(): string {
  if (process.platform !== 'win32') {
    return path.resolve(__dirname, '../assets/icon.png');
  }
  const ico = path.resolve(__dirname, '../assets/icon.ico');
  if (fs.existsSync(ico)) return ico;
  return path.resolve(__dirname, '../assets/icon.png');
}

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const url = event.senderFrame?.url || '';
  return url.startsWith(`${PRIO_URL}/`) || url === PRIO_URL;
}

function copyDirectoryRecursive(src: string, dest: string): number {
  let copied = 0;
  if (!fs.existsSync(dest)) fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copied += copyDirectoryRecursive(srcPath, destPath);
    } else if (entry.isFile()) {
      if (!fs.existsSync(destPath)) {
        fs.copyFileSync(srcPath, destPath);
        copied += 1;
      }
    }
  }
  return copied;
}

async function importPreviousDataInteractive(): Promise<{ ok: boolean; message: string }> {
  const result = await dialog.showOpenDialog(mainWindow || undefined!, {
    title: 'Selecciona tu carpeta anterior de datos de Prio (data)',
    properties: ['openDirectory'],
  });
  if (result.canceled || result.filePaths.length === 0) {
    return { ok: false, message: 'Importación cancelada.' };
  }
  const srcDir = result.filePaths[0];
  const targetDir = getDataDir();
  if (path.resolve(srcDir) === path.resolve(targetDir)) {
    return { ok: false, message: 'Esa carpeta ya es la actual de Prio.' };
  }
  const hasConfig = fs.existsSync(path.join(srcDir, 'config.json'));
  const hasProfiles = fs.existsSync(path.join(srcDir, 'profiles'));
  if (!hasConfig && !hasProfiles) {
    return {
      ok: false,
      message: 'No se encontró config.json ni la carpeta profiles en esa ubicación.',
    };
  }
  const copied = copyDirectoryRecursive(srcDir, targetDir);
  return {
    ok: true,
    message: `Se copiaron ${copied} archivo(s) sin mover el original. Reinicia Prio para aplicar todo.`,
  };
}

function setupSecurityHandlers(): void {
  session.defaultSession.setPermissionRequestHandler((_wc, _permission, callback) => {
    callback(false);
  });

  session.defaultSession.webRequest.onHeadersReceived((details, callback) => {
    if (!details.url.startsWith(PRIO_URL)) {
      callback({ responseHeaders: details.responseHeaders });
      return;
    }
    const headers = { ...(details.responseHeaders || {}) };
    headers['Content-Security-Policy'] = [
      "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: https://ddragon.leagueoflegends.com; connect-src 'self' http://127.0.0.1:4747 ws://127.0.0.1:4747; object-src 'none'; frame-ancestors 'none'; base-uri 'self'",
    ];
    callback({ responseHeaders: headers });
  });
}

function registerIpcHandlers(): void {
  ipcMain.handle('prio:get-info', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return {
      version: PRIO_VERSION,
      isPackaged: app.isPackaged,
      dataDir: getDataDir(),
    };
  });

  ipcMain.handle('prio:get-auto-launch', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('prio:set-auto-launch', (event, enabled: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    if (typeof enabled !== 'boolean') throw new Error('Invalid argument');
    app.setLoginItemSettings({ openAtLogin: enabled });
    updateTrayMenu();
    return app.getLoginItemSettings().openAtLogin;
  });

  ipcMain.handle('prio:import-previous-data', async (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return importPreviousDataInteractive();
  });

  ipcMain.handle('prio:overlay-status', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return overlayController?.getStatus() ?? {
      visible: false,
      positioning: false,
      hotkey: 'Alt+P',
      hotkeyError: null,
      phase: 'Disconnected',
    };
  });

  ipcMain.handle('prio:overlay-toggle', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    overlayController?.toggleManual();
    return overlayController?.getStatus();
  });

  ipcMain.handle('prio:overlay-position-start', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return overlayController?.startPositioning() ?? { ok: false, message: 'Overlay no disponible.' };
  });

  ipcMain.handle('prio:overlay-position-stop', async (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return overlayController?.stopPositioning() ?? { ok: true, message: 'Listo.' };
  });

  ipcMain.handle('prio:overlay-hover', (event, hovering: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    overlayController?.setHeaderHover(Boolean(hovering));
  });

  ipcMain.handle('prio:overlay-drag-start', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    overlayController?.beginDrag();
  });

  ipcMain.handle('prio:overlay-drag-end', async (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    await overlayController?.endDrag();
  });

  ipcMain.handle('prio:overlay-set-locked', async (event, locked: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    await overlayController?.setLocked(Boolean(locked));
  });

  ipcMain.handle('prio:tab-hud-preview', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return tabHudController?.preview(5000) ?? { ok: false, message: 'Panel Tab no disponible.' };
  });

  ipcMain.handle('prio:tab-hud-interactive', (event, interactive: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    tabHudController?.setInteractive(Boolean(interactive));
  });

  ipcMain.handle('prio:tab-hud-customize-start', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return (
      tabHudController?.startCustomize() ?? { ok: false, message: 'Panel Tab no disponible.' }
    );
  });

  ipcMain.handle('prio:tab-hud-customize-stop', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return tabHudController?.stopCustomize() ?? { ok: true, message: 'Listo.' };
  });

  ipcMain.handle('prio:tab-hud-reset-layout', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return tabHudController?.resetLayout() ?? { ok: true, message: 'Listo.' };
  });

  ipcMain.handle('prio:main-pin-get', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return Boolean(isMainPinned);
  });

  ipcMain.handle('prio:main-pin-set', (event, pinned: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    isMainPinned = Boolean(pinned);
    applyMainWindowPinState();
    return Boolean(isMainPinned);
  });

  ipcMain.handle('prio:open-checkout', (event, rawUrl: unknown) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return openPolarCheckoutWindow(String(rawUrl || ''));
  });

  ipcMain.handle('prio:check-updates', (event) => {
    if (!isTrustedSender(event)) throw new Error('Forbidden');
    return checkForUpdatesManual();
  });
}

function openPolarCheckoutWindow(rawUrl: string): { ok: boolean; message?: string } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, message: 'URL de pago inválida.' };
  }
  const host = parsed.hostname.toLowerCase();
  const allowedHost =
    host === 'buy.polar.sh' || host === 'polar.sh' || host.endsWith('.polar.sh');
  if (parsed.protocol !== 'https:' || !allowedHost) {
    return { ok: false, message: 'URL de pago no autorizada.' };
  }

  if (checkoutWindow && !checkoutWindow.isDestroyed()) {
    void checkoutWindow.loadURL(parsed.toString());
    if (checkoutWindow.isMinimized()) checkoutWindow.restore();
    checkoutWindow.show();
    checkoutWindow.focus();
    return { ok: true };
  }

  checkoutWindow = new BrowserWindow({
    width: 560,
    height: 760,
    minWidth: 440,
    minHeight: 620,
    parent: mainWindow || undefined,
    center: true,
    backgroundColor: '#0A0D14',
    title: 'Prio+ — Pago Seguro con Polar',
    icon: getIconPath(),
    autoHideMenuBar: true,
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  checkoutWindow.webContents.setWindowOpenHandler(({ url }) => {
    try {
      const popupUrl = new URL(url);
      if (popupUrl.protocol === 'https:') {
        return {
          action: 'allow',
          overrideBrowserWindowOptions: {
            autoHideMenuBar: true,
            width: 520,
            height: 680,
            webPreferences: {
              contextIsolation: true,
              sandbox: true,
              nodeIntegration: false,
              webSecurity: true,
            },
          },
        };
      }
    } catch {
      // deny malformed URL
    }
    return { action: 'deny' };
  });

  checkoutWindow.on('closed', () => {
    checkoutWindow = null;
  });

  void checkoutWindow.loadURL(parsed.toString());
  return { ok: true };
}

function applyMainWindowPinState(): void {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  mainWindow.setAlwaysOnTop(isMainPinned, 'floating');
}

function startChampSelectWindowWatcher(): void {
  if (champSelectWatchTimer) return;
  champSelectWatchTimer = setInterval(() => {
    void (async () => {
      try {
        const res = await fetch(`${PRIO_URL}/api/state`);
        if (!res.ok) return;
        const data = (await res.json()) as {
          phase?: string;
          champSelect?: {
            sessionKey?: string;
            isMyTurn?: boolean;
            myTurnType?: 'ban' | 'pick' | null;
            subPhase?: string;
          } | null;
          config?: { overlay?: { autoFocusChampSelect?: boolean } };
        };
        const phase = data.phase || 'Disconnected';
        const autoFocus = data.config?.overlay?.autoFocusChampSelect !== false;

        if (phase === 'ChampSelect') {
          const sessionKey = data.champSelect?.sessionKey || 'champ-select';
          if (autoFocus && sessionKey !== lastSurfacedSessionKey) {
            lastSurfacedSessionKey = sessionKey;
            lastSurfacedTurnKey = '';
            if (!mainWindow || mainWindow.isDestroyed()) {
              createMainWindow();
            } else if (mainWindow.isMinimized()) {
              mainWindow.restore();
            }
            if (mainWindow && !mainWindow.isDestroyed()) {
              if (!dockedInChampSelect) {
                preChampSelectBounds = mainWindow.getBounds();
              }
              const workArea = screen.getPrimaryDisplay().workArea;
              const dockWidth = Math.max(420, Math.min(460, Math.floor(workArea.width * 0.25)));
              mainWindow.setBounds({
                x: workArea.x + 8,
                y: workArea.y + 16,
                width: dockWidth,
                height: Math.max(640, workArea.height - 32),
              });
              dockedInChampSelect = true;
              applyMainWindowPinState();
              mainWindow.showInactive();
            }
          } else if (autoFocus && data.champSelect?.isMyTurn === true) {
            const turnKey = `${sessionKey}:${data.champSelect.myTurnType || 'turn'}:${data.champSelect.subPhase || ''}`;
            if (turnKey !== lastSurfacedTurnKey) {
              lastSurfacedTurnKey = turnKey;
              if (mainWindow && !mainWindow.isDestroyed()) {
                if (mainWindow.isMinimized()) mainWindow.restore();
                mainWindow.showInactive();
              }
            }
          }
        } else if (dockedInChampSelect || lastSurfacedSessionKey !== null) {
          const wasDocked = dockedInChampSelect;
          const prevBounds = preChampSelectBounds;
          dockedInChampSelect = false;
          preChampSelectBounds = null;
          lastSurfacedSessionKey = null;
          lastSurfacedTurnKey = '';
          applyMainWindowPinState();

          if (wasDocked && prevBounds && mainWindow && !mainWindow.isDestroyed()) {
            const workAreas = screen.getAllDisplays().map((d) => d.workArea);
            mainWindow.setBounds(ensureOnScreen(prevBounds, workAreas));
          }

          if (
            wasDocked &&
            !isMainPinned &&
            (phase === 'GameStart' || phase === 'InProgress') &&
            mainWindow &&
            !mainWindow.isDestroyed() &&
            mainWindow.isVisible()
          ) {
            mainWindow.minimize();
          }
        }
      } catch {
        // Servidor aún iniciando
      }
    })();
  }, 1000);
}

function showMainWindow(): void {
  if (!mainWindow) {
    createMainWindow();
    return;
  }
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

function updateTrayMenu(): void {
  if (!tray) return;
  const openAtLogin = app.getLoginItemSettings().openAtLogin;
  const menu = Menu.buildFromTemplate([
    { label: 'Abrir Prio', click: () => showMainWindow() },
    {
      label: 'Mostrar overlay',
      click: () => {
        overlayController?.toggleManual();
      },
    },
    {
      label: 'Mover overlay libremente',
      click: () => {
        overlayController?.startPositioning();
      },
    },
    {
      label: 'Acomodar paneles Tab',
      click: () => {
        tabHudController?.startCustomize();
      },
    },
    { type: 'separator' },
    {
      label: 'Iniciar con Windows',
      type: 'checkbox',
      checked: openAtLogin,
      click: (item) => {
        app.setLoginItemSettings({ openAtLogin: item.checked });
      },
    },
    {
      label: 'Buscar actualizaciones',
      click: () => {
        void checkForUpdatesManual().then((res) => {
          if (!res.updateAvailable) {
            dialog.showMessageBox({
              type: res.ok ? 'info' : 'warning',
              title: 'Prio — Actualizaciones',
              message: res.message,
            });
          }
        });
      },
    },
    {
      label: 'Importar datos de una carpeta anterior',
      click: () => {
        void importPreviousDataInteractive().then((res) => {
          dialog.showMessageBox({
            type: res.ok ? 'info' : 'warning',
            title: 'Prio — Importar datos',
            message: res.message,
          });
        });
      },
    },
    { type: 'separator' },
    {
      label: 'Salir',
      click: () => {
        isQuitting = true;
        app.quit();
      },
    },
  ]);
  tray.setContextMenu(menu);
}

function createTray(): void {
  const iconImg = nativeImage.createFromPath(getIconPath());
  tray = new Tray(iconImg);
  tray.setToolTip('Prio — League of Legends');
  tray.on('double-click', () => showMainWindow());
  updateTrayMenu();
}

function createSplashWindow(): void {
  if (splashWindow && !splashWindow.isDestroyed()) return;
  splashWindow = new BrowserWindow({
    width: 560,
    height: 330,
    frame: false,
    resizable: false,
    movable: true,
    center: true,
    alwaysOnTop: true,
    skipTaskbar: false,
    backgroundColor: '#04070E',
    icon: getIconPath(),
    title: 'Iniciando Prio',
    webPreferences: {
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
    },
  });
  void splashWindow.loadFile(path.resolve(__dirname, '../assets/splash.html'));
  splashWindow.on('closed', () => {
    splashWindow = null;
  });
}

function closeSplashWindow(): void {
  if (splashWindow && !splashWindow.isDestroyed()) {
    splashWindow.close();
  }
  splashWindow = null;
}

function createMainWindow(): void {
  const workAreas = screen.getAllDisplays().map((d) => d.workArea);
  const bounds = ensureOnScreen(desktopState, workAreas);

  mainWindow = new BrowserWindow({
    x: bounds.x,
    y: bounds.y,
    width: bounds.width,
    height: bounds.height,
    minWidth: 420,
    minHeight: 600,
    backgroundColor: '#06090F',
    title: 'Prio — League of Legends',
    icon: getIconPath(),
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
    setTimeout(() => closeSplashWindow(), 320);
  });

  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(PRIO_URL)) {
      event.preventDefault();
    }
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });

  const persistBounds = () => {
    if (!mainWindow) return;
    const b = mainWindow.getBounds();
    desktopState = { ...desktopState, x: b.x, y: b.y, width: b.width, height: b.height };
    saveDesktopState(stateFilePath(), desktopState);
  };

  mainWindow.on('resize', persistBounds);
  mainWindow.on('move', persistBounds);

  mainWindow.on('close', (event) => {
    if (isQuitting) return;
    event.preventDefault();
    persistBounds();
    mainWindow?.hide();
    if (!desktopState.trayNoticeShown && tray && process.platform === 'win32') {
      desktopState.trayNoticeShown = true;
      saveDesktopState(stateFilePath(), desktopState);
      tray.displayBalloon({
        title: 'Prio',
        content: 'Prio sigue activo en la bandeja del sistema. Clic derecho en el icono para salir.',
      });
    }
  });

  void mainWindow.loadURL(PRIO_URL);
}

app.on('second-instance', () => {
  showMainWindow();
});

app.on('before-quit', (event) => {
  if (champSelectWatchTimer) {
    clearInterval(champSelectWatchTimer);
    champSelectWatchTimer = null;
  }
  overlayController?.stop();
  overlayController = null;
  tabHudController?.stop();
  tabHudController = null;
  if (checkoutWindow && !checkoutWindow.isDestroyed()) {
    checkoutWindow.close();
  }
  checkoutWindow = null;
  closeSplashWindow();
  if (!serverHost || isQuitting) {
    if (serverHost) {
      void serverHost.stop();
      serverHost = null;
    }
    return;
  }
  event.preventDefault();
  isQuitting = true;
  void serverHost.stop().finally(() => {
    serverHost = null;
    app.quit();
  });
});

app.on('window-all-closed', () => {
  // Permanecer en la bandeja hasta que el usuario elija "Salir"
});

void app.whenReady().then(async () => {
  if (!hasSingleInstance) return;
  Menu.setApplicationMenu(null);
  desktopState = loadDesktopState(stateFilePath());
  createSplashWindow();

  const dataDir = getDataDir();

  setupSecurityHandlers();
  registerIpcHandlers();

  serverHost = new ServerHost({
    bundlePath: path.join(__dirname, 'server-bundle.cjs'),
    dataDir,
    clientDir: getClientDir(),
    onFatalError: (msg) => {
      dialog.showErrorBox('Prio — Error del servidor', msg);
    },
  });

  try {
    const res = await serverHost.start();
    if (res.mode === 'port_conflict') {
      closeSplashWindow();
      dialog.showErrorBox(
        'Prio — Puerto 4747 ocupado',
        'Otro programa usa el puerto 4747. Ciérralo y vuelve a abrir Prio.'
      );
      isQuitting = true;
      app.quit();
      return;
    }
  } catch (err) {
    closeSplashWindow();
    dialog.showErrorBox(
      'Prio — No se pudo iniciar',
      err instanceof Error ? err.message : 'Error inesperado al iniciar el servidor.'
    );
    isQuitting = true;
    app.quit();
    return;
  }

  overlayController = new OverlayController(path.join(__dirname, 'preload.cjs'));
  overlayController.start();

  tabHudController = new TabHudController(path.join(__dirname, 'preload.cjs'), (held) => {
    overlayController?.setTabHeld(held);
  });
  tabHudController.start();

  createTray();
  createMainWindow();
  initAutoUpdater(() => mainWindow);
  startChampSelectWindowWatcher();
});

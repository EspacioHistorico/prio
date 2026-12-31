import { app, dialog, shell, type BrowserWindow } from 'electron';
import { autoUpdater } from 'electron-updater';
import { PRIO_VERSION } from './serverHost.js';

const SITE_CONFIG_URL = 'https://cloud-meta-worker-production.up.railway.app/api/site-config.json';

export interface UpdateCheckResult {
  ok: boolean;
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  message: string;
  downloadUrl?: string;
}

function compareSemver(a: string, b: string): number {
  const pa = a.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  const pb = b.replace(/^v/i, '').split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < 3; i += 1) {
    const diff = (pa[i] || 0) - (pb[i] || 0);
    if (diff !== 0) return diff;
  }
  return 0;
}

let initialized = false;

export function initAutoUpdater(getMainWindow: () => BrowserWindow | null): void {
  if (initialized || !app.isPackaged) return;
  initialized = true;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;
  autoUpdater.logger = null;

  autoUpdater.on('update-downloaded', (info) => {
    const win = getMainWindow();
    const version = info?.version || 'nueva';
    void dialog
      .showMessageBox(win || undefined!, {
        type: 'info',
        title: 'Actualización lista — Prio',
        message: `Prio v${version} está listo para instalarse.`,
        detail: 'Se actualizará automáticamente al cerrar la app, o puedes reiniciar ahora mismo.',
        buttons: ['Reiniciar y actualizar', 'Más tarde'],
        defaultId: 0,
        cancelId: 1,
      })
      .then((res) => {
        if (res.response === 0) {
          autoUpdater.quitAndInstall(false, true);
        }
      });
  });

  autoUpdater.on('error', () => {
    // Silencioso si no hay feed configurado todavía (ej. antes del primer Release en GitHub)
  });

  setTimeout(() => {
    try {
      void autoUpdater.checkForUpdates().catch(() => {});
    } catch {
      // Sin feed publicado aún
    }
  }, 12_000);
}

export async function checkForUpdatesManual(): Promise<UpdateCheckResult> {
  let latestVersion = PRIO_VERSION;
  let downloadUrl = '';

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    const res = await fetch(SITE_CONFIG_URL, { signal: controller.signal });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as {
        version?: string;
        downloadUrl?: string;
        downloadMacUrl?: string;
      };
      if (data.version) latestVersion = String(data.version).trim();
      downloadUrl =
        process.platform === 'darwin'
          ? String(data.downloadMacUrl || data.downloadUrl || '').trim()
          : String(data.downloadUrl || '').trim();
    }
  } catch {
    return {
      ok: false,
      currentVersion: PRIO_VERSION,
      latestVersion: PRIO_VERSION,
      updateAvailable: false,
      message: 'No se pudo comprobar actualizaciones. Revisa tu conexión a internet.',
    };
  }

  if (app.isPackaged) {
    try {
      void autoUpdater.checkForUpdates().catch(() => {});
    } catch {
      // Continuar con resultado de site-config
    }
  }

  const updateAvailable = compareSemver(latestVersion, PRIO_VERSION) > 0;
  if (updateAvailable) {
    if (downloadUrl && downloadUrl.startsWith('https://')) {
      const choice = await dialog.showMessageBox({
        type: 'info',
        title: 'Nueva versión de Prio disponible',
        message: `Hay una nueva versión disponible: Prio v${latestVersion} (tienes v${PRIO_VERSION}).`,
        detail: '¿Quieres descargarla ahora?',
        buttons: ['Descargar', 'Más tarde'],
        defaultId: 0,
        cancelId: 1,
      });
      if (choice.response === 0) {
        void shell.openExternal(downloadUrl);
      }
    }
    return {
      ok: true,
      currentVersion: PRIO_VERSION,
      latestVersion,
      updateAvailable: true,
      message: `Nueva versión disponible: v${latestVersion} (actual: v${PRIO_VERSION}).`,
      downloadUrl: downloadUrl || undefined,
    };
  }

  return {
    ok: true,
    currentVersion: PRIO_VERSION,
    latestVersion,
    updateAvailable: false,
    message: `Ya tienes la última versión de Prio (v${PRIO_VERSION}).`,
  };
}

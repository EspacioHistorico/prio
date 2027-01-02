import { contextBridge, ipcRenderer } from 'electron';

contextBridge.exposeInMainWorld('prioDesktop', {
  getInfo: () => ipcRenderer.invoke('prio:get-info'),
  getAutoLaunch: () => ipcRenderer.invoke('prio:get-auto-launch'),
  setAutoLaunch: (enabled: boolean) => ipcRenderer.invoke('prio:set-auto-launch', Boolean(enabled)),
  importPreviousData: () => ipcRenderer.invoke('prio:import-previous-data'),
  getOverlayStatus: () => ipcRenderer.invoke('prio:overlay-status'),
  toggleOverlay: () => ipcRenderer.invoke('prio:overlay-toggle'),
  startOverlayPositioning: () => ipcRenderer.invoke('prio:overlay-position-start'),
  stopOverlayPositioning: () => ipcRenderer.invoke('prio:overlay-position-stop'),
  setOverlayHover: (hovering: boolean) => ipcRenderer.invoke('prio:overlay-hover', Boolean(hovering)),
  beginOverlayDrag: () => ipcRenderer.invoke('prio:overlay-drag-start'),
  endOverlayDrag: () => ipcRenderer.invoke('prio:overlay-drag-end'),
  setOverlayLocked: (locked: boolean) => ipcRenderer.invoke('prio:overlay-set-locked', Boolean(locked)),
  onOverlayTabHeld: (cb: (held: boolean) => void) => {
    const fn = (_e: unknown, held: boolean) => cb(Boolean(held));
    ipcRenderer.on('prio:overlay-tab-held', fn);
    return () => ipcRenderer.removeListener('prio:overlay-tab-held', fn);
  },
  getMainPinned: () => ipcRenderer.invoke('prio:main-pin-get'),
  setMainPinned: (pinned: boolean) => ipcRenderer.invoke('prio:main-pin-set', Boolean(pinned)),
  previewTabHud: () => ipcRenderer.invoke('prio:tab-hud-preview'),
  setTabHudInteractive: (interactive: boolean) =>
    ipcRenderer.invoke('prio:tab-hud-interactive', Boolean(interactive)),
  startTabHudCustomize: () => ipcRenderer.invoke('prio:tab-hud-customize-start'),
  stopTabHudCustomize: () => ipcRenderer.invoke('prio:tab-hud-customize-stop'),
  resetTabHudLayout: () => ipcRenderer.invoke('prio:tab-hud-reset-layout'),
  onTabHudCustomize: (cb: (customizing: boolean) => void) => {
    const fn = (_e: unknown, customizing: boolean) => cb(Boolean(customizing));
    ipcRenderer.on('prio:tab-hud-customize', fn);
    return () => ipcRenderer.removeListener('prio:tab-hud-customize', fn);
  },
  onTabHudHidden: (cb: () => void) => {
    const fn = () => cb();
    ipcRenderer.on('prio:tab-hud-hidden', fn);
    return () => ipcRenderer.removeListener('prio:tab-hud-hidden', fn);
  },
  onTabHudResetLayout: (cb: () => void) => {
    const fn = () => cb();
    ipcRenderer.on('prio:tab-hud-reset-layout', fn);
    return () => ipcRenderer.removeListener('prio:tab-hud-reset-layout', fn);
  },
  openCheckout: (url: string) => ipcRenderer.invoke('prio:open-checkout', String(url || '')),
  checkForUpdates: () => ipcRenderer.invoke('prio:check-updates'),
});

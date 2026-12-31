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
  getMainPinned: () => ipcRenderer.invoke('prio:main-pin-get'),
  setMainPinned: (pinned: boolean) => ipcRenderer.invoke('prio:main-pin-set', Boolean(pinned)),
  previewTabHud: () => ipcRenderer.invoke('prio:tab-hud-preview'),
  openCheckout: (url: string) => ipcRenderer.invoke('prio:open-checkout', String(url || '')),
  checkForUpdates: () => ipcRenderer.invoke('prio:check-updates'),
});

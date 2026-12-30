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
});

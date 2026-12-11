// Runs before each page. The studio server's pages get `window.cycle360Desktop` (a few safe calls);
// the app's own setup pages get `window.cycle360Local`. No Node access reaches any page.
import { contextBridge, ipcRenderer } from 'electron';

type Update = { version: string; mode: 'restart' | 'download' };

if (location.protocol === 'file:') {
  contextBridge.exposeInMainWorld('cycle360Local', {
    connect: (address: string) => ipcRenderer.invoke('local:connect', address),
    trust: () => ipcRenderer.invoke('local:trust'),
    getSettings: () => ipcRenderer.invoke('local:getSettings'),
    chooseNas: () => ipcRenderer.invoke('local:chooseNas'),
    setStartAtLogin: (on: boolean) => ipcRenderer.invoke('local:setStartAtLogin', on),
    changeServer: () => ipcRenderer.invoke('local:changeServer'),
    retry: (url: string) => ipcRenderer.invoke('local:retry', url),
    openSettings: () => ipcRenderer.invoke('local:openSettings'),
  });
} else {
  let onUpdate: ((u: Update) => void) | null = null;
  let last: Update | null = null;
  ipcRenderer.on('desktop:update', (_e, u: Update) => { last = u; onUpdate?.(u); });
  contextBridge.exposeInMainWorld('cycle360Desktop', {
    platform: process.platform,
    version: (process.argv.find((a) => a.startsWith('--c360-version=')) ?? '').split('=')[1] ?? '',
    openFolder: (rel: string) => ipcRenderer.invoke('desktop:openFolder', String(rel)),
    focus: () => ipcRenderer.send('desktop:focus'),
    setUnread: (n: number) => ipcRenderer.send('desktop:setUnread', Math.max(0, Math.floor(Number(n) || 0))),
    openSettings: () => ipcRenderer.send('desktop:openSettings'),
    onUpdate: (cb: (u: Update) => void) => { onUpdate = cb; if (last) cb(last); else ipcRenderer.send('desktop:ready'); },
    installUpdate: () => ipcRenderer.send('desktop:installUpdate'),
  });
}

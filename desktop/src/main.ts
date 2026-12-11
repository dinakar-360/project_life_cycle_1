// Cycle 360 desktop app: a secure window around the studio server's web app, plus tray,
// desktop pop-ups, "Open in NAS" and updates from the studio server.
import {
  BrowserWindow, Menu, Tray, app, dialog, ipcMain, nativeImage, session, shell,
  type IpcMainEvent, type IpcMainInvokeEvent, type Session,
} from 'electron';
import { autoUpdater } from 'electron-updater';
import { existsSync } from 'node:fs';
import { isAbsolute, join, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { getSettings, saveSettings } from './settings';
import { chainTrusted, fingerprint } from './trust';

const PAGES = join(__dirname, '..', 'pages');
const ASSETS = join(__dirname, '..', 'assets');
const NAS_MARKER = '.cycle360-nas';
const HOUR = 3_600_000;

let win: BrowserWindow | null = null;
let settingsWin: BrowserWindow | null = null;
let tray: Tray | null = null;
let quitting = false;
let unread = 0;

// ---------- server address and trust ----------

/** "cycle360.local" → "https://cycle360.local". Plain http only for this computer (development). */
function normalize(input: string): string | null {
  let s = input.trim();
  if (!s) return null;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname);
    if (u.protocol === 'http:' && !local) return null;
    return u.origin;
  } catch { return null; }
}

const serverOrigin = () => getSettings().server ?? null;
const serverHost = () => { const s = serverOrigin(); return s ? new URL(s).hostname : null; };

/** Accept the studio server only if its chain ends at the pinned root (or, with no pin, a publicly trusted chain). */
/** When the studio server's certificate was last refused (a refusal shows up as a plain network error). */
let lastCertRefusal = 0;

function guard(ses: Session) {
  ses.setCertificateVerifyProc((req, done) => {
    const host = serverHost();
    if (!host || req.hostname !== host) return done(-3); // anything else: Chromium's normal checks
    const { rootPem } = getSettings();
    const ok = rootPem ? chainTrusted(req.certificate, req.hostname, rootPem) : req.verificationResult === 'net::OK';
    if (!ok) lastCertRefusal = Date.now();
    return done(ok ? 0 : -2);
  });
}

/** One-off session used while connecting, before anything is trusted. */
async function probe(origin: string, acceptAnyCert: boolean) {
  const ses = session.fromPartition(`probe-${Date.now()}`, { cache: false });
  const host = new URL(origin).hostname;
  let publicOk = false;
  ses.setCertificateVerifyProc((req, done) => {
    if (req.hostname !== host) return done(-2);
    publicOk = req.verificationResult === 'net::OK';
    done(acceptAnyCert || publicOk ? 0 : -2);
  });
  const get = async (path: string) => {
    const r = await ses.fetch(`${origin}${path}`, { signal: AbortSignal.timeout(8000) });
    return { ok: r.ok, status: r.status, text: await r.text() };
  };
  return { get, publicOk: () => publicOk };
}

// ---------- windows ----------

const isLocalPage = (url: string) => url.startsWith(pathToFileURL(PAGES).href);
const isServer = (url: string) => { try { return new URL(url).origin === serverOrigin(); } catch { return false; } };

function harden(w: BrowserWindow) {
  w.webContents.setWindowOpenHandler(({ url }) => {
    if (isServer(url)) { void w.loadURL(url); return { action: 'deny' }; }
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
    return { action: 'deny' };
  });
  w.webContents.on('will-navigate', (e, url) => {
    if (isServer(url) || isLocalPage(url)) return;
    e.preventDefault();
    if (/^https?:\/\//.test(url)) void shell.openExternal(url);
  });
}

function makeWindow(opts: Electron.BrowserWindowConstructorOptions = {}) {
  const w = new BrowserWindow({
    width: 1360, height: 860, minWidth: 380, minHeight: 560, show: false,
    backgroundColor: '#0e131d', title: 'Cycle 360', icon: join(ASSETS, 'tray.png'), autoHideMenuBar: true,
    ...opts,
    webPreferences: {
      preload: join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, webviewTag: false, spellcheck: true,
      additionalArguments: [`--c360-version=${app.getVersion()}`],
    },
  });
  harden(w);
  return w;
}

const page = (name: string, query: Record<string, string> = {}) => {
  const u = pathToFileURL(join(PAGES, name));
  for (const [k, v] of Object.entries(query)) u.searchParams.set(k, v);
  return u.href;
};

function showMain() {
  if (!win) return;
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function openMain(path = '/') {
  const origin = serverOrigin();
  if (!win) {
    win = makeWindow();
    win.on('close', (e) => { if (!quitting) { e.preventDefault(); win?.hide(); } });
    win.on('closed', () => { win = null; });
    win.webContents.on('did-fail-load', (_e, code, desc, url, isMain) => {
      if (!isMain || code === -3) return; // -3: aborted by a new navigation
      const refused = Date.now() - lastCertRefusal < 15_000;
      const reason = refused || (code <= -200 && code > -300) ? 'certificate' : 'offline';
      void win?.loadURL(page('offline.html', { reason, detail: `${desc} (${code})`, url }));
    });
    win.once('ready-to-show', () => { if (!process.argv.includes('--hidden')) showMain(); });
  }
  void win.loadURL(origin ? origin + path : page('connect.html'));
}

function openSettings() {
  if (settingsWin) { settingsWin.focus(); return; }
  settingsWin = makeWindow({ width: 560, height: 680, resizable: false, minimizable: false, parent: win ?? undefined });
  settingsWin.on('closed', () => { settingsWin = null; });
  settingsWin.once('ready-to-show', () => settingsWin?.show());
  void settingsWin.loadURL(page('settings.html'));
}

// ---------- tray and badge ----------

function trayMenu() {
  const s = getSettings();
  return Menu.buildFromTemplate([
    { label: `Cycle 360${unread ? ` · ${unread} unread` : ''}`, enabled: false },
    { label: 'Open Cycle 360', click: showMain },
    { label: 'My jobs', click: () => { openMain('/jobs'); showMain(); } },
    { label: 'Approvals', click: () => { openMain('/approvals'); showMain(); } },
    { type: 'separator' },
    { label: 'Start at login', type: 'checkbox', checked: s.startAtLogin, click: (i) => setStartAtLogin(i.checked) },
    { label: 'Settings…', click: openSettings },
    { type: 'separator' },
    { label: 'Quit', click: () => { quitting = true; app.quit(); } },
  ]);
}

function makeTray() {
  const icon = process.platform === 'darwin'
    ? nativeImage.createFromPath(join(ASSETS, 'trayTemplate.png'))
    : nativeImage.createFromPath(join(ASSETS, 'tray.png'));
  if (process.platform === 'darwin') icon.setTemplateImage(true);
  tray = new Tray(icon);
  tray.setToolTip('Cycle 360');
  tray.setContextMenu(trayMenu());
  tray.on('click', () => { if (process.platform !== 'darwin') showMain(); });
}

function setUnread(n: number) {
  unread = n;
  tray?.setToolTip(n ? `Cycle 360 · ${n} unread` : 'Cycle 360');
  tray?.setContextMenu(trayMenu());
  if (process.platform === 'darwin') {
    app.dock?.setBadge(n ? String(n) : '');
    tray?.setTitle(n ? String(n) : '');
  } else {
    win?.setOverlayIcon(n ? nativeImage.createFromPath(join(ASSETS, 'badge.png')) : null, n ? `${n} unread` : '');
  }
}

function setStartAtLogin(on: boolean) {
  saveSettings({ startAtLogin: on });
  if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: on, args: ['--hidden'] });
  tray?.setContextMenu(trayMenu());
}

// ---------- Open in NAS ----------

type OpenResult = 'opened' | 'not_set' | 'not_connected' | 'missing';

async function openFolder(rel: unknown): Promise<OpenResult> {
  const base = getSettings().nasBase;
  if (!base) return 'not_set';
  if (typeof rel !== 'string' || rel.length > 500 || isAbsolute(rel) || /[:\\]/.test(rel)) return 'missing';
  const parts = rel.split('/').filter(Boolean);
  if (!parts.length || parts.some((p) => p === '..' || p === '.')) return 'missing';
  if (!existsSync(base)) return 'not_connected';
  const root = resolve(base);
  const target = resolve(root, ...parts);
  if (!target.startsWith(root + sep)) return 'missing';
  if (!existsSync(target)) return 'missing';
  return (await shell.openPath(target)) === '' ? 'opened' : 'not_connected';
}

// ---------- updates (from the studio server, never the internet) ----------

let pendingUpdate: { version: string; mode: 'restart' | 'download'; url?: string } | null = null;

function announceUpdate() {
  if (pendingUpdate && win && isServer(win.webContents.getURL())) win.webContents.send('desktop:update', pendingUpdate);
}

const newer = (a: string, b: string) => {
  const pa = a.split('.').map(Number), pb = b.split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] ?? 0) !== (pb[i] ?? 0)) return (pa[i] ?? 0) > (pb[i] ?? 0);
  return false;
};

async function checkUpdates() {
  const origin = serverOrigin();
  if (!origin || !app.isPackaged || pendingUpdate) return;
  try {
    if (process.platform === 'win32') {
      autoUpdater.setFeedURL({ provider: 'generic', url: `${origin}/downloads/` });
      await autoUpdater.checkForUpdates();
      return;
    }
    // Mac: unsigned apps cannot replace themselves, so offer the new .dmg instead.
    const r = await session.defaultSession.fetch(`${origin}/downloads/latest-mac.yml`);
    if (!r.ok) return;
    const text = await r.text();
    const version = /^version:\s*(\S+)/m.exec(text)?.[1];
    const file = [...text.matchAll(/url:\s*(\S+)/g)].map((m) => m[1]).find((u) => u.endsWith('.dmg'));
    if (version && file && newer(version, app.getVersion())) {
      pendingUpdate = { version, mode: 'download', url: `${origin}/downloads/${encodeURIComponent(file)}` };
      announceUpdate();
    }
  } catch { /* server unreachable or no update files: try again later */ }
}

autoUpdater.autoDownload = true;
autoUpdater.autoInstallOnAppQuit = true;
autoUpdater.on('update-downloaded', (info) => { pendingUpdate = { version: info.version, mode: 'restart' }; announceUpdate(); });
autoUpdater.on('error', () => { /* checked again next hour */ });

// ---------- messages from pages ----------

/** Page bridge calls are accepted only from the studio server's pages; setup calls only from our own pages. */
const fromServer = (e: IpcMainEvent | IpcMainInvokeEvent) => !!e.senderFrame && isServer(e.senderFrame.url);
const fromLocal = (e: IpcMainEvent | IpcMainInvokeEvent) => !!e.senderFrame && isLocalPage(e.senderFrame.url);

function registerIpc() {
  ipcMain.handle('desktop:openFolder', (e, rel) => (fromServer(e) ? openFolder(rel) : 'missing'));
  ipcMain.on('desktop:focus', (e) => { if (fromServer(e)) showMain(); });
  ipcMain.on('desktop:setUnread', (e, n) => { if (fromServer(e) && Number.isInteger(n) && n >= 0 && n < 100_000) setUnread(n); });
  ipcMain.on('desktop:openSettings', (e) => { if (fromServer(e)) openSettings(); });
  ipcMain.on('desktop:ready', (e) => { if (fromServer(e)) announceUpdate(); });
  ipcMain.on('desktop:installUpdate', (e) => {
    if (!fromServer(e) || !pendingUpdate) return;
    if (pendingUpdate.mode === 'restart') { quitting = true; autoUpdater.quitAndInstall(); }
    else if (pendingUpdate.url) void shell.openExternal(pendingUpdate.url);
  });

  // Connect screen: step 1 reads the server and its root certificate, step 2 trusts it.
  let pending: { origin: string; rootPem: string | null } | null = null;
  ipcMain.handle('local:connect', async (e, input: unknown) => {
    if (!fromLocal(e) || typeof input !== 'string') return { error: 'bad_request' };
    const origin = normalize(input);
    if (!origin) return { error: 'That address does not look right. Example: cycle360.local' };
    try {
      const p = await probe(origin, true);
      const health = await p.get('/api/v1/health');
      if (!health.ok || !JSON.parse(health.text).ok) return { error: 'Found a server, but Cycle 360 is not answering there.' };
      if (origin.startsWith('http:')) { pending = { origin, rootPem: null }; return { trusted: true }; }
      const root = await p.get('/api/v1/system/root-cert');
      if (root.ok && root.text.includes('BEGIN CERTIFICATE')) {
        pending = { origin, rootPem: root.text };
        return { fingerprint: fingerprint(root.text) };
      }
      // No studio root: only a publicly trusted certificate is acceptable.
      const strict = await probe(origin, false);
      await strict.get('/api/v1/health');
      if (strict.publicOk()) { pending = { origin, rootPem: null }; return { trusted: true }; }
      return { error: 'The server has no security certificate the app can check. Ask your Admin.' };
    } catch {
      return { error: 'Could not reach that address. Check the address, the office network or Tailscale.' };
    }
  });
  ipcMain.handle('local:trust', (e) => {
    if (!fromLocal(e) || !pending) return false;
    saveSettings({ server: pending.origin, rootPem: pending.rootPem ?? undefined });
    pending = null;
    openMain();
    return true;
  });

  // Settings and the offline page.
  ipcMain.handle('local:getSettings', (e) => {
    if (!fromLocal(e)) return null;
    const s = getSettings();
    return {
      server: s.server ?? null, fingerprint: s.rootPem ? fingerprint(s.rootPem) : null, nasBase: s.nasBase ?? null,
      nasOk: !!s.nasBase && existsSync(join(s.nasBase, NAS_MARKER)), nasExists: !!s.nasBase && existsSync(s.nasBase),
      startAtLogin: s.startAtLogin, version: app.getVersion(), platform: process.platform,
    };
  });
  ipcMain.handle('local:chooseNas', async (e) => {
    if (!fromLocal(e)) return null;
    const r = await dialog.showOpenDialog(settingsWin ?? win!, { title: 'Choose the studio Jobs folder on the NAS', properties: ['openDirectory'] });
    if (r.canceled || !r.filePaths[0]) return null;
    saveSettings({ nasBase: r.filePaths[0] });
    return r.filePaths[0];
  });
  ipcMain.handle('local:setStartAtLogin', (e, on: unknown) => { if (fromLocal(e) && typeof on === 'boolean') setStartAtLogin(on); });
  ipcMain.handle('local:changeServer', (e) => {
    if (!fromLocal(e)) return;
    saveSettings({ server: undefined, rootPem: undefined });
    settingsWin?.close();
    openMain();
    showMain();
  });
  ipcMain.handle('local:retry', (e, url: unknown) => {
    if (!fromLocal(e)) return;
    openMain(typeof url === 'string' && isServer(url) ? new URL(url).pathname : '/');
  });
  ipcMain.handle('local:openSettings', (e) => { if (fromLocal(e)) openSettings(); });
}

// ---------- start ----------

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', showMain);
  app.on('before-quit', () => { quitting = true; });
  app.on('activate', showMain);
  app.on('window-all-closed', () => { /* stay in the tray */ });
  app.on('web-contents-created', (_e, wc) => {
    wc.on('will-attach-webview', (ev) => ev.preventDefault());
  });

  void app.whenReady().then(() => {
    app.setAppUserModelId('com.360bc.cycle360'); // Windows pop-ups show the app name
    for (const ses of [session.defaultSession, session.fromPartition('electron-updater', { cache: false })]) guard(ses);
    session.defaultSession.setPermissionRequestHandler((wc, perm, done) => {
      done(isServer(wc.getURL()) && ['notifications', 'clipboard-sanitized-write', 'fullscreen'].includes(perm));
    });
    session.defaultSession.setPermissionCheckHandler((wc, perm) => !!wc && isServer(wc.getURL()) && ['notifications', 'clipboard-sanitized-write'].includes(perm));
    registerIpc();
    Menu.setApplicationMenu(process.platform === 'darwin' ? Menu.buildFromTemplate([
      { role: 'appMenu' }, { role: 'editMenu' }, { role: 'viewMenu' }, { role: 'windowMenu' },
    ]) : null);
    makeTray();
    if (app.isPackaged) app.setLoginItemSettings({ openAtLogin: getSettings().startAtLogin, args: ['--hidden'] });
    openMain();
    if (!serverOrigin() || !process.argv.includes('--hidden')) win?.once('ready-to-show', showMain);
    setTimeout(() => void checkUpdates(), 20_000);
    setInterval(() => void checkUpdates(), HOUR);
  });
}

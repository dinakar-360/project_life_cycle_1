# Cycle 360 desktop app

A small Electron app around the studio server's web app, with a tray icon, desktop pop-ups, **Open in NAS** and updates from the studio server. It keeps no copy of the screens, so web updates reach everyone without reinstalling.

This folder is its own npm project, separate from the main workspaces, so the server's Docker build never downloads Electron.

## Build

```sh
cd desktop
npm ci
node node_modules/electron/install.js   # downloads Electron itself (npm skips install scripts here)
npm run dist:win    # on Windows → release/Cycle360-Setup-<version>.exe + latest.yml
npm run dist:mac    # on a Mac   → release/Cycle360-<version>.dmg + .zip + latest-mac.yml
```

A Mac installer can only be built on a Mac. Without one, use GitHub → Actions → **Desktop installers** → Run workflow, which builds both.

Copy everything in `release/` (installers, `.blockmap`, `latest*.yml`) to the `downloads/` folder next to the app on the NAS. See `docs/NAS_SETUP.md` section 6.

To release an update, raise `version` in `package.json`, build, and copy the new files to `downloads/`.

## Try it in development

```sh
npm start
```

Type `http://localhost:5173` on the connect screen. Plain http is accepted only for this computer; every other address must be https.

## How it stays safe

- **HTTPS trust.** On first connect the app downloads Caddy's root certificate from the server and shows its fingerprint. The person checks it against Super Admin → System and trusts it. After that, the server is accepted only if its certificate chain is valid, matches the host name and ends at that root. Certificate checks are never switched off in general.
- **Pages get no Node access.** Context isolation and the sandbox are on. The studio pages get only `window.cycle360Desktop`: `openFolder`, `focus`, `setUnread`, `openSettings`, `onUpdate` and `installUpdate`. The main process accepts these only from the studio server's own pages.
- **Open in NAS** accepts only relative paths inside the NAS folder set on that PC. It refuses `..`, drive letters and absolute paths.
- **Navigation.** The window can only show the studio server and the app's own pages. Other links open in the normal browser.
- **Permissions.** Only notifications and clipboard writes are allowed.
- **Updates** come from the studio server (`/downloads`) over the same pinned HTTPS. Installers are unsigned for now. Mac apps can't update themselves while unsigned, so they offer the new `.dmg` instead.

## Files

| File | What it does |
|---|---|
| `src/main.ts` | Windows, tray, IPC, Open in NAS, updates |
| `src/trust.ts` | Certificate chain check against the pinned root |
| `src/preload.ts` | The bridge given to pages |
| `src/settings.ts` | Per-computer settings (`settings.json` in the app's data folder) |
| `pages/` | Connect, Settings and "can't reach the server" screens |
| `assets/` | Icons (`npm run icons` redraws them) |

# Phase 7 plan: desktop apps + go-live

Status: approved and built 2026-12-11. Results in `docs/SECURITY_CHECK.md`; setup in `docs/SERVER_PC_SETUP.md` sections 8–10; desktop app in `desktop/`.

Goal: staff install Cycle 360 once on Windows (and Mac if needed), it updates itself, and the server PC is safe to run the studio on: tested backups with an off-site copy, an alert when something breaks, a test copy for updates, and a security check before go-live.

## 1. Desktop app (Electron)

| Part | Plan |
|---|---|
| What it is | A thin window around the Cycle 360 website on the server PC. It does **not** bundle its own copy of the screens, so a web update reaches everyone without reinstalling |
| First run | "Connect to your studio" screen: type the server address (e.g. `cycle360.local`), the app checks `/api/v1/health` and remembers it |
| HTTPS | Caddy uses its own certificate. The app trusts **only** that server's certificate (saved on first run after you confirm its fingerprint), never "ignore all certificate errors" |
| Open in NAS | The job page's "Open in NAS" button opens the folder in Explorer / Finder. Each PC maps the NAS once (Settings: `Z:\` on Windows, `/Volumes/Studio` on Mac); the server sends the path inside the NAS, the app adds the local start |
| Notifications | Native Windows / Mac pop-ups from the existing live updates; click opens the job |
| Tray / menu bar | Icon with the unread count; menu: Open, My jobs, Start at login, Quit |
| Updates | Checks the server PC for a newer installer (served by Caddy at `/downloads`), downloads it in the background, shows "Restart to update". Nothing goes through the internet |
| Safety | No Node access in the page (context isolation, sandbox); the page may only call `openFolder(path)` and `notify()`; links to other sites open in the normal browser; the window can only load the studio server |
| Build | `apps/desktop` workspace, electron-builder: `Cycle360-Setup.exe` (NSIS) and `Cycle360.dmg` |

Browser use keeps working as now; there "Open in NAS" still copies the path.

## 2. Go-live (server PC)

| Item | Plan | Today |
|---|---|---|
| Backups | Nightly DB dump (exists) **plus** the NAS files' versions folder snapshot from the NAS's own tool | DB dump nightly, 30 days |
| Off-site copy | **Not now** (your choice). The System page shows a warning that backups are only on the NAS; restic to a cloud bucket can be added later | none |
| Restore test | A script that restores last night's dump into a throwaway database and counts rows; runs weekly, result shows on the System page | manual only |
| Health alert | A small checker container: if the app, database, NAS mount or backup fails, or disk is over 85 %, Super Admin gets a bell notification and desktop pop-up (no email) | `/health` endpoint only |
| System page (Super Admin) | Version, uptime, last backup + size, last off-site copy, last restore test, NAS free space, desktop installer version | none |
| Staging | A second stack (`docker compose -p cycle360-test`) on the server PC with its own database and a test NAS folder, port 8443, to try an update before the real one | none |
| Update steps | `deploy/update.sh`: back up → pull new version → start → health check → roll back on failure | manual |
| Security check | Fix `npm audit` findings, run a basic scan (OWASP ZAP baseline) against staging, check headers, rate limits, roles; write the result in `docs/SECURITY_CHECK.md` | partial |
| Performance | Load the job board / stats / reports with a year of fake data; fix anything over 1 s | not checked |
| PDF fonts | Bundle Noto Sans (+ Tamil) so non-English text prints correctly in reports | Latin only |

## 3. Not in Phase 7
- AI helpers (quick assign, report writer, weekly digest): suggest a separate Phase 8 after a few weeks of real use.
- Client approval links, WhatsApp API, phone app.

## 4. Database changes
Small: a `SystemCheck` table (kind, ok, detail, at) for backup / restore / health results. Nothing else changes.

## 5. Decided 2026-12-11
- Windows **and** Mac installers.
- Unsigned for now (staff allow it once; signing can be added later).
- No off-site copy for now.
- Alerts in the app only.
- AI helpers: suggested as Phase 8 after real use.

## 6. Built differently from the plan (and why)
- **Health checks run inside the app** (every 5 minutes) instead of a separate checker container. Simpler, and it can read the backups and NAS directly. If the whole app is down, Docker restarts it and the desktop app shows "Can't reach the studio server".
- **HTTPS trust pins Caddy's root certificate**, not one server certificate. Caddy renews its own server certificates every few hours, so pinning one would break.
- **Mac updates** offer the new `.dmg` instead of restarting into it: an unsigned Mac app cannot replace itself.
- **Speed check found a real problem**: the job list could drop current jobs after a few months. Fixed; see `docs/SECURITY_CHECK.md`.
- **New table name** `system_checks`, matching the other tables.

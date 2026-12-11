# Security and speed check before go-live (Phase 7)

Done on 2026-12-11 against the development setup on one PC. Before go-live, also do the steps under **Still to do on the server PC**.

## What was checked

| Area | Check | Result |
|---|---|---|
| Dependencies | `npm audit --omit=dev` (everything that runs on the server) | **0 issues**. `@fastify/static` updated 8 → 11; `effect` (Prisma CLI) and `image-size` (listed by pptxgenjs, never loaded) pinned to fixed versions |
| Dependencies | `npm audit` including build tools | 1 low issue left: esbuild's own dev server on Windows. The app doesn't use it (Vite and tsx only call esbuild to compile), and it is not in the Docker image |
| HTTP headers | `curl -I /api/v1/health` | CSP (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), HSTS, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, COOP/CORP same-origin, no `X-Powered-By`; Caddy removes `Server` |
| Sign-in | Session cookie | `HttpOnly`, `Secure` (behind Caddy), `SameSite=Strict`, 7 days, idle 12 h. Login rate-limited (10/min), account locks after 5 failures |
| CSRF | POST without the app header | 403 |
| Access | No session → `/jobs`, `/system` | 401 |
| Access | Admin → `/system` | 403 (Super Admin only; automatic test) |
| Access | Roles on every route | Covered by the existing server tests (designers see only their own jobs, stats and reports) |
| Paths | `/downloads/../secret.txt`, `..%2f`, `%2e%2e`, hidden files, folder listing | All refused; nothing outside the downloads folder is served (automatic test) |
| Paths | NAS file paths | Every name cleaned and checked to stay inside `NAS_ROOT` (Phase 4); the app never deletes NAS files |
| Uploads | Logo uploads | PNG/JPG only, type checked from the bytes, re-encoded; SVG refused (Phase 6) |
| Desktop app | Page isolation | Context isolation and sandbox on; `require` and `process` are not reachable from pages (checked in the running app) |
| Desktop app | Open in NAS | `../etc`, `C:/Windows`, `2026/../../x` and backslash paths refused; a real folder opened (checked in the running app) |
| Desktop app | HTTPS pinning | Chain to the trusted root accepted; wrong host name, another root, or a missing link refused (tested with a generated root → intermediate → server chain) |
| Desktop app | Navigation | Following a link to another site keeps the app on the studio page and opens the link in the normal browser |
| Backups | Restore test | Last dump restored into a throwaway database and checked (99 rows in 1 s on development data), then removed |

## Speed (one year of work)

`PERF=1 npx vitest run test/perf.test.ts` (in `apps/server`) fills the test database with 4,000 jobs, 5,334 versions, 9,094 reviews, 8,000 time entries and 26 people, then times each call three times. Budget: 1 second.

| Screen | Call | Median |
|---|---|---|
| Job board (Admin) | `/jobs` | 185 ms |
| Approvals queue | `/jobs?stage=` | 21 ms |
| Job search | `/jobs?q=` | 30 ms |
| My jobs (designer) | `/jobs` | 27 ms |
| Studio stats | `/stats/studio` | 81 ms |
| My stats (designer) | `/stats/me` | 150 ms |
| Reports | `/reports` | 20–24 ms |
| Time log, Clients, Team, Notifications, System | | 5–10 ms |

**Found and fixed.** The job list returned "the first 500 jobs by due date". After about four months of work the Job board would have shown old finished jobs and dropped the current ones. It now always returns every open job, plus jobs finished in the last 90 days (at most 1,500). Search still covers everything. The test checks that all 120 open jobs appear among 4,000.

## Still to do on the NAS (before go-live)

Setup: `docs/NAS_SETUP.md` (Cycle 360 runs on BC-NAS, a Synology DS425+).

1. Run a ZAP baseline scan from any PC with Docker against the NAS (or the test copy on 9443):
   `docker run --rm -t ghcr.io/zaproxy/zaproxy:stable zap-baseline.py -t https://NAS_ADDRESS:8443 -I`
   Note any warnings here.
2. Confirm from another PC that only DSM's own ports and 8443 (9443 for the test copy) answer; Postgres (5432) must not.
3. Run `docker compose exec backup sh /restore-test.sh` once and check the System page shows it.
4. Install the desktop app on one Windows PC and one Mac; check the security code matches the System page.

**Rehearsed on 2026-12-11:**
- The full stack ran on a development PC exactly as configured for the NAS: app as user 1027:100, Caddy on a custom HTTPS port, and the root certificate copied into `certs/`.
- The desktop app connected over HTTPS. Its security code matched OpenSSL's fingerprint of the root, and the sign-in page loaded.
- With a different certificate trusted instead, the app refused the server and showed "Security check failed".
- The rehearsal found that Caddy stores its root certificate readable only by itself. The app could not have read it, so the setup now copies the public certificate into `certs/`.

## Accepted for now

- **No off-site backup** (your decision). A fire, theft or ransomware could take the NAS and its backups together. The System page shows a warning.
- **Unsigned installers** (your decision). Staff allow them once. Mac apps update by downloading the new `.dmg`.
- **Report PDFs** print English and Tamil. Other scripts become "?".

# Cycle 360 · 360 BC project life cycle

The studio app for 360 BC The Brand Club. Admins assign creative jobs, designers and editors deliver them, and every creative goes Admin → Super Admin → Client approval, with correction rounds tracked along the way.

- **Plan:** [BLUEPRINT.md](BLUEPRINT.md) (approved Phase 0) · [PRODUCTION_REQUIREMENTS.md](PRODUCTION_REQUIREMENTS.md)
- **Design system and approved screens:** [docs/ui](docs/ui/README.md)

## Status

| Phase | State |
|---|---|
| 0 · Blueprint | Approved |
| 1 · Repo + UI shell | Approved |
| 2 · Database + backend design | Approved: [docs/PHASE2_DATA_AND_API.md](docs/PHASE2_DATA_AND_API.md) |
| 3 · Server, database, real sign-in | **In review** |
| 4 · Files on the NAS, time log, live updates | Next |

## Run it on a development PC

Needs Node.js 24 and Docker Desktop.

```bash
npm install
cp .env.example .env                       # set DB_PASSWORD
cp apps/server/.env.example apps/server/.env   # same password in both URLs
npm run dev:db                             # PostgreSQL in Docker
npm run db:deploy -w @cycle360/server      # create the tables
npm run db:seed -w @cycle360/server        # job types + demo people and jobs
npm run dev:server                         # API on :3000
npm run dev:web                            # app on http://localhost:5173
```

The sign-in page of a development build has buttons for the demo accounts. Their password is `DEMO_PASSWORD` in `apps/server/src/seed-data.ts`; production builds have no demo accounts.

Tests: `npm test` (life-cycle rules, working hours, and the API against a separate `cycle360_test` database).

## Run it in the studio

See [docs/SERVER_PC_SETUP.md](docs/SERVER_PC_SETUP.md): Ubuntu server PC, Docker, the NAS over SMB, Tailscale for remote access, nightly backups, and the first Super Admin.

## Layout

```
packages/shared     life-cycle rules, working hours, input checks and API types, used by server and app
apps/server         Fastify API + PostgreSQL (Prisma). Sign-in, roles, jobs, approvals, audit log
  prisma/           database schema and migrations
  src/routes/       auth, users and clients, jobs and life-cycle actions
  test/             API tests
apps/web            React app (approved Phase 1 screens, now on the real API)
deploy/             Caddy (HTTPS) and database init
docs/ui             approved UI hand-off (reference only)
```

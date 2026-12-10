# Cycle 360 · 360 BC project life cycle

The studio app for 360 BC The Brand Club. Admins assign creative jobs, designers and editors deliver them, and every creative goes Admin → Super Admin → Client approval, with correction rounds tracked along the way.

- **Plan:** [BLUEPRINT.md](BLUEPRINT.md) (approved Phase 0) · [PRODUCTION_REQUIREMENTS.md](PRODUCTION_REQUIREMENTS.md)
- **Design system and approved screens:** [docs/ui](docs/ui/README.md)

## Status

| Phase | State |
|---|---|
| 0 · Blueprint | Approved |
| 1 · Repo + UI shell | Approved: clickable screens with sample data |
| 2 · Database + backend design | **In review**: [docs/PHASE2_DATA_AND_API.md](docs/PHASE2_DATA_AND_API.md) |
| 3 · Backend + login | Next |

## Run the preview (Phase 1)

Needs Node.js 20 or later.

```bash
cd apps/web
npm install
npm run dev
```

Open http://localhost:5173 and pick a role on the sign-in page (Super Admin, Admin, Designer, Video editor). Passwords aren't checked in this preview. Approve, Request changes, Assign job and Upload all work on sample data, which is kept until the browser tab closes.

## Layout

```
apps/web        React + TypeScript + Vite app (desktop wrapper and server come in later phases)
  src/design-system   tokens.css, component styles and fonts from docs/ui
  src/lib/workflow.ts the life-cycle rules (stages, who approves what, NAS paths)
  src/lib/store.tsx   in-memory job store; Phase 3 replaces it with the API
  src/data            domain types and sample data
  src/pages           Login, Admin dashboard, Job board, Approvals, Approval detail, Super Admin overview, Designer workspace
docs/ui         approved UI hand-off (reference only)
```

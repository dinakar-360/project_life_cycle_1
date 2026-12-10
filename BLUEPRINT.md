# 360 BC · Project Life Cycle Software: Blueprint (Phase 0, for approval)

Status: **draft, waiting for your approval**. Nothing is built yet. The approved UI hand-off is copied into `docs/ui/`.

---

## 1. What we are building (one paragraph)

One internal studio app for 360 BC. The Admin assigns jobs (it replaces the daily Google Sheet). Designers and editors work on them, upload versions, and send them for review. Each creative goes Admin → Super Admin → Client. Any "changes" send the job back to the designer as a new round. When the client approves, the job is done and filed on the NAS. The app also builds statistics, performance ratings and client reports (PDF + PPT). It replaces the WhatsApp approval groups.

## 2. Name suggestions

| Name | Why |
|---|---|
| Orbit | The 360 logo has an orbit through the "0"; every job goes round the approval loop |
| 360 Loop | Says "correction cycle" plainly |
| ClubFlow | Ties to "The Brand Club" |
| **Cycle 360** (chosen) | Literal: project life cycle + 360 |
| BrandDesk | A studio desk for brand work |

## 3. The life cycle (the core of the app)

```
 Assigned ─► In progress ─► Admin review ─► Super Admin review ─► With client ─► Approved (done)
                 ▲               │                  │                   │
                 └──── Changes requested (round 2, 3 …) ◄───────────────┘
   Any stage ─► Cancelled          Rush / overdue = a flag, not a stage
```

- Every send-back is a numbered **round** with a note ("Make the QR bigger…") and a new **version** (v1, v2…). That is what feeds the stats: rounds per job, first-time approval %, turnaround.
- **Reports** (decided 10 Dec 2026): each designer or editor builds **one report per client per month** showing what *they* made for that client that month, as PDF and PPT. It goes through the same chain: Draft → Admin → Super Admin → Sent to client. Admins approve reports; they don't create them.

## 4. Panels: one app, different homes per role

You don't need separate apps. You need **one app with role-based screens**. Everyone logs in to the same app and sees only what their role allows. This matches the 5 approved screens:

| Role | Home screen (from the design) | Can do |
|---|---|---|
| **Super Admin** (company head) | Studio overview (`SuperAdmin`) | Everything; final approval; all stats & ratings; users; settings |
| **Admin** | Admin dashboard (`Main`), Job board, Approvals | Assign/reassign jobs, set priority & deadline, first approval (creatives and reports), record client feedback, team stats |
| **Designer / Editor / Retoucher** | Designer workspace (`Designer`) | Own jobs, timer, upload versions, see change notes, **own** stats only, **monthly client reports** of their own creatives |
| Client (later, optional) | Simple approval link | Approve / request changes on what was sent to them |

The shared "common dashboard" is the Job board: everyone sees the open jobs, but only the people allowed to act get the buttons.

## 5. Architecture (kept simple on purpose)

```
 Windows PC ┐                         ┌──────────── Company NAS (office) ─────────────┐
 Mac        ├─► Cycle 360 (desktop) ──┤  Docker:                                       │
 Browser    ┘   or browser             │   • API server (Node.js + TypeScript)          │
 Phone (later: same web app)           │   • PostgreSQL database                        │
                                        │   • Live updates (WebSocket)                   │
 Home / outside ─► VPN (Tailscale) ────┤   • Nightly backups                            │
                                        │  Shared folder: /Studio/Clients/… (files)      │
                                        └────────────────────────────────────────────────┘
```

**One server = one source of truth.** That answers your sync question: the desktop app, the website and a future phone app are all just *screens* on the same API. When the Admin approves on a PC, the server saves it and pushes a live update (WebSocket) to every open app. There is nothing to "sync" between apps because no app keeps its own copy.

### Technology choices

| Part | Choice | Why |
|---|---|---|
| Frontend | **React + TypeScript + Vite**, the design tokens from `docs/ui` | Rebuilds the approved liquid-glass screens exactly; light + dark from the same tokens |
| Desktop (Windows + macOS) | **Electron** wrapper around the same frontend | All TypeScript (one language for the team); native file drag-drop, "Open in NAS", desktop notifications, auto-update. Builds `.exe` and `.dmg` |
| Web / phone | Same frontend served by the NAS (installable as a PWA) | Zero extra code; a native mobile app is not needed for v1 |
| Backend | **Node.js + Fastify + TypeScript**, **Prisma** ORM | Fast, typed, one language end to end, easy to hire for |
| Database | **PostgreSQL** in Docker on an office server PC (decided: the NAS has no Docker) | Reliable, free, handles stats queries well |
| Files | NAS shared folder (SMB) | Designers keep working in Photoshop/Illustrator/Premiere straight from the NAS; the app stores the path + a preview |
| Reports | HTML templates → **PDF** (Playwright) and **PPTX** (pptxgenjs) | One template per client style, both formats from the same data |
| Live updates | WebSocket (Socket.IO) | Approvals and assignments appear instantly |
| Remote access | **Tailscale VPN** (free up to 3 users / cheap after) or the NAS's own VPN | The NAS is **never** opened to the internet |
| Backups | Nightly DB dump + NAS snapshot + one off-site copy (e.g. Backblaze B2 or Google Drive, encrypted) | The NAS alone is a single point of failure |

**Do we need storage besides the NAS?** Only for the off-site backup copy (strongly recommended: fire/theft/ransomware). Everything live stays on the NAS.

### NAS requirements (please check)
**Decided (10 Dec 2026):** the NAS has no Docker, so Cycle 360 runs on a small always-on server PC; the NAS keeps the files. See `docs/PHASE2_DATA_AND_API.md` section 1.1.

## 6. NAS folder structure (auto-created by the app)

Matches the path in the approved Designer screen:

```
Studio/
└── 2026/
    └── 12-Dec/
        └── RLD/
            ├── Hem/
            │   ├── 10-Digital-zone-flyer/
            │   │   ├── 01-Brief/          brief, references, client mail screenshots
            │   │   ├── 02-Working/        PSD / AI / PRPROJ (designers save here)
            │   │   ├── 03-Versions/
            │   │   │   ├── v1/            exported JPG/PDF/MP4 sent for review
            │   │   │   └── v2/
            │   │   └── 04-Approved/       final client-approved files
            │   └── Report/
            │       ├── Hem-RLD-Dec-2026.pdf     Hem's monthly report for RLD
            │       └── Hem-RLD-Dec-2026.pptx
            └── David/
                └── 12-New-hoardings/ …
```
Sorted by year → month → client → employee → day + job name (decided 10 Dec 2026). A month's work for a client sits in one folder, with one sub-folder per employee holding their jobs and their report. If a job is reassigned, Cycle 360 moves its folder to the new person; the activity log keeps the history. Files arrive through uploads in Cycle 360, which puts them in the right folder; nobody has to sort by hand.

## 7. Scheduling, priority, working hours

- Studio calendar: Mon–Sat, 10:00 AM–8:00 PM, Asia/Kolkata. Deadlines count **working hours** ("6 working hours" from 6 PM = 2 PM next day).
- Priority: Normal / High / **Rush**. Rush can set an early-morning or 24-hour day; Admin marks those days as "extended shift".
- Automatic flags: due today, overdue, idle (no update for X hours).

## 8. Statistics and ratings

- Studio: delivered per day/week/month/year, ongoing / pending / cancelled, turnaround, first-time approval %, per client.
- Per person: jobs delivered, average time per job, first-time approval %, rounds of changes, deadlines met.
- **Rating (1–5), calculated, not hand-typed**: 40% deadlines met, 30% first-time approval, 20% rounds of changes (fewer = better), 10% volume vs. the team average. Super Admin can tune the weights. A rating calculated this way is fairer and avoids arguments.
- Who sees it: Super Admin and Admin see everyone. Each employee sees **only their own**.

## 9. AI and automation: what we recommend

**v1 = automations, no AI** (simple, reliable, free):
- Auto folder creation, auto version numbering, deadline reminders, overdue alerts, daily summary for Admin at 10 AM, weekly stats email/notification to Super Admin, automatic ratings.

**Later (optional, phase 7), useful AI only:**
- *Quick assign*: paste the Admin's text (like your Google Sheet lines, "RLD - Aura hoardings - New set - 5") and AI turns it into jobs with client, type and quantity.
- *Report writer*: drafts the summary text of the client report from the job data.
- *Weekly digest*: a short plain-language summary for the company head.
No chatbots or "agents" in v1: they add cost and complexity before the basics are in place.

**WhatsApp:** the in-app approvals replace the WhatsApp groups. Optional later: WhatsApp Business API alerts ("2 creatives wait for your approval"). That is a paid, Meta-approved service, so we leave it out of v1.

## 10. Login and security

- Login with work email + password (hashed with Argon2), secure HttpOnly cookie session, auto logout after inactivity, "log out of all devices".
- Lock the account for 15 minutes after 5 wrong passwords. Super Admin resets passwords (no email setup needed in v1).
- Optional 2-step code (authenticator app) for Super Admin and Admin.
- Every approval, reassignment and deletion is written to an **audit log** (who, what, when).
- Deleting a job = moved to "Cancelled/Archived", never erased.
- The full checklist review is in `PRODUCTION_REQUIREMENTS.md`.

## 11. Answers to the Codex questions (our recommendations)

| Question | What it means | Our recommendation |
|---|---|---|
| Who should use the first release? | Pilot group | Super Admin, Admin and **all** designers/editors from day one; it only works if the sheet stops |
| What do Admin & Super Admin approve? | Approval scope | Every creative version and every monthly client report (reports are made by the designer or editor). Admin first, then Super Admin. Super Admin can mark a client "Admin approval is enough" for small adapts |
| Who uses it outside the office? | Remote access | Admin + Super Admin (approve from home/phone); designers when working from home |
| How do designers work with files from home? | Big PSD/AI files | Over the VPN they open the NAS folder like in the office. For slow internet: work locally and upload only the export (JPG/PDF/MP4) to the app |
| How do staff open it on Windows/macOS? | Install method | Install the Cycle 360 desktop app (.exe / .dmg) once; it updates itself. Browser also works |
| How do staff reach company systems from home now? | Current setup | **Question for you**: VPN? AnyDesk? Nothing? (see section 13) |
| How does the first release handle client reports? | Report flow | Each designer/editor generates their monthly report per client (PDF + PPT) in the app; Admin → Super Admin approve; then the Admin **downloads and sends** it by mail/WhatsApp as today. Direct sending comes later |
| What does it show about employee performance? | Stats scope | Section 8 |
| Who records client approvals and changes? | Clients don't log in (v1) | The **Admin** records "Client approved" or "Client wants changes" + pastes the feedback. A client approval link can come later |
| Does this architecture fit? | Sanity check | Yes: one NAS server, one app; no cloud bills |
| Who sees individual stats? | Privacy | Super Admin + Admin see all; each employee sees only their own |

## 12. Phases (each one ends with your approval)

| # | Phase | You approve | Deliverable |
|---|---|---|---|
| 0 | **Blueprint** (this file) | Architecture, scope, answers to section 13 | This document |
| 1 | Repo + UI shell | Clickable screens with sample data, light/dark | GitHub repo connected; React app with all 5 approved screens + login, running in the browser |
| 2 | Database + backend design | Data model (tables) and API list, shown to you **before** coding | Schema diagram + API spec |
| 3 | Backend + login | Working login, roles, users | API in Docker, tested on your NAS |
| 4 | Core workflow | Jobs, assigning, uploads, NAS folders, approval chain, rounds, live updates, notifications | The app replaces the Google Sheet + WhatsApp |
| 5 | Stats + ratings | Dashboards from real data | Studio + personal stats |
| 6 | Reports | Report template **samples** first, then generator | Monthly PDF + PPT per employee per client, in client style |
| 7 | Desktop apps + go-live | Installers, VPN, backups, security check | .exe + .dmg, backup plan tested |
| 8 | Optional extras | Pick what you want | AI quick assign, client approval link, WhatsApp alerts, phone use |

Model use (to save tokens): Opus for architecture, data model, security and report design; Sonnet for routine screens, CRUD and tests.

## 13. Questions I need answered before Phase 1

1. **NAS**: no Docker, so a separate server PC runs the app (decided). Brand/model still useful for the setup guide.
2. **Remote access**: decided: **Tailscale** (nothing in place today).
3. **Team size**: how many Super Admins, Admins, designers, editors (roughly)?
4. **Name**: decided: **Cycle 360** (10 Dec 2026)
5. **Clients logging in**: confirm "Admin records client feedback" for v1 (no client login yet)?
6. **Existing data**: decided: **start fresh**, no Google Sheet import.
7. **Off-site backup**: OK to keep an encrypted copy on Google Drive / Backblaze?
8. **Light logo**: the hand-off uses an interim light-theme logo; do you have the official file?

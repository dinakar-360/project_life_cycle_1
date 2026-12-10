# Phase 2 · Database and server design (for approval)

Status: **draft, waiting for your approval**. No server code is written until you approve this.
It turns the approved blueprint and the Phase 1 screens into: the tables in the database (section 2), the life-cycle rules the server enforces (section 3), how statistics and ratings are calculated (section 4), files on the NAS (section 5), and the list of server functions the app calls (section 6).

---

## 1. The server stack (unchanged from the blueprint)

| Piece | Choice | Plain-words role |
|---|---|---|
| Database | **PostgreSQL 17** | Stores every job, user, approval and time entry |
| Server | **Node.js 22 + Fastify 5 + TypeScript** | Checks who you are and what you may do, then reads/writes the database and NAS |
| Database access | **Prisma** | Typed queries; safe against SQL injection; versioned "migrations" for every table change |
| Validation | **Zod** | Every input is checked on the server, whatever the app sends |
| Passwords | **Argon2id** | Passwords are stored only as salted hashes |
| Live updates | **Socket.IO** | Pushes "job approved", "new job assigned" to every open screen instantly |
| Scheduled work | **pg-boss** (runs inside PostgreSQL) | Reminders, daily summary, nightly stats and backups. No extra Redis server needed |
| HTTPS | **Caddy** | Encrypts traffic inside the office network and over the VPN |
| Packaging | **Docker Compose**: `caddy`, `api` (also serves the app), `db`, `backup` | One command starts or updates everything on the server PC |

### 1.1 Where it runs (decided 10 Dec 2026)

Your NAS can't run Docker, so the work is split:

```
 Staff PCs / Macs / phones ──(office LAN or Tailscale VPN)──► Server PC  ──(network share, SMB)──► NAS
                                                              Cycle 360 app + server            Client folders and files
                                                              PostgreSQL database               Nightly database backups
```

- **Server PC**: a small always-on machine in the office running **Ubuntu Server 24.04 LTS + Docker**. A fanless mini-PC is enough (Intel N100-class, 16 GB RAM, 512 GB SSD; roughly ₹18,000–25,000). An existing spare office PC with 8 GB+ RAM and an SSD also works. Plug it into a UPS with the NAS.
- **NAS**: stays the file store. The server PC opens the NAS's `Studio` shared folder over SMB with its own service account, and writes the job folders there. The database's nightly backup is also saved to the NAS.
- **Home access**: **Tailscale** on the server PC and on each staff device that needs it. The server PC also passes traffic through to the NAS (Tailscale "subnet router"), so designers at home can open the NAS share too, without installing anything on the NAS. Nothing is opened to the internet.
- Nothing goes to a cloud service except the optional encrypted off-site backup.

---

## 2. The data model

```mermaid
erDiagram
  USER ||--o{ SESSION : "signs in"
  USER ||--o{ JOB : "is assigned"
  CLIENT ||--o{ JOB : "orders"
  CLIENT ||--o{ CLIENT_CONTACT : has
  JOB_TYPE ||--o{ JOB : "is a"
  JOB ||--o{ VERSION : "has v1, v2…"
  VERSION ||--o{ FILE : contains
  JOB ||--o{ FILE : "brief, approved"
  JOB ||--o{ REVIEW : "approved / changes"
  VERSION ||--o{ REVIEW : "decided on"
  JOB ||--o{ JOB_EVENT : "activity"
  JOB ||--o{ TIME_ENTRY : "timer"
  USER ||--o{ TIME_ENTRY : logs
  USER ||--o{ NOTIFICATION : receives
  CLIENT ||--o{ REPORT : "monthly report"
  REPORT ||--o{ REVIEW : "approved / changes"
  USER ||--o{ PERFORMANCE_SNAPSHOT : "weekly stats"
```

### 2.1 Tables

Every table has `id` (UUID), `created_at` and `updated_at`. Tables marked **soft delete** have `deleted_at`: rows are hidden, never erased (checklist 038).

**People and access**

| Table | Key columns | Notes |
|---|---|---|
| `users` · soft delete | name, email (unique), role (`super_admin` / `admin` / `member`), title (`Designer` / `Video editor` / `Retoucher` / …), password_hash, totp_secret (encrypted, optional), is_active, failed_logins, locked_until, last_login_at | One role per person. "Member" covers designers, editors and retouchers; *title* is just a label |
| `sessions` | user_id, token_hash, created_at, last_seen_at, expires_at, ip, device, revoked_at | Only a hash of the cookie is stored. "Log out of all devices" revokes them all |
| `audit_log` | actor_id, action (`login`, `login_failed`, `role_changed`, `job_deleted`, …), entity, entity_id, before, after, ip | Security record, Super Admin only, never edited (checklist 102) |

**Clients and job types**

| Table | Key columns | Notes |
|---|---|---|
| `clients` · soft delete | name (exactly as the studio writes it: "G Square", "RLD"), folder_name, brand_primary, brand_secondary, logo_file_id, admin_approval_enough (bool), is_active | Brand colours feed the report templates (Phase 6). *admin_approval_enough* lets small adapts skip Super Admin, per blueprint §11 |
| `client_contacts` | client_id, name, phone, email, notes | For reports and, later, the client approval link |
| `job_types` | name ("Hoarding", "Newspaper AD"…), code ("HRD", "AD"…), default_hours, is_active | Editable by Admin; seeded with the 14 types from Phase 1 |

**Jobs and the life cycle**

| Table | Key columns | Notes |
|---|---|---|
| `jobs` · soft delete | client_id, job_type_id, title, brief, quantity, assignee_id, assigned_by_id, **stage**, priority (`normal` / `high` / `rush`), due_at, round, folder_path, started_at, first_submitted_at, client_approved_at, cancelled_at, cancel_reason, row_version | *stage* is one of the 8 Phase 1 stages. *row_version* stops two people changing the same job at once (section 3.3) |
| `versions` | job_id, number (1, 2…), round, note ("QR enlarged to 30 mm"), uploaded_by_id, uploaded_at | One row per "Send for review" |
| `files` | job_id, version_id (optional), kind (`brief` / `export` / `preview` / `approved` / `report`), nas_path, original_name, mime, size_bytes, sha256, uploaded_by_id | The file itself lives on the NAS; the table stores where it is and its fingerprint |
| `reviews` | job_id **or** report_id, version_id, step (`admin` / `super_admin` / `client`), decision (`approved` / `changes`), reasons (Copy, Colours, Logo lock-up, Size / bleed), note, decided_by_id, recorded_by_id | **The heart of the statistics.** Every approval and every send-back is one row. For client replies, *recorded_by* is the Admin who typed it in |
| `job_events` | job_id, actor_id, type (`assigned`, `started`, `submitted`, `approved`, `changes`, `reassigned`, `due_changed`, `cancelled`…), data | The "Activity" timeline on the Approval screen |
| `time_entries` | job_id, user_id, started_at, ended_at, source (`timer` / `manual`), note | The designer's timer. One running timer per person |

**Calendar, notifications, reports, stats**

| Table | Key columns | Notes |
|---|---|---|
| `studio_settings` (one row) | timezone (`Asia/Kolkata`), work_days (Mon–Sat), day_start (10:00), day_end (20:00), weekly_target (178), rating_weights | Super Admin edits these in Settings |
| `calendar_days` | date, kind (`holiday` / `extended`), start, end, note, set_by_id | Holidays, early starts and 24-hour rush days |
| `notifications` | user_id, type, job_id, title, body, read_at | The bell icon; also pushed live |
| `reports` · soft delete | client_id, **author_id** (the designer/editor), **month**, stage (`draft` / `admin_review` / `superadmin_review` / `approved` / `sent`), items (ordered jobs + captions), summary, round, pdf_file_id, pptx_file_id, sent_at, row_version. **Unique per client + author + month** | Decided 10 Dec 2026: each employee makes one report per client per month of their own creatives; Admin → Super Admin approve (Phase 6) |
| `performance_snapshots` | user_id, week_start, delivered, avg_work_minutes, first_time_pct, on_time_pct, avg_rounds, rating | Saved every night so past weeks never change and stats load fast |

**Indexes** (checklist 011): jobs by `(stage)`, `(assignee_id, stage)`, `(client_id, created_at)`, `(due_at)`; reviews by `(job_id, created_at)`; events by `(job_id, created_at)`; time entries by `(user_id, started_at)`.

**Dates and times** (checklist 067): every timestamp is stored in UTC and shown in India time (Asia/Kolkata).

---

## 3. Life-cycle rules the server enforces

### 3.1 Who may move a job

| From stage | Action | Who | To stage | Side effects |
|---|---|---|---|---|
| — | Assign | Admin, Super Admin | `assigned` | NAS folders created; designer notified |
| `assigned` | Start | the assignee | `in_progress` | `started_at` set |
| `in_progress` / `changes` | Send for review (upload version) | the assignee | `admin_review` | New `versions` row + files; Admins notified |
| `admin_review` | Approve | Admin, Super Admin | `superadmin_review`, or `with_client` if the client has *admin_approval_enough* | `reviews` row |
| `superadmin_review` | Approve | Super Admin | `with_client` | `reviews` row; Admin notified to send it |
| `with_client` | Client approved | Admin, Super Admin (recording) | `approved` | `client_approved_at` set; approved files copied to `04-Approved` |
| `admin_review` / `superadmin_review` | Request changes (note required) | that step's reviewer | `changes`, round + 1 | `reviews` row; designer notified |
| `with_client` | Client wants changes (feedback required) | Admin, Super Admin | `changes`, round + 1 | `reviews` row with step `client` |
| any open stage | Reassign / change deadline / change priority | Admin, Super Admin | same stage | event logged; both designers notified |
| any open stage | Cancel (reason required) | Admin, Super Admin | `cancelled` | counted in "Cancelled" stats |
| `cancelled` | Reopen | Super Admin | previous stage | event logged |

The rules live in one shared file, so the app and server can't disagree: Phase 1's `src/lib/workflow.ts` moves into `packages/shared` and both use it.

### 3.2 Who can see what (checklist 096, 089, 097)

| Data | Super Admin | Admin | Member (designer/editor) |
|---|---|---|---|
| All jobs, board, approvals | ✔ | ✔ | Own jobs only (anything else → "Can't open this job") |
| Assign, reassign, cancel | ✔ | ✔ | — |
| Final approval | ✔ | — | — |
| Studio stats | ✔ | ✔ | — |
| Individual stats and ratings | Everyone | Everyone | **Own only** |
| Users and roles, settings, rating weights | ✔ | — | — |
| Audit log | ✔ | — | — |

Every request is checked on the server against this table. Hiding a button in the app is never the only protection.

### 3.3 Two people, one job (checklist 035, 020)

Each job carries `row_version`. If two Admins press Approve at the same moment, the first one wins and the second sees "Someone else already approved this. Refresh to see the latest." Actions also carry a one-time key, so a double-click or a retry over a slow VPN never approves twice.

### 3.4 Deadlines in working hours

The server measures time in studio hours: Mon–Sat, 10:00 AM–8:00 PM, plus `calendar_days` overrides.
Example: a "6 working-hour" rush job assigned Thursday 6:00 PM is due Friday 2:00 PM. A job assigned Saturday 7:00 PM with 3 hours is due Monday 12:00 PM.
The Assign form offers "in N working hours" and "exact date and time".

---

### 3.5 Monthly client reports (decided 10 Dec 2026)

- **Who makes them:** only designers and editors (members). One report per **employee + client + month**, showing that employee's creatives for that client that month. If Hem and Vicky both worked for G Square in December, G Square gets two December reports.
- **What goes in:** by default the employee's jobs for that client that the client approved in that month, in date order, using the final approved version. The employee can reorder, drop a creative, add a caption per creative and a short summary.
- **Flow:** Draft (author edits) → Admin review → Super Admin review → Approved → Sent (Admin records it was sent). "Changes" returns it to the author as a new round with a note, exactly like creatives. Admins and the Super Admin can see and approve every report but can't create or edit one.
- **Output:** PDF and PPTX from the same template in the client's brand colours, saved to `Studio/<Year>/<MM-Mon>/<Client>/<Employee>/Report/`.
- **Reminder:** on the last working day of the month each employee sees which clients still need a report from them.

## 4. Statistics and ratings: exact definitions

| Measure | Definition |
|---|---|
| Delivered | Jobs that reached `approved` in the period (by `client_approved_at`) |
| Ongoing / Pending / Cancelled | Open stages / in Admin or Super Admin review / `cancelled` |
| Turnaround | Working hours from assigned to client-approved |
| Work time | Sum of the designer's `time_entries` on the job |
| First-time approval | Delivered jobs with **no** `changes` review at any step |
| Rounds | Number of `changes` reviews on a job |
| On time | `client_approved_at` ≤ `due_at`, or the *first submission* ≤ `due_at` when the delay was on the client side |

**Rating (1.0–5.0)**, worked out weekly per person:

```
score = 0.40 × on-time %  +  0.30 × first-time approval %  +  0.20 × (1 − rounds ÷ 3, floor 0)  +  0.10 × min(delivered ÷ team average, 1.5) ÷ 1.5
rating = 1 + 4 × score        (rounded to 0.1; weights editable by Super Admin)
```

Example: 90% on time, 85% first-time, 0.3 rounds average, 1.2× team volume → score 0.36 + 0.255 + 0.18 + 0.08 = 0.875 → **4.5**.
A person with fewer than 3 delivered jobs that week shows "Not enough jobs yet" instead of a rating, so one bad job doesn't hurt a new joiner.

---

## 5. Files on the NAS

Folder tree, created by the server when a job is assigned (Year / Month / Client / Employee, decided 10 Dec 2026):

```
Studio/<Year>/<MM-Mon>/<Client>/<Employee>/<DD-Job-title>/
  01-Brief/  02-Working/  03-Versions/v1/ v2/…  04-Approved/
Studio/<Year>/<MM-Mon>/<Client>/<Employee>/Report/<Employee>-<Client>-<Mon-Year>.pdf / .pptx
```

- **Uploads** stream from the app to the server, which writes them into `03-Versions/vN/` and makes a small preview (JPG for images and PDFs, a still frame for videos). Limit 2 GB per file. Allowed: PSD, AI, PDF, JPG, PNG, TIFF, MP4, MOV. The type is checked from the file's contents, not just its name (checklist 040).
- **Big working files** (PSD/AI/PRPROJ) stay in `02-Working`, where designers save them straight from Photoshop, Illustrator or Premiere over the network share. The app links to them; it doesn't copy them.
- File and folder names are cleaned by the server (no `..`, no special characters), so nobody can write outside the job folder (checklist 086).
- The app never deletes files on the NAS. Cancelled jobs keep their folders.
- **Reassigned jobs** move to the new person's folder (same client and month); the move is logged in the job's activity. A reassigned job's files therefore count in the new person's monthly report.

---

## 6. The server API

All addresses start with `/api/v1`. Data is JSON. Sign-in uses a secure cookie (HttpOnly, Secure, SameSite=strict). Errors use one standard shape with a plain-English message.

**Sign-in and account**

| Method + path | Who | Does |
|---|---|---|
| `POST /auth/login` | anyone | Email + password (+ 2-step code if on) → session cookie. Locks for 15 minutes after 5 failures |
| `POST /auth/logout` | signed in | Ends this session |
| `POST /auth/logout-all` | signed in | Ends every session for this user |
| `GET /auth/me` | signed in | Who am I, role, settings |
| `POST /auth/password` | signed in | Change own password |
| `POST /auth/2fa/setup`, `/auth/2fa/confirm`, `/auth/2fa/disable` | signed in | Authenticator app |

**People, clients, settings**

| Method + path | Who | Does |
|---|---|---|
| `GET /users` · `POST /users` · `PATCH /users/:id` | SA (list: Admin too) | Add people, change role/title, deactivate |
| `POST /users/:id/reset-password` | SA | Sets a one-time password the person must change |
| `GET /clients` · `POST /clients` · `PATCH /clients/:id` | Admin, SA | Clients, brand colours, contacts |
| `GET /job-types` · `POST` · `PATCH` | Admin, SA | The studio's job type list |
| `GET /settings` · `PATCH /settings` | SA | Working hours, target, rating weights |
| `GET /calendar` · `PUT /calendar/:date` | read: all · edit: Admin, SA | Holidays and extended days |

**Jobs and the life cycle**

| Method + path | Who | Does |
|---|---|---|
| `GET /jobs?stage=&client=&assignee=&from=&to=&q=` | all (members: own) | Board, list and search |
| `POST /jobs` | Admin, SA | Assign a job (creates NAS folders) |
| `GET /jobs/:id` | all (members: own) | Job with versions, reviews and activity |
| `PATCH /jobs/:id` | Admin, SA | Reassign, deadline, priority, brief |
| `POST /jobs/:id/start` | assignee | Start |
| `POST /jobs/:id/versions` (upload) | assignee | Send version N for Admin review |
| `POST /jobs/:id/approve` | per section 3.1 | Approve at the current step |
| `POST /jobs/:id/request-changes` | per section 3.1 | Send back with note and reasons |
| `POST /jobs/:id/client-reply` | Admin, SA | Record client approved or client changes |
| `POST /jobs/:id/cancel` · `/reopen` | Admin, SA · SA | Cancel with reason / reopen |
| `GET /files/:id` · `/files/:id/preview` | anyone allowed to see the job | Download / preview |
| `GET /approvals` | Admin, SA | "Your review" and "With client" queues |

**Time, notifications, stats, reports, system**

| Method + path | Who | Does |
|---|---|---|
| `POST /time/start` · `/time/stop` · `GET /time?user=&from=&to=` | members (own) · staff (all) | Timer and time log |
| `GET /notifications` · `POST /notifications/read` | signed in | The bell |
| `GET /stats/studio?period=` | Admin, SA | Dashboard and overview numbers |
| `GET /stats/people?period=` | Admin, SA | Team table and ratings |
| `GET /stats/me?period=` | members | Own stats only |
| `GET /reports` (members: own; staff: all) · `POST /reports` (member, for a client + month with their own work) · `PATCH /reports/:id` (author, while draft or changes) · `POST /reports/:id/submit` (author) · `/approve` · `/request-changes` (Admin, then SA) · `/mark-sent` (Admin) | as listed | Phase 6 |
| `GET /audit?from=&to=&actor=` | SA | Security log |
| `GET /health` | system | For the uptime check (checklist 048) |

**Live events** pushed to open screens: `job.created`, `job.updated`, `job.stage_changed`, `version.uploaded`, `notification.new`, `stats.changed`. Members receive only events about their own jobs.

**Automatic jobs** (pg-boss):

| When | What |
|---|---|
| Every 15 minutes | "Due in 1 hour" and "Overdue" alerts to the designer and Admin |
| 10:00 AM, Mon–Sat | Daily summary for Admin: due today, waiting approvals, rush jobs |
| Saturday 8:00 PM | Weekly summary for Super Admin |
| Nightly 11:30 PM | Save `performance_snapshots`; database backup; copy to off-site if enabled |
| Nightly | Delete expired sessions |

---

## 7. Moving off the Google Sheet

**Decided: start fresh.** No import of the old daily tabs. Statistics begin on go-live day, and the Google Sheet stays as a read-only archive. On go-live day the Admin enters the jobs that are still open (a quick "Assign job" for each) so nothing in progress is lost.

---

## 8. How Phase 3 will be delivered and checked

1. `apps/server` (Fastify) and `packages/shared` (life-cycle rules and input checks used by both app and server).
2. `docker-compose.yml` you can run on any Windows/Mac PC with Docker Desktop for testing, then on the server PC.
3. Sign-in, users and roles working end to end, with the Phase 1 screens reading real data.
4. Automated tests: life-cycle rules (every row of section 3.1), working-hours deadlines, permissions (every row of section 3.2), login lockout.
5. A step-by-step **server PC setup guide**: install Ubuntu, Docker and Tailscale, connect the NAS share, start Cycle 360.

## 9. What I need from you

- **Approval** of this design (or changes).
- Before Phase 3 goes onto real hardware (testing can start without it): the **server PC** (buy a mini-PC or pick a spare PC), and the **NAS brand/model** so the guide shows the right screens for creating the share and its service account.

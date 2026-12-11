# Phase 4: files, time, live updates, notifications (for approval)

Decided 11 Dec 2026: Server-Sent Events for live updates · bell plus desktop pop-ups · previews for images, PDF and video · timer that stops by itself, with hand-added time.

The database tables for this phase (`files`, `time_entries`, `notifications`) already exist from Phase 2. Only small additions are listed below.

## 1. Files on the NAS

| Step | What the server does |
|---|---|
| Job assigned | Creates `<Year>/<MM-Mon>/<Client>/<Employee>/<DD-Job>/01-Brief … 04-Approved` under `NAS_ROOT` |
| Upload | `POST /jobs/:id/uploads`: one file per request, streamed straight to `03-Versions/vN/` (no copy in memory). Limit 2 GB. The type is checked from the file's first bytes, not its name. A sha256 fingerprint is stored. The file is written as `.part` first and renamed only when complete, so a dropped connection never leaves a half file |
| Send for review | `POST /jobs/:id/versions` now carries the uploaded file ids. Sending is blocked until the uploads finish |
| Preview | Made in the background after upload: JPG/PNG/TIFF/PSD → 1600 px JPG (sharp); PDF → page 1 as JPG (pdftoppm); MP4/MOV → a still frame (ffmpeg) and the video plays in the app. Previews live in a hidden `.previews` folder |
| Download / view | `GET /files/:id` and `/files/:id/preview`: only people who may see the job. Videos stream with seeking (HTTP range) |
| Client approves | Final version's files are copied into `04-Approved` |
| Reassign | Folder moves to the new person; logged in the job's activity |
| Open in NAS | The desktop app (Phase 7) opens the folder; in the browser the path is copied to the clipboard |

- **Safety:** every name is cleaned, and the final path is checked to be inside `NAS_ROOT`. The app never deletes NAS files. Uploads are rate-limited per person.
- **On this PC for development:** `NAS_ROOT=./nas-dev`. On the server PC it is the SMB mount (`/mnt/nas/Studio`) from the setup guide.
- **New server tools:** ffmpeg and poppler-utils in the Docker image (about +80 MB); the `sharp` library.
- **Change to the `files` table:** add `preview_path`, `width`, `height`, `pages`, `duration_s` and `status` (`uploading` / `ready` / `failed`).

## 2. Time log

- `POST /time/start {jobId}` stops any running timer first, so there is one timer per person. `POST /time/stop`.
- **Stops by itself:** at 8 PM (or the day's end on a rush day), when the person sends a version for review, and when the job leaves their hands. A job is checked every minute, and on startup.
- `POST /time/manual {jobId, from, to, note}`: today or yesterday only, within working hours, no overlap with other entries, and a note is required. Saved as `source = manual`.
- `GET /time?user=&from=&to=`: members see their own time; staff see everyone's. Work time per job feeds the stats in Phase 5.
- The designer's timer on screen comes from the server, so it survives a refresh and shows the same on phone and PC.

## 3. Live updates (Server-Sent Events)

- `GET /events`: one open connection per tab, which needs the normal sign-in cookie. A heartbeat goes out every 25 s, and the connection reconnects by itself. The top bar shows "Live" or "Reconnecting…".
- **Events:** `job.changed` (with the job id), `version.uploaded`, `file.ready`, `notification.new`, `timer.changed`. Members only get events about their own jobs.
- On an event the screen reloads just that job, so the 30-second refresh goes away. When a connection was lost, the screen catches up on reconnect.
- **Single server process:** events are sent from memory, which is fine for one studio server and needs no Redis.

## 4. Notifications

| When | Who gets it |
|---|---|
| Job assigned or reassigned | The designer or editor |
| Version sent for review | Admins (and the Super Admin when the Admin approves it on) |
| Changes requested · client approved · client changes | The designer or editor |
| Deadline in 1 working hour · overdue | The designer or editor, and Admins |
| 10 AM daily summary | Admins: due today, overdue, and waiting on the client |

- The bell shows the list with unread counts. "Mark all read" is there. Items older than 60 days are cleared automatically.
- **Desktop pop-ups:** the browser's own notification, after the person clicks "Turn on" once. A pop-up shows only when the app is open but not in front. No email (decided).

## 5. Tests

API tests for upload limits, wrong file types, a name trying to escape its folder, preview creation, one timer per person, the 8 PM auto-stop, manual time rules, events reaching only the right people, and the notification recipients. One browser run of assign → upload → review → client approved, where the files land in `04-Approved`.

## 6. Order of work

1. NAS folders and uploads
2. Previews
3. Time log
4. Live events
5. Notifications
6. Connect the screens and remove the samples page
7. Docker image and the setup guide

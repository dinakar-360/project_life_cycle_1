# Phase 6 · Reports and Clients (for approval)

Already decided: only designers and editors make reports; one per **employee × client × month**, showing their own client-approved creatives; Admin, then Super Admin, approve.

Your answers now: each creative shows the **final image, title, delivery date and a designer's note**; a **month summary** (creatives by type, no internal figures); the layout uses **each client's colours and logo**; the PPT has **one creative per slide**; the Admin **downloads** the files, sends them by mail or WhatsApp, and clicks **Mark as sent**.

Status: approved and built 2026-12-11. (The dev-only design samples were removed after approval.)

## 1. The report files

**PDF (A4 portrait)**: cover in client colours with logo, client, month and designer → summary page (total, counts by type, thumbnails) → creatives, 2 per page, each with type, delivery date, title and note.

**PPT (16:9)**: cover → summary slide → one creative per slide, image large on the left, details on the right.

- The image is the client-approved version's preview. PDFs and AI files show page 1.
- **Videos:** the PDF shows a frame and the file name on the NAS. The PPT embeds the video if it is **under 100 MB**; bigger videos get a frame and the NAS file name, so the PPT stays easy to email.
- Files are saved on the NAS as `Year/Month/Client/Employee/Report/2026-12 RLD report.pdf` and `.pptx`.

## 2. How it works

1. On the 1st of the month, each designer/editor sees **My reports** for last month: one card per client they delivered for. The current month can be started early too.
2. **Build report:** all client-approved creatives of that month are in by default, oldest first. Untick to leave one out, drag to reorder, edit each note. The note starts as the version note the designer wrote when sending it.
3. **Preview PDF** at any time (made on the spot, not saved).
4. **Send for Admin review** → Admin approves or sends back with a note → **Super Admin** approves or sends back. Sending back returns it to the designer as a new round. Bell notifications at every step, as for jobs.
5. When the Super Admin approves, the app **makes the final PDF and PPT** and saves them on the NAS.
6. The Admin downloads them, sends them to the client, and clicks **Mark as sent**.

A creative can only be in one report: the one for the person who sent its final version (the same rule as ratings).

## 3. Clients page (Admin, Super Admin)

- List of clients with logo, colours, jobs this month and approval rule.
- Add / edit a client: name, **logo** (PNG or JPG; SVG is refused because it can carry scripts), **main and second colour** (colour pickers), "**Admin approval is enough**" (skip the Super Admin for this client's jobs), contacts (name, phone, email).
- A live preview of the report cover in the client's colours.
- Without colours or a logo, reports fall back to 360 BC gold and the client's name.

## 4. Backend (needs your OK too)

- **No new tables.** The Report, Review and Client tables from Phase 2 already hold this: report stage, items with notes, rounds, file links, sent date, client colours and logo. No database changes at all: the report's existing `summary` field holds an optional covering line from the designer.
- New libraries on the server: **pdfkit** (makes the PDF) and **pptxgenjs** (makes the PPT). Both are pure JavaScript, so nothing new to install on the server PC. Fonts with an open licence are bundled.
- API:
  - `GET /reports?month=` (members: their own; staff: everyone's)
  - `GET /reports/:id`, `PATCH /reports/:id` (items and notes, author only, draft only)
  - `POST /reports` (start one for client + month), `POST /reports/:id/submit | approve | request-changes | sent`
  - `GET /reports/:id/preview.pdf`, `GET /reports/:id/files/pdf | pptx`
  - `GET/POST/PATCH /clients`, `POST /clients/:id/logo`
- Rules on the server: only the author edits, only while it's a draft; the approval steps check roles; locks against two people saving at once (like jobs).

## 5. Build order

1. Clients API and page (logo, colours, contacts).
2. Report data, approval steps and notifications, with tests.
3. PDF and PPT generator, with tests that open the files.
4. My reports, Build report, approval screens, sending.
5. Browser check with real uploads, then your approval.

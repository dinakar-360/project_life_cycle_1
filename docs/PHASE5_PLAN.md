# Phase 5 · Stats and ratings (for approval)

Your answers: automatic rating score; each person sees only their own figures, Admin and Super Admin see everyone (no public ranking); stats by status, per client, per employee and turnaround time.

## 1. How the rating works

A score from **0.0 to 5.0**, worked out by the app from real jobs. Nobody types it in.

| Part | Weight | What it measures |
|---|---|---|
| First-time approval | 40% | Share of delivered jobs that got through Admin, Super Admin and the client with **no** "Request changes" |
| On time | 35% | Share of jobs where the **first version was sent before the due time**. Delays in review don't count against the designer |
| Few corrections | 25% | Per job: 0 correction rounds = full marks, 1 = 60%, 2 = 30%, 3 or more = 0 |

Rating = 5 × (0.40 × first-time + 0.35 × on-time + 0.25 × corrections), rounded to one decimal.

Rules:
- Counts jobs **delivered (client approved) in the last 90 days**. Cancelled jobs don't count.
- Needs **at least 5 delivered jobs**; until then the screen says "Not enough jobs yet".
- A reassigned job counts for the person who sent the final version.
- **Suggestion:** when the Admin records client feedback, a tick box **"New request from the client (not a correction)"**. Ticked rounds don't lower anyone's rating, because a client changing their mind isn't the designer's mistake.

## 2. What each screen shows

**Stats (Admin, Super Admin)**: period switch Day / Week / Month / Year with "vs previous period", and filters for client and employee.
- Jobs by status: delivered, ongoing, pending review, with client, cancelled.
- Delivered per day/week trend chart.
- Turnaround: average time from assignment to client approval, split into **Working · Waiting for Admin · Waiting for Super Admin · With client · Corrections**, counted in studio hours. Shows where jobs wait longest.
- Per employee table: open load, delivered, average turnaround, hours logged, on-time %, first-time %, rating. Click a row for that person's detail page.
- Per client table: jobs, delivered, average correction rounds, average turnaround. Clients with many correction rounds are highlighted.

**My stats (designers, editors)**: their rating with the three parts explained, delivered this week/month, hours logged per day, on-time and first-time %, a 6-month rating trend, and tips such as "3 of your last 5 corrections were about copy".

## 3. Backend (needs your OK too)

- **No new tables.** Everything is calculated from the jobs, versions, reviews and time log already saved.
- One new field: `Review.clientNewRequest` (yes/no) for the tick box above.
- New API, read-only:
  - `GET /stats/studio?period=&from=&client=&employee=` (staff only)
  - `GET /stats/people` and `GET /stats/people/:id` (staff only)
  - `GET /stats/clients` (staff only)
  - `GET /stats/me` (everyone, own figures only)
- Members asking for someone else's stats get "not allowed" from the server, not just a hidden button.
- Database indexes on dates so the year view stays fast.

## 4. Build order

1. Rating and turnaround maths in `packages/shared`, with tests.
2. Stats API and the tick box.
3. Stats, Person detail and My stats screens; Home cards switch from sample numbers to real ones.
4. Browser check, then your approval.

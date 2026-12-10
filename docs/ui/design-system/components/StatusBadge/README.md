# StatusBadge
A pill that names where a job sits in the creative life cycle, coloured by its `status-*` token pair.

**Markup:** `<span class="bc-badge bc-badge--review"><svg …/>Admin review</span>`. The consumer provides the modifier, a 12px icon and the stage word. The word is required: colour alone never carries the status.

| Modifier | Stage | Tokens |
|---|---|---|
| `--neutral` | Assigned or draft | `status-neutral-bg` / `-fg` |
| `--progress` | Designer or editor working | `status-progress-*` |
| `--review` | Waiting for Admin, then Super Admin approval (name which one in the word) | `status-review-*` |
| `--client` | Sent to the client for approval | `status-client-*` |
| `--changes` | Corrections requested by Admin, Super Admin or client; the job re-enters the cycle | `status-changes-*` |
| `--approved` | Client approved: done | `status-approved-*` |
| `--urgent` | Overdue or rush priority; add the deadline to the word | `status-urgent-*` |
| `--cancelled` | Cancelled (struck through) | `status-neutral-*` |

Use badges in job rows, cards and detail headers, one per job. For a stage dot on a timeline, use the `-fg` token as the mark on `surface-200`.

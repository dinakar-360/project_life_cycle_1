The visual language of 360 BC The Brand Club, a branding and digital marketing studio in Chennai, applied to its internal project life cycle app. In that app, Admins assign creative jobs, designers and editors deliver them, and every creative passes Admin, Super Admin and client approval. Build every screen, report and deck for the app from these tokens. The app runs in a light theme and a dark theme from the same tokens.

## Content fundamentals

- **Speak like the studio floor.** Name jobs the way the team does: `Client · Job`, such as "G Square · Vriksha brochure", "RLD · Aura hoardings · New set", "Solitaire · Hoarding adapts · Changes". Keep client names exactly as they are written. Job types are the studio's own words: hoarding, adapt, brochure, KV, carousel, web banner, newspaper ad, lamp post, flyer, logo, retouch.
- **Sentence case** for titles, buttons and labels ("Send for approval", "Approvals waiting"). Use uppercase only in the `display` and `eyebrow` styles.
- **Address the user as "you"**, and greet them by first name on the dashboard ("Good morning, Hem"). Name roles plainly: Super Admin, Admin, Designer, Editor, Client.
- **Verbs first on actions**: Assign, Send for approval, Approve, Request changes, Send to client, Mark done.
- **Indian conventions**: dates as "9 Dec" or "9 Dec 2026", times as "10:00 AM" (the working day runs 10:00 AM to 8:00 PM, Monday to Saturday), money in ₹ with lakh grouping ("₹1,20,000" or "₹1.2 L").
- **No emoji** in the interface or the reports. Status is carried by a word and an icon.

## Colour

- **Liquid glass is the house look.** Every screen sits on `canvas` with four or five blurred blobs of `brand-red`, `liquid-amber`, `liquid-magenta`, `liquid-cobalt` and `liquid-teal` (GlassPanel). Everything above them is frosted: `glass` panels, `glass-strong` nested cards, a `glass-edge` border and `shadow-glass`. Text never sits on a bare blob.
- Text is `ink`; secondary text is `ink-muted`. Both pass over glass in either theme, whatever blob is behind. Small red text and links use `accent-text`.
- **Red is the brand, so spend it on purpose.** `brand-red` (`#ef4046`) is the logo red: active marks, the notification dot, chart highlights, and display type at 24px+. The forward actions (primary buttons, the active nav item, active tabs) use `gradient-liquid` (crimson to red to plum) with `shadow-glow` and white labels. Never put white text on flat `brand-red`, because it falls below 4.5:1.
- The one card per screen that needs action now uses `gradient-hero`. Target and load bars use `gradient-progress`. One headline word may take `gradient-text`, or `gradient-text-dark` in the dark theme.
- The liquid colours are for blobs, charts, sparklines, thumbnails and icon tiles, never for text. Give each metric a colour and keep it: cobalt for in progress, amber-to-red for due and rush, green for delivered, teal for with client.
- **Workflow status** colours come only from the `status-*` pairs: a translucent `-bg` tint with `-fg` text and a glowing dot. See StatusBadge for the stage map. Use `status-urgent` for overdue and rush jobs, never `brand-red`, so the brand red never reads as an error.
- Dark theme: `canvas` turns near-black (`#07070a`), the blobs glow brighter, and glass darkens to smoked glass. Every token switches by itself, so don't hard-code either theme's hex values.

## Type

- Set the interface in **Inter Display** (`--font-sans`): `h1` (48px, tracked −0.02em) once per screen for the page title, followed by a one-line `body-lg` summary in `ink-muted`, `h2` for panels, `h3` for card and job titles, `body` for comments and form values, `body-sm` for table cells and list rows, `label` for buttons, tabs and nav, `caption` for timestamps and badges.
- Set numbers and headlines that should feel like the brand in **Oswald** (`--font-display`): `kpi` (48px) for big figures on stat cards, `hero-num` (64px) on the hero card, `display` (uppercase) for report covers and hero empty states, `eyebrow` (uppercase, tracked) above titles.
- Use Oswald for numbers and short headlines only; never set a paragraph in it.

## Shape, space and depth

- Radii: `radius-lg` (28px) for glass panels, cards and dialogs; `radius-inner` (20px) for cards inside panels; `radius-button` (14px) for buttons, inputs and the textarea; `radius-sm` (10px, the site's) for menus; `radius-md` (12px) for popovers and thumbnails; `radius-xs` (4px) for checkboxes and chart bars; `radius-pill` for badges, avatars and segmented controls.
- Spacing runs in 4px steps (`space-1` to `space-12`). Card padding is `space-6`, the gap between cards is `space-6`, and the gap between page sections is `space-8`.
- Layout: a glass icon sidebar (logo on top, the active item in `gradient-liquid`), then the content: a header (eyebrow chip, `h1`, summary, actions), a segmented period or filter bar, a row of StatCards led by the hero card, then glass panels for queues, boards and timelines.
- Depth comes from glass: `shadow-glass` on every panel, `shadow-glow` under gradient controls, `shadow-sm` for menus and dragged cards, and `shadow-lg` for dialogs. Show creatives on a dark lightbox panel (`#0c0b10` with two soft blobs) in both themes, so the artwork's colours read true.
- Motion: 150ms ease on hover and press, 200–250ms on panels opening. Nothing bounces.

## States and focus

- Hover: buttons lift 1px; ghost controls and list rows take `track`; the primary brightens slightly.
- Keyboard focus: a solid 2px `focus-ring` outline with a 2px offset on every interactive element, in both themes.
- Disabled: 45% opacity, with no hover effect.
- Selected rows: a `track` fill with a glowing `brand-red` dot before the title.

## Logo

- Use `assets/Logos/360bc-logo-on-dark.png` (the original) on `brand-black`, `brand-charcoal` or photography, and `360bc-logo-on-light.png` on `surface-100` or white.
- Leave clear space equal to the height of the "B" on every side. The minimum width is 96px in the app and 30mm in print.
- Don't recolour, stretch, outline or add effects to the logo, and don't rebuild it in type.

## Iconography

- The studio has no icon set of its own. Use one line icon family at a 1.5–1.6px stroke with round caps, at 16px in buttons and 20px in navigation. Icons take `currentColor` so they follow `ink`, `on-accent` or a `status-*-fg` token.
- Status icons are fixed: a dot for Assigned, a half-filled circle for In progress, a clock for review, an arrow to a bar for With client, a looping arrow for Changes requested, a check for Approved, an exclamation for Rush or overdue, and a cross for Cancelled.

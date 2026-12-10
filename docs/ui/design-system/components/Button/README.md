# Button
A clickable action in three weights (primary, secondary, ghost) with pill and small modifiers.

**Markup:** `<button class="bc-btn bc-btn--primary">Label</button>`. The consumer provides the label (sentence case, a verb first: "Send for approval", "Request changes"), an optional 16px stroke icon placed before the label, and `disabled` when the action isn't available.

- **Primary** (`bc-btn--primary`: `gradient-liquid` with `shadow-glow` and an `on-accent` label): the one forward step on a screen, such as sending a creative up the approval chain or delivering to a client. One per view.
- **Secondary** (`bc-btn--secondary`: `glass-strong` with a `glass-edge` border): alternatives beside a primary, such as "Request changes" or "Reassign".
- **Ghost** (`bc-btn--ghost`): low-stakes actions in toolbars and card footers.
- `bc-btn--pill` for floating or header actions ("New job"); `bc-btn--sm` inside tables and dense cards.

Do not put a white label on `brand-red`: it falls below 4.5:1. On hover, buttons lift 1px and the primary brightens slightly. Every button keeps the 2px `focus-ring` outline on keyboard focus.

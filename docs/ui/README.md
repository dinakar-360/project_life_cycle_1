# 360 BC app: UI hand-off for Claude Code

The approved UI for the project life cycle app: the liquid-glass design system and five sample screens.

## What's inside

- `design-system/README.md`: the brand book. Usage rules for colour, type, glass, gradients, status colours, the logo and icons. Start here.
- `design-system/tokens.json` and `tokens.css`: every token (light and dark themes) as data and as CSS custom properties.
- `design-system/components/bundle.css`: Button, StatusBadge, StatCard and GlassPanel styles, with a `preview.html` and `README.md` for each component.
- `design-system/fonts/`: Inter Display and Oswald (woff2, open licences in `licenses/`).
- `design-system/assets/Logos/`: the 360 BC logo for dark backgrounds, plus an interim version for light ones (swap in the official file when it arrives).
- `screens/`: the approved mockups as reference markup. `Main` is the Admin dashboard; the others are `JobBoard`, `Approval` (creative approval), `SuperAdmin` (studio overview) and `Designer` (designer/editor workspace). Each file holds its layout, its styles in `<helmet><style>`, and its sample data in the `renderVals()` script at the bottom. They were made in a design canvas, so they won't run standalone: treat them as the spec to rebuild as real components.

## Using it in Claude Code

Copy this folder into the repo (for example `docs/ui/`) and tell Claude Code something like:

> Build the UI with the design system in docs/ui/design-system (read its README.md first and use tokens.css for every value). Recreate the screens in docs/ui/screens as React components, keeping the liquid-glass look, both themes and the copy.

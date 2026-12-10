# GlassPanel
The liquid-glass surface every app screen is built on: a `bc-liquid` ground with blurred colour blobs, frosted `bc-glass` panels on top, and `bc-seg` segmented tabs.

**Markup:** wrap the screen in `.bc-liquid` and add four or five `<span class="bc-blob">` children, each with a size, a position (partly off the edge) and a `radial-gradient(circle, <liquid colour>, transparent 64%)` background. Then lay out `.bc-glass` panels inside it. The consumer provides the panel content, and for tabs a `.bc-seg` group of `<button class="bc-tab">` elements, with `aria-pressed="true"` on the active one.

- Blob colours: `brand-red` top-left, `liquid-amber` top-centre, `liquid-magenta` right, `liquid-cobalt` bottom, plus an optional `liquid-teal` bottom-right. Keep them behind the panels and never behind bare text.
- Glass: `glass` for panels, `glass-strong` for cards inside panels, with a `glass-edge` border and `shadow-glass`. Corners are `radius-lg`, or `radius-inner` for nested cards.
- Tabs: the active tab takes `gradient-liquid` with `shadow-glow`. Use one segmented group per toolbar.
- Highlight at most one word per headline with `bc-gradient-text`.

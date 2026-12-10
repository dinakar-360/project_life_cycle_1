# StatCard
A rounded card that leads with one big number: the unit of every dashboard and statistics screen.

**Markup:** a `.bc-stat` containing `.bc-stat__label` (uppercase, a few words), `.bc-stat__value` (the number with its unit), an optional `.bc-stat__bar > span` whose `width` is the percentage, and `.bc-stat__meta` (one line of context, with key figures in `<b>`). The consumer provides the numbers and lays the cards out in a grid with `space-6` gaps.

- Default cards are glass (`glass`, `glass-edge`, `shadow-glass`); bars fill with `gradient-progress`.
- Use `bc-stat--hero` (`gradient-hero`, 64px number) for the single card that needs action now, such as approvals waiting. One per screen.
- Keep the label to one line and the value short: "6.4 h", "128", "₹1.2 L".
- Don't stack two numbers in one card. Split them into two cards.

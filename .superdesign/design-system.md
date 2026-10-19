# Samad design system

Product: Samad, a Russian-language ERP/CRM for residential developers in Tajikistan. Studio: WeBrand (webrand.tj). The product copies the jobs of a developer ledger (chessboard, contracts, bicurrency cash, warehouse, construction schedule, housing), not its look.

## What this is not

Do not restyle Samad into LegoBPM. That reference is dark slate, a letterspaced LEGO mark, a yellow warning strip, a greeting, and a field of pastel rounded icon tiles. Do not use that canvas, that logo, those rainbow icons, glass, blur, gradients, neon, purple, or decorative blobs.

Do not invent a second brand. The only mark is the Samad wordmark: “Sa” in #2B5ED3 with a small blue dot over the a, “mad” in #0B0D12. On a dark chip, “mad” is white and the accent lightens to #7f9fe6. Never replace it with initials, an emoji, or a generic building icon.

## Color

- Canvas #F4F6FA
- Surface #FFFFFF
- Subtle #E8ECF3
- Line #E1E6EE
- Strong line #9AA3B2
- Ink #0B0D12
- Secondary text #4B5565
- Muted #7B8494
- Action blue #2B5ED3, hover #1E4BB5
- Active nav wash #E7EEFB, active text #1E4BB5

Status, only as small badges and chess cells, 1px border, no glow:

- Free: white / #94A3B8 / #1E293B, left mark #0F766E
- Reserve: #FEF9C3 / #CA8A04 / #713F12
- Installment: #E0F2FE / #0369A1 / #0C4A6E
- Sold: #DCFCE7 / #15803D / #14532D
- Overdue: #FEE2E2 / #B91C1C / #7F1D1D

## Type and shape

- UI: Inter, 13–14px. Headings 20px, weight 600, tracking -0.02em.
- Money, area, dates, phones, contract numbers: JetBrains Mono, tabular nums.
- Radius 6px on panels, buttons, and active nav items. Table cells are square.
- Borders are 1px solid. Shadow only on a menu or dialog: 0 2px 6px rgba(11,13,18,0.08). Opaque backgrounds only.
- Motion: color change in 150ms. No bounce, no scale-from-zero.

## App structure

Light left sidebar, 248px, white. Wordmark, then one quiet line for the USD/TJS rate and the annual license. Groups in sentence case, not uppercase: Общее, Отдел продаж, Склад и снабжение, Стройка, Финансы, Справочники, Система. The active item is a blue wash, not a heavy bar.

A single line under the top of the work area says the data is a sandbox. The work area is the page, not a card nested in a card.

Primary buttons are blue. Secondary buttons are white with a hairline. One primary action per screen.

Tables: sticky header, 36px rows, numeric columns right-aligned, a totals row when money is summed. Filters sit in one bar, not in floating chips.

Chess: floors from the bottom, cells colored by status, three modes (grid, facade, full screen). Full screen hides prices.

Copy is Russian, short, operational. No “welcome back”, no emoji, no eyebrow labels.

## Pages the language must cover

Marketing home, app today board, chessboard, cash journal, contracts. Same shell and tokens on every app page.

## Marketing motion layer (added 2026-10)

The landing moves; the app does not. All landing motion is compositor-only (transform, translate, opacity, stroke-dashoffset), killed globally by the existing `prefers-reduced-motion` switch.

Three mechanisms, one vocabulary:

- Load cascade — `wedom-rise`…`wedom-rise-5` (160ms, 60ms steps) for above-the-fold heroes on every page.
- Scroll reveal — `.wedom-reveal` with `--rv` sibling index. Where the browser supports scroll-driven animations (`animation-timeline: view()`), CSS runs the reveal on the compositor with `animation-range: entry var(--rv)% entry (55+var(--rv))%`; otherwise `features/marketing/motion.tsx` (Reveal) arms an IntersectionObserver and sets `data-shown`. Stagger lives in the same `--rv` variable in both modes. Elements render visible without JS (`@media (scripting: none)`).
- Load cascade for cells — `wedom-cell` builds the hero chess facade bottom-up (`--cell-floor` per floor, `--cell-ix` per cell).

Chrome pieces: `.mct-progress` (2px navy reading indicator in the sticky header, scaleX via rAF), `.mct-link` (nav underline scaleX), `.mct-menu` (mobile full-screen opaque sheet under the header, body scroll locked, closes on Escape and on md breakpoint), `.mct-skyline` (CTA band: building + crane silhouette, `pathLength=1` draw on `view()` timeline, static elsewhere), `.wedom-press` (1px button press).

Counters (`motion.tsx` Counter) render the final value in markup, zero it in `useLayoutEffect` before first paint, count on first intersection (700ms, ease-out). Reduced motion keeps the final value.

Heading scale is owned by the components: h1 34/48, h2 24/30, CTA h2 26/32, all Playfair; `text-wrap: balance` on h1/h2. Split sections use a 280px title column. Radii: 6px panels/buttons (`rounded-md`), 4px chips/badges/cells (`rounded-sm`).

Do not add: glass, blur, gradients, neon, parallax on content, ambient loops, marquee. Landing colors stay in the shared palette; terra appears only as the construction accent (hero em, readiness bar).

## Premium pass (2026-10-19)

The landing is a drawing sheet: two-level grid (24px minor, 96px major), section indices `01…10` on the home page only, `mkt-label` mono caps for every technical caption (kicker, facade sheet label, stat labels, news dates), corner ticks around the hero facade, full-bleed stat strip with hairline dividers instead of a boxed card, documents and migration steps as hairline editorial lists instead of bordered cards, a 96px mono tariff numeral, double rule above the footer. h1 38–62, h2 26–38, split-column h2 22–29; `text-wrap: balance` everywhere. Buttons and panels 6px, chips and cells 4px. The mobile menu is a full-screen opaque sheet with the contact block pinned to the bottom.

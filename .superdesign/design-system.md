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

# Design — Samad

The locked design system lives in [`.superdesign/design-system.md`](../.superdesign/design-system.md) (v2 «Проект», approved 2026-10-20). Read it before changing any screen.

Supporting docs, all aligned to v2 as of 2026-10-21:
- [`.superdesign/init/theme.md`](../.superdesign/init/theme.md) — tokens, dark theme, type, motion
- [`.superdesign/init/components.md`](../.superdesign/init/components.md) — `@wedom/ui` inventory and rules
- [`.superdesign/init/layouts.md`](../.superdesign/init/layouts.md) — landing, CRM auth/app, buyer cabinet
- [`.superdesign/init/pages.md`](../.superdesign/init/pages.md) — page trees
- [`.superdesign/init/routes.md`](../.superdesign/init/routes.md) — current routes
- [`.superdesign/init/extractable-components.md`](../.superdesign/init/extractable-components.md) — reusable pieces

- Genre: editorial. Landing macrostructure: Map / Diagram (elevation drawing). App: Workbench.
- Fonts: Unbounded (display) · Golos Text (body/UI) · Martian Mono wdth 87.5 (figures).
- Theme: custom OKLCH — graphite / limestone neutrals, lapis action colour, flat brass accent ≤ 5 %.
- The landing is always light (see «Landing layer» below); CRM, auth and buyer cabinet follow light / dark / system.
- Banned: gradient or italic headings, eyebrows, glass, glow, floating animations, generic nav and footer, icon-tile cards.

## Landing layer «Светлый чертёж» (2026-12-03)

The landing (`app/(marketing)`, including the request form at `/crm/contact`) replaced the dark v3 look. The CRM does not see any of it.

- **Scope:** everything lives under `.lp` in [`frontend/src/styles/landing-light.css`](../frontend/src/styles/landing-light.css), imported only by `app/(marketing)/layout.tsx`. `.lp` repeats the light values of the shared tokens (`--c-*`, `--s-*`), so a visitor whose system theme is dark still gets the light site, and the Tailwind utilities inside the live samples (`text-ink`, `border-line`…) draw light.
- **Fonts, landing only:** Geologica (headings), Onest (text and controls), JetBrains Mono (figures, phone, drawing marks). They come from `features/landing/fonts.ts` and set `--ff-display`, `--ff-body` and `--ff-num` inside `.lp`.
- **Pieces:** `features/landing/` holds the header, footer, page blocks (`frame.tsx`), hero drawing (`facade.tsx`), package drawings, request form, `site.ts` (phone, page list) and `reveal.tsx`. The live samples on sample data stay in `features/marketing/`.
- **Colour:** brand green (`oklch(0.51 0.12 164)`) for actions and money. Flat statuses follow the CRM chessboard: for sale green, being processed amber, in instalments blue, sold graphite.
- **Motion:** blocks rise on scroll (`data-reveal`, 650 ms), the hero drawing fills in once and then shows a deal every few seconds, and the hover states are short. With reduced motion nothing moves, and without JS everything is visible. Only transform, opacity and clip-path are animated.
- **From 21st.dev:** the corner crosshairs on hairline rails (Feature Grid Spotlight Cards, without its glow) and the sliding nav highlight (NavBar, redone without framer-motion).
- **Still to remove:** the old `.mkt-*` rules in `globals.css`. Some are still used by the live samples (`.mkt-an-*`, `.mkt-chess*`, `.mkt-pkg-list`).

## Workspace layer (`/crm` and `/app`), 2026-11-09

The owner rejected the editorial look inside the product. `/crm` and `/app` now override v2 through [`frontend/src/styles/workspace.css`](../frontend/src/styles/workspace.css); the landing and `/lk` keep v2 unchanged.

- Overrides apply under `html:has(.erp-theme)`, so portaled dialogs and menus get them too. Only `app/app/layout.tsx` and `app/crm/layout.tsx` import the file and set the class.
- Golos Text for headings and figures (tabular), no Unbounded or Martian Mono. Radius 8px controls, 12px panels, 6px chess cells. Cool neutrals, wordmark blue as the primary action; dark theme is blue graphite.
- Shared code uses `--r-ctl`, `--r-cell`, `--r-pill`, `--c-primary`, which default to the v2 values in `globals.css`. Never hard-code `2px` or `bg-ink` for workspace controls.

### One system inside the workspace (audit 2026-11-11)

Measured on every `/crm` route (computed styles: font, size, weight, radius, shadow, gradient, uppercase) and in the code. The rules below are what the screens now follow; deviations were fixed, not documented away.

- **Radius scale, nothing else:** `--r-mark` 3px (dots, bar ends, swatches) · `--r-cell` 6px · `--r-ctl` 8px (buttons, inputs, rail entries, tooltips) · `--radius-panel` 12px (panels, board cards, phone table cards) · `--r-pill`. No literal `5px`, `7px`, `9px`, `10px` in `workspace.css`. In TSX use the `rounded-ctl` class instead of `style={{ borderRadius }}`.
- **Type tiers inside a screen:** page title = `PageHeader` (24/600); block title `.wedom-block-title` (15/600, h2); group title `.wedom-group-title` (13/600, h3 and board column headers); caption 12/500 muted. Minimum text size 12px (a safety net in `workspace.css` lifts any `text-[10px]`/`[11px]` to 12; write `text-[12px]`). Sentence case: no `uppercase` or tracking on labels.
- **Row actions:** one visible action per table row at most, the rest in `ActionMenu` (quiet until the row is hovered). Row buttons are never `primary`: one primary per screen.
- **Shared primitives instead of copies:** `Alert` (form/table error, `role="alert"`), `Chip` (toggle choice), `Tabs variant="segmented"` for views and scales (no hand-built segments), `Panel`, `Button` with `className="h-7 px-2 text-[12px]"` for compact buttons. No raw `<button>` styled by hand for these roles.
- **Search lives in the table toolbar** (`DataTable`), not in a separate field above it; several tables of one section become segmented views, not stacked tables.

### Forms and tables: errors, names, titles (2026-11-13)

- **Error at the field, not only in a banner.** `TextField`, `NumberField`, `TextArea` and `SelectField` take `error="..."`: red border, message under the field, `aria-invalid` and `aria-describedby`. On a failed check set the errors, then call `focusFirstInvalid(form)` (no argument = the top open dialog) so the cursor lands on the first wrong field; clear a field's error in its `onChange`. The `Alert` banner stays for what only the server can tell (rights, a duplicate, no cash account). Long dialogs (client, contract, sale) hid a bottom banner below the fold, so a one-line "fill name, phone, budget" told nothing about which field. Done in: lead, client, employee, contract payment, sale of a unit, supplier invoice (per line: `<line key>:<field>`), warehouse request, stock position, payroll (accrual month, row edit, payout of a row and of a month), utilities (accrual, payment, tariff edit, residents' requests), cash order (income, expense, transfer, exchange), exchange rate. On 2026-11-30 the rest followed: account, cash category, counterparty, asset (new and edit), SMS template, user access, project, block, unit, construction work, task, supplier payment in «Кредиторка», mailing, online payment, invoice details, cash order liquidation, password change. What still uses one line is not a field check: a server refusal, a facade upload, a clipboard failure, a page-level notice. A `<form>` with a submit button needs `noValidate`, or the browser shows its own bubble («Максимальное значение…») instead of the field error. The other forms still use one banner; convert them the same way when touched.
- **Every table has a name.** `DataTable` labels itself by the page title (`#wedom-page-title` on the `PageHeader` h1) or by its own `label` prop when a screen holds several tables; headers carry `scope="col"`.
- **Every route has its own tab title** (`export const metadata = { title }` in each `crm/(app)/<slug>/page.tsx`, a `layout.tsx` beside the client-only pages `audit`, `company`, `sessions`, `login`, `register`, `invite`), rendered as «Касса · Samad CRM» by the template in `crm/layout.tsx`. A new CRM screen needs its title the same way.
- **Sort glyph:** the unsorted `↕` is 12px muted and shows only under the pointer or keyboard focus on devices with a mouse (always visible without hover); sorted columns keep `▲`/`▼` in the action colour.

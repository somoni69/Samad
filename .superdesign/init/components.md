# Shared UI — v2 «Проект»

Current inventory (2026-10-21). Spec: `.superdesign/design-system.md`; tokens: `apps/web/src/app/globals.css`.
Everything below is already v2: 2px radius, hairline borders, OKLCH tokens, Golos Text UI and Martian Mono figures.
No third-party component library; only `@tanstack/react-table`, `lucide-react`, `qrcode.react` as helpers.

## packages/ui/src

### button.tsx — `Button`
`variant: "primary" | "secondary" | "danger" | "ghost"` (default `secondary`). Height 44px on mobile,
36px from `md`; whitespace-nowrap; radius 2; one primary per screen.
- primary: `bg-ink text-canvas`, hover `primary-hover`
- secondary: `border-strong bg-surface`, hover `border-field bg-canvas`
- danger: `border-bad bg-surface text-bad-ink`
- ghost: text only, hover `bg-subtle`
Focus-visible: 2px `outline-navy`, offset 2. Active: scale 0.98 (motion-safe only).

### fields.tsx
- `TextField` — label + hint + `<input>`, `h-11 md:h-9`, date/time inputs also get `.wedom-date.num`.
- `NumberField` — `TextField` with `.num` and `inputMode="decimal"`; all money and measurements.
- `TextArea` — same control, `min-h-20 resize-y`.
- `SelectField` — label wrapper around the custom `Select` (not a native `<select>`).
- `FileField` — hidden native input, styled trigger button and file-name list.

### select.tsx — `Select`
Custom accessible listbox: portal popover, keyboard typeahead, arrow/Home/End, focus return, scroll tracking.
Props: `value`, `defaultValue`, `onChange`, `size`, `placeholder`, `children` (`<option>`).
Use `SelectField` when a visible label is needed.

### checkbox.tsx — `Checkbox`, `Switch`
18px checkbox, ink fill when checked, 2px radius, 44px touch row; `Switch` for on/off settings.
Both accept `checked`, `onChange(boolean)`, `disabled`, `label` (or `aria-label`).

### badge.tsx — `Badge`, `STATUS_LABEL`
Tones `available | reserved | installment | sold | overdue | neutral`, backed by `--s-*` variables so they
follow light/dark. Height 22px, 12px text, radius 2. `STATUS_LABEL` keeps the Russian unit status names.

### modal.tsx — `Modal`
Portal dialog with focus trap, scroll lock, nested-modal stack, Escape and backdrop close, focus return.
`open`, `title`, `onClose`, `children`, `footer`. Panel is paper-2, hairline border, radius 2,
`--shadow-popover`; entrance 180/320 ms `--ease-out`, close 140 ms.

### data-table.tsx — `DataTable<T>`, `DataColumn<T>`
TanStack table with sticky header/footer, hairline rows, numeric columns right-aligned in `.num`.
Columns: `id`, `header`, `cell`, `numeric`, `footer` (totals), `sortValue`, `exportValue`, `width`, `wrap`.
Table props: `rows`, `columns`, `getRowId`, `empty`, `onRowClick`, `dense`, `search`, `columnPicker`,
`exportName` (turns on CSV + print), `pageSize` (25/50/100), `toolbar`. Search is on by default for >8 rows;
the column picker for >5 columns.

### chrome.tsx
- `PageHeader` — Unbounded page title (26/30px, weight 400, tracking −0.035em), description, actions.
- `KpiGrid` — strip of hairline-separated columns on canvas, no rounded cards. Counts use display type;
  money uses `.num`; on narrow screens money cells become “label — value” rows via `.kpi-ledger`.
- `Tabs` — text tabs, 2px ink underline via measured indicator, optional `count`; scrolls its own strip.
- `FilterBar` — flat filter row on surface, hairline border.
- `PeriodFilter` — from/to plus reset (`text-navy`).
- `Panel` — hairline-bordered section on surface; never a card inside a card.
- `Alert` — form/table error banner (`role="alert"`, bad border and tint, `rounded-ctl`); the only way to show an inline error.
- `Chip` — toggle choice (`pressed`, `onClick`), 28px on desktop, 44px on touch; for short choices like follow-up dates.

### index.ts
`Button`, `TextField`, `NumberField`, `TextArea`, `SelectField`, `FileField`, `Select`, `Checkbox`, `Switch`,
`Badge`, `STATUS_LABEL`, `Modal`, `DataTable`, `PageHeader`, `KpiGrid`, `Tabs`, `FilterBar`, `Panel`,
`PeriodFilter`, `cn`.

## apps/web/src/components

- `brand/wordmark.tsx` — `Wordmark({ size, onDark })`; “Sa” brand blue with the dot, “mad” ink. Do not replace.
- `theme/theme-toggle.tsx` — `ThemeToggle`; sun ↔ crescent, circular View Transition.
- `shell/erp-shell.tsx` — `ErpShell`; sidebar, project scope, rate/license, profile, notifications, theme.
- `shell/nav-icons.tsx` — inline SVG menu icons (lucide where useful); brass icon for the active item.
- `shell/route-warmup.tsx` — production-only prefetch of module routes.
- `media/photo.tsx` — `Photo({ name, widths, sizes, className })`; AVIF/WebP ladders from `public/img/photo`.
- `features/marketing/chrome.tsx` — `SiteHeader`, `SiteFooter`, landing frame components (dark only).
- `features/crm/auth/auth-shell.tsx` — `AuthFrame`, `AuthCard`, `AuthFallback`, `FormError`, `CodeField`.

## Rules of use

- Compose screens from these primitives; no local one-off buttons, inputs, tables or dialogs.
- Use token classes (`bg-surface`, `text-secondary`, `border-line`, `num`), not hex values.
- Radius is always 2px; no shadows on flat panels; no gradients, glass, glow or pill shapes.
- One primary action per screen; destructive actions use `variant="danger"` and confirm in a `Modal`.

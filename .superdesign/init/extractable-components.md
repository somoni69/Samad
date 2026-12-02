# Extractable components — v2 «Проект»

Current inventory (2026-10-21). All components already follow the v2 tokens.

## Layout and chrome
- `Wordmark` — `frontend/src/components/brand/wordmark.tsx` — `{ size?, onDark? }`
- `ErpShell` — `frontend/src/components/shell/erp-shell.tsx` — `{ children }`; sidebar + top bar + content
- `NavIcon` — `frontend/src/components/shell/nav-icons.tsx` — inline SVG menu icon by name
- `ThemeToggle` — `frontend/src/components/theme/theme-toggle.tsx` — circular theme switch
- `Photo` — `frontend/src/components/media/photo.tsx` — `{ name, widths, sizes, className }`
- `SiteHeader` / `SiteFooter` — `frontend/src/features/marketing/chrome.tsx` (dark landing)
- `AuthFrame` / `AuthCard` / `AuthFallback` / `FormError` / `CodeField` — `frontend/src/features/crm/auth/auth-shell.tsx`
- Buyer header — `frontend/src/app/lk/layout.tsx`

## Primitives — `packages/ui/src`
- `Button` — `{ variant?: "primary" | "secondary" | "danger" | "ghost" }` + native button props
- `TextField`, `NumberField`, `TextArea`, `SelectField`, `FileField`
- `Select` — custom listbox; `SelectProps`, `SelectChangeEvent`
- `Checkbox`, `Switch`
- `Badge`, `STATUS_LABEL`, `BadgeTone` — unit status tones from `--s-*`
- `Modal` — portal dialog with focus trap and footer slot
- `DataTable` / `DataColumn` — search, column picker, paging, totals, CSV export, print
- `PageHeader`, `KpiGrid`, `Tabs`, `FilterBar`, `PeriodFilter`, `Panel`
- `cn` — clsx + tailwind-merge

## Feature components worth reusing
- Chessboard: `features/sales/chess-facade.tsx`, `chess-grid.tsx`, `floor-plan.tsx`, `unit-dialog.tsx`
- Contracts: `features/sales/contract-dialog.tsx`, `labels.ts`, `phone-actions.tsx`
- Finance: `features/finance/cashbox-screen.tsx`, `cash-journal.tsx`, `reports-screen.tsx`
- Tasks: `features/tasks/task-extras.tsx`
- Leads: `features/sales/lead-tools.tsx` (`CampaignsPanel`, `LinksPanel`)
- Landing: `features/marketing/elevation.tsx`, `frame.tsx`, `module-explorer.tsx`, `schedule-builder.tsx`,
  `license-calculator.tsx`, `demo-slices.tsx`, `companies-slice.tsx`

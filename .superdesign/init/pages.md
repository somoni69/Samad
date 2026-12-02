# Page trees — v2 «Проект»

Current structure (2026-10-21). The CRM reuses the demo screens; only the data source and auth differ.
Tokens and rules: `.superdesign/design-system.md`, `theme.md`.

## `/` — landing (always dark)
Entry: `frontend/src/app/(marketing)/page.tsx`
- `(marketing)/layout.tsx` → `.mkt[data-theme="dark"]` + `SiteHeader` / `SiteFooter` (`features/marketing/chrome.tsx`)
- `Photo` (`components/media/photo.tsx`)
- `Elevation` (`features/marketing/elevation.tsx`) — SVG elevation drawing of the demo blocks; every window is a real unit
- `Arrow`, `MODULE_COUNT` (`features/marketing/frame.tsx`)
- Data: `useDemo`, `licenseOf`, `contractFacts`, `scheduleStatus` (`@wedom/shared`)
Structure: Map / Diagram hero with the drawing, legend and GOST title block; photo fold with a one-line statement;
real payment schedule next to an arched photo and a ПКО receipt; module index; tariff figure; mast-headed footer.
No full-viewport centred hero, no eyebrow labels, no gradient text.

## `/crm` — live CRM
Entry: `frontend/src/app/crm/(app)/page.tsx` (home brief) and one `<slug>/page.tsx` per screen (each wraps the `/app` screen in `CrmScreenGuard`); `[...slug]/page.tsx` stays only to 404 unknown paths inside the CRM shell (the static export needs it).
- `crm/layout.tsx` → `LiveSession` + `ErpShell`
- `crm/login`, `crm/register` → `features/crm/auth/*` in `AuthFrame`
- `crm/(app)/<slug>/page.tsx` (33 files: `today`, `chess`, `contracts`, `cashbox`, …) reuse the same page components as `/app`, one route each so the browser loads only that screen's code
- The base path inside links is derived in `ErpShell`; the CRM writes only through the API (no mock fallback).

## `/app` — demo contour
Entry: `frontend/src/app/app/page.tsx`; `app/layout.tsx` → `ErpShell`. Same screens, demo data in the browser.

Key screen trees:
- `/app/today` → `today/page.tsx`; `@wedom/ui` (PageHeader, KpiGrid, Tabs, FilterBar, Modal, fields, Button);
  `features/tasks/task-extras`; `useDemo`, `useDataMode`
- `/app/chess` → `chess/page.tsx`; `features/sales/chess-facade`, `chess-grid`, `floor-plan`, `unit-dialog`;
  `FileField` + `prepareFacadeImage` for the facade upload and calibration
- `/app/cashbox` → `features/finance/cashbox-screen`; `data-table`, `modal`, `cash-journal`, print forms
- `/app/contracts` → `contracts/page.tsx`; `DataTable` with totals, `Tabs`, `ContractDialog`, `open-print`
- `/app/clients` → `clients/page.tsx`; `DataTable`, `Modal`, `FileField`, `uploadScan`, `PhoneActions`
- `/app/leads` → `leads/page.tsx`; kanban + `DataTable`, `KpiGrid`, `CampaignsPanel`, `LinksPanel`
- `/app/reports` → `features/finance/reports-screen`; analytics tabs and the construction budget
- `/app/client-portal` → `client-portal/page.tsx`; portal sessions, code, QR (`QRCodeSVG`)
- `/app/notifications`, `/app/rules`, `/app/modules`, `/app/users` — director-only sections

## `/lk` — buyer cabinet
Entry: `frontend/src/app/lk/page.tsx`; `lk/layout.tsx` (wordmark, theme toggle, site link).
- Live: phone + 6-digit code → `features/portal/*` reads `/api/portal/me`
- Demo: the same `BuyerCabinet` with demo data; no staff navigation.

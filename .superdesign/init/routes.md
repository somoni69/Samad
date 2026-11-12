# Routes — v2 «Проект»

Next.js App Router (static export; deep links may arrive as `/route.html`). Updated 2026-10-21.

## Marketing — `(marketing)/layout.tsx` (always dark)
- `/` — `(marketing)/page.tsx`
- `/about`, `/buyer-portal`, `/changelog`, `/chessboard`, `/developer`, `/installments`,
  `/pricing`, `/pricing-details`, `/property-management`, `/region-tj`

## CRM (live) — `crm/layout.tsx` + `crm/(app)/layout.tsx`
- `/crm/login` — phone/email + password; email-code and Google entry points
- `/crm/register` — company registration
- `/crm` — home brief
- `/crm/<slug>` — 32 screens, each its own route `crm/(app)/<slug>/page.tsx` (reuses `app/app/<slug>/page.tsx`):
  `accounts`, `assets`, `assistant`, `cashbox`, `categories`, `chess`, `client-portal`, `clients`,
  `contracts`, `counterparties`, `debts`, `employees`, `exchangerates`, `expenses`, `housing`, `income`,
  `invoices`, `leads`, `modules`, `notifications`, `payables`, `payroll`, `projects`, `receipts`, `reports`,
  `requisitions`, `rules`, `schedule`, `sms`, `today`, `users`, `warehouse`
- The screens are imported from `app/app/*`; they do not exist as separate CRM copies.

## Demo — `app/layout.tsx` (same `ErpShell`)
- `/app` — home
- `/app/<slug>` — the same 32 screens with demo data:
  `accounts`, `assets`, `assistant`, `cashbox`, `categories`, `chess`, `client-portal`, `clients`,
  `contracts`, `counterparties`, `debts`, `employees`, `exchangerates`, `expenses`, `housing`, `income`,
  `invoices`, `leads`, `modules`, `notifications`, `payables`, `payroll`, `projects`, `receipts`, `reports`,
  `requisitions`, `rules`, `schedule`, `sms`, `today`, `users`, `warehouse`

## Buyer cabinet
- `/lk` — phone + code session; live via API, demo fallback on the static stand.

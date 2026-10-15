# Page trees

## /
Entry: apps/web/src/app/(marketing)/page.tsx
Dependencies:
- apps/web/src/app/(marketing)/layout.tsx
  - apps/web/src/components/brand/wordmark.tsx
- apps/web/src/app/layout.tsx
- apps/web/src/app/globals.css
- packages/ui/src/badge.tsx

## /app/today
Entry: apps/web/src/app/app/today/page.tsx
Dependencies:
- apps/web/src/app/app/layout.tsx
  - apps/web/src/components/shell/erp-shell.tsx
    - apps/web/src/components/brand/wordmark.tsx
- packages/ui/src/chrome.tsx
- packages/ui/src/button.tsx

## /app/chess
Entry: apps/web/src/app/app/chess/page.tsx
Dependencies:
- apps/web/src/components/shell/erp-shell.tsx
- apps/web/src/features/sales/chess-facade.tsx
- apps/web/src/features/sales/unit-dialog.tsx
- packages/ui/src/badge.tsx
- packages/ui/src/modal.tsx

## /app/cashbox
Entry: apps/web/src/features/finance/cashbox-screen.tsx
Dependencies:
- apps/web/src/components/shell/erp-shell.tsx
- packages/ui/src/data-table.tsx
- packages/ui/src/modal.tsx
- apps/web/src/features/finance/cash-journal.tsx

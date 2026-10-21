# Layouts — v2 «Проект»

Current shells (2026-10-21). Spec: `.superdesign/design-system.md`; tokens: `apps/web/src/app/globals.css`.

## Root — `apps/web/src/app/layout.tsx`
- Loads the three v2 faces with `next/font/google`: Unbounded (`--ff-display`), Golos Text (`--ff-body`),
  Martian Mono with `wdth` axis (`--ff-num`); variables go on `<html>`.
- Inserts `THEME_SCRIPT` in `<head>` before paint; `suppressHydrationWarning` on `<html>`.
- Keeps the static-host deep-link redirect script (only runs when the home document has `data-wedom-home`).
- `body` is `bg-canvas text-ink`, Golos Text, antialiased.

## Landing — `apps/web/src/app/(marketing)/layout.tsx`
- `.mkt` wrapper with `data-theme="dark"` and `id="top"`: the landing is always dark, even if the user chose light.
- `SiteHeader` / `SiteFooter` from `features/marketing/chrome.tsx`; no generic “logo · five links · CTA” nav,
  no four-column social footer.
- `RouteWarmup` prefetches the marketing routes and the demo entry points in production.
- Page transitions: `template.tsx` adds `.page-enter`.

## CRM auth — `features/crm/auth/auth-shell.tsx`
- `AuthFrame`: two columns from 900px — form on paper at left (wordmark, `ThemeToggle`), tower photo at right
  (`img/photo/tower-dusk`, credit “Aalo Lens / Unsplash”). Below 900px the photo is hidden and the form owns the screen.
- `AuthCard`: Unbounded title 30/34px weight 300, description, form slot, quiet footer with links.
- Used by `/crm/login` and `/crm/register`; the same tokens as the CRM, light/dark by preference.

## CRM app — `apps/web/src/app/crm/(app)/layout.tsx`
- `LiveSession` (live data source, session restore) wraps `ErpShell`.
- `template.tsx` adds `.page-enter`; `loading.tsx` is the route-level fallback.

## ERP shell — `apps/web/src/components/shell/erp-shell.tsx`
Shared by `/app` (demo) and `/crm` (live); the base path is derived from the URL (`/app`, `/crm`, `/demo`).
- **Sidebar** 248px from 768px (272px mobile drawer). Paper background, hairline right border. Wordmark,
  project scope select, USD/TJS rate and licence block; collapsible sentence-case groups; 36px rows,
  active item on paper-3 with brass icon; badge for unread notifications; profile block at the bottom.
- Desktop behaviour: overlay by default (slides out on hover/edge zone), pin button turns it into a sticky column;
  the choice is stored in `localStorage`. Mobile: drawer + scrim with focus trap and Escape.
- **Top bar** sticky, 60px, paper: breadcrumb/module title, data-source note (live/demo), refresh,
  module memo, theme toggle, notifications, profile menu. No global search field.
- **Content** `main#workspace`: 16/32px padding, `PageHeader` per screen, max readable measure for prose.
- Keyboard: skip-link “Перейти к содержимому”, focus-visible rings, 44px targets on touch.

## Buyer cabinet — `apps/web/src/app/lk/layout.tsx`
- Sticky 56px paper header: wordmark, “Кабинет покупателя”, `ThemeToggle`, link to the site.
- Content max-w-6xl, 16/32px padding; same tokens and theme as the CRM.

## Print
- `features/print/open-print.ts` opens a popup. With an API session and a document ref it loads the
  server PDF (`GET /api/documents/:kind/:id?format=pdf`); otherwise it prints the local HTML form.
- Print always uses the light token set (dark tokens are inside `@media screen`).

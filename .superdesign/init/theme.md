# Theme — v2 «Проект»

Current system: v2 «Проект» (approved 2026-10-20). Full spec: `.superdesign/design-system.md`.
Source of truth for values: `apps/web/src/app/globals.css` (`@theme inline` + `:root` + `[data-theme="dark"]`).

## Tailwind ↔ token mapping

Tailwind names stayed stable, so existing screens did not need rewriting. Their values now point at
OKLCH custom properties that switch with the theme:

| Tailwind | CSS token | Role |
| --- | --- | --- |
| `canvas` | `--c-paper` | page background |
| `surface` | `--c-paper-2` | panels, inputs |
| `subtle` | `--c-paper-3` | hover, active nav, fills |
| `line` | `--c-rule` | hairlines |
| `strong` | `--c-rule-2` | strong hairlines |
| `field` | `--c-field` | control borders (≥ 3:1) |
| `ink` | `--c-ink` | text, primary button fill |
| `secondary` | `--c-ink-2` | secondary text |
| `muted` | `--c-ink-3` | muted text |
| `navy` | `--c-action` | lapis: links, focus, selection |
| `navy-hover` | `--c-action-hover` | lapis hover |
| `on-navy` | `--c-on-action` | text on action fills |
| `tint` / `tint-line` | `--c-wash` / `--c-wash-line` | selected rows, active chips |
| `terra` / `accent` | `--c-accent` | brass accent, ≤ 5 % of a viewport |
| `accent-ink` | `--c-accent-ink` | brass text on light |
| `scrim` | `--c-scrim` | modal backdrop |
| `ok*`, `bad*` | `--c-ok*`, `--c-bad*` | success / overdue |

Do not use `navy` as a brand colour: in v2 it means “action colour”. The Samad wordmark colours are the
only fixed brand values (`--wm-sa: #2b5ed3`, `--wm-mad: #0b0d12`; dark `#7f9fe6` / `#ffffff`).

## Light / dark

- `:root` — light «известняк»: paper `oklch(0.975 0.005 85)`, panel `oklch(0.993 0.002 85)`, ink `oklch(0.23 0.01 70)`.
- `[data-theme="dark"]` — graphite: paper `oklch(0.165 0.006 70)`, panel `oklch(0.198 0.007 70)`, ink `oklch(0.94 0.012 85)`.
- Dark tokens are wrapped in `@media screen`: printing always uses the light set.
- Landing is always dark: `(marketing)/layout.tsx` renders `.mkt` with `data-theme="dark"`.
- CRM, auth and buyer cabinet follow the user: light / dark / system.
- Persistence: `localStorage["samad-theme"]` = `light` | `dark`; absent = follow system.
- `THEME_SCRIPT` in `apps/web/src/lib/theme-script.ts` sets `<html data-theme>` before first paint.
- `ThemeToggle` (`apps/web/src/components/theme/theme-toggle.tsx`) uses a circular View Transition; instant
  under `prefers-reduced-motion`.

## Type

| Role | Face | Classes / variables |
| --- | --- | --- |
| Display | Unbounded 300–400, roman only | `font-display`, `--ff-display` |
| Body / UI | Golos Text 400/500/600 | `font-sans` (default `body`), `--ff-body` |
| Figures | Martian Mono, `wdth 87.5`, tabular | `.num`, `font-mono`, `--ff-num` |

Fonts load in `apps/web/src/app/layout.tsx` via `next/font/google`; the CSS variables are declared on `<html>`.

## Shape, space, motion

- Radius `2px` everywhere (`--radius*`); `--radius-panel: 2px` for panels.
- Borders `1px`; elevation by surface lightness. One shadow for floating layers only:
  `--shadow-popover: 0 16px 40px -18px ink/35 %`.
- Spacing: 4, 8, 12, 16, 24, 32, 48, 72, 112 px.
- Motion scale (`globals.css :root`): `--motion-instant` 90 ms press · `--motion-fast` 140 ms colour/hover ·
  `--motion-normal` 200 ms menus · `--motion-slow` 340 ms dialogs and sliding marks · `--motion-slower` 520 ms sheets.
  Curves: `--ease-out` (0.16,1,0.3,1 on the landing, 0.2,0,0,1 in the workspace), `--ease-emph` (0.2,0,0,1) for
  everything that enters or travels, `--ease-exit` (0.4,0,1,1) for leaving. Enter is longer than exit, press is
  faster than release, only `transform`/`opacity` move, no bounce.
- Focus: 2px `--c-action` (light) / brass (dark), offset 2px, instant.

## Unit statuses

`--s-{free,res,ins,sold,over}-{bg,line,ink}` in both themes. Reserved (`res`) additionally gets a 45° hatch
in the chessboard; do not replace it with a solid fill.

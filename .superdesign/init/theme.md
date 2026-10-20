# Theme

Current system: v2 «Проект» (October 2026). The full spec lives in `.superdesign/design-system.md`;
the source of truth for values is `apps/web/src/app/globals.css`.

## Tokens

Tailwind token names stay as before (`canvas`, `surface`, `subtle`, `line`, `strong`, `field`, `ink`,
`secondary`, `muted`, `navy`, `terra`/`accent`, `tint`, `scrim`, `primary-hover`) but now point at OKLCH
custom properties `--c-*`, which switch with the theme:

| Role | Light «известняк» (`:root`) | Dark «графит» (`[data-theme="dark"]`) |
| --- | --- | --- |
| paper (`canvas`) | `oklch(0.975 0.005 85)` | `oklch(0.165 0.006 70)` |
| paper-2 (`surface`) | `oklch(0.993 …)` | `oklch(0.198 …)` |
| paper-3 (`subtle`) | `oklch(0.952 …)` | `oklch(0.235 …)` |
| ink | `oklch(0.23 …)` | `oklch(0.94 …)` |
| action (`navy`) — lapis | `oklch(0.5 0.13 262)` | `oklch(0.76 0.09 258)` |
| accent (`terra`/`accent`) — brass | `oklch(0.62 0.09 76)` | `oklch(0.8 0.08 82)` |

- Unit statuses: `--s-{free,res,ins,sold,over}-{bg,line,ink}`; reserved units add a 45° hatch.
- Radius 2px everywhere (`--radius-*`), hairline rules instead of shadows; no blur, no gradients on UI.
- Dark tokens are wrapped in `@media screen`: printing always uses the light set.
- The landing (`.mkt`, root `data-theme="dark"`) is always dark and adds drawing tokens `--d-*`.

## Type

- Unbounded (`--ff-display`, `font-display`) — page titles and landing headings, weight 300–400, roman only.
- Golos Text (`--ff-body`, `font-sans`) — interface and body text.
- Martian Mono (`--ff-num`, `.num`) — figures, width axis 87.5, tabular numerals.

## Theme switching

- `samad-theme` in localStorage: `light` | `dark`; absent = follow the system.
- `THEME_SCRIPT` (`apps/web/src/lib/theme.ts`) sets `html[data-theme]` before first paint.
- `ThemeToggle` (`apps/web/src/components/theme/theme-toggle.tsx`) — circular View Transition reveal, instant under reduced motion.

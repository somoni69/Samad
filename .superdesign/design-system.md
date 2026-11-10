# Samad design system — v2 «Проект»

Product: Samad, a Russian-language ERP/CRM for residential developers in Tajikistan. Studio: WeBrand (webrand.tj). Approved by the owner on 2026-10-20 after the first "dark luxury" pass was rejected as AI-looking. This file is the single source of truth; `design.md` at the repo root points here.

## Voice

Premium through precision, not shine. The product is the ledger of a house: drawings, schedules, receipts, numbers that agree with each other. Every surface should look art-directed and specific to this business, never like a template.

Copy is Russian, short, operational. No invented metrics: every number on a page comes from the demo state or is a real tariff value. No "welcome back", no emoji, no exclamation marks.

## Banned (each one reads as AI-generated)

- Gradient text, shimmering text, italic words inside headings (headings are always roman).
- Eyebrow / kicker labels above headings (`01 · РАЗДЕЛ`, tracked caps over a title). A section starts with its heading.
- Glassmorphism, blurred glows, coloured shadows on dark, floating "bob" animations, cursor spotlights, magnetic buttons, 3D tilt cards.
- Full-viewport centred heroes; the generic nav (logo · 5 links · CTA); 4-column link footers with social icons; icon-in-a-square feature cards.
- Pure #000 / #fff, pill buttons with gradients, `transition: all`, bounce easing.
- Fonts: Inter, Roboto, Montserrat, Jost, Cormorant, Playfair (the old pass). Use only the three faces below.

## Typography

| Role | Face | Settings |
| --- | --- | --- |
| Display (h1/h2, page titles, big figures) | **Unbounded** (Google, Cyrillic) | weight 300 for large sizes, 400 for page titles; tracking −0.04em display / −0.02em titles; line-height 1.04 |
| Body and UI | **Golos Text** (Google, Cyrillic) | 400 body, 500 labels, 600 emphasis; 14px app UI, 16–18px landing |
| Figures (money, dates, phones, unit and contract numbers) | **Martian Mono** (Google, Cyrillic) | `font-variation-settings: "wdth" 87.5`, tabular |

CSS variables: `--font-display`, `--font-body`, `--font-num`. Tailwind: `font-sans` = Golos Text, `font-mono` = Martian Mono, `font-display` = Unbounded. The `.num` class sets Martian Mono 87.5 + tabular nums.

Scale: landing h1 `clamp(2.5rem, 3.9vw + 0.9rem, 4.85rem)`, landing h2 `clamp(2rem, 2.4vw + 1rem, 3.3rem)`, app page title `clamp(1.75rem, 1.4vw + 1.1rem, 2.4rem)`. Body measure ≤ 65ch. Sentence case everywhere; uppercase only for the stamp table and document headers (ПКО).

## Colour (OKLCH tokens)

Three surfaces share one token set: the landing is always dark; the CRM, auth and buyer cabinet follow the user's theme (light / dark / system), switched in the header and remembered in `localStorage["samad-theme"]`.

| Token | Light (limestone) | Dark (graphite) | Use |
| --- | --- | --- | --- |
| `--c-paper` | oklch(0.975 0.005 85) | oklch(0.165 0.006 70) | page |
| `--c-paper-2` | oklch(0.993 0.002 85) | oklch(0.198 0.007 70) | panels, inputs |
| `--c-paper-3` | oklch(0.952 0.006 84) | oklch(0.235 0.008 70) | hover, active nav, fills |
| `--c-rule` | oklch(0.905 0.008 80) | oklch(0.29 0.009 70) | hairlines |
| `--c-rule-2` | oklch(0.83 0.01 78) | oklch(0.40 0.011 72) | strong hairlines |
| `--c-field` | oklch(0.64 0.012 76) | oklch(0.52 0.012 72) | input / control borders (≥ 3:1) |
| `--c-ink` | oklch(0.23 0.01 70) | oklch(0.94 0.012 85) | text, primary button fill |
| `--c-ink-2` | oklch(0.43 0.012 72) | oklch(0.79 0.013 80) | secondary text |
| `--c-ink-3` | oklch(0.53 0.012 74) | oklch(0.63 0.012 76) | muted text (≥ 4.5:1 on paper and paper-3) |
| `--c-action` | oklch(0.5 0.13 262) lapis | oklch(0.76 0.09 258) | links, selection, focus, toggles |
| `--c-on-action` | oklch(0.99 0.003 85) | oklch(0.165 0.006 70) | text on action fills |
| `--c-wash` / `--c-wash-line` | lapis 4% / 14% | lapis 12% / 35% | selected rows, active chips |
| `--c-accent` | oklch(0.62 0.09 76) brass | oklch(0.8 0.08 82) brass | ≤ 5% of a viewport: active nav icon, readiness bars, sold windows |
| `--c-ok*`, `--c-bad*` | green / brick red text + bg | lighter tints | success / overdue |

Status palette (chess cells, badges, drawing): free = paper-2 + field outline; reserved = amber tint + **diagonal hatch**; installment = lapis tint; sold = sage-green tint (app) / brass-light fill (landing drawing); overdue = brick tint. Tokens `--s-free-*`, `--s-res-*`, `--s-ins-*`, `--s-sold-*`, `--s-over-*` with `-bg`, `-line`, `-ink`.

The wordmark (restyled 2026-11-09 after the WeBrand logo) is the designer-supplied SVG (apps/web/public/brand/samad-logo*.svg, favicon in samad-favicon*.svg), inlined in `Wordmark`: "Sa" and the dot in #2B5ED3, "mad" in ink; on dark #4C84F2 and white.

## Shape, space, motion

- Radius 2px everywhere (buttons, inputs, cells, dialogs). Status dots and avatars may be square too.
- Borders 1px. Elevation by surface lightness, not shadow. One shadow only for floating layers (menus, dialogs): `0 16px 40px -18px` of ink at 35%.
- 4-pt spacing scale: 4, 8, 12, 16, 24, 32, 48, 72, 112.
- Motion: one scale, `--motion-instant/fast/normal/slow/slower` = 90/140/200/340/520ms; `--ease-emph: cubic-bezier(0.2,0,0,1)` for what enters or travels, `--ease-exit` for what leaves, `--ease-out: cubic-bezier(0.16,1,0.3,1)` for the landing. Enter is longer than exit, press is faster than release; every floating layer (dialog, menu, toast) also leaves with an animation; the active tab, rail entry and segmented choice slide instead of blinking. One orchestrated entrance on the landing hero (drawing ink-on). No scroll-reveal on every section. `prefers-reduced-motion` turns everything off.
- Focus: 2px outline in `--c-action` (light) / brass (dark), offset 2px, appears instantly.

## Components

- **Buttons:** primary = solid ink fill, paper text, 2px radius, 40px (app) / 52px (landing); secondary = 1px field-line outline; tertiary = underlined text link. One primary per screen.
- **Inputs / selects:** paper-2 fill, field-line border, ink focus border + action ring.
- **Tabs:** text tabs with a 2px ink underline on the active one.
- **Stats (KPI):** a strip of columns divided by hairlines, value in Unbounded, caption in Golos, figures in Martian Mono; no rounded cards, no per-card progress bars. A single stacked bar may show shares.
- **Tables:** sticky header, 36–40px rows, hairlines, numeric columns right-aligned in Martian Mono, totals row bold.
- **Panels:** hairline-bordered sections on paper-2; never a card inside a card.
- **Theme toggle:** sun ↔ crescent icon; new theme opens as a circle from the button (View Transitions), instant under reduced motion. Idea from 21st.dev "Theme Toggle", reimplemented without dependencies.

## Surfaces

- **Landing (dark, always):** nav = wordmark left, phone, "Меню" sheet, one solid CTA (no link row). Home hero = Map/Diagram: headline + lede, then the SVG elevation drawing of every demo block (each window = a real unit, fill = status, hatch = reserve, doors where floor-1 units are absent, level marks "▽ +27,0"), legend and a GOST-style title block. Then a full-bleed photo fold with a one-line statement and credit, the real payment schedule of a demo contract next to an arched photo with a real ПКО receipt, the module index by department, the tariff figure, and a mast-headed footer.
- **CRM:** 248px sidebar on paper with sentence-case group titles, active item on paper-3 with brass icon; 60px top bar with breadcrumbs, demo-data note, theme toggle, notifications. Page title in Unbounded 400.
- **Auth and buyer cabinet:** same tokens and theme as the CRM.

## Imagery

Unsplash photos (Unsplash License, free for commercial use), stored as AVIF/WebP ladders in `apps/web/public/img/photo/`: city-dusk (Curtain inin) — landing photo fold, tower-dusk (Aalo Lens) — CRM sign-in, balcony-warm (Mylène Haudebourg) — landing arch and buyer sign-in. Photos carry an honest caption or credit; never claim a photo shows Dushanbe.

## Accessibility floor

Contrast: body text ≥ 4.5:1, control borders ≥ 3:1 (values above are checked). Every interactive element has hover, focus-visible, active and disabled states; nothing is hover-only. Layout holds at 320, 375, 414, 768, 1024, 1440 px with no horizontal page scroll; clickable labels never wrap to two lines.

## Icons (workspace, 2026-11-09)

`/crm` and `/app` use Phosphor Icons 2.1.1 (MIT), inlined through `components/icons/icon.tsx` (no dependency). Navigation icons are regular line, the active item is duotone; icons up to 14px are bold. Landing and buyer cabinet keep their previous icons. Add icons with `apps/web/scripts/generate-icons.cjs`.

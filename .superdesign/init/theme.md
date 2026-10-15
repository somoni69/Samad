# Theme

## Tokens

- canvas #F4F6FA, surface #FFFFFF, subtle #E8ECF3, line #E1E6EE, ink #0B0D12
- secondary #4B5565, muted #7B8494
- action #2B5ED3, hover #1E4BB5
- Inter for UI, JetBrains Mono via .num for figures
- radius 6 on buttons and panels
- opaque surfaces, no blur, no gradient

## globals.css

```css
@import "tailwindcss";

@theme inline {
  --font-sans: var(--font-inter), "Segoe UI", sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;
  --color-canvas: #f4f6fa;
  --color-surface: #ffffff;
  --color-subtle: #e8ecf3;
  --color-line: #e1e6ee;
  --color-strong: #9aa3b2;
  --color-ink: #0b0d12;
  --color-secondary: #4b5565;
  --color-muted: #7b8494;
  --color-navy: #2b5ed3;
  --color-navy-hover: #1e4bb5;
  --color-terra: #b84a27;
}

* {
  scrollbar-width: thin;
  scrollbar-color: #8c95a2 transparent;
}

html,
body {
  background: #f4f6fa;
  color: #0b0d12;
}

body {
  font-family: var(--font-inter), "Segoe UI", sans-serif;
  font-feature-settings: "cv11" on;
  text-rendering: optimizeLegibility;
}

.num {
  font-family: var(--font-jetbrains), ui-monospace, monospace;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.01em;
}

::selection {
  background: #2b5ed3;
  color: #ffffff;
}

:focus-visible {
  outline: 2px solid #2b5ed3;
  outline-offset: 1px;
}

@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation: none !important;
    transition: none !important;
  }
}

```

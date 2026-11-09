// Выгружает контуры нужных иконок Phosphor (MIT) из Iconify и пишет один TS-файл без внешних зависимостей.
// Запуск: `pnpm --filter @wedom/web icons` или `node apps/web/scripts/generate-icons.cjs`. Нужна сеть.
// Чтобы добавить иконку: допишите имя в NAV (раздел, обычная + duotone) или UI (значок в тексте, обычная + жирная), запустите скрипт,
// затем используйте <Icon name="…" /> или добавьте ключ раздела в components/shell/nav-icons.tsx. Имена: https://phosphoricons.com
const fs = require("fs");
const path = require("path");

const NAV = [
  "house", "briefcase", "package", "crane", "coins", "book-bookmark", "gear-six", "bell", "calendar-check", "funnel", "users-three",
  "hand-coins", "file-text", "cube", "grid-four", "user-circle", "warehouse", "clipboard-text", "receipt", "hard-hat",
  "cash-register", "money", "hand-deposit", "hand-withdraw", "armchair", "arrow-circle-up-right", "arrow-circle-down-left",
  "house-line", "chart-line-up", "buildings", "identification-card", "address-book", "bank", "tag", "user-gear",
  "currency-circle-dollar", "chat-text", "puzzle-piece", "sliders-horizontal", "sparkle", "clock-counter-clockwise",
  "building-office", "devices",
];
// Значки внутри текста и кнопок: мелкие, поэтому им нужна жирная линия.
const UI = [
  "magnifying-glass", "x", "question", "arrows-clockwise", "chart-bar", "check-circle", "arrow-elbow-down-left",
  "calendar-blank", "calendar-dots", "whatsapp-logo", "pencil-simple", "phone", "trash", "user", "arrow-up-right",
  "caret-right", "caret-down", "check", "clock", "plus", "dots-three", "info", "warning-circle",
  "arrows-out-simple", "list-bullets", "blueprint", "sliders-horizontal",
];

const wanted = new Map(); // имя → набор начертаний
const add = (name, ...weights) => {
  const set = wanted.get(name) ?? new Set(["regular"]);
  weights.forEach((w) => set.add(w));
  wanted.set(name, set);
};
NAV.forEach((n) => add(n, "duotone"));
UI.forEach((n) => add(n, "bold"));
add("bell", "bold");
add("buildings", "bold");
add("check-circle", "fill");

const suffix = { regular: "", bold: "-bold", duotone: "-duotone", fill: "-fill" };
const ids = [];
for (const [name, set] of wanted) for (const w of set) ids.push(name + suffix[w]);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function chunk(list) {
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(`https://api.iconify.design/ph.json?icons=${list.join(",")}`);
    if (res.status === 200) return res.json();
    console.error("retry", res.status, "in", 4 * (attempt + 1), "s");
    await sleep(4000 * (attempt + 1));
  }
  throw new Error("Iconify unavailable");
}

(async () => {
  const icons = {};
  const missing = [];
  for (let i = 0; i < ids.length; i += 70) {
    const data = await chunk(ids.slice(i, i + 70));
    Object.assign(icons, data.icons);
    missing.push(...(data.not_found ?? []));
    await sleep(1500);
  }
  if (missing.length) console.error("NOT FOUND:", missing.join(", "));
  const clean = (body) => body.replace(/ fill="currentColor"/g, "");
  const lines = [];
  for (const [name, set] of [...wanted].sort((a, b) => a[0].localeCompare(b[0]))) {
    const parts = [];
    for (const w of set) {
      const icon = icons[name + suffix[w]];
      if (!icon) continue;
      parts.push(`${w}: ${JSON.stringify(clean(icon.body))}`);
    }
    lines.push(`  ${JSON.stringify(name)}: { ${parts.join(", ")} },`);
  }
  const out = `// Сгенерировано из Phosphor Icons 2.1.1 (https://github.com/phosphor-icons/core), лицензия MIT, © Phosphor Icons.
// Только используемые иконки; viewBox 0 0 256 256, заливка — currentColor (задаётся у <svg>). Не править руками.
export const PH_ICONS = {
${lines.join("\n")}
} as const;

export type PhName = keyof typeof PH_ICONS;
export type PhWeight = "regular" | "bold" | "duotone" | "fill";
`;
  const dir = path.join(__dirname, "../src/components/icons");
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "ph-icons.ts"), out);
  console.log("icons", wanted.size, "variants", Object.keys(icons).length, "bytes", out.length, "missing", missing.length);
})();

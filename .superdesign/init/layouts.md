# Layouts

> **Snapshot before v2 «Проект» (October 2026).** Code below shows the pre-v2 components (Inter, navy #2B5ED3, radius 6).
> Current tokens and rules: `.superdesign/design-system.md`, `theme.md`; current sources: `packages/ui/src/*`, `apps/web/src/components/*`, `apps/web/src/features/marketing/*`.

### apps/web/src/app/layout.tsx

```tsx
import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";

const sans = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-inter",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "WeDom", template: "%s · WeDom" },
  description: "Система учёта для застройщика. Весь дом на одних цифрах.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className={`${sans.variable} ${mono.variable} antialiased`}>{children}</body>
    </html>
  );
}

```

### apps/web/src/app/(marketing)/layout.tsx

```tsx
import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";

const LINKS = [
  { href: "/developer", label: "Застройщику" },
  { href: "/chessboard", label: "Шахматка" },
  { href: "/pricing", label: "Тариф" },
  { href: "/changelog", label: "Журнал" },
  { href: "/about", label: "О нас" },
];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
          <Link href="/" aria-label="WeDom" className="shrink-0">
            <Wordmark size={24} />
          </Link>
          <nav className="flex min-w-0 flex-1 items-center gap-4 overflow-x-auto text-[13px] text-secondary">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="shrink-0 whitespace-nowrap hover:text-ink">
                {link.label}
              </Link>
            ))}
          </nav>
          <Link href="/app/today" className="ml-auto inline-flex h-9 items-center bg-navy px-3.5 text-[13px] font-medium text-white" style={{ borderRadius: 6 }}>
            Открыть демо
          </Link>
        </div>
      </header>
      {children}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 text-[13px] text-secondary md:grid-cols-4">
          <div>
            <Wordmark size={20} />
            <p className="mt-3 leading-5">Учёт застройщика: шахматка, рассрочка, касса в USD и TJS, склад и ЖКХ.</p>
            <a href="https://www.webrand.tj/" className="mt-2 inline-block text-ink hover:text-navy">
              Студия WeBrand
            </a>
          </div>
          <div className="flex flex-col gap-1">
            <Link href="/developer">Программа для застройщика</Link>
            <Link href="/chessboard">Шахматка продаж</Link>
            <Link href="/installments">Учёт рассрочки</Link>
            <Link href="/buyer-portal">Кабинет покупателя</Link>
          </div>
          <div className="flex flex-col gap-1">
            <Link href="/property-management">Управляющей компании</Link>
            <Link href="/region-tj">Застройщику в Таджикистане</Link>
            <Link href="/pricing">Тариф</Link>
            <Link href="/pricing-details">Разбор тарифа</Link>
          </div>
          <div className="flex flex-col gap-1">
            <Link href="/changelog">Журнал обновлений</Link>
            <Link href="/about">О нас</Link>
            <Link href="/app/today">Демо без регистрации</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

```

### apps/web/src/components/shell/erp-shell.tsx

```tsx
"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  MODULES,
  NAV_GROUPS,
  ROLE_LABEL,
  canSee,
  criticalCount,
  currentRate,
  formatRate,
  licenseOf,
  unreadCount,
  type Role,
} from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const ROLES = Object.keys(ROLE_LABEL) as Role[];

export function ErpShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const state = useDemo();
  const actions = useDemoActions();
  const base = pathname.startsWith("/demo") ? "/demo" : "/app";
  const rate = currentRate(state);
  const license = licenseOf(state);
  const unread = unreadCount(state);
  const critical = criticalCount(state);

  return (
    <div className="flex min-h-screen bg-canvas">
      <aside className="sticky top-0 flex h-screen w-[248px] shrink-0 flex-col border-r border-line bg-surface">
        <div className="border-b border-line px-3 py-3">
          <Link href="/" aria-label="WeDom">
            <Wordmark size={22} />
          </Link>
          <div className="mt-3 text-[12px] leading-5 text-secondary">
            <div>
              Курс <span className="num text-ink">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</span>
            </div>
            <div>
              Лицензия <span className="num text-ink">{license.annual.toLocaleString("ru-RU")} с.</span>
              <span className="text-muted"> · {license.activeUnits} кв.</span>
            </div>
          </div>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          {NAV_GROUPS.map((group) => {
            const items = MODULES.filter((item) => item.group === group.id && canSee(state.role, item.key) && (item.toggleable ? state.modules[item.key] !== false : true));
            if (!items.length) return null;
            return (
              <div key={group.id} className="mb-3">
                <div className="px-2 pb-1 pt-1 text-[12px] text-muted">{group.title}</div>
                {items.map((item) => {
                  const href = item.href.replace("/app", base);
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={item.key}
                      href={href}
                      className="mb-0.5 flex h-9 items-center justify-between px-2 text-[13px]"
                      style={{
                        borderRadius: 6,
                        background: active ? "#E7EEFB" : "transparent",
                        color: active ? "#1E4BB5" : "#0B0D12",
                      }}
                    >
                      <span>{item.title}</span>
                      {item.key === "notifications" && unread > 0 ? (
                        <span className="num text-[11px] text-[#7F1D1D]">{critical || unread}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="border-t border-line p-2">
          <label className="flex flex-col gap-1 px-1 text-[11px] text-secondary">
            Роль демо
            <select
              value={state.role}
              onChange={(event) => actions.setRole(event.target.value as Role)}
              className="h-8 border border-line bg-surface px-2 text-[13px] text-ink"
              style={{ borderRadius: 4 }}
            >
              {ROLES.map((role) => (
                <option key={role} value={role}>
                  {ROLE_LABEL[role]}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => actions.reset()} className="mt-2 h-8 w-full border border-line text-[13px] text-ink" style={{ borderRadius: 4 }}>
            Сбросить демо
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex h-10 items-center border-b border-line bg-surface px-5 text-[13px] text-secondary">
          Учебные данные. ЖК Демо-Парк, Образец и Пример можно сбросить внизу меню.
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

```

### apps/web/src/app/lk/layout.tsx

```tsx
import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";

export const metadata: Metadata = {
  title: "Кабинет покупателя",
};

export default function LkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas px-3 py-3 sm:px-5 sm:py-5">
      <div
        className="mx-auto flex min-h-[calc(100vh-1.5rem)] w-full min-w-0 max-w-6xl flex-col border border-line bg-surface sm:min-h-[calc(100vh-2.5rem)]"
        style={{ borderRadius: 6 }}
      >
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4 sm:px-5">
          <Link href="/" aria-label="WeDom" className="shrink-0">
            <Wordmark size={22} />
          </Link>
          <div className="min-w-0 truncate text-[13px] text-secondary">Кабинет покупателя</div>
          <Link href="/" className="ml-auto shrink-0 text-[13px] text-secondary hover:text-ink">
            На сайт
          </Link>
        </header>
        <div className="min-w-0 px-4 py-5 sm:px-5">{children}</div>
      </div>
    </div>
  );
}

```

### apps/web/src/app/app/layout.tsx

```tsx
import { ErpShell } from "@/components/shell/erp-shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ErpShell>{children}</ErpShell>;
}

```

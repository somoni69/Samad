import Link from "next/link";
import type { ReactNode } from "react";
import { MODULES, NAV_GROUPS } from "@wedom/shared";
import { Reveal } from "@/features/marketing/motion";

/** Modules shown on the landing: only those that belong to a navigation group. */
export const MODULE_COUNT = MODULES.filter((item) => NAV_GROUPS.some((group) => group.id === item.group)).length;

/** Двухуровневая чертёжная сетка: шаг 24px тонким, 96px — основным. */
export const GRID_BG =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Cpath d='M24 0V96M48 0V96M72 0V96M0 24H96M0 48H96M0 72H96' fill='none' stroke='%23f0f3f9' stroke-width='1'/%3E%3Cpath d='M96 0V96H0' fill='none' stroke='%23e5eaf3' stroke-width='1'/%3E%3C/svg%3E\")";

export const CARD_SHADOW = "0 1px 2px rgba(11, 13, 18, 0.04)";

/** Доля залитой части трека для `input.wedom-range`: значение видно без цифры рядом. */
export const rangeFill = (min: number, max: number, value: number) => `${(((value - min) / (max - min)) * 100).toFixed(2)}%`;

export function MarketingHero({
  title,
  lead,
  actions,
  aside,
}: {
  title: string;
  lead: string;
  actions?: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="border-b border-line bg-surface" style={{ backgroundImage: GRID_BG }}>
      <div
        className={`mx-auto grid max-w-6xl gap-10 px-5 py-14 md:py-24 ${
          aside ? "lg:grid-cols-[minmax(0,1fr)_440px] lg:items-center lg:gap-16" : ""
        }`}
      >
        <div className="min-w-0">
          <h1 className="wedom-rise max-w-[22ch] text-ink">{title}</h1>
          <p className="wedom-rise-2 mt-5 max-w-xl text-[16px] leading-7 text-secondary md:text-[17px] md:leading-8">{lead}</p>
          {actions ? <div className="wedom-rise-3 mt-8 flex flex-wrap gap-2">{actions}</div> : null}
        </div>
        {aside ? (
          <div className="wedom-rise-4 min-w-0 lg:justify-self-end lg:w-full">{aside}</div>
        ) : null}
      </div>
    </section>
  );
}

export function ActionLink({
  href,
  children,
  tone = "primary",
}: {
  href: string;
  children: ReactNode;
  tone?: "primary" | "secondary" | "inverse" | "outline-inverse";
}) {
  const base = "wedom-press inline-flex h-11 items-center justify-center rounded-md px-5 text-[14px] md:h-10";
  const className = {
    primary: `${base} bg-navy font-medium text-white hover:bg-navy-hover`,
    secondary: `${base} border border-line bg-surface text-ink hover:bg-canvas`,
    inverse: `${base} bg-surface font-medium text-navy hover:bg-tint`,
    "outline-inverse": `${base} border border-navy-edge text-white hover:bg-navy-hover`,
  }[tone];
  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="group inline-flex min-h-11 items-center gap-1.5 text-[13px] font-medium text-navy transition-colors duration-[120ms] ease-out hover:text-navy-hover md:min-h-0"
    >
      {children}
      <Icon name="arrow" size={14} className="transition-transform duration-[150ms] ease-out group-hover:translate-x-1" />
    </Link>
  );
}

/** Section with the title on top, or (split) in a left column on wide screens.
 *  index — чертёжный номер раздела (01, 02…), задаётся страницей-витриной.
 *  reveal=false — страница сама расставляет ступеньку по карточкам. */
export function Section({
  id,
  title,
  intro,
  children,
  band = false,
  split = false,
  reveal = true,
  index,
}: {
  id?: string;
  title: string;
  intro?: string;
  children: ReactNode;
  band?: boolean;
  split?: boolean;
  reveal?: boolean;
  index?: string;
}) {
  const inner = (
    <>
      <div className={split ? "mb-7 lg:mb-0" : ""}>
        {index ? (
          <div className="mb-5 flex items-center gap-3" aria-hidden>
            <span className="num text-[11px] leading-none tracking-[0.06em] text-muted">{index}</span>
            <span className="h-px w-10 bg-strong/60" />
          </div>
        ) : null}
        <h2 className={`max-w-[22ch] text-ink ${split ? "mkt-h2-split" : ""}`}>{title}</h2>
        {intro ? <p className="mt-4 max-w-2xl text-[14.5px] leading-7 text-secondary">{intro}</p> : null}
      </div>
      <div className={split ? "min-w-0" : "mt-8"}>{children}</div>
    </>
  );
  return (
    <section id={id} className={band ? "border-y border-line bg-surface" : undefined}>
      <div className="mx-auto max-w-6xl px-5 py-16 md:py-24">
        {reveal ? (
          <Reveal className={split ? "lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-16" : ""}>{inner}</Reveal>
        ) : (
          <div className={split ? "lg:grid lg:grid-cols-[300px_minmax(0,1fr)] lg:gap-16" : ""}>{inner}</div>
        )}
      </div>
    </section>
  );
}

export function Sheet({ children }: { children: ReactNode }) {
  return (
    <div className="overflow-auto rounded-md border border-line bg-surface" style={{ boxShadow: CARD_SHADOW }}>
      {children}
    </div>
  );
}

/** Card used in feature grids: solid surface, thin border, restrained shadow. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`wedom-hover-lift min-w-0 rounded-md border border-line bg-surface p-5 transition-colors duration-[120ms] ease-out hover:border-strong ${className}`}
      style={{ boxShadow: CARD_SHADOW }}
    >
      {children}
    </div>
  );
}

export function CardGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const map = { 2: "md:grid-cols-2", 3: "md:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" } as const;
  return <div className={`grid gap-3 ${map[cols]}`}>{children}</div>;
}

export function StatStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl
      className={`grid gap-px overflow-hidden rounded-md border border-line bg-line ${items.length === 4 ? "grid-cols-2 lg:grid-cols-4" : "grid-cols-2 sm:grid-cols-3"}`}
      style={{ boxShadow: CARD_SHADOW }}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-surface px-4 py-3">
          <dt className="text-[12px] text-secondary">{item.label}</dt>
          <dd className="num mt-1 text-[20px] font-medium text-ink">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

/**
 * Финальная бэнда: плотный navy, серифный заголовок и силуэт стройплощадки
 * (дома и кран), который прорисовывается линией, когда секция доезжает в экран.
 * Силуэт декоративный — aria-hidden; без поддержки timeline просто статичен.
 */
export function CtaBand({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="relative overflow-hidden bg-navy">
      <div className="mct-skyline pointer-events-none absolute inset-x-0 bottom-0" aria-hidden>
        <svg viewBox="0 0 1200 190" preserveAspectRatio="xMidYMax slice" className="block h-[110px] w-full md:h-[160px]">
          <path
            pathLength={1}
            fill="none"
            stroke="var(--color-navy-line)"
            strokeWidth={1.6}
            strokeLinecap="square"
            d="M0 185.5H1200
               M40 185V128H128V185 M48 168h72 M48 152h72 M48 136h72
               M152 185V96H232V185 M160 168h64 M160 148h64 M160 128h64 M160 108h64
               M256 185V150H332V185 M264 170h60
               M356 185V64H452V185 M364 166h80 M364 142h80 M364 118h80 M364 94h80
               M476 185V118H548V185 M484 160h56 M484 140h56
               M680 185V30 M666 172l28-14 M666 144l28-14 M666 116l28-14 M666 88l28-14 M666 60l28-14
               M560 30H856 M680 12l-120 18 M680 12l156 18 M560 30v14 M552 44h16 M856 30v22
               M836 52v40 M822 92h28 M822 92v9h28v-9
               M920 185V108H1000V185 M928 166h64 M928 144h64 M928 122h64
               M1024 185V142H1096V185 M1032 166h56
               M1120 185V84h68V185 M1128 166h52 M1128 146h52 M1128 126h52 M1128 106h52"
          />
        </svg>
      </div>
      <div className="relative mx-auto flex max-w-6xl flex-col gap-6 px-5 pb-28 pt-14 md:flex-row md:items-end md:justify-between md:pb-36 md:pt-20">
        <div className="min-w-0">
          <h2 className="max-w-[20ch] text-white">{title}</h2>
          {text ? <p className="mt-4 max-w-xl text-[15.5px] leading-7 text-navy-soft">{text}</p> : null}
        </div>
        <div className="flex flex-wrap gap-2 md:pb-1">{children}</div>
      </div>
    </section>
  );
}

const ICONS = {
  building: "M4 21V5l8-2v18M12 9h8v12M4 21h16M8 8h.01M8 12h.01M8 16h.01M16 13h.01M16 17h.01",
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  bars: "M4 6h9M4 12h16M4 18h6",
  chart: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  users: "M16 11a3 3 0 100-6M8 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5M16 15c3 0 6 2 6 5",
  doc: "M6 3h9l4 4v14H6zM14 3v5h5M9 13h7M9 17h7",
  tag: "M3 12V4h8l10 10-8 8zM7.5 8h.01",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  send: "M21 3L3 11l7 3 3 7zM10 14l5-5",
  chat: "M4 5h16v11H9l-5 4z",
  arrow: "M5 12h14M13 6l6 6-6 6",
  table: "M3 5h18v14H3zM3 10h18M9 5v14",
  box: "M3 7l9-4 9 4-9 4zM3 7v10l9 4 9-4V7",
  wallet: "M3 7h18v12H3zM16 13h2M3 7l3-3h12l3 3",
  lock: "M6 11h12v9H6zM8 11V8a4 4 0 018 0v3",
  key: "M14 10a4 4 0 11-3-3.9M11 11l-8 8M6 16l2 2M9 13l2 2",
  receipt: "M5 3h14v18l-2.3-1.6L14.4 21l-2.4-1.6L9.6 21l-2.3-1.6L5 21zM9 8h6M9 12h6",
  copy: "M8 8h12v12H8zM16 8V4H4v12h4",
  check: "M5 12.5l4.5 4.5L19 7.5",
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Tinted solid square holding an icon (brand blue on pale blue). */
export function IconTile({ name }: { name: IconName }) {
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-tint-line bg-tint text-navy">
      <Icon name={name} />
    </span>
  );
}

/** Четыре уголка-засечки вокруг «листа»: техническая рамка без тени. */
export function CornerTicks() {
  return (
    <span className="mkt-ticks" aria-hidden>
      <span />
      <span />
      <span />
      <span />
    </span>
  );
}

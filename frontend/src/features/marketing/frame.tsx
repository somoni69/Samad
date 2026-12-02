import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { MODULES, NAV_GROUPS } from "@wedom/shared";

/** Modules shown on the landing: only those that belong to a navigation group. */
export const MODULE_COUNT = MODULES.filter((item) => NAV_GROUPS.some((group) => group.id === item.group)).length;

/** Доля залитой части трека для `input.wedom-range`: значение видно без цифры рядом. */
export const rangeFill = (min: number, max: number, value: number) => `${(((value - min) / (max - min)) * 100).toFixed(2)}%`;

/** Стрелка действия: прямой штрих, квадратные концы — как на чертеже. */
export function Arrow({ size = 16 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" aria-hidden>
      <path d="M4 12h15M13 6l6 6-6 6" />
    </svg>
  );
}

const step = (index: number) => ({ "--i": index }) as CSSProperties;

/** Уголок «›» у кнопок лендинга v3. */
export function Chevron({ size = 12 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="m9 6 6 6-6 6" />
    </svg>
  );
}

/** Первый экран внутренней страницы: заголовок, вводный абзац, действия; справа — живая деталь; снизу волосяная линия. */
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
    <section className="mkt-wrap mkt-page-hero" data-aside={aside ? "true" : undefined}>
      <div className="min-w-0">
        <h1 className="mkt-in max-w-[18ch]" style={step(0)}>
          {title}
        </h1>
        <p className="mkt-lede mkt-in mt-5 max-w-[52ch]" style={step(1)}>
          {lead}
        </p>
        {actions ? (
          <div className="mkt-in mt-7 flex flex-wrap items-center gap-2" style={step(2)}>
            {actions}
          </div>
        ) : null}
      </div>
      {aside ? (
        <div className="mkt-in min-w-0" style={step(3)}>
          {aside}
        </div>
      ) : null}
    </section>
  );
}

/** Кнопка-ссылка: сплошная (главное действие, со стрелкой) или контурная. */
export function ActionLink({
  href,
  children,
  tone = "primary",
}: {
  href: string;
  children: ReactNode;
  tone?: "primary" | "secondary" | "inverse" | "outline-inverse";
}) {
  const solid = tone === "primary" || tone === "inverse";
  return (
    <Link href={href} className={`mkt-btn ${solid ? "mkt-btn-solid" : "mkt-btn-quiet"}`}>
      {children}
      {solid ? <Chevron /> : null}
    </Link>
  );
}

/** Типографская ссылка: подчёркивание волосяной линией, изумруд при наведении. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="mkt-link">
      {children}
      <Arrow size={14} />
    </Link>
  );
}

/**
 * Раздел: заголовок и вводный абзац над содержимым, split — заголовок слева на широком экране.
 * v2 без «бровей» с номерами и без появления на прокрутке: `index` и `reveal` больше ничего не делают.
 */
export function Section({
  id,
  title,
  intro,
  children,
  band = false,
  split = false,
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
  return (
    <section id={id} className="mkt-section" data-band={band ? "true" : undefined}>
      <div className={`mkt-wrap ${split ? "mkt-section-split" : ""}`}>
        <div className="min-w-0">
          <h2 className="max-w-[20ch]">{title}</h2>
          {intro ? <p className="mkt-lede mt-5 max-w-[60ch]">{intro}</p> : null}
        </div>
        <div className={split ? "min-w-0" : "mt-10 min-w-0"}>{children}</div>
      </div>
    </section>
  );
}

/** Лист с таблицей или документом: волосяная рамка, прокрутка вбок на телефоне. */
export function Sheet({ children }: { children: ReactNode }) {
  return <div className="min-w-0 overflow-auto border border-line">{children}</div>;
}

/** Пункт в сетке возможностей: ячейка в общей рамке из волосяных линий. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`mkt-cell ${className}`}>{children}</div>;
}

/** Ячейки на волосяных линиях, как полоса цифр и сводки на главной. */
export function CardGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  const map = { 2: "md:grid-cols-2", 3: "md:grid-cols-2 lg:grid-cols-3", 4: "sm:grid-cols-2 lg:grid-cols-4" } as const;
  return <div className={`mkt-cells ${map[cols]}`}>{children}</div>;
}

/** Цифры раздела: ячейки на волосяных линиях, как KPI в CRM. */
export function StatStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="mkt-figures" data-count={items.length}>
      {items.map((item) => (
        <div key={item.label} className="flex flex-col-reverse">
          <dd>{item.label}</dd>
          <dt>{item.value}</dt>
        </div>
      ))}
    </dl>
  );
}

/**
 * Финальный блок-утверждение: заголовок, вводный абзац и действия в рамке-ячейке.
 */
export function CtaBand({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="mkt-cta">
      <div className="mkt-wrap mkt-cta-body">
        <div className="min-w-0">
          <h2 className="max-w-[18ch]">{title}</h2>
          {text ? <p className="mkt-lede mt-5 max-w-[52ch]">{text}</p> : null}
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 md:pb-1">{children}</div>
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

/** Значок раздела: изумрудная линия без плашки. */
export function IconTile({ name }: { name: IconName }) {
  return (
    <span className="inline-flex h-9 w-9 shrink-0 items-center justify-start text-accent">
      <Icon name={name} size={22} />
    </span>
  );
}

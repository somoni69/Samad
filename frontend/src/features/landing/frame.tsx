import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { MODULES, NAV_GROUPS } from "@wedom/shared";
import { ArrowRight, Crosshair } from "./icons";

/*
 * Блоки страниц светлого лендинга (вид — «Светлый чертёж», landing-light.css). Имена и параметры остались
 * от прежнего тёмного лендинга, поэтому страницы переехали сменой импорта.
 * Ниже первого экрана всё проявляется при прокрутке (data-reveal, см. reveal.tsx).
 */

/** Модули, которые показывает лендинг: только те, что входят в группы навигации CRM. */
export const MODULE_COUNT = MODULES.filter((item) => NAV_GROUPS.some((group) => group.id === item.group)).length;

const ICONS = {
  layers: "M12 3l9 5-9 5-9-5zM3 13l9 5 9-5",
  shield: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z",
  users: "M16 11a3 3 0 100-6M8 11a3 3 0 100-6 3 3 0 000 6zM2 20c0-3 3-5 6-5s6 2 6 5M16 15c3 0 6 2 6 5",
  phone: "M5 4h4l2 5-2.5 1.5a11 11 0 005 5L15 13l5 2v4a2 2 0 01-2 2A16 16 0 013 6a2 2 0 012-2z",
  chat: "M4 5h16v11H9l-5 4z",
  arrow: "M5 12h14M13 6l6 6-6 6",
} as const;

export type IconName = keyof typeof ICONS;

/** Линейный значок страницы «О нас»: штрих 1.7, цвет от текста. */
export function Icon({ name, size = 18, className }: { name: IconName; size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={className}>
      <path d={ICONS[name]} />
    </svg>
  );
}

const order = (index: number) => ({ "--i": index }) as CSSProperties;

/** Первый экран внутренней страницы: заголовок, вводный абзац, действия; справа — живой пример на учебных данных. */
export function MarketingHero({ title, lead, actions, aside }: { title: string; lead: string; actions?: ReactNode; aside?: ReactNode }) {
  return (
    <section className="lp-page-hero" data-aside={aside ? "true" : undefined}>
      <div className="lp-wrap lp-page-hero-grid">
        <div className="lp-page-hero-copy">
          <h1 className="lp-rise" style={order(0)}>
            {title}
          </h1>
          <p className="lp-lead lp-rise" style={order(1)}>
            {lead}
          </p>
          {actions ? (
            <div className="lp-actions lp-rise" style={order(2)}>
              {actions}
            </div>
          ) : null}
        </div>
        {aside ? (
          <div className="lp-page-hero-aside lp-rise" style={order(3)}>
            {aside}
          </div>
        ) : null}
      </div>
    </section>
  );
}

/** Кнопка-ссылка: зелёная (главное действие, со стрелкой) или светлая с рамкой. */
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
    <Link href={href} className={`lp-btn ${solid ? "lp-btn-primary" : "lp-btn-ghost"}`}>
      {children}
      {solid ? <ArrowRight /> : null}
    </Link>
  );
}

/** Ссылка-акцент со стрелкой. */
export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="lp-link">
      {children}
      <ArrowRight size={14} />
    </Link>
  );
}

/** Раздел: заголовок и вводный абзац над содержимым; band — на серой полосе, split — заголовок слева на широком экране. */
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
    <section id={id} className={`lp-section ${band ? "lp-section-sheet" : ""}`}>
      <div className={`lp-wrap ${split ? "lp-split" : ""}`}>
        <div className="lp-head" data-reveal>
          <h2>{title}</h2>
          {intro ? <p className="lp-lead">{intro}</p> : null}
        </div>
        <div className="lp-section-body" data-reveal style={order(1)}>
          {children}
        </div>
      </div>
    </section>
  );
}

/** Лист с таблицей: тонкая рамка, прокрутка вбок на телефоне. */
export function Sheet({ children }: { children: ReactNode }) {
  return <div className="lp-table-sheet">{children}</div>;
}

/** Ячейка сетки возможностей с метками-перекрестьями по углам. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return (
    <div className={`lp-cell ${className}`}>
      <Crosshair at="tl" />
      <Crosshair at="br" />
      {children}
    </div>
  );
}

/** Ячейки на тонких линиях, как пакеты на главной. */
export function CardGrid({ children, cols = 2 }: { children: ReactNode; cols?: 2 | 3 | 4 }) {
  return (
    <div className="lp-cells" data-cols={cols}>
      {children}
    </div>
  );
}

/** Цифры раздела в одну полосу. */
export function StatStrip({ items }: { items: { label: string; value: string }[] }) {
  return (
    <dl className="lp-figures" data-reveal>
      {items.map((item, index) => (
        <div key={item.label} className="lp-figure" style={order(index)}>
          <dt>{item.value}</dt>
          <dd>{item.label}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Финальный призыв страницы: заголовок, абзац и действия на листе в клетку. */
export function CtaBand({ title, text, children }: { title: string; text?: string; children: ReactNode }) {
  return (
    <section className="lp-wrap lp-cta-wrap">
      <div className="lp-cta" data-reveal>
        <Crosshair at="tl" />
        <Crosshair at="br" />
        <div className="lp-cta-copy">
          <h2>{title}</h2>
          {text ? <p className="lp-lead">{text}</p> : null}
        </div>
        <div className="lp-actions">{children}</div>
      </div>
    </section>
  );
}

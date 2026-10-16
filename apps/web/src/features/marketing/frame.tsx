import Link from "next/link";
import type { ReactNode } from "react";

export function MarketingHero({
  title,
  lead,
  actions,
}: {
  title: string;
  lead: string;
  actions?: ReactNode;
}) {
  return (
    <section className="border-b border-line bg-surface">
      <div className="mx-auto max-w-6xl px-5 py-8 md:py-10">
        <h1 className="max-w-3xl text-[30px] font-semibold leading-[1.15] tracking-[-0.02em] text-ink md:text-[36px]">{title}</h1>
        <p className="mt-4 max-w-2xl text-[16px] leading-6 text-secondary">{lead}</p>
        {actions ? <div className="mt-6 flex flex-wrap gap-2">{actions}</div> : null}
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
  tone?: "primary" | "secondary";
}) {
  const className =
    tone === "secondary"
      ? "inline-flex h-11 items-center border border-line bg-surface px-4 text-[14px] text-ink transition-colors duration-[120ms] ease-out hover:bg-canvas md:h-10"
      : "inline-flex h-11 items-center bg-navy px-4 text-[14px] font-medium text-white transition-colors duration-[120ms] ease-out hover:bg-navy-hover md:h-10";
  return (
    <Link href={href} className={className} style={{ borderRadius: 6 }}>
      {children}
    </Link>
  );
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="inline-flex min-h-11 items-center text-[13px] text-navy transition-colors duration-[120ms] ease-out hover:text-navy-hover md:min-h-0">
      {children}
    </Link>
  );
}

export function Section({
  id,
  title,
  intro,
  children,
  band = false,
}: {
  id?: string;
  title: string;
  intro?: string;
  children: ReactNode;
  band?: boolean;
}) {
  return (
    <section id={id} className={band ? "border-y border-line bg-surface" : undefined}>
      <div className="mx-auto max-w-6xl px-5 py-7 md:py-8">
        <h2 className="text-[18px] font-semibold tracking-tight text-ink">{title}</h2>
        {intro ? <p className="mt-2 max-w-2xl text-[14px] leading-6 text-secondary">{intro}</p> : null}
        <div className="mt-4">{children}</div>
      </div>
    </section>
  );
}

export function Sheet({ children }: { children: ReactNode }) {
  return <div className="overflow-auto border border-line bg-surface" style={{ borderRadius: 6 }}>
      {children}
    </div>;
}

export function SplitList({ children }: { children: ReactNode }) {
  return (
    <ol className="grid border border-line bg-surface md:grid-cols-2" style={{ borderRadius: 6 }}>
      {children}
    </ol>
  );
}

export function SplitItem({ children }: { children: ReactNode }) {
  return <li className="min-w-0 border-b border-line p-4 last:border-b-0 md:odd:border-r">{children}</li>;
}

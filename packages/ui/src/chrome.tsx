"use client";

import type { ReactNode } from "react";
import { cn } from "./cn";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-4">
      <div>
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">{title}</h1>
        {description ? <p className="mt-1.5 max-w-3xl text-[13px] leading-5 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function KpiGrid({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div
      className="mb-4 grid grid-cols-2 gap-px overflow-hidden border border-line bg-line kpi-grid"
      style={{ borderRadius: 6, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)", "--kpi-cols": Math.max(items.length, 1) } as React.CSSProperties}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-surface px-3.5 py-2.5">
          <div className="text-[12px] text-secondary">{item.label}</div>
          <div className="num mt-1 truncate text-[20px] font-medium leading-tight tracking-[-0.01em] text-ink">{item.value}</div>
          {item.hint ? <div className="mt-0.5 text-[12px] text-muted">{item.hint}</div> : null}
        </div>
      ))}
    </div>
  );
}

export function Tabs({
  tabs,
  value,
  onChange,
}: {
  tabs: { id: string; label: string; count?: number }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-3 flex gap-1 overflow-x-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn("h-11 shrink-0 whitespace-nowrap px-3 text-[13px] transition-colors duration-[120ms] md:h-9", active ? "border-b-2 border-navy font-medium text-ink" : "text-secondary hover:text-ink")}
          >
            {tab.label}
            {tab.count !== undefined ? <span className={cn("num ml-1.5 inline-block min-w-5 px-1 text-center text-[11px] leading-5", active ? "bg-tint text-navy-hover" : "bg-subtle text-secondary")} style={{ borderRadius: 4 }}>{tab.count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-end gap-2 border border-line bg-surface px-3 py-2.5" style={{ borderRadius: 6, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)" }}>{children}</div>;
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("border border-line bg-surface", className)} style={{ borderRadius: 6, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)" }}>
      {children}
    </section>
  );
}

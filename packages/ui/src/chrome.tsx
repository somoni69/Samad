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
    <div className="mb-3 flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
      <div>
        <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">{title}</h1>
        {description ? <p className="mt-1 max-w-3xl text-[13px] leading-5 text-secondary">{description}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}

export function KpiGrid({ items }: { items: { label: string; value: string; hint?: string }[] }) {
  return (
    <div className="mb-3 grid border border-line bg-surface" style={{ borderRadius: 6, gridTemplateColumns: `repeat(${Math.max(items.length, 1)}, minmax(0, 1fr))` }}>
      {items.map((item, index) => (
        <div key={item.label} className={cn("px-3 py-2", index > 0 && "border-l border-line")}>
          <div className="text-[12px] text-secondary">{item.label}</div>
          <div className="num mt-1 text-[18px] font-medium text-ink">{item.value}</div>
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
  tabs: { id: string; label: string }[];
  value: string;
  onChange: (id: string) => void;
}) {
  return (
    <div className="mb-3 flex gap-1 border-b border-line">
      {tabs.map((tab) => {
        const active = tab.id === value;
        return (
          <button
            key={tab.id}
            type="button"
            onClick={() => onChange(tab.id)}
            className={cn("h-9 px-3 text-[13px]", active ? "border-b-2 border-navy font-medium text-ink" : "text-secondary hover:text-ink")}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({ children }: { children: ReactNode }) {
  return <div className="mb-3 flex flex-wrap items-end gap-2 border border-line bg-surface px-3 py-2" style={{ borderRadius: 6 }}>{children}</div>;
}

export function Panel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <section className={cn("border border-line bg-surface", className)} style={{ borderRadius: 6 }}>
      {children}
    </section>
  );
}

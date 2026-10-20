"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { formatArea, formatDate, projectById, type UnitStatus } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { useDemo } from "@/lib/use-demo";
import { Icon } from "@/features/marketing/frame";
import { RESERVED_HATCH } from "@/features/sales/labels";
import { cellTone } from "@/features/marketing/demo-slices";

const STATUS_ORDER: UnitStatus[] = ["available", "reserved", "installment", "sold"];

/**
 * Живой фасад в hero: шахматка блока А демо-стенда. Квартиры настоящие, цвета —
 * те же, что в продукте; клетки «строятся» снизу вверх (wedom-cell по --cell-floor).
 * Вся панель — ссылка в живую шахматку демо.
 */
export function ChessHero() {
  const state = useDemo();
  const block = state.blocks.find((item) => item.id === "blk-park-a");
  if (!block) return null;
  const project = projectById(state, block.projectId);
  const units = state.units.filter(
    (unit) => unit.blockId === block.id && unit.category !== "parking" && unit.category !== "storage",
  );
  if (!units.length) return null;

  const floors = [...new Set(units.map((unit) => unit.floor))].sort((a, b) => b - a);
  const entrances = [...new Set(units.map((unit) => unit.entrance))].sort((a, b) => a - b);
  const topFloor = floors[0] ?? 1;
  const counts = STATUS_ORDER.map((status) => units.filter((unit) => unit.status === status).length);
  const widest = (entrance: number) =>
    Math.max(1, ...floors.map((floor) => units.filter((unit) => unit.floor === floor && unit.entrance === entrance).length));

  return (
    <Link
      href="/app/chess"
      prefetch={false}
      className="group block border border-strong transition-colors duration-[180ms] ease-out hover:border-ink"
    >
      <div className="flex items-baseline justify-between gap-3 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <div className="truncate text-[13px] font-medium text-ink">
            {project?.name} · {block.name}
          </div>
          <div className="num mt-0.5 text-[11px] text-muted">сдача {formatDate(block.plannedCompletion)}</div>
        </div>
        <span className="num shrink-0 border border-line px-2 py-0.5 text-[11px] text-secondary">
          {units.length} квартир
        </span>
      </div>

      <div className="px-4 pb-1 pt-4">
        <div className="space-y-1">
          {floors.map((floor) => (
            <div key={floor} className="flex items-center gap-1.5">
              <span className="num w-5 shrink-0 text-right text-[10px] leading-none text-muted">{floor}</span>
              {entrances.map((entrance, entranceIx) => (
                <div
                  key={entrance}
                  className={`grid flex-1 gap-1 ${entranceIx ? "ml-3 border-l border-line pl-3" : ""}`}
                  style={{ gridTemplateColumns: `repeat(${widest(entrance)}, minmax(0, 1fr))` }}
                >
                  {units
                    .filter((unit) => unit.floor === floor && unit.entrance === entrance)
                    .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru"))
                    .map((unit, ix) => {
                      const tone = cellTone(unit.status);
                      const kind =
                        unit.category === "commercial"
                          ? "коммерция"
                          : unit.category === "penthouse"
                            ? "пентхаус"
                            : `${unit.rooms} комн.`;
                      return (
                        <span
                          key={unit.id}
                          title={`${unit.unitNumber} · ${kind} · ${formatArea(unit.areaSqm)}`}
                          className="wedom-cell num flex h-7 items-center justify-center rounded-[2px] border text-[10px] font-medium"
                          style={{
                            backgroundColor: tone.background,
                            backgroundImage: unit.status === "reserved" ? RESERVED_HATCH : undefined,
                            borderColor: tone.border,
                            color: tone.color,
                            boxShadow: unit.status === "available" ? "inset 2px 0 0 var(--c-accent)" : undefined,
                            "--cell-floor": topFloor - floor,
                            "--cell-ix": ix,
                          } as CSSProperties}
                        >
                          {unit.unitNumber.slice(-2)}
                        </span>
                      );
                    })}
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 border-t border-line px-4 py-2.5">
        {STATUS_ORDER.map((status, index) => {
          const tone = cellTone(status);
          return (
            <span key={status} className="inline-flex items-center gap-1.5 text-[11px] text-secondary">
              <span
                className="inline-block h-3 w-4 rounded-[2px] border"
                style={{ backgroundColor: tone.background, backgroundImage: status === "reserved" ? RESERVED_HATCH : undefined, borderColor: tone.border }}
                aria-hidden
              />
              {STATUS_LABEL[status]}
              <span className="num text-ink">{counts[index]}</span>
            </span>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-line px-4 py-2.5 text-[12px]">
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="h-1 w-16 shrink-0 overflow-hidden bg-subtle" aria-hidden>
            <span className="block h-full bg-accent" style={{ width: `${block.readinessPct}%` }} />
          </span>
          <span className="num truncate text-muted">
            {block.readinessPct}% · {block.currentStage.toLowerCase()}
          </span>
        </span>
        <span className="inline-flex shrink-0 items-center gap-1.5 font-medium text-ink underline decoration-[var(--c-rule-2)] underline-offset-[0.3em] transition-colors duration-[180ms] group-hover:decoration-[var(--c-accent)]">
          Открыть шахматку
          <Icon
            name="arrow"
            size={13}
            className="transition-transform duration-[150ms] ease-out group-hover:translate-x-1"
          />
        </span>
      </div>
    </Link>
  );
}

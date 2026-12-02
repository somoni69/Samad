import type { UnitStatus } from "@wedom/shared";
import { STATUS_LABEL } from "@wedom/ui";
import { UNIT_PAINT } from "@/features/sales/labels";

/** Цветная точка статуса: тот же цвет, что у клетки шахматки, чтобы список, карточка и сетка читались одинаково. */
export function StatusDot({ status, className }: { status: UnitStatus; className?: string }) {
  return <i className={`chess-dot${className ? ` ${className}` : ""}`} style={{ background: UNIT_PAINT[status].dot }} aria-hidden />;
}

/** Статус помещения: точка и слово. */
export function StatusTag({ status }: { status: UnitStatus }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <StatusDot status={status} />
      {STATUS_LABEL[status]}
    </span>
  );
}

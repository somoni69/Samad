import { addMonths } from "./dates";
import { round2, sub2 } from "./money";

export interface PlannedInstallment {
  installmentNumber: number;
  dueDate: string;
  plannedAmount: number;
}

export function buildEqualSchedule(principal: number, count: number, firstDue: string): PlannedInstallment[] {
  if (count <= 0 || principal <= 0) return [];
  const base = round2(principal / count);
  const items: PlannedInstallment[] = [];
  let allocated = 0;
  for (let index = 0; index < count; index += 1) {
    const plannedAmount = index === count - 1 ? round2(sub2(principal, allocated)) : base;
    allocated = round2(allocated + plannedAmount);
    items.push({
      installmentNumber: index + 1,
      dueDate: addMonths(firstDue, index),
      plannedAmount,
    });
  }
  return items;
}

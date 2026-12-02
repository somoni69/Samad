import { randomUUID } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

/** Time-sortable id (newest sorts last) for rows the UI lists newest-first, e.g. audit and notifications. */
export function newSeqId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
}

/** Next document number such as ПН-011 continuing the tenant's own sequence instead of its row count. */
export function nextDocNumber(prefix: string, existing: Iterable<string>, pad = 3): string {
  const pattern = new RegExp(`^${prefix}(\\d+)$`);
  let max = 0;
  for (const number of existing) {
    const match = number.match(pattern);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${String(max + 1).padStart(pad, "0")}`;
}

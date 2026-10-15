import { randomUUID } from "node:crypto";

export function newId(prefix: string): string {
  return `${prefix}-${randomUUID()}`;
}

/** Time-sortable id (newest sorts last) for rows the UI lists newest-first, e.g. audit and notifications. */
export function newSeqId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}${randomUUID().slice(0, 4)}`;
}

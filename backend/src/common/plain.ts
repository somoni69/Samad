import { Prisma } from "@wedom/db";

/** Converts Prisma Decimal values to plain numbers at the API boundary (deep, JSON-safe). */
export function toPlain<T>(value: T): T {
  return convert(value) as T;
}

function convert(value: unknown): unknown {
  if (value === null || value === undefined) return value;
  if (Prisma.Decimal.isDecimal(value)) return (value as Prisma.Decimal).toNumber();
  if (Array.isArray(value)) return value.map(convert);
  if (value instanceof Date) return value;
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) out[key] = convert(item);
    return out;
  }
  return value;
}

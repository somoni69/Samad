import type { WarehouseStock } from "@wedom/db";
import { findStockRow, materialKey } from "@wedom/shared";
import { lockNumberSeries } from "./ledger";
import type { Db } from "./tenant-scope";

export interface StockPlace {
  projectId: string;
  material: string;
}

/**
 * Serializes every change of these warehouse positions (ЖК + material), a material's first arrival included, which
 * has no row to lock yet. Without it two documents on the same material read the same quantity and each wrote its
 * own result, so one write-off or arrival was lost; two first arrivals made two rows of one material. Keys are taken
 * in one sorted order, so documents that share materials wait for each other instead of deadlocking.
 */
export async function lockStock(db: Db, tenantId: string, places: StockPlace[]): Promise<void> {
  const keys = [...new Set(places.map((place) => `stock:${tenantId}:${place.projectId}:${materialKey(place.material)}`))].sort();
  for (const key of keys) await lockNumberSeries(db, key);
}

/**
 * The stock row of a material on one ЖК: the exact spelling first, then the same material typed with other case or
 * spaces. Folded in JavaScript: this Postgres cluster folds only ASCII, so «цемент» would not find «Цемент».
 */
export async function findStock(db: Db, tenantId: string, projectId: string, material: string): Promise<WarehouseStock | null> {
  const exact = await db.warehouseStock.findFirst({ where: { tenantId, projectId, material } });
  if (exact) return exact;
  const rows = await db.warehouseStock.findMany({ where: { tenantId, projectId } });
  return findStockRow(rows, projectId, material);
}

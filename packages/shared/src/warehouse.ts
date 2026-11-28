import { formatQty, round3, round4 } from "./money";

/**
 * Warehouse rules shared by the API, the demo store and the screens, so that a document is refused for the same
 * reason, in the same words, wherever it is entered.
 */

/** A material as people type it: case and runs of spaces do not make another material. */
export function materialKey(material: string): string {
  return material.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru");
}

/** The stock row of a material on one ЖК: the exact spelling first, then the same material typed differently. */
export function findStockRow<T extends { projectId: string; material: string }>(rows: readonly T[], projectId: string, material: string): T | null {
  const exact = rows.find((row) => row.projectId === projectId && row.material === material);
  if (exact) return exact;
  const key = materialKey(material);
  return rows.find((row) => row.projectId === projectId && materialKey(row.material) === key) ?? null;
}

/** Spellings of one unit that mean the same thing: case, a trailing dot, «м3» for «м³». */
export function unitKey(unit: string): string {
  return unit.trim().replace(/\s+/g, " ").toLocaleLowerCase("ru").replace(/\.$/, "").replace(/³/g, "3").replace(/²/g, "2");
}

export function sameUnit(a: string, b: string): boolean {
  return unitKey(a) === unitKey(b);
}

/** Why a quantity in `given` cannot be added to or taken from stock kept in `kept`; null when the units agree. */
export function unitMismatch(material: string, kept: string, given: string): string | null {
  if (sameUnit(kept, given)) return null;
  return `«${material}» на складе в «${kept}», а здесь «${given}»: укажите «${kept}» и пересчитайте количество`;
}

/** The ЖК a transfer goes to: the project named in «Куда», compared without case. */
export function transferDestination<T extends { id: string; name: string }>(projects: readonly T[], label: string): T | null {
  const wanted = label.trim().toLocaleLowerCase("ru");
  if (!wanted) return null;
  return projects.find((project) => project.name.trim().toLocaleLowerCase("ru") === wanted) ?? null;
}

/**
 * Why a transfer cannot be booked; null when «Куда» names another ЖК of the company. A label that names no ЖК used
 * to turn the move into a silent write-off, and a move inside one ЖК took the material off the books.
 */
export function transferProblem(projects: readonly { id: string; name: string }[], fromProjectId: string, label: string): string | null {
  const destination = transferDestination(projects, label);
  if (!destination) return "Перемещение идёт на склад другого ЖК: выберите его в поле «Куда»";
  if (destination.id === fromProjectId) return "Перемещение внутри одного ЖК не меняет склад: выберите другой ЖК";
  return null;
}

/** Quantity of each material across document lines: one invoice may carry the same material twice. */
export function quantityByMaterial(lines: readonly { material: string; quantity: number }[]): Map<string, { material: string; quantity: number }> {
  const out = new Map<string, { material: string; quantity: number }>();
  for (const line of lines) {
    const key = materialKey(line.material);
    const current = out.get(key);
    out.set(key, { material: current?.material ?? line.material, quantity: round3((current?.quantity ?? 0) + line.quantity) });
  }
  return out;
}

export interface StockFigures {
  material: string;
  unit: string;
  quantity: number;
  avgPriceUsd: number;
  avgPriceTjs: number;
}

/** What a manual correction of a position changed, for the journal: «Цемент: остаток 120 → 100 мешок, средняя цена». */
export function stockChangeNote(before: StockFigures, after: StockFigures): string {
  const changes: string[] = [];
  if (after.material !== before.material) changes.push(`название «${before.material}» → «${after.material}»`);
  if (after.unit !== before.unit) changes.push(`ед. «${before.unit}» → «${after.unit}»`);
  if (round3(after.quantity) !== round3(before.quantity)) changes.push(`остаток ${formatQty(before.quantity)} → ${formatQty(after.quantity)} ${after.unit}`);
  if (round4(after.avgPriceUsd) !== round4(before.avgPriceUsd) || round4(after.avgPriceTjs) !== round4(before.avgPriceTjs)) changes.push("средняя цена");
  return changes.length ? `${after.material}: ${changes.join(", ")}` : after.material;
}

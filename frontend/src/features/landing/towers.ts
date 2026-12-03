import { projectById, type AppState, type Unit } from "@wedom/shared";

/** Корпус для фасадного чертежа: квартиры блока без паркинга и кладовых, подъезды, этажность, окон на этаж. */
export type Tower = {
  id: string;
  title: string;
  block: string;
  floors: number;
  entrances: number[];
  per: number;
  units: Unit[];
  sold: number;
  free: number;
};

export function towersOf(state: AppState, ids: string[]): Tower[] {
  return ids
    .map((id) => state.blocks.find((block) => block.id === id))
    .filter((block): block is NonNullable<typeof block> => Boolean(block))
    .map((block) => {
      const units = state.units.filter(
        (unit) => unit.blockId === block.id && unit.category !== "parking" && unit.category !== "storage",
      );
      const entrances = [...new Set(units.map((unit) => unit.entrance))].sort((a, b) => a - b);
      const floors = Math.max(1, ...units.map((unit) => unit.floor));
      const per = Math.max(
        1,
        ...entrances.flatMap((entrance) =>
          [...new Set(units.map((unit) => unit.floor))].map(
            (floor) => units.filter((unit) => unit.floor === floor && unit.entrance === entrance).length,
          ),
        ),
      );
      return {
        id: block.id,
        title: projectById(state, block.projectId)?.name.replace("ЖК ", "") ?? "",
        block: block.name,
        floors,
        entrances,
        per,
        units,
        sold: units.filter((unit) => unit.status === "sold" || unit.status === "installment").length,
        free: units.filter((unit) => unit.status === "available").length,
      };
    })
    .filter((tower) => tower.units.length > 0);
}

/** Слот окна в подъезде: по двум последним цифрам номера (701 → 0), иначе по порядку. */
export function slotOf(unit: Unit, per: number, fallback: number) {
  const n = Number.parseInt(unit.unitNumber.slice(-2), 10);
  return Number.isFinite(n) && n > 0 ? (n - 1) % per : fallback;
}

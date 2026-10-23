import type { Block, Project, Unit } from "../types";

/**
 * ЖК Paradise Hall (прототип цифрового двойника). Публичные факты amar.tj: застройщик «Файз иншоот», 6 блоков
 * (А, Б, В по 17 этажей; Г, Д, Е по 18), по 2 подъезда, квартиры с 3 этажа, 48,73-142,54 м², цена договорная.
 * Раскладка по этажам, номера и статусы - ПРИМЕР, не реальные данные застройщика. Цена 0 = «договорная».
 */
export const PARADISE_PROJECT_ID = "prj-paradise";

const BLOCKS: { code: string; letter: string; floors: number }[] = [
  { code: "a", letter: "А", floors: 17 },
  { code: "b", letter: "Б", floors: 17 },
  { code: "v", letter: "В", floors: 17 },
  { code: "g", letter: "Г", floors: 18 },
  { code: "d", letter: "Д", floors: 18 },
  { code: "e", letter: "Е", floors: 18 },
];

const LAYOUT = [
  { rooms: 1, area: 48.73 },
  { rooms: 2, area: 67.4 },
  { rooms: 3, area: 96.85 },
  { rooms: 4, area: 142.54 },
];

export function paradiseHallExample(): { project: Project; blocks: Block[]; units: Unit[] } {
  const project = { id: PARADISE_PROJECT_ID, name: "Paradise Hall (прототип)", address: "г. Душанбе, ул. Каххорова, 133 · данные квартир - пример", status: "active" } as Project;
  const blocks: Block[] = BLOCKS.map((item, index) => ({
    id: `blk-ph-${item.code}`,
    projectId: PARADISE_PROJECT_ID,
    name: `Блок ${item.letter}`,
    floors: item.floors,
    entrances: 2,
    constructionStatus: "building",
    plannedCompletion: "2028-09-30",
    commissionedAt: null,
    showProgressToBuyers: false,
    readinessPct: index < 3 ? 35 : 0,
    delayDays: 0,
    currentStage: index < 3 ? "Каркас (пример)" : "Не начат (пример)",
    foremanId: "emp-for",
    lastVerifiedAt: null,
    plannedBudgetTjs: 0,
    facadeImageUrl: null,
  }));
  const units: Unit[] = [];
  let seed = 7;
  const roll = () => {
    seed = (seed * 48271) % 2147483647;
    return seed / 2147483647;
  };
  for (const block of blocks) {
    for (let floor = 3; floor <= block.floors; floor += 1) {
      for (let entrance = 1; entrance <= 2; entrance += 1) {
        LAYOUT.forEach((layout, index) => {
          const slot = (entrance - 1) * LAYOUT.length + index + 1;
          const number = String(floor * 100 + slot);
          const value = roll();
          const status: Unit["status"] = value < 0.22 ? "sold" : value < 0.34 ? "installment" : value < 0.44 ? "reserved" : "available";
          units.push({
            id: `unt-${block.id}-${number}`,
            blockId: block.id,
            projectId: PARADISE_PROJECT_ID,
            entrance,
            floor,
            unitNumber: number,
            category: floor === block.floors && index === 3 ? "penthouse" : "apartment",
            rooms: layout.rooms,
            areaSqm: layout.area,
            pricePerSqm: 0,
            currency: "USD",
            status,
          });
        });
      }
    }
  }
  return { project, blocks, units };
}

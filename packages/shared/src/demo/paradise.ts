import type { Block, Project, Unit } from "../types";

/**
 * ЖК Paradise Hall (прототип цифрового двойника). Публичные факты amar.tj: застройщик «Файз иншоот», 6 блоков
 * (А, Б, В по 17 этажей; Г, Д, Е по 18), по 2 подъезда, квартиры с 3 этажа. Планировки - реальные типы с
 * amar.tj (23 объявления, 16 типов площадей; чертежи лежат в apps/web/public/twin-private/plans). Раскладка
 * типов по этажам модельная; номера и статусы - ПРИМЕР, не данные застройщика. Цена 0 = «договорная».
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

/** Реальные планировки с amar.tj (комнаты, площадь). 48.73 м² на сайте - только этажи 3-11. */
const PLANS: { rooms: 1 | 2 | 3; area: number }[] = [
  { rooms: 1, area: 48.73 },
  { rooms: 1, area: 56.34 },
  { rooms: 1, area: 56.4 },
  { rooms: 1, area: 56.95 },
  { rooms: 1, area: 57.89 },
  { rooms: 1, area: 60.86 },
  { rooms: 1, area: 70.71 },
  { rooms: 1, area: 73.8 },
  { rooms: 2, area: 51.18 },
  { rooms: 2, area: 88.85 },
  { rooms: 2, area: 94.59 },
  { rooms: 2, area: 96.81 },
  { rooms: 3, area: 115.64 },
  { rooms: 3, area: 117.91 },
  { rooms: 3, area: 130.91 },
  { rooms: 3, area: 142.54 },
];

const plan = (area: number) => PLANS.find((item) => item.area === area)!;

/** Квартиры этажа: [подъезд 1, подъезд 2], в подъезде 4 квартиры. Все 16 типов встречаются в каждом
 *  блоке за любые 5 подряд этажей. Наборы площадей - из объявлений amar.tj. */
const FLOOR_MIX: number[][][] = [
  [[48.73, 56.34, 88.85, 115.64], [56.95, 57.89, 94.59, 117.91]],
  [[56.4, 60.86, 96.81, 115.64], [70.71, 73.8, 96.81, 130.91]],
  [[48.73, 60.86, 88.85, 117.91], [56.95, 70.71, 94.59, 115.64]],
  [[56.34, 70.71, 96.81, 130.91], [56.4, 73.8, 96.81, 142.54]],
  [[57.89, 73.8, 51.18, 115.64], [56.95, 60.86, 88.85, 130.91]],
];

/** Торговые помещения: арочные витрины подиума (1 этаж) - по три на блок: две с улицы, одна со двора.
 *  Площади - пример в диапазоне объявлений о коммерции; номера - «буква блока» + Т + номер. */
const SHOPS = [68.4, 112.6, 54.3];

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
        const mix = FLOOR_MIX[(floor - 3) % FLOOR_MIX.length][entrance - 1];
        mix.forEach((area, index) => {
          // «48.73 м²» на сайте идёт только до 11 этажа, выше ставим «56.34 м²»
          const use = floor > 11 && area === 48.73 ? plan(56.34) : plan(area);
          const slot = (entrance - 1) * mix.length + index + 1;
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
            category: floor === block.floors && use.area >= 130.91 ? "penthouse" : "apartment",
            rooms: use.rooms,
            areaSqm: use.area,
            pricePerSqm: 0,
            currency: "USD",
            status,
          });
        });
      }
    }
  }
  for (const block of blocks) {
    const letter = block.name.replace("Блок ", "");
    SHOPS.forEach((area, index) => {
      const value = roll();
      const status: Unit["status"] = value < 0.3 ? "sold" : value < 0.4 ? "reserved" : value < 0.5 ? "installment" : "available";
      units.push({
        id: `unt-${block.id}-shop-${index + 1}`,
        blockId: block.id,
        projectId: PARADISE_PROJECT_ID,
        entrance: 1,
        floor: 1,
        unitNumber: `${letter}Т${index + 1}`,
        category: "commercial",
        rooms: 0,
        areaSqm: area,
        pricePerSqm: 0,
        currency: "USD",
        status,
      });
    });
  }
  return { project, blocks, units };
}

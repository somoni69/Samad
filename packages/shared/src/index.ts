export { TODAY } from "./types";
export type * from "./types";
export * from "./money";
export * from "./money-words";
export * from "./dates";
export * from "./schedule";
export * from "./modules";
export * from "./licence";
export * from "./nav-target";
export * from "./permissions";
export * from "./text-search";
export * from "./billing";
export * from "./selectors";
export * from "./warehouse";
export * from "./payroll";
export * from "./housing";
export * from "./words";
export * from "./fx";
export * from "./phone";
export { allocate, quotesOnAt, rateOn, rateOnAt, reallocate } from "./ledger";
export { createSampleState } from "./sample/state";
export { samadExample, SAMAD_PROJECT_ID } from "./sample/samad-example";
export { MIN_PASSWORD } from "./store";
export type { AppStore, ActionResult, ContractResult, ImportResult, PortalAccessResult } from "./store";

export const RELEASES = [
  {
    version: "0.9.4",
    date: "2026-10-01",
    title: "Финансовый радар директора",
    points: ["Ликвидация платежа и кассового ордера пишет сторно и уведомление", "Пороги крупного прихода и расхода настраиваются в Правилах"],
  },
  {
    version: "0.9.2",
    date: "2026-09-12",
    title: "Шахматка и фасад",
    points: ["Три режима: сетка, фасад, презентация на весь экран", "Бронь и договор открываются из ячейки"],
  },
  {
    version: "0.9.0",
    date: "2026-08-20",
    title: "Бивалютная касса",
    points: ["Приход, расход, обмен USD/TJS и перевод между счетами", "Исторический курс не переписывает старые проводки"],
  },
] as const;

export const ASSISTANT_STEPS = [
  { title: "Импорт шахматки", text: "Создайте ЖК и блок, затем загрузите помещения: подъезд, этаж, номер, площадь, цена за м²." },
  { title: "Касса и курс", text: "Заведите кассы в USD и TJS, сейф и расчётный счёт. Зафиксируйте курс покупки доллара." },
  { title: "Первый договор", text: "Из свободной ячейки шахматки оформите договор: взнос, число платежей, график равными долями." },
  { title: "Правила директора", text: "Включите уведомления на ликвидацию платежа, крупный расход и просрочку рассрочки." },
  { title: "Кабинет покупателя", text: "Напечатайте QR на ресепшен. Покупатель входит по телефону и видит график и ход стройки." },
] as const;
export { AUDIT_LIST_LIMIT, NOTIFICATIONS_LIST_LIMIT } from "./limits";

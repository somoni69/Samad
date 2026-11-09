"use client";

import { createContext, type ReactNode } from "react";

/**
 * Включает у таблиц `DataTable` внутри себя подгонку высоты под экран: таблица занимает ровно то место,
 * которое осталось под ней, и страница не получает второй, вложенной прокрутки.
 * Вне этого провайдера (кабинет покупателя, лендинг) таблицы ведут себя как раньше.
 */
export const TableFitContext = createContext(false);

export function TableFitProvider({ children }: { children: ReactNode }) {
  return <TableFitContext.Provider value>{children}</TableFitContext.Provider>;
}

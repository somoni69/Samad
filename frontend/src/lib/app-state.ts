"use client";

import type { AppState, AppStore } from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { announceDone } from "@/lib/action-feedback";
import { getScope, subscribeScope, scopeState } from "@/lib/project-scope";
import { emptyState } from "@/lib/live-state";
import { activeSlice, liveBaseState, sliceVersion, subscribeSlice, syncedStore } from "@/lib/api-sync";

let liveCache: { base: AppState; version: number; scope: string; value: AppState } | null = null;

function subscribe(listener: () => void) {
  const offSlice = subscribeSlice(listener);
  const offScope = subscribeScope(listener);
  return () => {
    offSlice();
    offScope();
  };
}

/** Placeholder only for the frame before LiveSession installs the company. */
const EMPTY_LIVE: AppState = emptyState();

function getLiveSnapshot(): AppState {
  const base = liveBaseState();
  if (!base) return EMPTY_LIVE;
  const slice = activeSlice();
  const version = slice ? sliceVersion() : -1;
  const scope = getScope();
  if (liveCache && liveCache.base === base && liveCache.version === version && liveCache.scope === scope) return liveCache.value;
  const merged = slice ? ({ ...base, ...slice } as AppState) : base;
  // A saved scope may point at a project that does not exist in this company.
  const projectKnown = !scope || merged.projects.some((project) => project.id === scope);
  const value = projectKnown ? scopeState(merged, scope) : merged;
  liveCache = { base, version, scope, value };
  return value;
}

export function useAppState(): AppState {
  return useSyncExternalStore(subscribe, getLiveSnapshot, getLiveSnapshot);
}

/**
 * Тексты подтверждений. Только то, что создаёт или проводит документ и чего не видно сразу: перетаскивания, галочки
 * и переключатели не перечислены — их результат на экране мгновенно. Новый текст добавляется одной строкой здесь.
 */
const DONE_TEXT: Record<string, string> = {
  postCash: "Ордер проведён",
  liquidateCash: "Ордер ликвидирован",
  postPayment: "Оплата принята",
  liquidatePayment: "Платёж ликвидирован",
  postInvoice: "Накладная проведена",
  liquidateInvoice: "Накладная ликвидирована",
  addRequisition: "Заявка создана",
  issueRequisition: "Заявка отпущена",
  cancelRequisition: "Заявка отменена",
  payPayroll: "Выплата проведена",
  accrueHousing: "Квартплата начислена",
  payHousing: "Оплата квартплаты принята",
  addHousingRequest: "Заявка жильца добавлена",
  closeHousingRequest: "Заявка жильца закрыта",
  createContract: "Договор оформлен",
  terminateContract: "Договор аннулирован",
  reissueContract: "Договор переоформлен",
  addLead: "Лид добавлен",
  addClient: "Клиент добавлен",
  addExchangeRate: "Курс сохранён",
  markAllRead: "Все уведомления прочитаны",
  clearReadNotifications: "Прочитанные скрыты",
};

/** Оборачивает действия: при успехе показывает плашку с подтверждением. Результат и аргументы не меняются. */
function announcing(store: AppStore): AppStore {
  const wrapped = new Map<string, unknown>();
  return new Proxy(store, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, receiver);
      if (typeof property !== "string" || typeof value !== "function" || !(property in DONE_TEXT)) return value;
      let cached = wrapped.get(property);
      if (!cached) {
        cached = async (...args: unknown[]) => {
          // Функцию берём в момент вызова, а не в момент первого обращения: под ней может смениться реализация.
          const current = Reflect.get(target, property) as (...input: unknown[]) => Promise<{ ok: boolean }>;
          const result = await current.apply(target, args);
          if (result && result.ok) announceDone(DONE_TEXT[property]);
          return result;
        };
        wrapped.set(property, cached);
      }
      return cached;
    },
  }) as AppStore;
}

const announcingLive = announcing(syncedStore);

export function useActions(): AppStore {
  return announcingLive;
}

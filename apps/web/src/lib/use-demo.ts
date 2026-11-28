"use client";

import { demoStore, type ActionResult, type DemoState, type DemoStore } from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { announceDone } from "@/lib/action-feedback";
import { getScope, subscribeScope, scopeState } from "@/lib/project-scope";
import { activeSlice, liveBaseState, sliceVersion, subscribeSlice, syncedStore } from "@/lib/api-sync";
import { useDataMode } from "@/lib/data-mode";

let cache: { base: DemoState; version: number; scope: string; value: DemoState } | null = null;
let liveCache: { base: DemoState; version: number; scope: string; value: DemoState } | null = null;

function subscribe(listener: () => void) {
  const offDemo = demoStore.subscribe(listener);
  const offSlice = subscribeSlice(listener);
  const offScope = subscribeScope(listener);
  return () => {
    offDemo();
    offSlice();
    offScope();
  };
}

function getDemoSnapshot(): DemoState {
  const base = demoStore.getState();
  const slice = activeSlice();
  const scope = getScope();
  if (!slice && !scope) return base;
  const version = slice ? sliceVersion() : -1;
  if (cache && cache.base === base && cache.version === version && cache.scope === scope) return cache.value;
  const value = scopeState(slice ? { ...base, ...slice } : base, scope);
  cache = { base, version, scope, value };
  return value;
}

/** Placeholder only for the frame before LiveSession installs the company; no demo row ever reaches it. */
const EMPTY_LIVE: DemoState = {
  today: new Date().toLocaleDateString("en-CA"),
  role: "director",
  sessionUserId: null,
  portalClientId: null,
  tenant: {
    id: "",
    name: "",
    inn: "",
    city: "",
    baseCurrency: "TJS",
    secondaryCurrency: "USD",
    tariffPerUnit: 0,
    minAnnualFee: 0,
    status: "active",
  },
  modules: {},
  projects: [], blocks: [], units: [], employees: [], users: [], clients: [], leads: [], contracts: [],
  scheduleItems: [], payments: [], accounts: [], categories: [], counterparties: [], cashTx: [], rates: [],
  stocks: [], invoices: [], requisitions: [], tasks: [], notifications: [], construction: [], assets: [], payroll: [],
  housingCharges: [], housingRequests: [], rules: [], smsTemplates: [], audit: [], portalSessions: [],
};

function getLiveSnapshot(): DemoState {
  const base = liveBaseState();
  if (!base) return EMPTY_LIVE;
  const slice = activeSlice();
  const version = slice ? sliceVersion() : -1;
  const scope = getScope();
  if (liveCache && liveCache.base === base && liveCache.version === version && liveCache.scope === scope) return liveCache.value;
  const merged = slice ? ({ ...base, ...slice } as DemoState) : base;
  // A scope saved in the demo area may point at a demo project that does not exist in this company.
  const projectKnown = !scope || merged.projects.some((project) => project.id === scope);
  const value = projectKnown ? scopeState(merged, scope) : merged;
  liveCache = { base, version, scope, value };
  return value;
}

const unavailable = (reason: string): Promise<ActionResult> => Promise.resolve({ ok: false, reason });

/**
 * The same screens run in both areas. Live mode keeps every read and write on the API and
 * disables the demo-only actions (role switch, reset, demo sign-in) instead of hiding a local change.
 */
const liveActions = new Proxy(syncedStore, {
  get(target, property, receiver) {
    if (property === "setRole" || property === "reset" || property === "signIn") return () => undefined;
    if (property === "login") return () => unavailable("Вход в CRM — на странице /crm/login");
    if (property === "loginPortal" || property === "logoutPortal") return () => unavailable("Кабинет покупателя в CRM не используется");
    return Reflect.get(target, property, receiver);
  },
}) as DemoStore;

export function useDemo(): DemoState {
  const mode = useDataMode();
  return useSyncExternalStore(
    subscribe,
    mode === "live" ? getLiveSnapshot : getDemoSnapshot,
    mode === "live" ? getLiveSnapshot : demoStore.getState,
  );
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
  addLead: "Лид добавлен",
  addClient: "Клиент добавлен",
  addExchangeRate: "Курс сохранён",
  markAllRead: "Все уведомления прочитаны",
  clearReadNotifications: "Прочитанные скрыты",
};

/** Оборачивает действия: при успехе показывает плашку с подтверждением. Результат и аргументы не меняются. */
function announcing(store: DemoStore): DemoStore {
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
  }) as DemoStore;
}

const announcingLive = announcing(liveActions);
const announcingDemo = announcing(syncedStore);

export function useDemoActions(): DemoStore {
  const mode = useDataMode();
  return mode === "live" ? announcingLive : announcingDemo;
}

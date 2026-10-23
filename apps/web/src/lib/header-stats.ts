"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
  add2,
  blocksSummary,
  contractFacts,
  currentRate,
  DEFAULT_USD_TO_TJS,
  debtRows,
  duplicatePhones,
  formatArea,
  formatMoney,
  formatRate,
  housingSummary,
  MODULES,
  moneyBasis,
  payableRows,
  payrollNet,
  round2,
  stockValue,
  sub2,
  sum2,
  unitById,
  unreadCount,
  type DemoState,
} from "@wedom/shared";

export type HeaderStatTone = "default" | "success" | "info" | "danger" | "warning";

export interface HeaderStat {
  label: string;
  value: string | number;
  tone?: HeaderStatTone;
}

const STORAGE_KEY = "wedom.stats.visible";

let visibleState = true;
let hydrated = false;
const visibleListeners = new Set<() => void>();

function readInitialVisible(): boolean {
  if (typeof window === "undefined") return true;
  if (!hydrated) {
    hydrated = true;
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw === "0" || raw === "false") visibleState = false;
      else if (raw === "1" || raw === "true") visibleState = true;
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }
  return visibleState;
}

export function toggleStatsVisible() {
  const next = !readInitialVisible();
  visibleState = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, next ? "1" : "0");
  } catch {
    // Ignore storage errors.
  }
  visibleListeners.forEach((listener) => listener());
}

export function useStatsVisible(): [boolean, () => void] {
  const visible = useSyncExternalStore(
    (listener) => {
      visibleListeners.add(listener);
      return () => visibleListeners.delete(listener);
    },
    () => readInitialVisible(),
    () => true,
  );
  return [visible, toggleStatsVisible];
}

let customStats: HeaderStat[] | null = null;
let customStatsKey: string | null = null;
const statsListeners = new Set<() => void>();

function setCustomStats(next: HeaderStat[] | null, key: string | null) {
  customStats = next;
  customStatsKey = next ? key : null;
  statsListeners.forEach((listener) => listener());
}

export function useCustomHeaderStats(moduleKey: string | undefined): HeaderStat[] | null {
  const stats = useSyncExternalStore(
    (listener) => {
      statsListeners.add(listener);
      return () => statsListeners.delete(listener);
    },
    () => customStats,
    () => null,
  );
  // Публикатор всегда принадлежит текущему разделу: чужие цифры не подставляем.
  if (!stats || stats.length === 0) return null;
  if (customStatsKey && moduleKey && customStatsKey !== moduleKey) return null;
  return stats;
}

/**
 * Публикует итоги раздела в шапку. Ключ раздела не даёт показать данные
 * предыдущей страницы во время перехода между разделами.
 */
export function usePublishHeaderStats(stats: HeaderStat[] | null, moduleKey?: string) {
  const serialized = stats ? JSON.stringify(stats) : "";
  useEffect(() => {
    setCustomStats(stats, moduleKey ?? null);
    return () => {
      if (customStatsKey === (moduleKey ?? null)) setCustomStats(null, null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serialized, moduleKey]);
}

export function formatStatAmount(value: number): string {
  return new Intl.NumberFormat("ru-RU", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(round2(value));
}

export function formatStatInt(value: number): string {
  return new Intl.NumberFormat("ru-RU", { maximumFractionDigits: 0 }).format(Math.round(value));
}

export function defaultHeaderStats(
  moduleKey: string | undefined,
  state: DemoState,
  access: { units: boolean; cash: boolean } = { units: true, cash: true },
): HeaderStat[] {
  if (!moduleKey) {
    const stats: HeaderStat[] = [];
    if (access.units) {
      const total = state.units.length;
      const sold = state.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
      stats.push({ label: "Продано", value: `${formatStatInt(sold)} из ${formatStatInt(total)}` });
    }
    if (access.cash) {
      const usd = sum2(state.accounts.filter((row) => row.currency === "USD").map((row) => row.balance));
      const tjs = sum2(state.accounts.filter((row) => row.currency === "TJS").map((row) => row.balance));
      stats.push(
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      );
    }
    return stats;
  }

  switch (moduleKey) {
    case "notifications": {
      const unread = unreadCount(state);
      return [{ label: "Непрочитанных", value: formatStatInt(unread), tone: unread > 0 ? "warning" : "default" }];
    }

    case "today": {
      const open = state.tasks.filter((task) => !task.done);
      const overdue = open.filter((task) => task.bucket === "overdue").length;
      const todayCount = open.filter((task) => task.bucket === "today").length;
      return [
        { label: "В работе", value: formatStatInt(open.length) },
        { label: "Просрочено", value: formatStatInt(overdue), tone: overdue > 0 ? "danger" : "default" },
        { label: "На сегодня", value: formatStatInt(todayCount), tone: "info" },
      ];
    }

    case "leads": {
      const newCount = state.leads.filter((lead) => lead.stage === "new").length;
      const activeCount = state.leads.filter((lead) => lead.stage !== "contract" && lead.stage !== "lost").length;
      const waiting = state.leads.filter((lead) => lead.waiting).length;
      return [
        { label: "Новых", value: formatStatInt(newCount) },
        { label: "Сделок в работе", value: formatStatInt(activeCount), tone: "info" },
        { label: "Ждут ответа", value: formatStatInt(waiting), tone: waiting > 0 ? "warning" : "default" },
      ];
    }

    case "clients": {
      return [{ label: "Всего клиентов", value: formatStatInt(state.clients.length) }];
    }

    case "income": {
      const posted = state.payments.filter((row) => row.status === "posted");
      const usd = sum2(posted.map((row) => row.amountUsd));
      const tjs = sum2(posted.map((row) => row.amountTjs));
      return [
        { label: "Кол-во", value: formatStatInt(posted.length) },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "contracts": {
      const active = state.contracts.filter((row) => row.status !== "terminated");
      const { base, amount: toBase } = moneyBasis(state, active.map((contract) => contract.currency));
      let area = 0;
      let total = 0;
      let paid = 0;
      let deviation = 0;
      let remaining = 0;
      let overdueDaysSum = 0;
      let overdueCount = 0;
      for (const contract of active) {
        const unit = unitById(state, contract.unitId);
        const facts = contractFacts(state, contract, state.today);
        area = round2(area + (unit?.areaSqm ?? 0));
        total = add2(total, toBase(contract.totalAmount, contract.currency));
        paid = add2(paid, toBase(facts.paid, contract.currency));
        deviation = add2(deviation, toBase(facts.deviation, contract.currency));
        remaining = add2(remaining, toBase(facts.remaining, contract.currency));
        if (facts.daysOverdue > 0) {
          overdueDaysSum += facts.daysOverdue;
          overdueCount += 1;
        }
      }
      const pod = total > 0 ? (paid / total) * 100 : 0;
      const avgOverdue = overdueCount > 0 ? Math.round(overdueDaysSum / overdueCount) : 0;
      return [
        { label: "Кол-во", value: formatStatInt(active.length) },
        { label: "Площадь", value: formatArea(area) },
        { label: `Сумма дог., ${base}`, value: formatStatAmount(total) },
        { label: `Выручка, ${base}`, value: formatStatAmount(paid), tone: "success" },
        { label: "ПОД", value: `${pod.toFixed(1).replace(".", ",")}%`, tone: "info" },
        {
          label: `Откл., ${base}`,
          value: formatStatAmount(deviation),
          tone: deviation < -0.01 ? "danger" : deviation > 0.01 ? "success" : "default",
        },
        {
          label: "Ср. дн. проср.",
          value: avgOverdue > 0 ? formatStatInt(avgOverdue) : "-",
          tone: avgOverdue > 0 ? "danger" : "default",
        },
        { label: `Остаток, ${base}`, value: formatStatAmount(remaining) },
      ];
    }

    case "chess": {
      const total = state.units.length;
      const sold = state.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
      const conversion = total > 0 ? ((sold / total) * 100).toFixed(1).replace(".", ",") : "0,0";
      return [
        { label: "Всего", value: formatStatInt(total) },
        { label: "Продано", value: formatStatInt(sold), tone: "success" },
        { label: "Конверсия", value: `${conversion}%`, tone: "info" },
      ];
    }

    case "client-portal": {
      const withPhone = state.clients.filter((client) => client.phone.trim().length > 0).length;
      const dups = duplicatePhones(state).length;
      return [
        { label: "Клиентов с телефоном", value: formatStatInt(withPhone) },
        { label: "Активных сессий", value: formatStatInt(state.portalSessions.length), tone: "info" },
        { label: "Номеров-дублей", value: formatStatInt(dups), tone: dups > 0 ? "warning" : "default" },
      ];
    }

    case "warehouse": {
      const totals = stockValue(state);
      return [
        { label: "Позиций", value: formatStatInt(state.stocks.length) },
        { label: "Общая ст-ть, USD", value: formatStatAmount(totals.usd), tone: "success" },
        { label: "Общая ст-ть, TJS", value: formatStatAmount(totals.tjs), tone: "info" },
      ];
    }

    case "requisitions": {
      const active = state.requisitions.filter((row) => row.status !== "cancelled");
      const usd = sum2(active.map((row) => row.amountUsd));
      const tjs = sum2(active.map((row) => row.amountTjs));
      return [
        { label: "Кол-во", value: formatStatInt(active.length) },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "invoices": {
      const posted = state.invoices.filter((row) => row.status === "posted");
      const usd = sum2(posted.map((row) => row.amountUsd));
      const tjs = sum2(posted.map((row) => row.amountTjs));
      return [
        { label: "Кол-во", value: formatStatInt(posted.length) },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "schedule": {
      const summary = blocksSummary(state);
      return [
        { label: "Блоков", value: formatStatInt(state.blocks.length) },
        summary.late > 0
          ? { label: "Отстают", value: formatStatInt(summary.late), tone: "danger" }
          : { label: "Идут по графику", value: formatStatInt(state.blocks.length), tone: "success" },
      ];
    }

    case "cashbox": {
      const usd = sum2(state.accounts.filter((row) => row.currency === "USD").map((row) => row.balance));
      const tjs = sum2(state.accounts.filter((row) => row.currency === "TJS").map((row) => row.balance));
      const posted = state.cashTx.filter((tx) => tx.status === "posted").length;
      return [
        { label: "Ордеров", value: formatStatInt(posted) },
        { label: "USD", value: formatStatAmount(usd), tone: usd < 0 ? "danger" : "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: tjs < 0 ? "danger" : "info" },
      ];
    }

    case "payroll": {
      const accrued = sum2(state.payroll.map((row) => row.baseSalary + row.bonus));
      const deducted = sum2(state.payroll.map((row) => row.advance + row.deduction));
      const net = sum2(state.payroll.map((row) => payrollNet(row)));
      return [
        { label: "Сотрудников", value: formatStatInt(state.payroll.length) },
        { label: "Начислено", value: formatStatAmount(accrued), tone: "info" },
        { label: "Удержано", value: formatStatAmount(deducted), tone: deducted > 0 ? "danger" : "default" },
        { label: "К выплате", value: formatStatAmount(net), tone: "success" },
      ];
    }

    case "receipts": {
      const posted = state.cashTx.filter((tx) => tx.type === "income" && tx.status === "posted");
      const usd = sum2(posted.map((tx) => tx.amountUsd));
      const tjs = sum2(posted.map((tx) => tx.amountTjs));
      return [
        { label: "Кол-во", value: formatStatInt(posted.length) },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "expenses": {
      const posted = state.cashTx.filter((tx) => tx.type === "expense" && tx.status === "posted");
      const usd = sum2(posted.map((tx) => tx.amountUsd));
      const tjs = sum2(posted.map((tx) => tx.amountTjs));
      return [
        { label: "Кол-во", value: formatStatInt(posted.length) },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "assets": {
      const residual = sum2(state.assets.map((asset) => sub2(asset.bookValueTjs, asset.depreciationTjs)));
      return [
        { label: "Позиций", value: formatStatInt(state.assets.length) },
        { label: "Активы на балансе", value: formatMoney(residual, "TJS"), tone: "info" },
      ];
    }

    case "payables": {
      const rows = payableRows(state);
      const rate = currentRate(state)?.buyUsdToTjs ?? DEFAULT_USD_TO_TJS;
      const toTjs = (amount: number, currency: "USD" | "TJS") => (currency === "TJS" ? amount : round2(amount * rate));
      const accrued = sum2(rows.map((row) => toTjs(row.amount, row.currency)));
      const paid = sum2(rows.map((row) => toTjs(row.paid, row.currency)));
      const closing = sum2(rows.map((row) => toTjs(row.remaining, row.currency)));
      return [
        { label: "Кол-во", value: formatStatInt(rows.length) },
        { label: "Начислено", value: formatStatAmount(accrued), tone: "info" },
        { label: "Оплачено", value: formatStatAmount(paid), tone: "success" },
        { label: "Мы должны", value: formatStatAmount(closing), tone: closing > 0 ? "danger" : "default" },
      ];
    }

    case "debts": {
      const rows = debtRows(state);
      const overdue = rows.filter((row) => row.status === "overdue").length;
      const usd = sum2(rows.filter((row) => row.currency === "USD").map((row) => row.remaining));
      const tjs = sum2(rows.filter((row) => row.currency === "TJS").map((row) => row.remaining));
      return [
        { label: "Всего задолженностей", value: formatStatInt(rows.length) },
        { label: "Просрочено", value: formatStatInt(overdue), tone: overdue > 0 ? "danger" : "default" },
        { label: "USD", value: formatStatAmount(usd), tone: "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: "info" },
      ];
    }

    case "housing": {
      const summary = housingSummary(state);
      const houses = state.blocks.filter((block) => block.constructionStatus === "commissioned").length;
      const accounts = new Set(state.housingCharges.map((row) => row.unitId)).size;
      return [
        { label: "Домов на обслуживании", value: formatStatInt(houses) },
        { label: "Лицевых счетов", value: formatStatInt(accounts) },
        { label: "Долг жильцов", value: formatMoney(summary.debt, "TJS"), tone: summary.debt > 0 ? "danger" : "default" },
      ];
    }

    case "projects": {
      return [
        { label: "Всего блоков", value: formatStatInt(state.blocks.length) },
        { label: "Объектов в блоках", value: formatStatInt(state.units.length), tone: "info" },
      ];
    }

    case "employees": {
      return [{ label: "Всего в штате", value: `${formatStatInt(state.employees.length)} чел.` }];
    }

    case "counterparties": {
      return [{ label: "Всего контрагентов", value: formatStatInt(state.counterparties.length) }];
    }

    case "accounts": {
      const usd = sum2(state.accounts.filter((row) => row.currency === "USD").map((row) => row.balance));
      const tjs = sum2(state.accounts.filter((row) => row.currency === "TJS").map((row) => row.balance));
      return [
        { label: "Открытых счетов", value: formatStatInt(state.accounts.length) },
        { label: "USD", value: formatStatAmount(usd), tone: usd < 0 ? "danger" : "success" },
        { label: "TJS", value: formatStatAmount(tjs), tone: tjs < 0 ? "danger" : "info" },
      ];
    }

    case "categories": {
      return [{ label: "Всего записей", value: formatStatInt(state.categories.length) }];
    }

    case "users": {
      const active = state.users.filter((user) => user.active).length;
      return [
        { label: "Сотрудников", value: formatStatInt(state.users.length) },
        { label: "Активных", value: formatStatInt(active), tone: "info" },
      ];
    }

    case "exchangerates": {
      const latest = currentRate(state);
      return [
        { label: "Записей за период", value: formatStatInt(state.rates.length) },
        {
          label: "Актуальный курс",
          value: latest ? `${formatRate(latest.buyUsdToTjs)} / ${formatRate(latest.sellTjsToUsd)}` : "нет данных",
          tone: latest ? "info" : "default",
        },
      ];
    }

    case "sms": {
      return [
        { label: "Всего шаблонов", value: formatStatInt(state.smsTemplates.length) },
        { label: "Активных", value: formatStatInt(state.smsTemplates.length), tone: "success" },
      ];
    }

    case "modules": {
      const toggleable = MODULES.filter((item) => item.toggleable);
      const enabled = MODULES.filter((item) => !item.toggleable || state.modules[item.key] !== false).length;
      return [{ label: "Включено разделов", value: `${enabled} из ${MODULES.length}`, tone: toggleable.length ? "info" : "default" }];
    }

    case "rules": {
      const active = state.rules.filter((rule) => rule.active).length;
      return [{ label: "Включено правил", value: `${active} из ${state.rules.length}`, tone: "info" }];
    }

    case "reports": {
      const total = state.units.length;
      const sold = state.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
      const free = state.units.filter((unit) => unit.status === "available").length;
      return [
        { label: "Блоков", value: formatStatInt(state.blocks.length) },
        { label: "Продано", value: formatStatInt(sold), tone: "success" },
        { label: "Свободно", value: formatStatInt(free), tone: "info" },
      ];
    }

    case "assistant": {
      return [{ label: "Шагов запуска", value: "5", tone: "info" }];
    }

    default:
      return [];
  }
}


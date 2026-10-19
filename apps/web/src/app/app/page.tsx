"use client";

import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { MODULES, NAV_GROUPS, ROLE_LABEL } from "@wedom/shared";
import { NavIcon } from "@/components/shell/nav-icons";
import { usePermissions } from "@/lib/permissions";
import { useAppHref } from "@/lib/data-mode";
import { useDemo } from "@/lib/use-demo";

const whole = (value: number, suffix: string) => `${Math.round(value).toLocaleString("ru-RU")} ${suffix}`;
const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

function greeting(hour: number) {
  if (hour < 5) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
}

export default function HomePage() {
  const state = useDemo();
  const perms = usePermissions();
  const appHref = useAppHref();
  const user = state.users.find((item) => item.id === state.sessionUserId);
  const employee = state.employees.find((item) => item.id === user?.employeeId);
  const now = new Date();
  const day = new Date(`${state.today}T00:00:00`);
  const dateLine = `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`;

  const open = state.tasks.filter((task) => !task.done);
  const overdue = open.filter((task) => task.bucket === "overdue").length;
  const waiting = state.leads.filter((lead) => lead.waiting).length;
  const tjs = state.accounts.filter((account) => account.currency === "TJS").reduce((sum, account) => sum + account.balance, 0);
  const usd = state.accounts.filter((account) => account.currency === "USD").reduce((sum, account) => sum + account.balance, 0);
  const total = state.units.length;
  const sold = state.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
  const free = state.units.filter((unit) => unit.status === "available").length;
  const month = state.today.slice(0, 7);
  const monthPay = state.payments.filter((payment) => payment.status === "posted" && payment.paidAt.startsWith(month)).reduce((sum, payment) => sum + payment.amountTjs, 0);
  const newReq = state.requisitions.filter((item) => item.status === "open").length;

  const modules = MODULES.filter((item) => perms.canView(state.role, item.key) && (item.toggleable ? state.modules[item.key] !== false : true));
  const tiles = [
    { key: "today", href: "/app/today", title: "Дела на сегодня", value: `${open.length}`, unit: "задач", lines: [overdue ? `${overdue} просрочено` : "Просрочек нет", `${waiting} клиентов ждут ответа`], alert: overdue > 0 },
    { key: "cashbox", href: "/app/cashbox", title: "Касса", value: whole(tjs, "c."), unit: "", lines: [whole(usd, "$"), "Сейф и банк · все комплексы"] },
    { key: "chess", href: "/app/chess", title: "Продажи", value: `${sold} из ${total}`, unit: "продано", lines: [`${total ? ((sold / total) * 100).toFixed(1).replace(".", ",") : "0"} % реализации`, `${free} свободно`] },
    { key: "income", href: "/app/income", title: "Платежи за месяц", value: whole(monthPay, "c."), unit: "", lines: ["Проведённые оплаты клиентов"] },
    { key: "requisitions", href: "/app/requisitions", title: "Заявки склада", value: `${newReq}`, unit: "новых", lines: ["Ждут решения"] },
  ].filter((tile) => modules.some((item) => item.key === tile.key));

  return (
    <>
      <header className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-semibold leading-tight tracking-[-0.02em] text-ink md:text-[28px]">
            {greeting(now.getHours())}, {employee?.fullName ?? user?.email ?? "коллега"}
          </h1>
          <p className="mt-2 text-[13px] leading-5 text-secondary">{state.tenant.name} · {dateLine}</p>
        </div>
        <span className="rounded-md border border-line bg-surface px-2.5 py-1.5 text-[11px] text-secondary">{ROLE_LABEL[state.role]}</span>
      </header>
      <div className="mb-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
        {tiles.map((tile) => (
          <Link key={tile.key} href={appHref(tile.href)} className="dashboard-metric group flex min-w-0 flex-col p-4">
            <span className="flex items-center justify-between gap-2 text-[12px] text-secondary">
              <span className="flex items-center gap-2"><NavIcon name={tile.key} size={15} />{tile.title}</span>
              <ArrowUpRight size={14} className="dashboard-arrow text-strong group-hover:text-navy" aria-hidden />
            </span>
            <span className="num mt-4 break-words text-[24px] font-medium leading-tight tracking-[-0.02em] text-ink">
              {tile.value}
              {tile.unit ? <span className="ml-1.5 whitespace-nowrap font-sans text-[11px] font-normal tracking-normal text-secondary">{tile.unit}</span> : null}
            </span>
            <span className="mt-3 flex flex-col gap-1 border-t border-line pt-3">
              {tile.lines.map((line, index) => (
                <span key={line} className={`text-[11px] leading-4 ${index === 0 && tile.alert ? "text-bad-ink" : "text-secondary"}`}>{line}</span>
              ))}
            </span>
          </Link>
        ))}
      </div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold text-ink">Рабочее пространство</h2>
        <span className="text-[11px] text-secondary">Доступно модулей: <span className="num">{modules.length}</span></span>
      </div>
      <div className="columns-1 gap-4 md:columns-2 xl:columns-3">
        {NAV_GROUPS.map((group) => ({ group, items: modules.filter((item) => item.group === group.id) }))
          .filter((entry) => entry.items.length)
          .sort((a, b) => b.items.length - a.items.length)
          .map(({ group, items }) => (
            <section key={group.id} aria-label={group.title} className="mb-4 break-inside-avoid overflow-hidden rounded-lg border border-line bg-surface">
              <div className="flex items-center justify-between border-b border-line px-4 py-3">
                <h3 className="text-[12px] font-semibold text-ink">{group.title}</h3>
                <span className="num text-[11px] text-muted">{String(items.length).padStart(2, "0")}</span>
              </div>
              <div className="p-1.5">
                {items.map((item) => (
                  <Link key={item.key} href={appHref(item.href)} className="group flex min-h-11 items-center gap-3 rounded-md px-2.5 py-2 text-[13px] text-secondary hover:bg-tint hover:text-navy-hover">
                    <NavIcon name={item.key} size={16} />
                    <span className="min-w-0 flex-1">{item.title}</span>
                    <ChevronRight size={14} className="dashboard-arrow text-strong group-hover:text-navy" aria-hidden />
                  </Link>
                ))}
              </div>
            </section>
          ))}
      </div>
    </>
  );
}

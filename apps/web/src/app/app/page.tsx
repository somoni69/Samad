"use client";

import Link from "next/link";
import { MODULES, NAV_GROUPS, ROLE_LABEL } from "@wedom/shared";
import { Panel } from "@wedom/ui";
import { usePermissions } from "@/lib/permissions";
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
      <header className="mb-4 border-b border-line pb-4">
        <h1 className="text-[22px] font-semibold leading-tight tracking-[-0.02em] text-ink">
          {greeting(now.getHours())}, {employee?.fullName ?? user?.email ?? "коллега"}
        </h1>
        <p className="mt-1.5 text-[13px] leading-5 text-secondary">
          {state.tenant.name} · {dateLine}
        </p>
        <p className="text-[13px] leading-5 text-muted">
          {ROLE_LABEL[state.role]} · доступно модулей: {modules.length}
        </p>
      </header>
      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {tiles.map((tile) => (
          <Link
            key={tile.key}
            href={tile.href}
            className="group flex min-w-0 flex-col border border-line bg-surface px-3.5 py-3 transition-[border-color,transform] duration-[120ms] ease-out hover:border-navy motion-reduce:transform-none"
            style={{ borderRadius: 6, boxShadow: "0 1px 2px rgba(11, 13, 18, 0.04)" }}
          >
            <span className="text-[12px] text-secondary">{tile.title}</span>
            <span className="num mt-1 truncate text-[22px] font-medium leading-tight tracking-[-0.01em] text-ink">
              {tile.value}
              {tile.unit ? <span className="ml-1.5 text-[12px] font-normal text-secondary">{tile.unit}</span> : null}
            </span>
            {tile.lines.map((line, index) => (
              <span key={line} className={`mt-0.5 text-[12px] ${index === 0 && tile.alert ? "text-[#7F1D1D]" : "text-muted"}`}>
                {line}
              </span>
            ))}
          </Link>
        ))}
      </div>
      <div className="grid gap-4">
        {NAV_GROUPS.map((group) => {
          const items = modules.filter((item) => item.group === group.id);
          if (!items.length) return null;
          return (
            <section key={group.id} aria-label={group.title}>
              <h2 className="mb-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted">{group.title}</h2>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {items.map((item) => (
                  <Link key={item.key} href={item.href} className="block">
                    <Panel className="flex h-11 items-center justify-between px-3 text-[13px] text-ink transition-colors duration-[120ms] hover:border-navy hover:bg-tint">
                      <span>{item.title}</span>
                      <span aria-hidden className="text-muted">›</span>
                    </Panel>
                  </Link>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
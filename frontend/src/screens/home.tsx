"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons/icon";
import { MODULES, NAV_GROUPS, ROLE_LABEL, countForm, countText, daysBetween, formatDate, projectById } from "@wedom/shared";
import { NavIcon } from "@/components/shell/nav-icons";
import { usePermissions } from "@/lib/permissions";
import { useAppState } from "@/lib/app-state";

const whole = (value: number, suffix: string) => `${Math.round(value).toLocaleString("ru-RU")} ${suffix}`;
const WEEKDAYS = ["воскресенье", "понедельник", "вторник", "среда", "четверг", "пятница", "суббота"];
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

/** «Иванов Иван Иванович» → «Иван Иванович», «Самад Самад» → «Самад»: обращение без фамилии и без повтора. */
function greetingName(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  const named = parts.length >= 3 ? parts.slice(1, 3) : parts.length === 2 ? [parts[1]] : parts;
  return [...new Set(named)].join(" ");
}

function greeting(hour: number) {
  if (hour < 5) return "Доброй ночи";
  if (hour < 12) return "Доброе утро";
  if (hour < 18) return "Добрый день";
  return "Добрый вечер";
}

export default function HomePage() {
  const state = useAppState();
  const perms = usePermissions();
  const user = state.users.find((item) => item.id === state.sessionUserId);
  const employee = state.employees.find((item) => item.id === user?.employeeId);
  const now = new Date();
  const day = new Date(`${state.today}T00:00:00`);
  const dateLine = `${WEEKDAYS[day.getDay()]}, ${day.getDate()} ${MONTHS[day.getMonth()]}`;

  const open = state.tasks.filter((task) => !task.done);
  const overdue = open.filter((task) => task.bucket === "overdue").length;
  const waiting = state.leads.filter((lead) => lead.waiting && lead.stage !== "contract" && lead.stage !== "lost").length;
  const tjs = state.accounts.filter((account) => account.currency === "TJS").reduce((sum, account) => sum + account.balance, 0);
  const usd = state.accounts.filter((account) => account.currency === "USD").reduce((sum, account) => sum + account.balance, 0);
  const total = state.units.length;
  const sold = state.units.filter((unit) => unit.status === "sold" || unit.status === "installment").length;
  const free = state.units.filter((unit) => unit.status === "available").length;
  const month = state.today.slice(0, 7);
  const monthIn = state.payments.filter((payment) => payment.status === "posted" && payment.paidAt.startsWith(month)).reduce((sum, payment) => sum + payment.amountTjs, 0);
  // Возврат покупателю по расторгнутому договору уменьшает поступления месяца: деньги ушли обратно.
  const monthRefund = state.cashTx
    .filter((tx) => tx.status === "posted" && tx.id.startsWith("cash-refund-") && tx.txDate.startsWith(month))
    .reduce((sum, tx) => sum + tx.amountTjs, 0);
  const monthPay = monthIn - monthRefund;
  const newReq = state.requisitions.filter((item) => item.status === "open").length;

  const modules = MODULES.filter((item) => perms.canView(state.role, item.key) && (item.toggleable ? state.modules[item.key] !== false : true));
  const tiles: { key: string; href: string; title: string; value: string; unit?: string; lines: string[]; alert?: boolean }[] = [
    { key: "today", href: "/crm/today", title: "Дела на сегодня", value: `${open.length}`, unit: countForm(open.length, ["задача", "задачи", "задач"]), lines: [overdue ? `${overdue} просрочено` : "Просрочек нет", `${countText(waiting, ["клиент ждёт", "клиента ждут", "клиентов ждут"])} ответа`], alert: overdue > 0 },
    { key: "cashbox", href: "/crm/cashbox", title: "Касса", value: whole(tjs, "с."), lines: [whole(usd, "$"), "Сейф и банк · все комплексы"] },
    { key: "chess", href: "/crm/chess", title: "Продажи", value: `${sold}`, unit: `из ${total}`, lines: [`${total ? ((sold / total) * 100).toFixed(1).replace(".", ",") : "0"} % реализации`, `${free} свободно`] },
    { key: "income", href: "/crm/income", title: "Платежи за месяц", value: whole(monthPay, "с."), lines: [monthRefund > 0 ? `Оплаты клиентов за вычетом возвратов ${whole(monthRefund, "с.")}` : "Проведённые оплаты клиентов"] },
    { key: "requisitions", href: "/crm/requisitions", title: "Заявки склада", value: `${newReq}`, unit: countForm(newReq, ["новая", "новые", "новых"]), lines: [newReq === 1 ? "Ждёт решения" : "Ждут решения"] },
  ].filter((tile) => modules.some((item) => item.key === tile.key));
  // Ближайшие дела: свои открытые задачи, а если своих нет — все открытые; просроченные идут первыми (дата раньше).
  const canToday = modules.some((item) => item.key === "today");
  const mineOpen = open.filter((task) => task.mine);
  const dueTasks = [...(mineOpen.length ? mineOpen : open)]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, "ru"))
    .slice(0, 6);

  const showTasks = canToday && dueTasks.length > 0;
  const showSales = modules.some((item) => item.key === "chess") && total > 0;
  const salesRows = [
    { key: "sold", label: "Продано", count: state.units.filter((unit) => unit.status === "sold").length, color: "var(--bar-sold)" },
    { key: "installment", label: "В рассрочке", count: state.units.filter((unit) => unit.status === "installment").length, color: "var(--bar-ins)" },
    { key: "reserved", label: "В оформлении", count: state.units.filter((unit) => unit.status === "reserved").length, color: "var(--bar-res)" },
    { key: "available", label: "В продаже", count: free, color: "var(--bar-free)" },
  ];
  const share = (count: number) => `${((count / total) * 100).toFixed(1).replace(".", ",")} %`;

  return (
    <>
      <header className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-ink [text-wrap:balance]">
            {greeting(now.getHours())}, {(employee ? greetingName(employee.fullName) : "") || user?.email || "коллега"}
          </h1>
          <p className="mt-1 text-[13px] leading-5 text-secondary">{state.tenant.name} · {dateLine} · {ROLE_LABEL[state.role]}</p>
        </div>
      </header>
      {tiles.length ? (
        <div className="home-kpis">
          {tiles.map((tile) => (
            <Link key={tile.key} href={tile.href} className="home-card home-kpi group">
              <span className="flex items-center justify-between gap-2 text-[13px] font-medium text-secondary">
                <span className="flex min-w-0 items-center gap-2"><NavIcon name={tile.key} size={18} /><span className="truncate">{tile.title}</span></span>
                <Icon name="arrow-up-right" size={14} className="dashboard-arrow hidden shrink-0 text-strong group-hover:text-ink lg:block" aria-hidden />
              </span>
              <span className="home-kpi-value">
                <span className="num">{tile.value}</span>
                {tile.unit ? <span className="ml-1.5 text-[12px] font-normal tracking-normal text-secondary">{tile.unit}</span> : null}
              </span>
              <span className="mt-1.5 flex flex-col gap-0.5">
                {tile.lines.map((line, index) => (
                  <span key={line} className={`text-[12px] leading-4 ${index === 0 && tile.alert ? "text-bad-ink" : "text-muted"}`}>{line}</span>
                ))}
              </span>
            </Link>
          ))}
        </div>
      ) : null}
      {showTasks || showSales ? (
        <div className="home-columns">
          {showTasks ? (
            <section aria-label="Ближайшие дела" className="home-card">
              <div className="home-card-head">
                <h2 className="wedom-block-title">{mineOpen.length ? "Мои ближайшие дела" : "Ближайшие дела"}</h2>
                <Link href="/crm/today" className="text-[13px] font-medium text-navy hover:text-navy-hover">Все дела</Link>
              </div>
              <ul>
                {dueTasks.map((task) => (
                  <li key={task.id}>
                    <Link href="/crm/today" className="home-row group">
                      {/* Одно и то же «Просрочено» в каждой строке ничего не различало: теперь видно, насколько. */}
                      <span
                        className="home-pill num"
                        data-tone={task.bucket === "overdue" ? "bad" : task.bucket === "today" ? "today" : undefined}
                        title={task.bucket === "overdue" ? `Срок был ${formatDate(task.dueDate)}` : undefined}
                      >
                        {task.bucket === "overdue" ? `${Math.max(1, daysBetween(task.dueDate, state.today))} дн. назад` : task.bucket === "today" ? "Сегодня" : formatDate(task.dueDate)}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-ink">{task.title}</span>
                      {task.projectId ? <span className="hidden max-w-48 truncate text-[12px] text-muted md:inline">{projectById(state, task.projectId)?.name}</span> : null}
                      <Icon name="caret-right" size={14} className="dashboard-arrow shrink-0 text-strong group-hover:text-ink" aria-hidden />
                    </Link>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {showSales ? (
            <section aria-label="Продажи по статусам" className="home-card">
              <div className="home-card-head">
                <h2 className="wedom-block-title">Квартиры по статусам</h2>
                <Link href="/crm/chess" className="text-[13px] font-medium text-navy hover:text-navy-hover">Шахматка</Link>
              </div>
              <div className="home-bar" aria-hidden>
                {salesRows.filter((row) => row.count > 0).map((row) => (
                  <span key={row.key} title={`${row.label}: ${row.count}`} style={{ "--seg": row.color, flexGrow: row.count, flexBasis: 0 } as CSSProperties} />
                ))}
              </div>
              {salesRows.map((row) => (
                <div key={row.key} className="home-legend">
                  <i style={{ "--seg": row.color } as CSSProperties} aria-hidden />
                  <span className="min-w-0 flex-1">{row.label}</span>
                  <span className="num font-semibold text-ink">{row.count}</span>
                  <span className="num w-14 text-right text-[12px] text-muted">{share(row.count)}</span>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      ) : null}
      {/* Полный список разделов нужен как справочник, а не как главный экран: те же разделы есть в левой колонке. */}
      <details className="home-card group/all">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-card px-4 py-3 text-[14px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Icon name="caret-right" size={14} className="text-strong transition-transform duration-[var(--motion-fast)] group-open/all:rotate-90" aria-hidden />
            Все разделы
          </span>
          <span className="num text-[12px] font-normal text-secondary">{modules.length}</span>
        </summary>
        <div className="columns-1 gap-8 border-t border-line px-4 pt-4 md:columns-2 xl:columns-3">
          {NAV_GROUPS.map((group) => ({ group, items: modules.filter((item) => item.group === group.id) }))
            .filter((entry) => entry.items.length)
            .sort((a, b) => b.items.length - a.items.length)
            .map(({ group, items }) => (
              <section key={group.id} aria-label={group.title} className="mb-5 break-inside-avoid">
                <div className="flex items-baseline justify-between pb-1.5">
                  <h3 className="wedom-group-title">{group.title}</h3>
                  <span className="num text-[12px] text-muted">{items.length}</span>
                </div>
                <div>
                  {items.map((item) => (
                    <Link key={item.key} href={item.href} className="group flex min-h-11 items-center gap-3 border-t border-line py-2 text-[14px] text-secondary transition-colors duration-[var(--motion-fast)] hover:text-ink md:min-h-10 md:text-[13px]">
                      <span className="text-muted transition-colors duration-[var(--motion-fast)] group-hover:text-navy"><NavIcon name={item.key} size={18} /></span>
                      <span className="min-w-0 flex-1">{item.title}</span>
                      <Icon name="caret-right" size={14} className="dashboard-arrow text-strong group-hover:text-ink" aria-hidden />
                    </Link>
                  ))}
                </div>
              </section>
            ))}
        </div>
      </details>
    </>
  );
}

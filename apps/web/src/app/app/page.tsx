"use client";

import type { CSSProperties } from "react";
import Link from "next/link";
import { ArrowUpRight, ChevronRight } from "lucide-react";
import { MODULES, NAV_GROUPS, ROLE_LABEL, formatDate, projectById } from "@wedom/shared";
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
  const tiles: { key: string; href: string; title: string; value: string; unit?: string; money?: boolean; lines: string[]; alert?: boolean }[] = [
    { key: "today", href: "/app/today", title: "Дела на сегодня", value: `${open.length}`, unit: "задач", lines: [overdue ? `${overdue} просрочено` : "Просрочек нет", `${waiting} клиентов ждут ответа`], alert: overdue > 0 },
    { key: "cashbox", href: "/app/cashbox", title: "Касса", value: whole(tjs, "c."), money: true, lines: [whole(usd, "$"), "Сейф и банк · все комплексы"] },
    { key: "chess", href: "/app/chess", title: "Продажи", value: `${sold}`, unit: `из ${total}`, lines: [`${total ? ((sold / total) * 100).toFixed(1).replace(".", ",") : "0"} % реализации`, `${free} свободно`] },
    { key: "income", href: "/app/income", title: "Платежи за месяц", value: whole(monthPay, "c."), money: true, lines: ["Проведённые оплаты клиентов"] },
    { key: "requisitions", href: "/app/requisitions", title: "Заявки склада", value: `${newReq}`, unit: "новых", lines: ["Ждут решения"] },
  ].filter((tile) => modules.some((item) => item.key === tile.key));
  const moneyChars = Math.max(10, ...tiles.filter((tile) => tile.money).map((tile) => tile.value.length));
  // Ближайшие дела: свои открытые задачи, а если своих нет — все открытые; просроченные идут первыми (дата раньше).
  const canToday = modules.some((item) => item.key === "today");
  const mineOpen = open.filter((task) => task.mine);
  const dueTasks = [...(mineOpen.length ? mineOpen : open)]
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.title.localeCompare(b.title, "ru"))
    .slice(0, 6);

  return (
    <>
      <header className="mb-7 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="font-display text-[26px] font-normal leading-[1.12] tracking-[-0.035em] text-ink [text-wrap:balance] md:text-[30px]">
            {greeting(now.getHours())}, {employee?.fullName ?? user?.email ?? "коллега"}
          </h1>
          <p className="mt-2 text-[14px] leading-5 text-secondary">{state.tenant.name} · {dateLine}</p>
        </div>
        <span className="rounded-[2px] border border-strong px-2 py-1 text-[11px] font-medium text-secondary">{ROLE_LABEL[state.role]}</span>
      </header>
      {tiles.length ? (
        <div className="home-brief mb-10" style={{ "--kpi-chars": moneyChars } as CSSProperties}>
          {tiles.map((tile) => (
            <Link key={tile.key} href={appHref(tile.href)} className="group">
              <span className="home-brief-title flex items-center justify-between gap-2 text-[12px] font-medium text-secondary">
                <span className="flex min-w-0 items-center gap-2"><NavIcon name={tile.key} size={15} />{tile.title}</span>
                <ArrowUpRight size={14} className="dashboard-arrow hidden text-strong group-hover:text-ink lg:block" aria-hidden />
              </span>
              <span className="home-brief-value text-ink">
                <span className={tile.money ? "kpi-money num font-medium" : "font-display text-[30px] font-light leading-none tracking-[-0.04em] lg:text-[34px]"}>{tile.value}</span>
                {tile.unit ? <span className="ml-1.5 text-[12px] text-secondary">{tile.unit}</span> : null}
              </span>
              <span className="home-brief-lines flex flex-col gap-0.5">
                {tile.lines.map((line, index) => (
                  <span key={line} className={`text-[12px] leading-4 ${index === 0 && tile.alert ? "text-bad-ink" : "text-muted"}`}>{line}</span>
                ))}
              </span>
              <ChevronRight size={14} className="home-brief-chevron text-strong lg:hidden" aria-hidden />
            </Link>
          ))}
        </div>
      ) : null}
      {canToday && dueTasks.length ? (
        <section aria-label="Ближайшие дела" className="mb-10">
          <div className="mb-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <h2 className="font-display text-[19px] font-normal leading-tight tracking-[-0.03em] text-ink">{mineOpen.length ? "Мои ближайшие дела" : "Ближайшие дела"}</h2>
            <Link href={appHref("/app/today")} className="text-[12px] text-secondary underline-offset-2 hover:text-ink hover:underline">Все дела</Link>
          </div>
          <ul className="border-t border-ink">
            {dueTasks.map((task) => (
              <li key={task.id} className="border-b border-line">
                <Link href={appHref("/app/today")} className="group flex min-h-11 items-center gap-3 py-2 text-[14px] transition-colors duration-[var(--motion-fast)] hover:bg-subtle md:text-[13px]">
                  <span className={`num w-24 shrink-0 text-[12px] ${task.bucket === "overdue" ? "text-bad-ink" : "text-secondary"}`}>
                    {task.bucket === "overdue" ? "Просрочено" : task.bucket === "today" ? "Сегодня" : formatDate(task.dueDate)}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-ink">{task.title}</span>
                  {task.projectId ? <span className="hidden max-w-48 truncate text-[12px] text-muted md:inline">{projectById(state, task.projectId)?.name}</span> : null}
                  <ChevronRight size={14} className="dashboard-arrow shrink-0 text-strong group-hover:text-ink" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      {/* Полный список разделов нужен как справочник, а не как главный экран: те же разделы есть в левой колонке. */}
      <details className="group/all">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 border-t border-ink py-3 text-[13px] font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <ChevronRight size={14} className="text-strong transition-transform duration-[var(--motion-fast)] group-open/all:rotate-90" aria-hidden />
            Все разделы
          </span>
          <span className="num text-[12px] font-normal text-secondary">{modules.length}</span>
        </summary>
        <div className="columns-1 gap-8 pt-2 md:columns-2 xl:columns-3">
          {NAV_GROUPS.map((group) => ({ group, items: modules.filter((item) => item.group === group.id) }))
            .filter((entry) => entry.items.length)
            .sort((a, b) => b.items.length - a.items.length)
            .map(({ group, items }) => (
              <section key={group.id} aria-label={group.title} className="mb-7 break-inside-avoid border-t border-ink">
                <div className="flex items-baseline justify-between py-2.5">
                  <h3 className="text-[13px] font-semibold text-ink">{group.title}</h3>
                  <span className="num text-[11px] text-muted">{String(items.length).padStart(2, "0")}</span>
                </div>
                <div>
                  {items.map((item) => (
                    <Link key={item.key} href={appHref(item.href)} className="group flex min-h-11 items-center gap-3 border-t border-line py-2 text-[14px] text-secondary transition-colors duration-[var(--motion-fast)] hover:text-ink md:min-h-10 md:text-[13px]">
                      <span className="text-muted transition-colors duration-[var(--motion-fast)] group-hover:text-accent"><NavIcon name={item.key} size={16} /></span>
                      <span className="min-w-0 flex-1">{item.title}</span>
                      <ChevronRight size={14} className="dashboard-arrow text-strong group-hover:text-ink" aria-hidden />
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

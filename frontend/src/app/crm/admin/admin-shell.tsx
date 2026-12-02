"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { TableFitProvider } from "@wedom/ui";
import { Wordmark } from "@/components/brand/wordmark";
import { Icon } from "@/components/icons/icon";
import type { PhName } from "@/components/icons/ph-icons";
import { DoneToast } from "@/components/shell/erp-shell";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { useActionNotice } from "@/lib/action-feedback";
import { ApiError, apiGet, apiPost } from "@/lib/api-client";
import { MyAccessModal, ROLE_TEXT, type AdminMe } from "./accounts";

const dushanbe = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

const dushanbeShort = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
const dushanbeYear = new Intl.DateTimeFormat("ru-RU", { timeZone: "Asia/Dushanbe", year: "numeric" });

/** Как `adminTime`, но без года, если он текущий: узкая колонка таблицы. Полная дата — в подсказке. */
export function adminTimeShort(iso: string): string {
  const date = new Date(iso);
  return dushanbeYear.format(date) === dushanbeYear.format(new Date()) ? dushanbeShort.format(date) : dushanbe.format(date);
}

/** Date and time of a server timestamp as people in Dushanbe read it: the API stores UTC. */
export function adminTime(iso: string): string {
  return dushanbe.format(new Date(iso));
}

interface AdminContextValue {
  me: AdminMe;
  /** New and in-work requests; open errors. Shown on the rail. */
  counts: { requests: number; errors: number };
  refreshCounts: () => void;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function useAdmin(): AdminContextValue {
  const value = useContext(AdminContext);
  if (!value) throw new Error("useAdmin outside AdminShell");
  return value;
}

/** A 401 from any admin route means the session is over: back to the admin sign-in. */
export function useAdminGuard() {
  const router = useRouter();
  return useCallback(
    (error: unknown): boolean => {
      if (error instanceof ApiError && error.status === 401) {
        router.replace("/crm/admin/login");
        return true;
      }
      return false;
    },
    [router],
  );
}

interface NavItem {
  href: string;
  label: string;
  icon: PhName;
  count?: number;
}

/**
 * Оболочка админ-панели в том же виде, что и рабочая зона /crm: шапка, левая колонка с разделами (иконка над подписью),
 * профиль внизу колонки. Меньше 768px колонки нет — разделы становятся вкладками под шапкой.
 */
export function AdminShell({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname().replace(/\/$/, "");
  const [me, setMe] = useState<AdminMe | null>(null);
  const [counts, setCounts] = useState({ requests: 0, errors: 0 });
  const [profileOpen, setProfileOpen] = useState(false);
  const [accessOpen, setAccessOpen] = useState(false);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileHeaderRef = useRef<HTMLDivElement>(null);
  const notice = useActionNotice();

  useEffect(() => {
    apiGet<AdminMe>("/admin/auth/me")
      .then(setMe)
      .catch(() => router.replace("/crm/admin/login"));
  }, [router]);

  const refreshCounts = useCallback(() => {
    apiGet<{ open: number }>("/admin/requests")
      .then((data) => setCounts((current) => ({ ...current, requests: data.open })))
      .catch(() => undefined);
    if (me?.role !== "manager") {
      apiGet<{ open: number }>("/admin/errors")
        .then((data) => setCounts((current) => ({ ...current, errors: data.open })))
        .catch(() => undefined);
    }
  }, [me?.role]);

  useEffect(() => {
    if (me) refreshCounts();
  }, [me, refreshCounts]);

  // A manager works with companies and connection requests: the journal, failures and accounts answer 403 for this account.
  const manager = me?.role === "manager";
  const managerPage = path === "/crm/admin" || path === "/crm/admin/requests";
  useEffect(() => {
    if (manager && !managerPage) router.replace("/crm/admin/requests");
  }, [manager, managerPage, router]);

  // Меню профиля закрывается щелчком мимо и клавишей Escape.
  useEffect(() => {
    if (!profileOpen) return;
    const onDown = (event: MouseEvent) => {
      const target = event.target as Node;
      if (profileRef.current?.contains(target) || profileHeaderRef.current?.contains(target)) return;
      setProfileOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setProfileOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [profileOpen]);

  useEffect(() => setProfileOpen(false), [path]);

  const requestsItem: NavItem = { href: "/crm/admin/requests", label: "Заявки", icon: "chat-text", count: counts.requests };
  const companiesItem: NavItem = { href: "/crm/admin", label: "Компании", icon: "buildings" };
  const nav: NavItem[] = manager
    ? [companiesItem, requestsItem]
    : [
        companiesItem,
        requestsItem,
        { href: "/crm/admin/journal", label: "Журнал", icon: "clock-counter-clockwise" },
        { href: "/crm/admin/errors", label: "Ошибки", icon: "warning-circle", count: counts.errors },
        ...(me?.owner ? [{ href: "/crm/admin/admins", label: "Админы", icon: "user-gear" as PhName }] : []),
      ];
  const isHere = (href: string) => path === href;

  function signOut() {
    void apiPost("/admin/auth/logout", {}).finally(() => router.replace("/crm/admin/login"));
  }

  const renderProfile = (place: "rail" | "header") => {
    const rail = place === "rail";
    const menuId = `admin-profile-${place}`;
    return (
      <div ref={rail ? profileRef : profileHeaderRef} className={rail ? "erp-rail-foot" : "relative shrink-0 md:hidden"}>
        <button
          type="button"
          onClick={() => setProfileOpen((value) => !value)}
          aria-expanded={profileOpen}
          aria-controls={menuId}
          aria-label="Меню профиля"
          title={me?.email}
          className="erp-avatar"
        >
          {(me?.email ?? "·").charAt(0).toUpperCase()}
        </button>
        <div
          id={menuId}
          inert={!profileOpen}
          data-open={profileOpen}
          data-place={place}
          className={`erp-profile-pop absolute z-40 w-[248px] rounded-ctl border border-line bg-surface p-2 ${rail ? "" : "right-0 top-full mt-2"}`}
          style={{ boxShadow: "var(--shadow-popover)" }}
        >
          <div className="border-b border-line px-1 pb-2">
            <p className="truncate text-[13px] text-ink">{me?.email}</p>
            <p className="truncate text-[12px] text-muted">{me?.owner ? "Владелец" : me ? ROLE_TEXT[me.role] : ""} · Samad</p>
          </div>
          <button
            type="button"
            onClick={() => {
              setProfileOpen(false);
              setAccessOpen(true);
            }}
            className="mt-1 flex h-10 w-full items-center rounded-ctl px-2 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-subtle"
          >
            Мой вход: пароль и код
          </button>
          <button
            type="button"
            onClick={signOut}
            className="mt-1 h-11 w-full text-[13px] text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:h-8"
            style={{ borderRadius: "var(--r-ctl)" }}
          >
            Выйти
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="erp-shell flex min-h-screen flex-col bg-canvas">
      <a href="#workspace" className="skip-link">
        Перейти к содержимому
      </a>
      <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2.5 border-b border-line bg-surface px-3 text-[13px] text-secondary md:px-5">
        <Link href="/crm/admin" prefetch={false} aria-label="Админ-панель Samad" className="shrink-0">
          <Wordmark size={24} />
        </Link>
        <span className="h-5 w-px shrink-0 bg-line" aria-hidden />
        <span className="min-w-0 flex-1 truncate font-medium text-ink">Админ-панель</span>
        <ThemeToggle />
        {renderProfile("header")}
      </header>

      {/* Телефон: разделы — вкладки под шапкой. */}
      {/* md:hidden на обёртке: у .erp-subbar свой display, он перебил бы класс на самом элементе. */}
      <div className="md:hidden">
      <div className="erp-subbar">
        <nav aria-label="Разделы админ-панели" className="erp-tabs">
          {nav.map((item) => (
            <Link key={item.href} href={item.href} prefetch={false} aria-current={isHere(item.href) ? "page" : undefined} className="erp-tab">
              <span className="erp-steady" data-label={item.label}>
                {item.label}
              </span>
              {item.count ? <span className="num erp-count">{item.count}</span> : null}
            </Link>
          ))}
        </nav>
      </div>
      </div>

      <div className="flex min-w-0 flex-1">
        <div className="erp-rail">
          <nav aria-label="Разделы админ-панели" className="erp-rail-nav">
            {nav.map((item) => {
              const active = isHere(item.href);
              return (
                <Link key={item.href} href={item.href} prefetch={false} aria-current={active ? "page" : undefined} title={item.label} className="erp-rail-link">
                  <Icon name={item.icon} size={24} weight={active ? "duotone" : "regular"} aria-hidden />
                  <span>{item.label}</span>
                  {item.count ? (
                    <span className="num erp-count absolute right-1.5 top-1.5" aria-label={`${item.label}: ${item.count}`}>
                      {item.count > 99 ? "99+" : item.count}
                    </span>
                  ) : null}
                </Link>
              );
            })}
          </nav>
          <div className="erp-rail-bottom">{renderProfile("rail")}</div>
        </div>

        <main id="workspace" tabIndex={-1} className="min-w-0 flex-1 px-4 py-5 outline-none md:px-7 md:py-6">
          {me && !(manager && !managerPage) ? (
            <AdminContext.Provider value={{ me, counts, refreshCounts }}>
              <TableFitProvider>{children}</TableFitProvider>
            </AdminContext.Provider>
          ) : (
            <p className="text-[13px] text-secondary" role="status">
              Загружаю…
            </p>
          )}
        </main>
      </div>
      {accessOpen && me ? <MyAccessModal me={me} onClose={() => setAccessOpen(false)} /> : null}
      <DoneToast text={notice || null} />
    </div>
  );
}

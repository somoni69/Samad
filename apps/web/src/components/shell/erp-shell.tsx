"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  MODULES,
  NAV_GROUPS,
  ROLE_LABEL,
  canSee,
  criticalCount,
  currentRate,
  formatRate,
  licenseOf,
  unreadCount,
  type Role,
} from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { NavIcon } from "@/components/shell/nav-icons";
import { loadScope, setScope } from "@/lib/project-scope";
import { usePermissions } from "@/lib/permissions";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { Button, Modal } from "@wedom/ui";
import { hydrate } from "@/lib/api-sync";
import { MODULE_HINTS } from "@/lib/module-hints";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const ROLES = Object.keys(ROLE_LABEL) as Role[];

export function ErpShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const state = useDemo();
  const actions = useDemoActions();
  const base = pathname.startsWith("/demo") ? "/demo" : "/app";
  const hrefs = useMemo(() => MODULES.map((item) => item.href.replace("/app", base)), [base]);
  const rate = currentRate(state);
  const license = licenseOf(state);
  const unread = unreadCount(state);
  const critical = criticalCount(state);
  const [email, setEmail] = useState("director@wedom.demo");
  const [loginError, setLoginError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const perms = usePermissions();
  const [project, setProject] = useState("");
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const moduleKey = pathname.split("/")[2] ?? "";
  const hint = MODULE_HINTS[moduleKey];

  useEffect(() => {
    loadScope();
    try {
      setProject(window.localStorage.getItem("wedom.project") ?? "");
    } catch {
      /* storage is optional */
    }
    try {
      setClosedGroups(JSON.parse(localStorage.getItem("wedom.nav.closed") ?? "[]"));
      setCollapsed(localStorage.getItem("wedom.nav.collapsed") === "1");
    } catch {
      /* storage is optional */
    }
  }, []);

  function toggleGroup(id: string) {
    setClosedGroups((list) => {
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
      try {
        localStorage.setItem("wedom.nav.closed", JSON.stringify(next));
      } catch {
        /* storage is optional */
      }
      return next;
    });
  }

  function setSidebar(value: boolean) {
    setCollapsed(value);
    try {
      localStorage.setItem("wedom.nav.collapsed", value ? "1" : "0");
    } catch {
      /* storage is optional */
    }
  }

  async function refresh() {
    setRefreshing(true);
    try {
      await hydrate();
    } finally {
      setRefreshing(false);
    }
  }

  // The drawer closes when a screen is chosen.
  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  if (!state.sessionUserId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <form
          className="w-full max-w-sm border border-line bg-surface p-6"
          style={{ borderRadius: 6, boxShadow: "0 8px 24px rgba(17, 19, 21, 0.08)" }}
          onSubmit={(event) => {
            event.preventDefault();
            const result = actions.login(email);
            setLoginError(result.ok ? "" : result.reason);
          }}
        >
          <Wordmark size={28} />
          <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">Вход в WeDom</h1>
          <p className="mt-1 text-[13px] leading-5 text-secondary">Демо-стенд. Пароль не нужен: войдите почтой сотрудника, например director@wedom.demo.</p>
          <label className="mt-4 flex flex-col gap-1 text-[12px] text-secondary">
            Почта
            <input value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-[120ms] hover:border-strong focus:border-navy focus:shadow-[0_0_0_3px_#d2dffa] md:h-9" style={{ borderRadius: 6 }} autoComplete="username" />
          </label>
          {loginError ? <p className="mt-2 text-[13px] text-[#7F1D1D]">{loginError}</p> : null}
          <button type="submit" className="mt-4 h-11 w-full bg-navy text-[13px] font-medium text-white transition-colors duration-[120ms] hover:bg-navy-hover md:h-9" style={{ borderRadius: 6 }}>
            Войти
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-canvas">
      <RouteWarmup hrefs={hrefs} />
      {menuOpen ? <div className="fixed inset-0 z-30 bg-[#111315]/40 md:hidden" onClick={() => setMenuOpen(false)} aria-hidden /> : null}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex h-screen w-[272px] shrink-0 flex-col border-r border-line bg-surface transition-[transform,visibility] duration-[180ms] ease-out motion-reduce:transition-none md:sticky md:top-0 md:z-auto md:w-[248px] md:translate-x-0 md:visible print:hidden ${collapsed ? "md:hidden" : ""} ${menuOpen ? "translate-x-0" : "invisible -translate-x-full"}`}
      >
        <div className="border-b border-line px-3 py-3">
          <div className="flex items-center justify-between">
            <Link href="/" aria-label="WeDom">
              <Wordmark size={22} />
            </Link>
            <button type="button" onClick={() => setSidebar(true)} aria-label="Свернуть меню" title="Свернуть меню" className="hidden h-7 w-7 items-center justify-center border border-line text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:inline-flex" style={{ borderRadius: 6 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M15 6l-6 6 6 6" /></svg>
            </button>
          </div>
          <label className="mt-3 flex flex-col gap-1 text-[11px] text-secondary">
            Жилой комплекс
            <select
              value={project}
              onChange={(event) => {
                setProject(event.target.value);
                setScope(event.target.value);
              }}
              className="h-11 border border-line bg-surface px-2 text-[13px] text-ink md:h-8"
              style={{ borderRadius: 6 }}
            >
              <option value="">Все комплексы</option>
              {state.projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <div className="mt-2 border border-line bg-canvas px-2.5 py-2 text-[12px] leading-5 text-secondary" style={{ borderRadius: 6 }}>
            <div>
              Курс <span className="num text-ink">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</span>
            </div>
            <div>
              Лицензия <span className="num text-ink">{license.annual.toLocaleString("ru-RU")} с.</span>
              <span className="text-muted"> · {license.activeUnits} кв.</span>
            </div>
          </div>
        </div>
        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
          <Link href="/app" prefetch={false} className={`mb-2 flex h-11 items-center px-2.5 text-[13px] transition-colors duration-100 md:h-9 ${pathname === base ? "font-medium" : "hover:bg-canvas"}`} style={{ borderRadius: 6, background: pathname === base ? "#E7EEFB" : "transparent", color: pathname === base ? "#1E4BB5" : "#0B0D12" }}>
            <span className="flex items-center gap-2.5">
              <NavIcon name="home" />
              Главная
            </span>
          </Link>
          {NAV_GROUPS.map((group) => {
            const items = MODULES.filter((item) => item.group === group.id && perms.canView(state.role, item.key) && (item.toggleable ? state.modules[item.key] !== false : true));
            if (!items.length) return null;
            return (
              <div key={group.id} className="mb-3">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={!closedGroups.includes(group.id)}
                  className="flex h-8 w-full items-center justify-between px-2 text-[11px] font-medium uppercase tracking-[0.04em] text-muted transition-colors duration-100 hover:text-ink"
                >
                  <span>{group.title}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-[120ms] ${closedGroups.includes(group.id) ? "-rotate-90" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {(closedGroups.includes(group.id) && !items.some((item) => pathname.startsWith(item.href.replace("/app", base)))) ? null : items.map((item) => {
                  const href = item.href.replace("/app", base);
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={item.key}
                      href={href}
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(href)}
                      onFocus={() => router.prefetch(href)}
                      className={`mb-0.5 flex h-11 items-center justify-between px-2.5 text-[13px] transition-colors duration-100 md:h-9 ${active ? "font-medium" : "hover:bg-canvas"}`}
                      style={{
                        borderRadius: 6,
                        background: active ? "#E7EEFB" : "transparent",
                        color: active ? "#1E4BB5" : "#0B0D12",
                      }}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon name={item.key} />
                        <span className="truncate">{item.title}</span>
                      </span>
                      {item.key === "notifications" && unread > 0 ? (
                        <span className="num bg-[#FEE2E2] px-1.5 text-[11px] leading-5 text-[#7F1D1D]" style={{ borderRadius: 4 }}>{critical || unread}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div className="relative border-t border-line p-2">
          {profileOpen ? (
            <div className="absolute inset-x-2 bottom-full mb-1 border border-line bg-surface p-2" style={{ borderRadius: 6, boxShadow: "0 8px 24px rgba(11, 13, 18, 0.12)" }}>
              <label className="flex flex-col gap-1 px-1 text-[11px] text-secondary">
                Роль демо
                <select
                  value={state.role}
                  onChange={(event) => actions.setRole(event.target.value as Role)}
                  className="h-11 border border-line bg-surface px-2 text-[13px] text-ink md:h-8"
                  style={{ borderRadius: 6 }}
                >
                  {ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </label>
              <button type="button" onClick={() => actions.reset()} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: 6 }}>
                Сбросить демо
              </button>
              <button type="button" onClick={() => actions.logout()} className="mt-2 h-11 w-full text-[13px] text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:h-8" style={{ borderRadius: 6 }}>
                Выйти
              </button>
            </div>
          ) : null}
          <button type="button" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} className="flex h-12 w-full items-center gap-2 px-1.5 text-left transition-colors duration-100 hover:bg-canvas" style={{ borderRadius: 6 }}>
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center bg-tint text-[13px] font-medium text-navy-hover" style={{ borderRadius: 6 }} aria-hidden>
              {(state.users.find((user) => user.id === state.sessionUserId)?.email ?? "?").charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[12px] text-ink">{state.users.find((user) => user.id === state.sessionUserId)?.email ?? "—"}</span>
              <span className="block truncate text-[11px] text-muted">{ROLE_LABEL[state.role]}</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`shrink-0 text-muted transition-transform duration-[120ms] ${profileOpen ? "" : "rotate-180"}`}><path d="M6 9l6 6 6-6" /></svg>
          </button>
        </div>      </aside>
      <div className="min-w-0 flex-1">
        <div className="flex min-h-11 items-center gap-2 border-b border-line bg-surface px-3 py-1 print:hidden text-[13px] leading-5 text-secondary md:min-h-10 md:px-5">
          <button
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Меню"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-ink md:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          {collapsed ? (
            <button type="button" onClick={() => setSidebar(false)} aria-label="Показать меню" title="Показать меню" className="hidden h-7 w-7 shrink-0 items-center justify-center border border-line text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:inline-flex" style={{ borderRadius: 6 }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M9 6l6 6-6 6" /></svg>
            </button>
          ) : null}
          <span className="min-w-0 flex-1">Учебные данные. ЖК Демо-Парк, Образец и Пример можно сбросить в меню профиля.</span>
          {hint ? (
            <Button variant="secondary" className="shrink-0 md:h-7" onClick={() => setHintOpen(true)}>
              Памятка
            </Button>
          ) : null}
          <Button variant="secondary" className="hidden shrink-0 sm:inline-flex md:h-7" onClick={refresh} disabled={refreshing}>
            {refreshing ? "Обновляю…" : "Обновить данные"}
          </Button>
        </div>
        {hint ? (
          <Modal open={hintOpen} title={`Памятка: ${hint.title}`} onClose={() => setHintOpen(false)} footer={<Button variant="primary" onClick={() => setHintOpen(false)}>Понятно</Button>}>
            <ul className="grid gap-2 text-[13px] leading-5 text-ink">
              {hint.points.map((point) => (
                <li key={point} className="flex gap-2">
                  <span className="mt-2 h-1 w-1 shrink-0 bg-navy" aria-hidden />
                  <span>{point}</span>
                </li>
              ))}
            </ul>
          </Modal>
        ) : null}
        <div className="p-3 md:p-5">{children}</div>
      </div>
    </div>
  );
}

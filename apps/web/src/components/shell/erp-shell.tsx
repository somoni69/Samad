"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, HelpCircle, RefreshCw, X } from "lucide-react";
import {
  DEMO_PASSWORD,
  MIN_PASSWORD,
  MODULES,
  NAV_GROUPS,
  ROLE_LABEL,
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
import { Button, Modal, Select, TextField } from "@wedom/ui";
import { apiHealthy } from "@/lib/api-client";
import { clearActionMessage, useActionMessage } from "@/lib/action-feedback";
import { demoOnlyDomains, hydrate, isApiBacked, sliceVersion, subscribeSlice } from "@/lib/api-sync";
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
  const [email, setEmail] = useState("director@weestate.demo");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [apiUp, setApiUp] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const perms = usePermissions();
  const [project, setProject] = useState("");
  const [closedGroups, setClosedGroups] = useState<string[]>([]);
  const [collapsed, setCollapsed] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [hintOpen, setHintOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const activeModule = MODULES.find((item) => pathname === item.href.replace("/app", base));
  // Re-renders whenever the API slice changes: the status line and the role switcher depend on it.
  useSyncExternalStore(subscribeSlice, sliceVersion, sliceVersion);
  const actionError = useActionMessage();
  const apiBacked = isApiBacked();
  const demoOnly = demoOnlyDomains();
  const moduleKey = pathname.split("/")[2] ?? "";
  const hint = MODULE_HINTS[moduleKey];

  useEffect(() => {
    void apiHealthy().then(setApiUp);
  }, []);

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

  useEffect(() => {
    setMenuOpen(false);
    setProfileOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!profileOpen) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!profileRef.current?.contains(target) && !target.closest(".wedom-select-pop")) setProfileOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[aria-modal="true"]')) {
        setProfileOpen(false);
        profileButtonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", dismiss);
    window.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      window.removeEventListener("keydown", escape);
    };
  }, [profileOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeMenuRef.current?.focus({ preventScroll: true });
    const desktop = window.matchMedia("(min-width: 768px)");
    const onResize = () => { if (desktop.matches) setMenuOpen(false); };
    const onKey = (event: KeyboardEvent) => {
      if (document.querySelector('[aria-modal="true"]')) return;
      if (event.key === "Escape") setMenuOpen(false);
      if (event.key !== "Tab") return;
      const targets = Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('a[href], button:not(:disabled), input:not(:disabled), [tabindex="0"]') ?? []).filter((node) => node.getClientRects().length && getComputedStyle(node).visibility !== "hidden");
      const first = targets[0];
      const last = targets.at(-1);
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
    };
    desktop.addEventListener("change", onResize);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previousOverflow;
      desktop.removeEventListener("change", onResize);
      window.removeEventListener("keydown", onKey);
      menuButtonRef.current?.focus({ preventScroll: true });
    };
  }, [menuOpen]);

  if (!state.sessionUserId) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <form
          className="w-full max-w-sm border border-line bg-surface p-6"
          style={{ borderRadius: 6, boxShadow: "0 8px 24px rgba(17, 19, 21, 0.08)" }}
          onSubmit={async (event) => {
            event.preventDefault();
            if (signingIn) return;
            setSigningIn(true);
            setLoginError("");
            const result = await actions.login(email, password);
            setSigningIn(false);
            if (!result.ok) setLoginError(result.reason);
          }}
        >
          <Wordmark size={28} />
          <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">Вход в WeEstate</h1>
          <p className="mt-1 text-[13px] leading-5 text-secondary">
            {apiUp === false
              ? `API не запущен: работают учебные данные в этом браузере. Почта сотрудника — director@weestate.demo, пароль — ${DEMO_PASSWORD}.`
              : "Войдите почтой сотрудника и паролем. Пароль выдаёт директор на экране «Пользователи и роли»."}
          </p>
          <label className="mt-4 flex flex-col gap-1 text-[12px] text-secondary">
            Почта
            <input value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-[120ms] hover:border-strong focus:border-navy focus:shadow-[0_0_0_3px_#d2dffa] md:h-9" style={{ borderRadius: 6 }} autoComplete="username" />
          </label>
          <label className="mt-3 flex flex-col gap-1 text-[12px] text-secondary">
            Пароль
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              className="h-11 border border-line bg-surface px-2 text-[13px] text-ink outline-none transition-[border-color,box-shadow] duration-[120ms] hover:border-strong focus:border-navy focus:shadow-[0_0_0_3px_#d2dffa] md:h-9"
              style={{ borderRadius: 6 }}
              autoComplete="current-password"
            />
          </label>
          {loginError ? (
            <p className="mt-2 text-[13px] text-[#7F1D1D]" role="alert">
              {loginError}
            </p>
          ) : null}
          <button type="submit" disabled={signingIn} className="mt-4 h-11 w-full bg-navy text-[13px] font-medium text-white transition-colors duration-[120ms] hover:bg-navy-hover disabled:opacity-60 md:h-9" style={{ borderRadius: 6 }}>
            {signingIn ? "Проверяю…" : "Войти"}
          </button>
        </form>
      </div>
    );
  }

  return (
    <div className="erp-shell flex min-h-screen bg-canvas">
      <RouteWarmup hrefs={hrefs} />
      <a href="#workspace" className="skip-link">Перейти к содержимому</a>
      <div className="erp-backdrop fixed inset-0 z-30 bg-ink/35 md:hidden" data-open={menuOpen} onClick={() => setMenuOpen(false)} aria-hidden />
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        aria-label="Навигация"
        data-open={menuOpen}
        data-collapsed={collapsed}
        className="erp-sidebar fixed inset-y-0 left-0 z-40 flex h-dvh shrink-0 flex-col border-r border-line bg-surface md:sticky md:top-0 md:z-20 print:hidden"
      >
        <div className="border-b border-line px-3 py-4">
          <div className="sidebar-brand flex items-center justify-between gap-2">
            <Link href="/" aria-label="WeEstate" className="sidebar-wordmark">
              <Wordmark size={24} />
            </Link>
            <button type="button" onClick={() => setSidebar(!collapsed)} aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"} title={collapsed ? "Развернуть меню" : "Свернуть меню"} className="shell-icon-button hidden md:inline-flex">
              {collapsed ? <ChevronRight size={16} aria-hidden /> : <ChevronLeft size={16} aria-hidden />}
            </button>
            <button ref={closeMenuRef} type="button" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню" className="shell-icon-button md:hidden"><X size={18} aria-hidden /></button>
          </div>
          <label className="sidebar-detail mt-5 flex flex-col gap-1.5 text-[11px] font-medium text-secondary">
            Жилой комплекс
            <Select
              value={project}
              onChange={(event) => {
                setProject(event.target.value);
                setScope(event.target.value);
              }}
            >
              <option value="">Все комплексы</option>
              {state.projects.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name}
                </option>
              ))}
            </Select>
          </label>
          <div className="sidebar-detail mt-3 grid gap-1 px-0.5 text-[11px] leading-5 text-secondary">
            <div className="flex items-center justify-between gap-2">
              <span>USD / TJS</span><span className="num text-ink">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span>Лицензия · {license.activeUnits} кв.</span><span className="num">{license.annual.toLocaleString("ru-RU")} с.</span>
            </div>
          </div>
        </div>
        <nav aria-label="Разделы" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-3">
          <Link href="/app" prefetch={false} aria-current={pathname === "/app" ? "page" : undefined} title="Главная" className="erp-nav-link mb-3">
            <span className="flex min-w-0 items-center gap-2.5">
              <NavIcon name="home" size={17} />
              <span className="sidebar-detail">Главная</span>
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
                  className="sidebar-detail flex h-9 w-full items-center justify-between px-2.5 text-[11px] font-medium text-secondary transition-colors duration-100 hover:text-ink"
                >
                  <span>{group.title}</span>
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-[120ms] ${closedGroups.includes(group.id) ? "-rotate-90" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                </button>
                {(!collapsed && closedGroups.includes(group.id)) ? null : items.map((item) => {
                  const href = item.href.replace("/app", base);
                  const active = pathname === href || pathname.startsWith(`${href}/`);
                  return (
                    <Link
                      key={item.key}
                      href={href}
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(href)}
                      onFocus={() => router.prefetch(href)}
                      className="erp-nav-link mb-0.5"
                      aria-current={active ? "page" : undefined}
                      aria-label={item.title}
                      title={item.title}
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <NavIcon name={item.key} size={17} />
                        <span className="sidebar-detail truncate">{item.title}</span>
                      </span>
                      {item.key === "notifications" && unread > 0 ? (
                        <span className="sidebar-detail num rounded bg-[#FEE2E2] px-1.5 text-[10px] leading-5 text-[#7F1D1D]">{critical || unread}</span>
                      ) : null}
                    </Link>
                  );
                })}
              </div>
            );
          })}
        </nav>
        <div ref={profileRef} className="relative border-t border-line p-2">
            <div id="profile-menu" inert={!profileOpen} data-open={profileOpen} className="erp-profile-pop absolute bottom-full left-2 mb-2 w-[232px] rounded-lg border border-line bg-surface p-2" style={{ boxShadow: "var(--shadow-popover)" }}>
              {apiBacked ? null : (
                <label className="flex flex-col gap-1 px-1 text-[11px] text-secondary">
                  Роль демо
                  <Select value={state.role} onChange={(event) => actions.setRole(event.target.value as Role)}>
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABEL[role]}
                      </option>
                    ))}
                  </Select>
                </label>
              )}
              <button type="button" onClick={() => setPasswordOpen(true)} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: 6 }}>
                Сменить пароль
              </button>
              {apiBacked ? null : (
                <button type="button" onClick={() => actions.reset()} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: 6 }}>
                  Сбросить демо
                </button>
              )}
              <button type="button" onClick={() => actions.logout()} className="mt-2 h-11 w-full text-[13px] text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:h-8" style={{ borderRadius: 6 }}>
                Выйти
              </button>
            </div>
          <button ref={profileButtonRef} type="button" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} aria-controls="profile-menu" aria-label="Меню профиля" title="Меню профиля" className="flex h-12 w-full items-center gap-2.5 rounded-md px-1.5 text-left transition-colors duration-100 hover:bg-canvas">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-tint-line bg-tint text-[13px] font-semibold text-navy-hover" aria-hidden>
              {(state.users.find((user) => user.id === state.sessionUserId)?.email ?? "?").charAt(0).toUpperCase()}
            </span>
            <span className="sidebar-detail min-w-0 flex-1">
              <span className="block truncate text-[12px] text-ink">{state.users.find((user) => user.id === state.sessionUserId)?.email ?? "—"}</span>
              <span className="block truncate text-[11px] text-muted">{ROLE_LABEL[state.role]}</span>
            </span>
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`sidebar-detail shrink-0 text-muted transition-transform duration-[180ms] ${profileOpen ? "" : "rotate-180"}`}><path d="M6 9l6 6 6-6" /></svg>
          </button>
        </div>
      </aside>
      <div className="min-w-0 flex-1" inert={menuOpen}>
        <header className="flex min-h-14 items-center gap-2 border-b border-line bg-surface px-3 py-1.5 text-[12px] text-secondary print:hidden md:gap-3 md:px-6">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={() => setMenuOpen(true)}
            aria-label="Меню"
            aria-expanded={menuOpen}
            aria-controls="workspace-navigation"
            className="shell-icon-button md:hidden"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" aria-hidden>
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <span className="hidden max-w-44 truncate md:inline" title={state.tenant.name}>{state.tenant.name}</span>
            <ChevronRight size={12} className="hidden shrink-0 text-strong md:block" aria-hidden />
            <span className="truncate font-medium text-ink">{activeModule?.title ?? "Главная"}</span>
          </div>
          <span className="hidden shrink-0 items-center gap-1.5 rounded-md border border-line px-2 py-1 text-[11px] sm:inline-flex" title={!apiBacked ? "Учебные данные в этом браузере. API не подключён." : "Данные компании из базы."}>
            <span className="h-1.5 w-1.5 rounded-full bg-navy" aria-hidden />
            {!apiBacked ? "Демо-режим" : "База компании"}
          </span>
          {hint ? (
            <Button variant="ghost" className="shrink-0 px-2" aria-label="Памятка" title="Памятка" onClick={() => setHintOpen(true)}>
              <HelpCircle size={16} aria-hidden /><span className="hidden lg:inline">Памятка</span>
            </Button>
          ) : null}
          <Button variant="ghost" className="shrink-0 px-2" onClick={refresh} disabled={refreshing} aria-label={refreshing ? "Обновляю данные" : "Обновить данные"} aria-busy={refreshing} title="Обновить данные">
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} aria-hidden /><span className="hidden lg:inline">Обновить</span>
          </Button>
        </header>
        {!apiBacked || demoOnly.length > 0 ? (
          <div className="border-b border-line px-4 py-2 text-[11px] leading-4 text-secondary print:hidden md:px-6">
            {!apiBacked ? "Учебные данные в этом браузере: API не подключён. Сброс — в меню профиля." : `Часть разделов осталась на учебных данных: ${demoOnly.join(", ")}.`}
          </div>
        ) : null}
        {actionError ? (
          <div role="alert" className="flex items-center gap-2 border-b border-line bg-[#FEF2F2] px-3 py-1.5 text-[13px] leading-5 text-[#7F1D1D] print:hidden md:px-5">
            <span className="min-w-0 flex-1">Операция не выполнена, данные не изменены: {actionError}</span>
            <button type="button" onClick={clearActionMessage} className="h-7 shrink-0 px-2 text-[12px] underline underline-offset-2 hover:no-underline">
              Скрыть
            </button>
          </div>
        ) : null}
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
        <main id="workspace" tabIndex={-1} className="p-4 outline-none md:p-6">{children}</main>
      </div>
      {passwordOpen ? <PasswordModal onClose={() => setPasswordOpen(false)} /> : null}
    </div>
  );
}

function PasswordModal({ onClose }: { onClose: () => void }) {
  const actions = useDemoActions();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [repeat, setRepeat] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function submit() {
    if (next !== repeat) {
      setError("Новый пароль и повтор не совпадают");
      return;
    }
    if (next.length < MIN_PASSWORD) {
      setError(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
      return;
    }
    setSaving(true);
    const result = await actions.changePassword(current, next);
    setSaving(false);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    onClose();
  }

  return (
    <Modal
      open
      title="Смена пароля"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Отмена</Button>
          <Button variant="primary" disabled={saving} onClick={submit}>
            {saving ? "Сохраняю…" : "Сохранить"}
          </Button>
        </>
      }
    >
      <div className="grid gap-3">
        <TextField label="Текущий пароль" type="password" value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" autoFocus />
        <TextField label="Новый пароль" type="password" value={next} onChange={(event) => setNext(event.target.value)} autoComplete="new-password" hint={`Не короче ${MIN_PASSWORD} символов`} />
        <TextField label="Повторите новый" type="password" value={repeat} onChange={(event) => setRepeat(event.target.value)} autoComplete="new-password" />
        {error ? (
          <p className="text-[12px] text-[#7F1D1D]" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

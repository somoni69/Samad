"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { BookOpen, ChevronRight, Pin, PinOff, RefreshCw, Search, Sigma, X } from "lucide-react";
import {
  CRM_MODULES,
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
  type ModuleDef,
  type Role,
} from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { NavIcon } from "@/components/shell/nav-icons";
import { SectionPalette } from "@/components/shell/section-palette";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { getScope, loadScope, setScope, subscribeScope } from "@/lib/project-scope";
import { usePermissions } from "@/lib/permissions";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { Button, Modal, Select, TextField } from "@wedom/ui";
import { apiHealthy, apiRevokeOtherSessions } from "@/lib/api-client";
import { clearActionMessage, useActionMessage } from "@/lib/action-feedback";
import { demoOnlyDomains, hydrate, isApiBacked, sliceVersion, subscribeSlice, unloadedDomains } from "@/lib/api-sync";
import { apiSearch } from "@/lib/search";
import { MODULE_HINTS } from "@/lib/module-hints";
import { defaultHeaderStats, useCustomHeaderStats, useStatsVisible, type HeaderStatTone } from "@/lib/header-stats";
import { useDataMode } from "@/lib/data-mode";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const ROLES = Object.keys(ROLE_LABEL) as Role[];

/** Demo sidebar: rarely used groups start collapsed; /crm uses a single-open accordion instead. */
const DEFAULT_CLOSED_GROUPS = ["construction", "directories", "system"];
const TWIN_ITEM: ModuleDef = { key: "twin", title: "3D-карта", href: "/app/twin", group: "sales", toggleable: false };
const NAV_GROUP_KEY = "wedom.nav.group";

const STAT_TONE_CLASS: Record<HeaderStatTone, string> = {
  default: "text-ink",
  success: "text-ok-ink",
  info: "text-navy",
  danger: "text-bad-ink",
  warning: "text-accent-ink",
};

export function ErpShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Static hosting serves deep links as "/crm/today.html"; navigation logic must see the clean route.
  const path = pathname.replace(/\.html$/, "");
  const router = useRouter();
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const base = path.startsWith("/crm") ? "/crm" : path.startsWith("/demo") ? "/demo" : "/app";
  const isCrm = base === "/crm";
  // Живая CRM знает ещё три служебных раздела; демо-зона /app их не видит.
  const navModules = useMemo(() => (isCrm ? [...MODULES, ...CRM_MODULES] : MODULES), [isCrm]);
  const hrefs = useMemo(() => navModules.map((item) => item.href.replace("/app", base)), [navModules, base]);
  const rate = currentRate(state);
  const license = licenseOf(state);
  const unread = unreadCount(state);
  const critical = criticalCount(state);
  const [email, setEmail] = useState("director@samad.demo");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [apiUp, setApiUp] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const perms = usePermissions();
  const [project, setProject] = useState("");
  const [demoClosedGroups, setDemoClosedGroups] = useState<string[]>([]);
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [pinned, setPinned] = useState(false);
  const [peek, setPeek] = useState(false);
  const edgeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const [profileOpen, setProfileOpen] = useState(false);
  const profileOpenRef = useRef(false);
  profileOpenRef.current = profileOpen;
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [sessionsNote, setSessionsNote] = useState("");
  const [hintOpen, setHintOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const sidebarRef = useRef<HTMLElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const profileButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const activeModule = navModules.find((item) => path === item.href.replace("/app", base)) ?? (path === `${base}/twin` ? TWIN_ITEM : undefined);
  const hasParadise = state.projects.some((item) => item.id === "proj-3");
  // Menu search: a non-empty query unhides every matching item, ignoring collapsed groups.
  const needle = query.trim().toLowerCase();
  // Служебные пункты CRM живут под чужим ключом прав: «Журнал действий» — это reports, «Компания» и «Активные сессии» — users.
  const moduleVisible = (item: ModuleDef) => perms.canView(state.role, item.permissionKey ?? item.key) && (item.toggleable ? state.modules[item.key] !== false : true);
  const quickItems = isCrm
    ? ["today", "notifications"]
        .map((key) => navModules.find((item) => item.key === key))
        .filter((item): item is ModuleDef => Boolean(item && moduleVisible(item)))
    : [];
  const allGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: navModules.filter((item) => item.group === group.id && moduleVisible(item))
      // 3D-карта наследует права шахматки; в /crm она есть, только когда в данных есть Paradise Hall.
      .flatMap((item) => (item.key === "chess" && (!isCrm || hasParadise) ? [item, TWIN_ITEM] : [item])),
  })).filter((group) => group.items.length > 0);
  const navGroups = allGroups
    // В /crm ежедневные пункты стоят наверху без заголовка группы; поиск возвращает «Общее» на место.
    .filter((group) => !(isCrm && !needle && group.id === "general"))
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !needle || item.title.toLowerCase().includes(needle) || (isCrm && group.title.toLowerCase().includes(needle))),
    }))
    .filter((group) => group.items.length > 0);
  const totalMatches = navGroups.reduce((sum, group) => sum + group.items.length, 0);
  const homeItem: ModuleDef = { key: "home", title: "Главная", href: base, group: "general", toggleable: false };
  const generalGroup = allGroups.find((group) => group.id === "general");
  const toBase = (item: ModuleDef): ModuleDef => ({ ...item, href: item.href.replace("/app", base) });
  const paletteGroups = isCrm
    ? [
        { id: "general", title: generalGroup?.title ?? "Общее", items: [homeItem, ...(generalGroup?.items ?? []).map(toBase)] },
        ...allGroups.filter((group) => group.id !== "general").map((group) => ({ ...group, items: group.items.map(toBase) })),
      ]
    : [];
  // Re-renders whenever the API slice changes: the status line and the role switcher depend on it.
  useSyncExternalStore(subscribeSlice, sliceVersion, sliceVersion);
  const actionError = useActionMessage();
  const apiBacked = isApiBacked();
  const demoOnly = demoOnlyDomains();
  const unloaded = unloadedDomains();
  const moduleKey = path.split("/")[2] ?? "";
  const hint = MODULE_HINTS[moduleKey];
  // Права раздела берём по его permissionKey: иначе служебные экраны CRM выглядели бы закрытыми для всех.
  const moduleDef = navModules.find((item) => item.key === moduleKey);
  const permissionKey = moduleDef?.permissionKey ?? moduleKey;
  const [statsVisible, toggleStats] = useStatsVisible();
  const customStats = useCustomHeaderStats(moduleKey);
  const canUnits = perms.can(state.role, "chess", "view") || perms.can(state.role, "projects", "view");
  const canCash = perms.can(state.role, "cashbox", "view");
  const stats = useMemo(
    () =>
      customStats && customStats.length > 0
        ? customStats
        : defaultHeaderStats(moduleKey, state, isCrm ? { units: canUnits, cash: canCash } : undefined),
    [customStats, moduleKey, state, isCrm, canUnits, canCash],
  );
  // A denied section shows the access panel; its tallies must not leak above it.
  const moduleAllowed = !isCrm || moduleKey === "" || perms.can(state.role, permissionKey, "view");
  const hasStats = stats.length > 0 && moduleAllowed;

  useEffect(() => {
    void apiHealthy().then(setApiUp);
  }, []);

  // Ctrl+K / ⌘K opens the palette; in the CRM it finds records as well as sections.
  useEffect(() => {
    if (!isCrm || !state.sessionUserId) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey) return;
      if (!(event.metaKey || event.ctrlKey) || event.key.toLowerCase() !== "k") return;
      event.preventDefault();
      if (paletteOpen) {
        setPaletteOpen(false);
        return;
      }
      if (document.querySelector('[aria-modal="true"]')) return;
      setPaletteOpen(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isCrm, paletteOpen, state.sessionUserId]);

  // Keep the sidebar selector in sync when a page switches the complex (3D map "Показать Paradise Hall").
  useEffect(() => subscribeScope(() => setProject(getScope())), []);

  useEffect(() => {
    loadScope();
    try {
      setProject(window.localStorage.getItem("wedom.project") ?? "");
    } catch {
      /* storage is optional */
    }
    try {
      const saved = localStorage.getItem("wedom.nav.closed");
      // No saved choice yet: collapse the rare groups, but keep the section the user is in open.
      setDemoClosedGroups(saved ? JSON.parse(saved) : DEFAULT_CLOSED_GROUPS.filter((id) => id !== activeModule?.group));
      const savedGroup = localStorage.getItem(NAV_GROUP_KEY);
      setOpenGroup(isCrm && savedGroup && NAV_GROUPS.some((group) => group.id === savedGroup) ? savedGroup : null);
      setPinned(localStorage.getItem("wedom.nav.pinned") === "1");
    } catch {
      /* storage is optional */
    }
    // activeModule only matters on first paint; later navigations keep the user's own toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleGroup(id: string) {
    if (isCrm) {
      // В живом CRM раскрыта только одна группа: меньше кнопок в поле зрения.
      const next = openGroup === id ? null : id;
      setOpenGroup(next);
      try {
        if (next) localStorage.setItem(NAV_GROUP_KEY, next);
        else localStorage.removeItem(NAV_GROUP_KEY);
      } catch {
        /* storage is optional */
      }
      return;
    }
    setDemoClosedGroups((list) => {
      const next = list.includes(id) ? list.filter((item) => item !== id) : [...list, id];
      try {
        localStorage.setItem("wedom.nav.closed", JSON.stringify(next));
      } catch {
        /* storage is optional */
      }
      return next;
    });
  }

  function togglePinned() {
    const value = !pinned;
    setPinned(value);
    setPeek(false);
    try {
      localStorage.setItem("wedom.nav.pinned", value ? "1" : "0");
    } catch {
      /* storage is optional */
    }
  }

  function showSidebar() {
    clearTimeout(hideTimer.current);
    setPeek(true);
  }

  // Скрываем с небольшой задержкой, чтобы сайдбар не мигал при случайном выходе курсора.
  function scheduleHide() {
    clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      const aside = sidebarRef.current;
      const focused = document.activeElement;
      if (!aside || aside.matches(":hover") || (focused && aside.contains(focused) && focused.matches(":focus-visible"))) return;
      // Открытый список выбора или меню профиля живёт вне сайдбара — подождём, пока его закроют.
      if (profileOpenRef.current || document.querySelector('.wedom-select-pop[data-state="open"]')) {
        scheduleHide();
        return;
      }
      setPeek(false);
    }, 280);
  }

  function onEdgeEnter() {
    clearTimeout(edgeTimer.current);
    edgeTimer.current = setTimeout(showSidebar, 90);
  }

  function openFromButton() {
    if (window.matchMedia("(min-width: 768px)").matches) {
      showSidebar();
      requestAnimationFrame(() => sidebarRef.current?.querySelector<HTMLElement>("a[href]")?.focus({ preventScroll: true }));
    } else {
      setMenuOpen(true);
    }
  }

  function renderNavItem(item: ModuleDef) {
    const href = item.href.replace("/app", base);
    const active = path === href || path.startsWith(`${href}/`);
    const unreadSuffix = item.key === "notifications" && unread > 0 ? `, непрочитанных: ${critical || unread}` : "";
    return (
      <Link
        key={item.key}
        href={href}
        prefetch={false}
        onMouseEnter={() => router.prefetch(href)}
        onFocus={() => router.prefetch(href)}
        className="erp-nav-link mb-0.5"
        aria-current={active ? "page" : undefined}
        aria-label={`${item.title}${unreadSuffix}`}
        title={item.title}
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <NavIcon name={item.key} size={17} />
          <span className="sidebar-detail truncate">{item.title}</span>
        </span>
        {item.key === "notifications" && unread > 0 ? (
          <span className="sidebar-detail num rounded-[2px] bg-bad-bg px-1.5 text-[11px] font-medium leading-5 text-bad-ink">{critical || unread}</span>
        ) : null}
      </Link>
    );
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
    setPeek(false);
    // A section reached from outside its group (home tiles, assistant links) must stay visible in the menu.
    const group = activeModule?.group;
    if (isCrm) {
      if (group && group !== "general") {
        setOpenGroup(group);
        try {
          localStorage.setItem(NAV_GROUP_KEY, group);
        } catch {
          /* storage is optional */
        }
      } else {
        // «Главная», «Дела» и «Уведомления» живут над аккордеоном — после перехода показываем их снова.
        const nav = sidebarRef.current?.querySelector("nav");
        if (nav) nav.scrollTop = 0;
      }
      return;
    }
    if (group && demoClosedGroups.includes(group)) toggleGroup(group);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  useEffect(() => {
    if (!peek) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || document.querySelector('[aria-modal="true"]') || profileOpenRef.current) return;
      setPeek(false);
      menuButtonRef.current?.focus({ preventScroll: true });
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [peek]);

  useEffect(
    () => () => {
      clearTimeout(edgeTimer.current);
      clearTimeout(hideTimer.current);
    },
    [],
  );

  // Keep the opened group in view: the list scrolls, so a bottom group would otherwise open below the fold.
  useEffect(() => {
    if (!isCrm) return;
    const nav = sidebarRef.current?.querySelector("nav");
    if (!nav) return;
    if (!openGroup) {
      if (nav.scrollTop > 0) nav.scrollTop = 0;
      return;
    }
    const frame = requestAnimationFrame(() => {
      const panel = document.getElementById(`nav-group-${openGroup}`);
      const header = panel?.previousElementSibling as HTMLElement | null;
      if (!panel || !header) return;
      const navRect = nav.getBoundingClientRect();
      const headerRect = header.getBoundingClientRect();
      const panelRect = panel.getBoundingClientRect();
      if (headerRect.top < navRect.top || panelRect.bottom > navRect.bottom) {
        nav.scrollTop += headerRect.top - navRect.top - 8;
      }
    });
    return () => cancelAnimationFrame(frame);
  }, [openGroup, isCrm]);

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
    if (live) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
          <p className="text-[13px] text-secondary" role="status" aria-live="polite">Восстанавливаю сессию…</p>
        </div>
      );
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-canvas px-4">
        <form
          className="w-full max-w-sm border border-line bg-surface p-6"
          style={{ borderRadius: 2, boxShadow: "var(--shadow-popover)" }}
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
          <h1 className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">Вход в Samad</h1>
          <p className="mt-1 text-[13px] leading-5 text-secondary">
            {apiUp === false
              ? `API не запущен: работают учебные данные в этом браузере. Почта сотрудника — director@samad.demo, пароль — ${DEMO_PASSWORD}.`
              : "Войдите почтой сотрудника и паролем. Пароль выдаёт директор на экране «Пользователи и роли»."}
          </p>
          <TextField className="mt-4" label="Почта" value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="username" />
          <TextField className="mt-3" label="Пароль" type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" />
          {loginError ? (
            <p className="mt-2 text-[13px] text-bad-ink" role="alert">
              {loginError}
            </p>
          ) : null}
          <Button type="submit" variant="primary" className="mt-4 w-full" disabled={signingIn}>
            {signingIn ? "Проверяю…" : "Войти"}
          </Button>
        </form>
      </div>
    );
  }

  const projectSelect = (
    <Select
      id="workspace-project"
      className={isCrm ? "mt-1.5" : undefined}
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
  );

  return (
    <div className="erp-shell flex min-h-screen bg-canvas">
      <RouteWarmup hrefs={hrefs} />
      <a href="#workspace" className="skip-link">Перейти к содержимому</a>
      <div className="erp-backdrop fixed inset-0 z-30 bg-scrim md:hidden" data-open={menuOpen} onClick={() => setMenuOpen(false)} aria-hidden />
      {pinned ? null : <div className="erp-edge print:hidden" onMouseEnter={onEdgeEnter} onMouseLeave={() => clearTimeout(edgeTimer.current)} aria-hidden />}
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        aria-label="Навигация"
        data-open={menuOpen}
        data-pinned={pinned}
        data-peek={peek}
        onMouseEnter={() => clearTimeout(hideTimer.current)}
        onMouseLeave={scheduleHide}
        onBlurCapture={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget as Node | null)) scheduleHide();
        }}
        className="erp-sidebar fixed inset-y-0 left-0 z-40 flex h-dvh shrink-0 flex-col border-r border-line bg-canvas print:hidden"
      >
        <div className="border-b border-line px-3 pb-3.5 pt-4">
          <div className="sidebar-brand flex items-center justify-between gap-2">
            <Link href="/" prefetch={false} aria-label="Samad" className="sidebar-wordmark">
              <Wordmark size={24} />
            </Link>
            <button
              type="button"
              onClick={togglePinned}
              aria-pressed={pinned}
              aria-label={pinned ? "Открепить меню" : "Закрепить меню"}
              title={pinned ? "Открепить: меню будет скрываться само" : "Закрепить меню"}
              className={`shell-icon-button hidden md:inline-flex ${pinned ? "!text-navy" : ""}`}
            >
              {pinned ? <PinOff size={15} aria-hidden /> : <Pin size={15} aria-hidden />}
            </button>
            <button ref={closeMenuRef} type="button" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню" className="shell-icon-button md:hidden"><X size={18} aria-hidden /></button>
          </div>
          {isCrm ? (
            <div className="sidebar-detail mt-4">
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium leading-4 text-secondary">
                <label htmlFor="workspace-project">Жилой комплекс</label>
                <span className="num text-[11px] font-normal text-ink" title="Курс USD / TJS">
                  {rate ? `USD/TJS ${formatRate(rate.buyUsdToTjs)}` : "USD/TJS —"}
                </span>
              </div>
              {projectSelect}
            </div>
          ) : (
            <>
              <label className="sidebar-detail mt-4 flex flex-col gap-1.5 text-[11px] font-medium text-secondary">
                Жилой комплекс
                {projectSelect}
              </label>
              <div className="sidebar-detail mt-3 flex items-center justify-between gap-2 border-y border-line px-0.5 py-2 text-[12px] leading-4 text-secondary">
                <span>USD / TJS</span>
                <span className="num text-[12px] font-medium text-ink">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</span>
              </div>
            </>
          )}
          <div className="sidebar-detail relative mt-3">
            <Search size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") {
                  setQuery("");
                  event.currentTarget.blur();
                }
              }}
              placeholder="Найти раздел…"
              aria-label="Поиск раздела"
              className="h-8 w-full border border-line bg-surface pl-7 pr-2 text-[13px] text-ink placeholder:text-muted focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-navy"
              style={{ borderRadius: 2 }}
            />
          </div>
        </div>
        <nav aria-label="Разделы" className={`min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 ${isCrm ? "py-2" : "py-3"}`}>
          {isCrm && !needle ? (
            <div className="mb-1">
              <Link href={base} prefetch={false} aria-current={path === base ? "page" : undefined} aria-label="Главная" title="Главная" className="erp-nav-link mb-0.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <NavIcon name="home" size={17} />
                  <span className="sidebar-detail">Главная</span>
                </span>
              </Link>
              {quickItems.map(renderNavItem)}
              <div className="mb-2 mt-2 border-t border-line" aria-hidden />
            </div>
          ) : null}
          {!isCrm && !needle ? (
            <Link href={base} prefetch={false} aria-current={path === base ? "page" : undefined} title="Главная" className="erp-nav-link mb-3">
              <span className="flex min-w-0 items-center gap-2.5">
                <NavIcon name="home" size={17} />
                <span className="sidebar-detail">Главная</span>
              </span>
            </Link>
          ) : null}
          {navGroups.map((group) => {
            const collapsed = !needle && (isCrm ? openGroup !== group.id : demoClosedGroups.includes(group.id));
            const activeGroup = group.items.some((item) => {
              const href = item.href.replace("/app", base);
              return path === href || path.startsWith(`${href}/`);
            });
            return (
              <div key={group.id} className={isCrm ? "mb-2" : "mb-3"}>
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={!collapsed}
                  aria-controls={`nav-group-${group.id}`}
                  className={`sidebar-detail group/head flex ${isCrm ? "h-8" : "h-9"} w-full items-center justify-between rounded-[2px] px-2.5 text-[13px] font-semibold transition-colors duration-100 hover:text-ink ${isCrm && !needle && (!collapsed || activeGroup) ? "text-ink" : "text-muted"}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{group.title}</span>
                    {isCrm && collapsed && activeGroup ? <span className="h-1 w-1 shrink-0 bg-accent" aria-hidden /> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {isCrm && !needle ? <span className="num text-[11px] font-normal text-muted" aria-hidden>{group.items.length}</span> : null}
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" aria-hidden className={`transition-transform duration-200 ease-out ${collapsed ? "-rotate-90" : ""}`}><path d="M6 9l6 6 6-6" /></svg>
                  </span>
                </button>
                {collapsed ? null : (
                  <div id={`nav-group-${group.id}`} className="erp-group-items">
                    {group.items.map(renderNavItem)}
                  </div>
                )}
              </div>
            );
          })}
          {needle && totalMatches === 0 ? (
            <p className="sidebar-detail px-2.5 py-2 text-[12px] text-muted">Раздел не найден. Попробуйте другое слово.</p>
          ) : null}
        </nav>
        <div ref={profileRef} className="relative border-t border-line p-2">
            <div id="profile-menu" inert={!profileOpen} data-open={profileOpen} className="erp-profile-pop absolute bottom-full left-2 mb-2 w-[232px] rounded-[2px] border border-line bg-surface p-2" style={{ boxShadow: "var(--shadow-popover)" }}>
              <div className="flex items-center justify-between gap-2 border-b border-line px-1 pb-2 text-[11px] leading-4 text-secondary">
                <span>Лицензия · {license.activeUnits} кв.</span>
                <span className="num font-medium text-ink">{license.annual.toLocaleString("ru-RU")} с.</span>
              </div>
              {apiBacked || live ? null : (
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
              <button type="button" onClick={() => setPasswordOpen(true)} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: 2 }}>
                Сменить пароль
              </button>
              {apiBacked || live ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      void apiRevokeOtherSessions()
                        .then((result) => {
                          setSessionsNote(result.revoked > 0 ? `Закрыто входов: ${result.revoked}` : "Других входов не было");
                        })
                        .catch(() => {
                          setSessionsNote("Не удалось закрыть другие входы");
                        });
                    }}
                    className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8"
                    style={{ borderRadius: 2 }}
                  >
                    Завершить другие входы
                  </button>
                  {sessionsNote ? <p className="mt-1 px-1 text-[11px] text-secondary">{sessionsNote}</p> : null}
                </>
              ) : null}
              {apiBacked || live ? null : (
                <button type="button" onClick={() => actions.reset()} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: 2 }}>
                  Сбросить демо
                </button>
              )}
              <button type="button" onClick={() => actions.logout()} className="mt-2 h-11 w-full text-[13px] text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:h-8" style={{ borderRadius: 2 }}>
                Выйти
              </button>
            </div>
          <button ref={profileButtonRef} type="button" onClick={() => setProfileOpen((value) => !value)} aria-expanded={profileOpen} aria-controls="profile-menu" aria-label="Меню профиля" title="Меню профиля" className="flex h-12 w-full items-center gap-2.5 rounded-[2px] px-1.5 text-left transition-colors duration-100 hover:bg-subtle">
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[2px] border border-strong bg-surface text-[13px] font-semibold text-ink" aria-hidden>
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
        <header className="sticky top-0 z-20 flex min-h-[60px] flex-wrap items-center gap-2 border-b border-line bg-canvas px-3 py-1.5 text-[13px] text-secondary print:hidden md:flex-nowrap md:gap-3 md:px-8">
          <button
            ref={menuButtonRef}
            type="button"
            onClick={openFromButton}
            aria-label="Меню"
            aria-expanded={menuOpen || peek}
            aria-controls="workspace-navigation"
            className={`shell-icon-button ${pinned ? "md:hidden" : ""}`}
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
          {isCrm ? (
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              aria-label="Найти раздел или запись"
              aria-haspopup="dialog"
              aria-expanded={paletteOpen}
              aria-keyshortcuts="Control+K Meta+K"
              title="Найти раздел или запись (Ctrl+K)"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-line bg-surface px-0 text-[13px] font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy md:w-auto md:px-2.5"
            >
              <Search size={15} aria-hidden />
              <span className="hidden xl:inline">Найти</span>
            </button>
          ) : null}
          {hasStats && statsVisible ? (
            <div
              role="region"
              aria-label="Итоги раздела"
              className="header-stats order-last basis-full w-full max-w-full shrink items-center gap-x-4 gap-y-1.5 overflow-x-auto rounded-[10px] border border-line bg-surface px-3.5 py-1.5 flex md:order-none md:w-auto md:basis-auto"
            >
              {stats.map((item, index) => (
                <div key={`${item.label}-${index}`} className="text-center">
                  <span className="block whitespace-nowrap text-[10px] leading-none text-muted">{item.label}</span>
                  <p className={`num mt-1 whitespace-nowrap text-[13px] font-bold leading-none ${STAT_TONE_CLASS[item.tone ?? "default"]}`}>
                    {item.value}
                  </p>
                </div>
              ))}
            </div>
          ) : null}
          {hint ? (
            <button
              type="button"
              aria-label="Памятка"
              title={`Памятка: как работать в разделе «${hint.title}»`}
              onClick={() => setHintOpen(true)}
              className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-[8px] border border-line bg-surface px-2.5 text-[13px] font-medium text-ink transition-colors hover:bg-subtle focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
            >
              <BookOpen size={15} aria-hidden />
              <span className="hidden lg:inline">Памятка</span>
            </button>
          ) : null}
          {hasStats ? (
            <button
              type="button"
              aria-pressed={statsVisible}
              aria-label={statsVisible ? "Скрыть итоги" : "Показать итоги"}
              title={statsVisible ? "Скрыть итоги" : "Показать итоги"}
              onClick={toggleStats}
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy ${
                statsVisible
                  ? "bg-navy text-on-navy hover:bg-navy-hover"
                  : "text-ink hover:bg-subtle"
              }`}
            >
              <Sigma size={16} aria-hidden />
            </button>
          ) : null}
          <Button variant="ghost" className="shrink-0 px-2" onClick={refresh} disabled={refreshing} aria-label={refreshing ? "Обновляю данные" : "Обновить данные"} aria-busy={refreshing} title="Обновить данные">
            <RefreshCw size={15} className={refreshing ? "animate-spin" : ""} aria-hidden /><span className="hidden lg:inline">Обновить</span>
          </Button>
          <ThemeToggle />
        </header>
        {live && unloaded.length > 0 ? (
          <div role="status" className="border-b border-line px-4 py-2 text-[12px] leading-4 text-muted print:hidden md:px-8">
            {`Данные разделов «${unloaded.join(", ")}» не загрузились — список показан не полный, числа могут быть занижены. Нажмите «Обновить»; если повторится — перелогиньтесь.`}
          </div>
        ) : null}
        {!live && (!apiBacked || demoOnly.length > 0) ? (
          <div className="border-b border-line px-4 py-2 text-[12px] leading-4 text-muted print:hidden md:px-8">
            {!apiBacked ? "Учебные данные в этом браузере: API не подключён. Сброс — в меню профиля." : `Часть разделов осталась на учебных данных: ${demoOnly.join(", ")}.`}
          </div>
        ) : null}
        {actionError ? (
          <div role="alert" className="flex items-center gap-2 border-b border-line bg-bad-bg px-3 py-1.5 text-[13px] leading-5 text-bad-ink print:hidden md:px-5">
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
        <main id="workspace" tabIndex={-1} className="px-4 py-6 outline-none md:px-8 md:py-8">{children}</main>
      </div>
      {passwordOpen ? <PasswordModal onClose={() => setPasswordOpen(false)} /> : null}
      {isCrm ? (
        <SectionPalette
          open={paletteOpen}
          onClose={() => setPaletteOpen(false)}
          groups={paletteGroups}
          currentPath={path}
          search={apiSearch}
        />
      ) : null}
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
          <p className="text-[12px] text-bad-ink" role="alert">
            {error}
          </p>
        ) : null}
      </div>
    </Modal>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type RefObject } from "react";
import { Icon } from "@/components/icons/icon";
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
import { Button, Modal, Select, TableFitProvider, TextField, usePresence } from "@wedom/ui";
import { apiHealthy, apiRevokeOtherSessions } from "@/lib/api-client";
import { clearActionMessage, clearNotice, useActionMessage, useActionNotice } from "@/lib/action-feedback";
import { demoOnlyDomains, hydrate, isApiBacked, sliceVersion, subscribeSlice, unloadedDomains } from "@/lib/api-sync";
import { apiSearch } from "@/lib/search";
import { MODULE_HINTS } from "@/lib/module-hints";
import { defaultHeaderStats, useCustomHeaderStats, useStatsVisible, type HeaderStatTone } from "@/lib/header-stats";
import { useDataMode } from "@/lib/data-mode";
import { useLicence } from "@/lib/licence";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const ROLES = Object.keys(ROLE_LABEL) as Role[];

const TWIN_ITEM: ModuleDef = { key: "twin", title: "3D-карта", href: "/app/twin", group: "sales", toggleable: false };
const NAV_GROUP_KEY = "wedom.nav.group";
const LAST_SECTION_KEY = "wedom.nav.last";

/**
 * Тридцать с лишним разделов сведены к семи входам в левой колонке; разделы входа лежат вкладками над страницей.
 * Короткие подписи нужны, чтобы колонка оставалась узкой.
 */
const HUB_LABEL: Record<string, string> = {
  general: "Главная",
  sales: "Продажи",
  warehouse: "Склад",
  construction: "Стройка",
  finance: "Финансы",
  directories: "Справочник",
  system: "Система",
};
const HUB_ICON: Record<string, string> = {
  general: "hub-general",
  sales: "hub-sales",
  warehouse: "hub-warehouse",
  construction: "hub-construction",
  finance: "hub-finance",
  directories: "hub-directories",
  system: "hub-system",
};

interface Hub {
  id: string;
  label: string;
  icon: string;
  items: ModuleDef[];
}

const STAT_TONE_CLASS: Record<HeaderStatTone, string> = {
  default: "text-ink",
  success: "text-ok-ink",
  info: "text-navy",
  danger: "text-bad-ink",
  warning: "text-accent-ink",
};

/**
 * Общая отметка активного пункта: замеряет пункт с aria-current и пишет его место в --mark-* на самом списке.
 * Рисует и двигает отметку CSS (workspace.css) одним transform, поэтому скольжение идёт на композиторе и не дёргается,
 * пока основной поток собирает новую страницу. `data-mark="live"` включает переход со следующего кадра:
 * первая постановка отметки проходит без анимации.
 */
function useSlidingMark(ref: RefObject<HTMLElement | null>, key: string) {
  useLayoutEffect(() => {
    const host = ref.current;
    if (!host) return;
    let frame = 0;
    const measure = () => {
      const active = host.querySelector<HTMLElement>("[aria-current]");
      if (!active || !active.offsetWidth) {
        host.removeAttribute("data-mark");
        return;
      }
      host.style.setProperty("--mark-x", `${active.offsetLeft}px`);
      host.style.setProperty("--mark-y", `${active.offsetTop}px`);
      host.style.setProperty("--mark-w", String(active.offsetWidth));
      host.style.setProperty("--mark-h", `${active.offsetHeight}px`);
      if (host.getAttribute("data-mark") === "live") return;
      host.setAttribute("data-mark", "");
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => host.setAttribute("data-mark", "live"));
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(host);
    for (const child of Array.from(host.children)) observer?.observe(child);
    return () => {
      cancelAnimationFrame(frame);
      observer?.disconnect();
    };
  }, [ref, key]);
}

/** Плашка успеха: поднимается снизу и уходит анимацией. Текст держим до конца ухода — иначе плашка схлопнулась бы пустой. */
function DoneToast({ text }: { text: string | null }) {
  const present = usePresence(text !== null, 190);
  const [shown, setShown] = useState(text);
  if (text !== null && text !== shown) setShown(text);
  if (!present || shown === null) return null;
  return (
    <div role="status" aria-live="polite" data-state={text !== null ? "open" : "closed"} className="erp-toast print:hidden">
      <Icon name="check-circle" size={17} aria-hidden />
      <span className="min-w-0 flex-1">{shown}</span>
      <button type="button" onClick={clearNotice} aria-label="Скрыть сообщение" className="erp-toast-close">
        <Icon name="x" size={14} aria-hidden />
      </button>
    </div>
  );
}

export function ErpShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Static hosting serves deep links as "/crm/today.html"; navigation logic must see the clean route.
  const path = pathname.replace(/\.html$/, "");
  const router = useRouter();
  const state = useDemo();
  const actions = useDemoActions();
  const live = useDataMode() === "live";
  const { platformAdmin } = useLicence();
  const base = path.startsWith("/crm") ? "/crm" : path.startsWith("/demo") ? "/demo" : "/app";
  const isCrm = base === "/crm";
  // Живая CRM знает ещё три служебных раздела; демо-зона /app их не видит.
  const navModules = useMemo(() => (isCrm ? [...MODULES, ...CRM_MODULES] : MODULES), [isCrm]);
  const hrefs = useMemo(() => navModules.map((item) => item.href.replace("/app", base)), [navModules, base]);
  const rate = currentRate(state);
  const license = licenseOf(state);
  const unread = unreadCount(state);
  const critical = criticalCount(state);
  // Красное число — критические непрочитанные, а не все непрочитанные: подпись называет обе цифры, иначе 45 у колокольчика
  // читалось как «непрочитанных: 45» при 70 на странице уведомлений.
  const notifyHint = unread === 0 ? "" : critical > 0 ? `критических: ${critical}, непрочитанных: ${unread}` : `непрочитанных: ${unread}`;
  const [email, setEmail] = useState("director@samad.demo");
  const [password, setPassword] = useState("");
  const [loginError, setLoginError] = useState("");
  const [signingIn, setSigningIn] = useState(false);
  const [apiUp, setApiUp] = useState<boolean | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const perms = usePermissions();
  const [project, setProject] = useState("");
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  const [lastSection, setLastSection] = useState<Record<string, string>>({});
  const [query, setQuery] = useState("");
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
  const profileHeaderRef = useRef<HTMLDivElement>(null);
  const profileHeaderButtonRef = useRef<HTMLButtonElement>(null);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeMenuRef = useRef<HTMLButtonElement>(null);
  const lastKey = `${LAST_SECTION_KEY}.${isCrm ? "crm" : "app"}`;
  const hasParadise = state.projects.some((item) => item.id === "proj-3");
  // Menu search: a non-empty query unhides every matching item, ignoring collapsed groups.
  const needle = query.trim().toLowerCase();
  // Служебные пункты CRM живут под чужим ключом прав: «Журнал действий» — это reports, «Компания» и «Активные сессии» — users.
  const moduleVisible = (item: ModuleDef) => perms.canView(state.role, item.permissionKey ?? item.key) && (item.toggleable ? state.modules[item.key] !== false : true);
  const toBase = (item: ModuleDef): ModuleDef => ({ ...item, href: item.href.replace("/app", base) });
  const homeItem: ModuleDef = { key: "home", title: "Главная", href: base, group: "general", toggleable: false };
  // «Главная» совпадает только с самой собой, остальные разделы — и с вложенными адресами.
  const isHere = (item: ModuleDef) => (item.key === "home" ? path === base : path === item.href || path.startsWith(`${item.href}/`));

  const allGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: navModules.filter((item) => item.group === group.id && moduleVisible(item))
      // 3D-карта наследует права шахматки; в /crm она есть, только когда в данных есть Paradise Hall.
      .flatMap((item) => (item.key === "chess" && (!isCrm || hasParadise) ? [item, TWIN_ITEM] : [item])),
  })).filter((group) => group.items.length > 0);
  const generalGroup = allGroups.find((group) => group.id === "general");

  // Во вкладках «Главной» дела идут перед уведомлениями: это то, с чего начинается рабочий день.
  const generalItems = (generalGroup?.items ?? []).map(toBase).sort((a, b) => Number(b.key === "today") - Number(a.key === "today"));
  const hubs: Hub[] = [
    { id: "general", label: HUB_LABEL.general, icon: HUB_ICON.general, items: [{ ...homeItem, title: "Обзор" }, ...generalItems] },
    ...allGroups
      .filter((group) => group.id !== "general")
      .map((group) => ({ id: group.id, label: HUB_LABEL[group.id] ?? group.title, icon: HUB_ICON[group.id] ?? "home", items: group.items.map(toBase) })),
  ];
  const twinResolved = toBase(TWIN_ITEM);
  const activeHub = hubs.find((hub) => hub.items.some(isHere)) ?? (isHere(twinResolved) ? hubs.find((hub) => hub.id === "sales") : undefined);
  const activeModule = navModules.map(toBase).find(isHere) ?? (isHere(twinResolved) ? TWIN_ITEM : undefined);
  const tabs = activeHub && activeHub.items.length > 1 ? activeHub.items : [];
  // Отметки активного входа (колонка) и активной вкладки не мигают при переходе, а переезжают.
  const railNavRef = useRef<HTMLElement>(null);
  const tabsNavRef = useRef<HTMLElement>(null);
  const signedIn = Boolean(state.sessionUserId);
  useSlidingMark(railNavRef, `${signedIn}|${activeHub?.id ?? ""}|${hubs.length}`);
  useSlidingMark(tabsNavRef, `${signedIn}|${activeHub?.id ?? ""}|${path}|${tabs.length}`);
  // Вход в раздел-группу ведёт туда, где человек был в прошлый раз, а не всегда на первую вкладку.
  const hubHref = (hub: Hub) => {
    if (hub.id === "general") return base;
    const saved = lastSection[hub.id];
    return saved && hub.items.some((item) => item.href === saved) ? saved : hub.items[0].href;
  };
  const notificationsItem = navModules.find((item) => item.key === "notifications");
  const canNotify = Boolean(notificationsItem && moduleVisible(notificationsItem));
  const ratesItem = navModules.find((item) => item.key === "exchangerates");
  const canRates = Boolean(ratesItem && moduleVisible(ratesItem));

  // Ящик для телефона: «Главная» и ежедневные пункты стоят над аккордеоном, поиск возвращает «Общее» на место.
  const quickItems = ["today", "notifications"]
    .map((key) => navModules.find((item) => item.key === key))
    .filter((item): item is ModuleDef => Boolean(item && moduleVisible(item)));
  const navGroups = allGroups
    .filter((group) => !(!needle && group.id === "general"))
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !needle || item.title.toLowerCase().includes(needle) || group.title.toLowerCase().includes(needle)),
    }))
    .filter((group) => group.items.length > 0);
  const totalMatches = navGroups.reduce((sum, group) => sum + group.items.length, 0);
  const paletteGroups = [
    { id: "general", title: generalGroup?.title ?? "Общее", items: [homeItem, ...(generalGroup?.items ?? []).map(toBase)] },
    ...allGroups.filter((group) => group.id !== "general").map((group) => ({ ...group, items: group.items.map(toBase) })),
  ];

  // Re-renders whenever the API slice changes: the status line and the role switcher depend on it.
  useSyncExternalStore(subscribeSlice, sliceVersion, sliceVersion);
  const actionError = useActionMessage();
  const doneNotice = useActionNotice();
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
  // На самой «Главной» итоги не нужны: те же цифры стоят крупно в её собственной сводке.
  const hasStats = stats.length > 0 && moduleAllowed && moduleKey !== "";
  const userEmail = state.users.find((user) => user.id === state.sessionUserId)?.email ?? "—";

  useEffect(() => {
    void apiHealthy().then(setApiUp);
  }, []);

  // Ctrl+K / ⌘K opens the palette; in the CRM it finds records as well as sections.
  useEffect(() => {
    if (!state.sessionUserId) return;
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
  }, [paletteOpen, state.sessionUserId]);

  // Keep the header selector in sync when a page switches the complex (3D map "Показать Paradise Hall").
  useEffect(() => subscribeScope(() => setProject(getScope())), []);

  useEffect(() => {
    loadScope();
    try {
      setProject(window.localStorage.getItem("wedom.project") ?? "");
    } catch {
      /* storage is optional */
    }
    try {
      const savedGroup = localStorage.getItem(NAV_GROUP_KEY);
      setOpenGroup(savedGroup && NAV_GROUPS.some((group) => group.id === savedGroup) ? savedGroup : null);
      const rawLast = localStorage.getItem(lastKey);
      const parsed: unknown = rawLast ? JSON.parse(rawLast) : null;
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) setLastSection(parsed as Record<string, string>);
    } catch {
      /* storage is optional */
    }
    // The saved choices only matter on first paint; later navigations keep the user's own toggles.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // В ящике на телефоне раскрыта только одна группа: меньше кнопок в поле зрения.
  function toggleGroup(id: string) {
    const next = openGroup === id ? null : id;
    setOpenGroup(next);
    try {
      if (next) localStorage.setItem(NAV_GROUP_KEY, next);
      else localStorage.removeItem(NAV_GROUP_KEY);
    } catch {
      /* storage is optional */
    }
  }

  function renderNavItem(item: ModuleDef) {
    const href = item.href.replace("/app", base);
    const active = path === href || path.startsWith(`${href}/`);
    const unreadSuffix = item.key === "notifications" && notifyHint ? `, ${notifyHint}` : "";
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
          <NavIcon name={item.key} size={18} active={active} />
          <span className="truncate">{item.title}</span>
        </span>
        {item.key === "notifications" && unread > 0 ? (
          <span className="num rounded-ctl bg-bad-bg px-1.5 text-[12px] font-medium leading-5 text-bad-ink">{critical || unread}</span>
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
    // A section reached from outside its group (home tiles, assistant links) must stay visible in the drawer,
    // and the group's rail link must return here next time.
    const group = activeModule?.group;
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
    const here = activeHub?.items.find(isHere);
    if (activeHub && activeHub.id !== "general" && here) {
      setLastSection((prev) => {
        if (prev[activeHub.id] === here.href) return prev;
        const next = { ...prev, [activeHub.id]: here.href };
        try {
          localStorage.setItem(lastKey, JSON.stringify(next));
        } catch {
          /* storage is optional */
        }
        return next;
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // Keep the opened group in view: the list scrolls, so a bottom group would otherwise open below the fold.
  useEffect(() => {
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
  }, [openGroup]);

  useEffect(() => {
    if (!profileOpen) return;
    const dismiss = (event: PointerEvent) => {
      const target = event.target as HTMLElement;
      if (!profileRef.current?.contains(target) && !profileHeaderRef.current?.contains(target) && !target.closest(".wedom-select-pop")) setProfileOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !document.querySelector('[aria-modal="true"]')) {
        setProfileOpen(false);
        [profileButtonRef.current, profileHeaderButtonRef.current].find((button) => button && button.offsetParent !== null)?.focus();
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
    const root = document.documentElement;
    const previousOverflow = root.style.overflow;
    root.style.overflow = "hidden";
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
      root.style.overflow = previousOverflow;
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
          className="auth-in w-full max-w-sm border border-line bg-surface p-6"
          style={{ borderRadius: "var(--r-ctl)", boxShadow: "var(--shadow-popover)" }}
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

  const projectOptions = (
    <>
      <option value="">Все комплексы</option>
      {state.projects.map((item) => (
        <option key={item.id} value={item.id}>
          {item.name}
        </option>
      ))}
    </>
  );
  const onProjectChange = (event: { target: { value: string } }) => {
    const next = event.target.value;
    setProject(next);
    // Пересчёт всех разделов под новый комплекс тяжёлый: сначала список успевает начать закрываться.
    requestAnimationFrame(() => requestAnimationFrame(() => setScope(next)));
  };
  const rateText = rate ? `USD/TJS ${formatRate(rate.buyUsdToTjs)}` : "USD/TJS —";
  const notifyBadge = critical || unread;
  const rateInner = (
    <>
      <span>USD/TJS</span>
      <b className="num">{rate ? formatRate(rate.buyUsdToTjs) : "—"}</b>
    </>
  );

  // Профиль: внизу левой колонки (от 768px) и в шапке на узком экране, где колонки нет. Состояние общее, виден один из двух.
  const renderProfile = (place: "rail" | "header") => {
    const rail = place === "rail";
    const menuId = `profile-menu-${place}`;
    return (
      <div ref={rail ? profileRef : profileHeaderRef} className={rail ? "erp-rail-foot" : "relative shrink-0 md:hidden"}>
        <button
          ref={rail ? profileButtonRef : profileHeaderButtonRef}
          type="button"
          onClick={() => setProfileOpen((value) => !value)}
          aria-expanded={profileOpen}
          aria-controls={menuId}
          aria-label="Меню профиля"
          title={userEmail}
          className="erp-avatar"
        >
          {userEmail.charAt(0).toUpperCase()}
        </button>
        <div id={menuId} inert={!profileOpen} data-open={profileOpen} data-place={place} className={`erp-profile-pop absolute z-40 w-[248px] rounded-ctl border border-line bg-surface p-2 ${rail ? "" : "right-0 top-full mt-2"}`} style={{ boxShadow: "var(--shadow-popover)" }}>
          <div className="border-b border-line px-1 pb-2">
            <p className="truncate text-[13px] text-ink">{userEmail}</p>
            <p className="truncate text-[12px] text-muted">{ROLE_LABEL[state.role]} · {state.tenant.name}</p>
          </div>
          <div className="flex items-center justify-between gap-2 border-b border-line px-1 py-2 text-[12px] leading-4 text-secondary">
            <span>Лицензия · {license.activeUnits} кв.</span>
            <span className="num font-medium text-ink">{license.annual.toLocaleString("ru-RU")} с.</span>
          </div>
          {apiBacked || live ? null : (
            <label className="mt-2 flex flex-col gap-1 px-1 text-[12px] text-secondary">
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
          {hasStats ? (
            <button type="button" onClick={() => { setProfileOpen(false); toggleStats(); }} className="mt-1 flex h-10 w-full items-center rounded-ctl px-2 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-subtle">
              {statsVisible ? "Скрыть итоги" : "Показать итоги"}
            </button>
          ) : null}
          {hint ? (
            <button type="button" onClick={() => { setProfileOpen(false); setHintOpen(true); }} className="mt-1 flex h-10 w-full items-center rounded-ctl px-2 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-subtle">
              Памятка по разделу
            </button>
          ) : null}
          <button type="button" onClick={() => { setProfileOpen(false); void refresh(); }} className="mt-1 flex h-10 w-full items-center rounded-ctl px-2 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-subtle">
            Обновить данные
          </button>
          {live && platformAdmin ? (
            <Link href="/crm/admin" onClick={() => setProfileOpen(false)} className="mt-1 flex h-10 w-full items-center rounded-ctl px-2 text-left text-[13px] text-ink transition-colors duration-100 hover:bg-subtle">
              Админ-панель Samad
            </Link>
          ) : null}
          <button type="button" onClick={() => setPasswordOpen(true)} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: "var(--r-ctl)" }}>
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
                style={{ borderRadius: "var(--r-ctl)" }}
              >
                Завершить другие входы
              </button>
              {sessionsNote ? <p className="mt-1 px-1 text-[12px] text-secondary">{sessionsNote}</p> : null}
            </>
          ) : null}
          {apiBacked || live ? null : (
            <button type="button" onClick={() => actions.reset()} className="mt-2 h-11 w-full border border-line text-[13px] text-ink transition-colors duration-100 hover:bg-canvas md:h-8" style={{ borderRadius: "var(--r-ctl)" }}>
              Сбросить демо
            </button>
          )}
          <button type="button" onClick={() => actions.logout()} className="mt-2 h-11 w-full text-[13px] text-secondary transition-colors duration-100 hover:bg-canvas hover:text-ink md:h-8" style={{ borderRadius: "var(--r-ctl)" }}>
            Выйти
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="erp-shell flex min-h-screen flex-col bg-canvas">
      <RouteWarmup hrefs={hrefs} />
      <a href="#workspace" className="skip-link">Перейти к содержимому</a>
      <div className="erp-backdrop fixed inset-0 z-30 bg-scrim md:hidden" data-open={menuOpen} onClick={() => setMenuOpen(false)} aria-hidden />

      {/* Телефон: полное меню в выдвижном ящике. На широком экране его заменяют левая колонка и вкладки. */}
      <aside
        ref={sidebarRef}
        id="workspace-navigation"
        aria-label="Навигация"
        data-open={menuOpen}
        className="erp-sidebar fixed inset-y-0 left-0 z-40 flex h-dvh shrink-0 flex-col border-r border-line bg-canvas print:hidden"
      >
        <div className="border-b border-line px-3 pb-3.5 pt-4">
          <div className="flex items-center justify-between gap-2">
            <Link href="/" prefetch={false} aria-label="Samad">
              <Wordmark size={24} />
            </Link>
            <button ref={closeMenuRef} type="button" onClick={() => setMenuOpen(false)} aria-label="Закрыть меню" className="shell-icon-button"><Icon name="x" size={18} aria-hidden /></button>
          </div>
          <div className="mt-4">
            <div className="flex items-center justify-between gap-2 text-[12px] font-medium leading-4 text-secondary">
              <label htmlFor="workspace-project-mobile">Жилой комплекс</label>
              <span className="num text-[12px] font-normal text-ink" title="Курс USD / TJS">{rateText}</span>
            </div>
            <Select id="workspace-project-mobile" className="mt-1.5" value={project} onChange={onProjectChange}>
              {projectOptions}
            </Select>
          </div>
          <div className="relative mt-3">
            <Icon name="magnifying-glass" size={13} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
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
              style={{ borderRadius: "var(--r-ctl)" }}
            />
          </div>
        </div>
        <nav aria-label="Разделы" className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-2 py-2">
          {!needle ? (
            <div className="mb-1">
              <Link href={base} prefetch={false} aria-current={path === base ? "page" : undefined} aria-label="Главная" title="Главная" className="erp-nav-link mb-0.5">
                <span className="flex min-w-0 items-center gap-2.5">
                  <NavIcon name="home" size={18} active={path === base} />
                  <span>Главная</span>
                </span>
              </Link>
              {quickItems.map(renderNavItem)}
              <div className="mb-2 mt-2 border-t border-line" aria-hidden />
            </div>
          ) : null}
          {navGroups.map((group) => {
            const collapsed = !needle && openGroup !== group.id;
            const activeGroup = group.items.some((item) => {
              const href = item.href.replace("/app", base);
              return path === href || path.startsWith(`${href}/`);
            });
            return (
              <div key={group.id} className="mb-2">
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={!collapsed}
                  aria-controls={`nav-group-${group.id}`}
                  className={`group/head flex h-8 w-full items-center justify-between rounded-ctl px-2.5 text-[13px] font-semibold transition-colors duration-100 hover:text-ink ${!needle && (!collapsed || activeGroup) ? "text-ink" : "text-muted"}`}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="truncate">{group.title}</span>
                    {collapsed && activeGroup ? <span className="h-1 w-1 shrink-0 bg-accent" aria-hidden /> : null}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {!needle ? <span className="num text-[12px] font-normal text-muted" aria-hidden>{group.items.length}</span> : null}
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
            <p className="px-2.5 py-2 text-[12px] text-muted">Раздел не найден. Попробуйте другое слово.</p>
          ) : null}
        </nav>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-1 flex-col" inert={menuOpen}>
        <header className="sticky top-0 z-20 flex h-14 shrink-0 items-center gap-2 border-b border-line bg-surface px-3 text-[13px] text-secondary print:hidden md:gap-2.5 md:px-5">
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
          <Link href="/" prefetch={false} aria-label="Samad" className="hidden shrink-0 md:block">
            <Wordmark size={24} />
          </Link>
          <span className="hidden h-5 w-px shrink-0 bg-line md:block" aria-hidden />
          <div className="hidden w-44 shrink-0 md:block lg:w-56">
            <Select size="sm" aria-label="Жилой комплекс" value={project} onChange={onProjectChange}>
              {projectOptions}
            </Select>
          </div>
          <span className="min-w-0 flex-1 truncate font-medium text-ink md:hidden">{activeModule?.title ?? "Главная"}</span>
          <span className="hidden min-w-0 flex-1 md:block" aria-hidden />
          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            aria-label="Найти раздел или запись"
            aria-haspopup="dialog"
            aria-expanded={paletteOpen}
            aria-keyshortcuts="Control+K Meta+K"
            title="Найти раздел или запись (Ctrl+K)"
            className="erp-search"
          >
            <Icon name="magnifying-glass" size={15} aria-hidden />
            <span className="erp-search-text">{isCrm ? "Поиск разделов и записей" : "Поиск разделов"}</span>
            <kbd className="erp-search-kbd">Ctrl K</kbd>
          </button>
          {canNotify ? (
            <Link
              href={`${base}/notifications`}
              prefetch={false}
              aria-label={`Уведомления${notifyHint ? `, ${notifyHint}` : ""}`}
              title={notifyHint ? `Уведомления · ${notifyHint}` : "Уведомления"}
              className="shell-icon-button relative"
            >
              <Icon name="bell" size={17} aria-hidden />
              {notifyBadge > 0 ? <span className="num absolute -right-0.5 -top-0.5 min-w-4 rounded-ctl bg-bad-bg px-1 text-center text-[12px] font-semibold leading-4 text-bad-ink">{notifyBadge > 99 ? "99+" : notifyBadge}</span> : null}
            </Link>
          ) : null}
          <ThemeToggle />
          {renderProfile("header")}
        </header>

        <div className="flex min-w-0 flex-1">
          <div className="erp-rail print:hidden">
            <nav ref={railNavRef} aria-label="Разделы" className="erp-rail-nav">
              {hubs.map((hub) => {
                const href = hubHref(hub);
                return (
                  <Link
                    key={hub.id}
                    href={href}
                    prefetch={false}
                    onMouseEnter={() => router.prefetch(href)}
                    onFocus={() => router.prefetch(href)}
                    aria-current={hub.id === activeHub?.id ? "true" : undefined}
                    title={hub.label}
                    className="erp-rail-link"
                  >
                    <NavIcon name={hub.icon} size={24} active={hub.id === activeHub?.id} />
                    <span>{hub.label}</span>
                  </Link>
                );
              })}
            </nav>
            <div className="erp-rail-bottom">
              {canRates ? (
                <Link href={`${base}/exchangerates`} prefetch={false} className="erp-rail-rate" title="Курс USD / TJS: открыть курсы валют">
                  {rateInner}
                </Link>
              ) : (
                <div className="erp-rail-rate" title="Курс USD / TJS">
                  {rateInner}
                </div>
              )}
              {renderProfile("rail")}
            </div>
          </div>

          <div className="min-w-0 flex-1">
            {tabs.length > 0 && activeHub ? (
              // key по входу: у другого набора вкладок отметка ставится заново, а не едет через чужие вкладки.
              <div key={activeHub.id} className="erp-subbar print:hidden">
                <nav ref={tabsNavRef} aria-label={activeHub.label} className="erp-tabs">
                  {tabs.map((item) => (
                    <Link
                      key={item.key}
                      href={item.href}
                      prefetch={false}
                      onMouseEnter={() => router.prefetch(item.href)}
                      onFocus={() => router.prefetch(item.href)}
                      aria-current={isHere(item) ? "page" : undefined}
                      aria-label={item.key === "notifications" && notifyHint ? `${item.title}, ${notifyHint}` : undefined}
                      className="erp-tab"
                    >
                      <span className="erp-steady" data-label={item.title}>{item.title}</span>
                      {item.key === "notifications" && unread > 0 ? <span className="num erp-count">{notifyBadge}</span> : null}
                    </Link>
                  ))}
                </nav>
              </div>
            ) : null}
            {hasStats && statsVisible ? (
              <div role="region" aria-label="Итоги раздела" className="erp-stats header-stats print:hidden">
                {stats.map((item, index) => (
                  <p key={`${item.label}-${index}`} className="flex items-baseline gap-1.5 whitespace-nowrap">
                    <span className="text-[12px] text-muted">{item.label}</span>
                    <span className={`num text-[13px] font-semibold ${STAT_TONE_CLASS[item.tone ?? "default"]}`}>{item.value}</span>
                  </p>
                ))}
              </div>
            ) : null}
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
            <main id="workspace" tabIndex={-1} className="px-4 py-5 outline-none md:px-7 md:py-6">
              <TableFitProvider>{children}</TableFitProvider>
            </main>
          </div>
        </div>
      </div>
      {passwordOpen ? <PasswordModal onClose={() => setPasswordOpen(false)} /> : null}
      <DoneToast text={doneNotice || null} />
      <SectionPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
        groups={paletteGroups}
        currentPath={path}
        search={isCrm ? apiSearch : undefined}
      />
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

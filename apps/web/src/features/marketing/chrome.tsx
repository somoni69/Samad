"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { telHref, whatsappHref } from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { SALES_PHONE } from "@/features/marketing/site-pieces";
import { Arrow, Icon } from "@/features/marketing/frame";
import { DotHorizon } from "@/features/marketing/dot-horizon";

/** Все страницы сайта: лист «Меню» и карта сайта в подвале. */
export const SITE_PAGES = [
  { href: "/developer", label: "Программа для застройщика", short: "Застройщику", group: "product" },
  { href: "/chessboard", label: "Шахматка продаж", short: "Шахматка", group: "product" },
  { href: "/analytics", label: "Аналитика и отчёты", short: "Аналитика", group: "product" },
  { href: "/buyer-portal", label: "Кабинет покупателя", short: "Кабинет покупателя", group: "product" },
  { href: "/installments", label: "Учёт рассрочки", short: "Рассрочка", group: "product" },
  { href: "/property-management", label: "Управляющей компании", short: "Управляющей компании", group: "company" },
  { href: "/region-tj", label: "Застройщику в Таджикистане", short: "Застройщику в Таджикистане", group: "company" },
  { href: "/about", label: "О нас", short: "О нас", group: "info" },
] as const;

/** На широком экране страницы «Продукта» стоят в шапке ссылками, рассрочка и остальные — в списке «Ещё». */
const IN_MORE: string[] = ["/installments"];
const HEADER_LINKS = SITE_PAGES.filter((page) => page.group === "product" && !IN_MORE.includes(page.href));
const HEADER_MORE = SITE_PAGES.filter((page) => page.group !== "product" || IN_MORE.includes(page.href));

/**
 * «Ещё» в шапке: список открывается нажатием (и наведением мыши), закрывается Escape, щелчком мимо
 * и переходом по ссылке. Фокус после Escape возвращается на кнопку.
 */
function HeaderMore({ pathname }: { pathname: string }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = HEADER_MORE.some((page) => page.href === pathname);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) return;
    const onDown = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="mkt-more"
      data-open={open}
      onMouseEnter={() => {
        if (window.matchMedia("(hover: hover)").matches) setOpen(true);
      }}
      onMouseLeave={() => {
        if (window.matchMedia("(hover: hover)").matches) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls="site-more"
        data-current={current || undefined}
        // С мышью список уже открыт наведением: нажатие его не закрывает. На касание — переключает.
        onClick={() => setOpen((value) => (window.matchMedia("(hover: hover)").matches ? true : !value))}
      >
        Ещё
        <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="m6 9 6 6 6-6" />
        </svg>
      </button>
      <div id="site-more" className="mkt-more-list" hidden={!open}>
        {HEADER_MORE.map((page) => (
          <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined} onClick={() => setOpen(false)}>
            {page.label}
          </Link>
        ))}
      </div>
    </div>
  );
}

const FOOTER_GROUPS = [
  { id: "product", label: "Продукт" },
  { id: "company", label: "Компаниям" },
  { id: "info", label: "Полезное" },
] as const;

/**
 * Шапка N9: логотип у левой кромки; справа телефон (широкий экран), «Меню» и одна кнопка «Оставить заявку».
 * Прозрачная над первым экраном, после 8px прокрутки — сплошной лист с волосяной линией.
 * «Меню» открывает лист со всеми страницами: Escape, «Закрыть» и переход по ссылке закрывают его,
 * страница под листом не прокручивается, фокус возвращается на кнопку «Меню».
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const next = window.scrollY > 8;
      setScrolled((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) {
      if (wasOpen.current) menuButton.current?.focus();
      wasOpen.current = false;
      return;
    }
    wasOpen.current = true;
    // Лист модальный: шапка, страница и подвал под ним становятся inert — Tab не уходит под лист.
    const sheet = document.getElementById("site-menu");
    const behind = sheet?.parentElement
      ? [...sheet.parentElement.children].filter((node): node is HTMLElement => node !== sheet && node instanceof HTMLElement && !node.inert)
      : [];
    behind.forEach((node) => {
      node.inert = true;
    });
    closeButton.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      behind.forEach((node) => {
        node.inert = false;
      });
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <>
      <header className="mkt-nav" data-scrolled={scrolled}>
        <div className="mkt-wrap flex h-full items-center justify-between gap-6">
          <Link href="/" aria-label="Samad — главная" className="inline-flex h-11 items-center">
            <Wordmark size={24} onDark />
          </Link>
          <nav aria-label="Разделы сайта" className="mkt-topnav mr-auto hidden lg:flex">
            {HEADER_LINKS.map((page) => (
              <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined}>
                {page.short}
              </Link>
            ))}
            <HeaderMore pathname={pathname} />
          </nav>
          <div className="mkt-nav-actions">
            <a href={telHref(SALES_PHONE)} className="mkt-nav-phone hidden xl:inline-flex">
              {SALES_PHONE}
            </a>
            <Link href="/crm/login" className="mkt-btn mkt-btn-quiet mkt-btn-sm hidden lg:inline-flex">
              Войти
            </Link>
            <button
              ref={menuButton}
              type="button"
              className="mkt-menu-btn lg:hidden"
              aria-expanded={open}
              aria-controls="site-menu"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <i aria-hidden />
              Меню
            </button>
            <Link href="/crm/contact" className="mkt-btn mkt-btn-solid mkt-btn-sm hidden sm:inline-flex">
              Оставить заявку
            </Link>
          </div>
        </div>
      </header>

      <div id="site-menu" className="mkt-sheet" data-open={open} role="dialog" aria-modal="true" aria-label="Разделы сайта" inert={!open}>
        <div className="mkt-wrap flex h-17 shrink-0 items-center justify-between gap-6">
          <Link href="/" aria-label="Samad — главная" className="inline-flex h-11 items-center" onClick={() => setOpen(false)}>
            <Wordmark size={24} onDark />
          </Link>
          <button ref={closeButton} type="button" className="mkt-menu-btn" onClick={() => setOpen(false)}>
            Закрыть
          </button>
        </div>
        <nav className="mkt-wrap mt-4 flex-1 pb-10 md:mt-8" aria-label="Разделы">
          <div className="mkt-sheet-nav">
            {SITE_PAGES.map((page) => (
              <Link
                key={page.href}
                href={page.href}
                className="mkt-sheet-link"
                aria-current={pathname === page.href ? "page" : undefined}
                onClick={() => setOpen(false)}
              >
                {page.label}
                <Arrow />
              </Link>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-3">
            <Link href="/crm/contact" className="mkt-btn mkt-btn-solid">
              Оставить заявку <Arrow />
            </Link>
            <Link href="/crm/login" className="mkt-btn mkt-btn-line">
              Войти в CRM
            </Link>
          </div>
          <div className="mt-8 flex flex-wrap items-center gap-x-6 gap-y-1 text-secondary">
            <a href={telHref(SALES_PHONE)} className="num inline-flex min-h-11 items-center text-[1.0625rem] text-ink">
              {SALES_PHONE}
            </a>
            <a href={whatsappHref(SALES_PHONE)} className="mkt-link">
              WhatsApp
            </a>
          </div>
        </nav>
      </div>
    </>
  );
}

/** Подвал Ft1: логотип-мачта и контакты, карта сайта в три колонки, служебная строка. */
export function SiteFooter() {
  return (
    <footer className="mkt-foot">
      <div className="mkt-wrap">
        <div className="mkt-foot-grid">
          <div className="mkt-foot-brand">
            <Link href="/" aria-label="Samad — главная" className="inline-flex min-h-11 items-center">
              <Wordmark size={22} onDark />
            </Link>
            <p>Продажи, касса и стройка.</p>
          </div>
          {FOOTER_GROUPS.map((group) => (
            <nav key={group.id} aria-label={group.label} className="mkt-foot-col">
              <p className="mkt-foot-label">{group.label}</p>
              <ul>
                {SITE_PAGES.filter((page) => page.group === group.id).map((page) => (
                  <li key={page.href}>
                    <Link href={page.href}>{page.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div className="mkt-foot-col">
            <p className="mkt-foot-label">Связаться</p>
            <ul>
              <li>
                <a href={telHref(SALES_PHONE)}>{SALES_PHONE}</a>
              </li>
              <li>
                <a href={whatsappHref(SALES_PHONE)}>WhatsApp</a>
              </li>
              <li>
                <Link href="/crm/contact">Оставить заявку</Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <DotHorizon className="mkt-foot-horizon" />
      <div className="mkt-wrap">
        <div className="mkt-foot-line">
          <span>© 2026 Samad · цифры на сайте учебные</span>
          <div className="flex flex-wrap items-center gap-x-6">
            <a href="https://www.webrand.tj/" className="mkt-foot-studio" aria-label="Продукт студии WeBrand">
              <span>Продукт</span>
              {/* eslint-disable-next-line @next/next/no-img-element -- маленький статичный логотип, оптимизатор не нужен */}
              <img src="/brand/webrand-logo.webp" alt="" width={85} height={18} loading="lazy" decoding="async" />
            </a>
            <TopButton />
          </div>
        </div>
      </div>
    </footer>
  );
}

/** «Наверх»: честный скролл к началу, плавный без reduced-motion. */
export function TopButton() {
  return (
    <button
      type="button"
      onClick={() =>
        window.scrollTo({
          top: 0,
          behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
        })
      }
    >
      Наверх
      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <path d="M12 19V5M6 11l6-6 6 6" />
      </svg>
    </button>
  );
}

/** Копирование телефона одним нажатием; состояние показывается и цветом, и галочкой. */
export function CopyPhone({ phone }: { phone: string }) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1800);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    const digits = phone.replace(/[^\d+]/g, "");
    try {
      await navigator.clipboard.writeText(digits);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  return (
    <button
      type="button"
      onClick={copy}
      data-copied={copied}
      aria-label={copied ? "Номер скопирован" : "Скопировать номер телефона"}
      className="mct-copy inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-[2px] border border-strong text-secondary hover:border-ink hover:text-ink md:h-10 md:w-10"
    >
      {copied ? (
        <span className="mct-copy-check inline-flex">
          <Icon name="check" size={15} />
        </span>
      ) : (
        <Icon name="copy" size={15} />
      )}
    </button>
  );
}

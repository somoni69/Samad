"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { telHref, whatsappHref } from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { SALES_PHONE, SITE_PAGES } from "./site";
import { ArrowRight, ChevronDown } from "./icons";

const IN_MORE: string[] = ["/installments"];
const HEADER_LINKS = SITE_PAGES.filter((page) => page.group === "product" && !IN_MORE.includes(page.href));
const HEADER_MORE = SITE_PAGES.filter((page) => page.group !== "product" || IN_MORE.includes(page.href));

/**
 * Подсветка пункта под курсором, как в NavBar из 21st.dev: одна плашка переезжает между ссылками,
 * а не загорается у каждой. Без framer-motion: позиция и ширина — CSS-переменные, переход — transition.
 */
function useSlidingPill() {
  const box = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number; on: boolean }>({ x: 0, w: 0, on: false });
  const moveTo = useCallback((el: HTMLElement | null) => {
    if (!el || !box.current) return;
    const outer = box.current.getBoundingClientRect();
    const rect = el.getBoundingClientRect();
    setPill({ x: rect.left - outer.left, w: rect.width, on: true });
  }, []);
  const hide = useCallback(() => setPill((prev) => ({ ...prev, on: false })), []);
  const style = { "--pill-x": `${pill.x}px`, "--pill-w": `${pill.w}px` } as CSSProperties;
  return { box, pill, style, moveTo, hide };
}

function HeaderMore({ pathname, onHover }: { pathname: string; onHover: (el: HTMLElement | null) => void }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const current = HEADER_MORE.some((page) => page.href === pathname);
  const hoverable = () => window.matchMedia("(hover: hover)").matches;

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
      className="lp-more"
      data-open={open}
      onMouseEnter={() => {
        onHover(button.current);
        if (hoverable()) setOpen(true);
      }}
      onMouseLeave={() => {
        if (hoverable()) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        className="lp-navlink"
        aria-expanded={open}
        aria-controls="lp-more-list"
        data-current={current || undefined}
        onFocus={() => onHover(button.current)}
        // С мышью список уже открыт наведением: нажатие его не закрывает. На касание — переключает.
        onClick={() => setOpen((value) => (hoverable() ? true : !value))}
      >
        Ещё
        <ChevronDown />
      </button>
      <div id="lp-more-list" className="lp-more-list" hidden={!open}>
        {HEADER_MORE.map((page) => (
          <Link key={page.href} href={page.href} aria-current={pathname === page.href ? "page" : undefined} onClick={() => setOpen(false)}>
            {page.label}
            <ArrowRight size={14} />
          </Link>
        ))}
      </div>
    </div>
  );
}

/**
 * Шапка: логотип, разделы (на широком экране), телефон, «Войти» и «Оставить заявку».
 * Над первым экраном — без фона, после прокрутки — белый лист с тонкой линией снизу.
 * На узком экране «Меню» открывает лист со всеми страницами: Escape, «Закрыть» и переход по ссылке закрывают его,
 * страница под листом не прокручивается и недоступна с клавиатуры, фокус возвращается на «Меню».
 */
export function LandingHeader() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const closeButton = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);
  const { box, pill, style, moveTo, hide } = useSlidingPill();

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
    const sheet = document.getElementById("lp-menu");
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
      <header className="lp-header" data-scrolled={scrolled}>
        <div className="lp-wrap lp-header-row">
          <Link href="/" aria-label="Samad — главная" className="lp-logo">
            <Wordmark size={22} />
          </Link>
          <nav aria-label="Разделы сайта" className="lp-topnav">
            <div ref={box} className="lp-topnav-links" style={style} data-pill={pill.on || undefined} onMouseLeave={hide}>
              <span className="lp-pill" aria-hidden />
              {HEADER_LINKS.map((page) => (
                <Link
                  key={page.href}
                  href={page.href}
                  className="lp-navlink"
                  aria-current={pathname === page.href ? "page" : undefined}
                  onMouseEnter={(event) => moveTo(event.currentTarget)}
                  onFocus={(event) => moveTo(event.currentTarget)}
                  onBlur={hide}
                >
                  {page.short}
                </Link>
              ))}
              <HeaderMore pathname={pathname} onHover={moveTo} />
            </div>
          </nav>
          <div className="lp-header-actions">
            <a href={telHref(SALES_PHONE)} className="lp-header-phone lp-mono">
              {SALES_PHONE}
            </a>
            <Link href="/crm/login" className="lp-btn lp-btn-ghost lp-btn-sm lp-only-wide">
              Войти
            </Link>
            <Link href="/crm/contact" className="lp-btn lp-btn-primary lp-btn-sm lp-only-sm">
              Оставить заявку
            </Link>
            <button
              ref={menuButton}
              type="button"
              className="lp-menu-btn"
              aria-expanded={open}
              aria-controls="lp-menu"
              aria-haspopup="dialog"
              onClick={() => setOpen(true)}
            >
              <span className="lp-burger" aria-hidden>
                <i />
                <i />
              </span>
              Меню
            </button>
          </div>
        </div>
      </header>

      <div id="lp-menu" className="lp-sheet" data-open={open} role="dialog" aria-modal="true" aria-label="Разделы сайта" inert={!open}>
        <div className="lp-wrap lp-header-row">
          <Link href="/" aria-label="Samad — главная" className="lp-logo" onClick={() => setOpen(false)}>
            <Wordmark size={22} />
          </Link>
          <button ref={closeButton} type="button" className="lp-menu-btn" onClick={() => setOpen(false)}>
            Закрыть
          </button>
        </div>
        <nav className="lp-wrap lp-sheet-body" aria-label="Разделы">
          <ul className="lp-sheet-list">
            <li>
              <Link href="/" aria-current={pathname === "/" ? "page" : undefined} onClick={() => setOpen(false)}>
                Главная
                <ArrowRight />
              </Link>
            </li>
            {SITE_PAGES.map((page) => (
              <li key={page.href}>
                <Link href={page.href} aria-current={pathname === page.href ? "page" : undefined} onClick={() => setOpen(false)}>
                  {page.label}
                  <ArrowRight />
                </Link>
              </li>
            ))}
          </ul>
          <div className="lp-sheet-actions">
            <Link href="/crm/contact" className="lp-btn lp-btn-primary">
              Оставить заявку
              <ArrowRight />
            </Link>
            <Link href="/crm/login" className="lp-btn lp-btn-ghost">
              Войти в CRM
            </Link>
          </div>
          <div className="lp-sheet-contacts">
            <a href={telHref(SALES_PHONE)} className="lp-mono">
              {SALES_PHONE}
            </a>
            <a href={whatsappHref(SALES_PHONE)}>WhatsApp</a>
          </div>
        </nav>
      </div>
    </>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { telHref, whatsappHref } from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { DEMO_PHONE, TELEGRAM_URL } from "@/features/marketing/demo-pieces";
import { Icon } from "@/features/marketing/frame";

export const NAV_LINKS = [
  { href: "/developer", label: "Застройщику" },
  { href: "/chessboard", label: "Шахматка" },
  { href: "/pricing", label: "Тариф" },
  { href: "/changelog", label: "Журнал" },
  { href: "/about", label: "О нас" },
] as const;

/**
 * Шапка лендинга: индикатор чтения (2px navy по нижней кромке, на композиторе),
 * активный пункт по маршруту, мобильное меню на grid-rows. Фон всегда непрозрачный.
 */
export function SiteHeader() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [lifted, setLifted] = useState(false);
  const progressRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let raf = 0;
    const update = () => {
      raf = 0;
      const max = document.documentElement.scrollHeight - window.innerHeight;
      const progress = max > 0 ? Math.min(1, window.scrollY / max) : 0;
      if (progressRef.current) progressRef.current.style.transform = `scaleX(${progress})`;
      const next = window.scrollY > 8;
      setLifted((prev) => (prev === next ? prev : next));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) cancelAnimationFrame(raf);
    };
  }, []);

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const mq = window.matchMedia("(min-width: 768px)");
    const onResize = () => {
      if (mq.matches) setOpen(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    mq.addEventListener("change", onResize);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
      mq.removeEventListener("change", onResize);
    };
  }, [open]);

  return (
    <header
      className={`sticky top-0 z-20 border-b border-line bg-surface ${lifted ? "shadow-[0_2px_10px_rgba(11,13,18,0.05)]" : ""}`}
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
        <Link href="/" aria-label="Samad" className="inline-flex h-11 shrink-0 items-center">
          <Wordmark size={24} />
        </Link>
        <nav className="no-bar hidden min-w-0 flex-1 items-center gap-5 overflow-x-auto text-[13px] text-secondary md:flex" aria-label="Разделы">
          {NAV_LINKS.map((link) => {
            const active = pathname === link.href;
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={`mct-link inline-flex h-11 shrink-0 items-center whitespace-nowrap transition-colors duration-[120ms] ease-out hover:text-ink ${
                  active ? "text-ink" : ""
                }`}
              >
                {link.label}
              </Link>
            );
          })}
        </nav>
        <a
          href={telHref(DEMO_PHONE)}
          className="num ml-auto hidden shrink-0 items-center text-[13px] text-ink transition-colors duration-[120ms] ease-out hover:text-navy lg:inline-flex"
        >
          {DEMO_PHONE}
        </a>
        <Link
          href="/app/today"
          className="wedom-press inline-flex h-11 items-center rounded-md bg-navy px-3.5 text-[13px] font-medium text-white hover:bg-navy-hover md:h-9 lg:ml-0"
        >
          Открыть демо
        </Link>
        <button
          type="button"
          aria-expanded={open}
          aria-controls="mct-menu"
          aria-label={open ? "Закрыть меню" : "Открыть меню"}
          onClick={() => setOpen((value) => !value)}
          className="inline-flex h-11 w-11 shrink-0 items-center justify-center text-ink md:hidden"
        >
          <span className="relative block h-4 w-4" aria-hidden>
            <span
              className={`absolute left-0 top-[3px] h-[2px] w-4 bg-ink transition-transform duration-[180ms] ease-out ${
                open ? "translate-y-[5px] rotate-45" : ""
              }`}
            />
            <span
              className={`absolute left-0 top-[13px] h-[2px] w-4 bg-ink transition-transform duration-[180ms] ease-out ${
                open ? "-translate-y-[5px] -rotate-45" : ""
              }`}
            />
          </span>
        </button>
      </div>
      <div className="mct-menu md:hidden" data-open={open} id="mct-menu">
        <nav className="flex-1 overflow-y-auto px-5" aria-label="Разделы">
          {NAV_LINKS.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={pathname === link.href ? "page" : undefined}
              className={`flex h-16 items-center border-b border-line text-[16px] transition-colors duration-[120ms] ease-out last:border-b-0 ${
                pathname === link.href ? "text-navy" : "text-secondary hover:text-ink"
              }`}
            >
              {link.label}
            </Link>
          ))}
          <p className="max-w-[34ch] pt-6 text-[12.5px] leading-6 text-muted">
            Демо заполнено тремя ЖК: вход по почте сотрудника, пароль не нужен.
          </p>
        </nav>
        <div className="border-t border-line px-5 pb-6 pt-4">
          <a href={telHref(DEMO_PHONE)} className="num inline-flex h-11 items-center text-[17px] font-medium text-ink">
            {DEMO_PHONE}
          </a>
          <div className="mt-2 flex flex-wrap gap-2">
            <a
              href={whatsappHref(DEMO_PHONE)}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-canvas px-3 text-[12.5px] text-secondary transition-colors duration-[120ms] ease-out hover:border-navy hover:bg-tint hover:text-navy"
            >
              <Icon name="chat" size={13} />
              WhatsApp
            </a>
            <a
              href={TELEGRAM_URL}
              className="inline-flex h-9 items-center gap-1.5 rounded-md border border-line bg-canvas px-3 text-[12.5px] text-secondary transition-colors duration-[120ms] ease-out hover:border-navy hover:bg-tint hover:text-navy"
            >
              <Icon name="send" size={13} />
              Telegram
            </a>
          </div>
          <Link
            href="/app/today"
            className="wedom-press mt-4 flex h-11 items-center justify-center rounded-md bg-navy text-[14px] font-medium text-white hover:bg-navy-hover"
          >
            Открыть демо
          </Link>
        </div>
      </div>
      <div ref={progressRef} className="mct-progress" aria-hidden />
    </header>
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
      className="inline-flex min-h-11 items-center gap-1.5 transition-colors duration-[120ms] ease-out hover:text-ink md:min-h-0"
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
      className="mct-copy inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md border border-line bg-canvas text-secondary hover:border-navy hover:text-navy"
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

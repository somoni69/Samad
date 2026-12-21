"use client";

import Link from "next/link";
import { telHref, whatsappHref } from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { SALES_PHONE, SITE_PAGES } from "./site";
import { ArrowUp } from "./icons";

const GROUPS = [
  { id: "product", label: "Продукт" },
  { id: "company", label: "Компаниям" },
  { id: "info", label: "Полезное" },
] as const;

/** Подвал: логотип и одна строка о продукте, карта сайта в три колонки, контакты, служебная строка. */
export function LandingFooter() {
  const toTop = () =>
    window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });

  return (
    <footer className="lp-footer">
      <div className="lp-wrap">
        <div className="lp-footer-grid">
          <div className="lp-footer-brand">
            <Link href="/" aria-label="Samad — главная" className="lp-logo">
              <Wordmark size={22} />
            </Link>
            <p>Продажи, касса и стройка застройщика в одной системе.</p>
          </div>
          {GROUPS.map((group) => (
            <nav key={group.id} aria-label={group.label} className="lp-footer-col">
              <p className="lp-footer-label">{group.label}</p>
              <ul>
                {SITE_PAGES.filter((page) => page.group === group.id).map((page) => (
                  <li key={page.href}>
                    <Link href={page.href}>{page.label}</Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
          <div className="lp-footer-col">
            <p className="lp-footer-label">Связаться</p>
            <ul>
              <li>
                <a href={telHref(SALES_PHONE)} className="lp-mono">
                  {SALES_PHONE}
                </a>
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
        <div className="lp-footer-line">
          <span>© 2026 Samad · цифры на сайте учебные</span>
          <div className="lp-footer-line-end">
            <Link href="/privacy" className="lp-top">
              Политика конфиденциальности
            </Link>
            <a href="https://www.webrand.tj/" className="lp-studio" aria-label="Продукт студии WeBrand">
              <span>Продукт</span>
              {/* eslint-disable-next-line @next/next/no-img-element -- маленький статичный логотип, оптимизатор не нужен */}
              <img src="/brand/webrand-logo.webp" alt="" width={85} height={18} loading="lazy" decoding="async" />
            </a>
            <button type="button" className="lp-top" onClick={toTop}>
              Наверх
              <ArrowUp />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}

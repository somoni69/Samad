import Link from "next/link";
import { telHref, whatsappHref } from "@wedom/shared";
import { Wordmark } from "@/components/brand/wordmark";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { DEMO_PHONE, TELEGRAM_URL } from "@/features/marketing/demo-pieces";
import { GRID_BG, Icon } from "@/features/marketing/frame";

const CONTACT_PILL =
  "inline-flex h-11 items-center gap-1.5 border border-line bg-canvas px-3 text-[12.5px] text-secondary transition-colors duration-[120ms] ease-out hover:border-navy hover:bg-tint hover:text-navy-hover md:h-8";

const WARM = [
  "/", "/developer", "/chessboard", "/pricing", "/pricing-details", "/changelog", "/about",
  "/installments", "/buyer-portal", "/property-management", "/region-tj",
  "/app/today", "/app/chess", "/app/contracts", "/app/cashbox", "/app/housing",
  "/app/client-portal", "/app/projects", "/app/modules", "/lk",
];

const LINKS = [
  { href: "/developer", label: "Застройщику" },
  { href: "/chessboard", label: "Шахматка" },
  { href: "/pricing", label: "Тариф" },
  { href: "/changelog", label: "Журнал" },
  { href: "/about", label: "О нас" },
];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mkt min-h-screen bg-canvas">
      <RouteWarmup hrefs={WARM} />
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
          <Link href="/" aria-label="Samad" className="inline-flex h-11 shrink-0 items-center">
            <Wordmark size={24} />
          </Link>
          <nav className="no-bar flex min-w-0 flex-1 items-center gap-5 overflow-x-auto text-[13px] text-secondary">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="inline-flex h-11 shrink-0 items-center whitespace-nowrap transition-colors duration-[120ms] ease-out hover:text-ink">
                {link.label}
              </Link>
            ))}
          </nav>
          <a
            href={telHref(DEMO_PHONE)}
            className="num ml-auto hidden shrink-0 items-center text-[13px] text-ink transition-colors duration-[120ms] ease-out hover:text-navy lg:inline-flex"
          >
            {DEMO_PHONE}
          </a>
          <Link href="/app/today" className="inline-flex h-11 items-center bg-navy px-3.5 text-[13px] font-medium text-white transition-colors duration-[120ms] ease-out hover:bg-navy-hover md:h-9 lg:ml-0" style={{ borderRadius: 6 }}>
            Открыть демо
          </Link>
        </div>
      </header>
      {children}
      <footer className="border-t border-line bg-surface" style={{ backgroundImage: GRID_BG }}>
        <div className="mx-auto max-w-6xl px-5 pt-11 md:pt-14">
          <div className="grid gap-9 lg:grid-cols-[1.5fr_repeat(3,minmax(0,1fr))] lg:gap-8">
            <div className="min-w-0">
              <Link href="/" aria-label="Samad" className="inline-flex h-11 items-center md:h-8">
                <Wordmark size={24} />
              </Link>
              <p className="mt-3 max-w-[42ch] text-[13px] leading-6 text-secondary">
                Весь дом на одних цифрах. Учёт застройщика: шахматка, рассрочка, касса в USD и TJS, склад и ЖКХ.
              </p>
              <div className="mt-6 text-[11px] font-medium uppercase tracking-[0.07em] text-muted">Связь</div>
              <a href={telHref(DEMO_PHONE)} className="num mt-2 inline-flex min-h-11 items-center text-[19px] font-medium text-ink transition-colors duration-[120ms] ease-out hover:text-navy md:min-h-0">
                {DEMO_PHONE}
              </a>
              <div className="mt-2.5 flex flex-wrap gap-2">
                <a href={whatsappHref(DEMO_PHONE)} className={CONTACT_PILL}>
                  <Icon name="chat" size={13} />
                  WhatsApp
                </a>
                <a href={TELEGRAM_URL} className={CONTACT_PILL}>
                  <Icon name="send" size={13} />
                  Telegram
                </a>
              </div>
            </div>
            <div className="grid min-w-0 grid-cols-2 gap-x-6 gap-y-9 sm:grid-cols-3 lg:col-span-3">
              {[
                { id: "product", label: "Продукт", links: [["/developer", "Программа для застройщика"], ["/chessboard", "Шахматка продаж"], ["/installments", "Учёт рассрочки"], ["/buyer-portal", "Кабинет покупателя"]] },
                { id: "company", label: "Компания", links: [["/property-management", "Управляющей компании"], ["/region-tj", "Застройщику в Таджикистане"], ["/pricing", "Тариф"], ["/pricing-details", "Разбор тарифа"]] },
                { id: "info", label: "Полезное", links: [["/changelog", "Журнал обновлений"], ["/about", "О нас"], ["/app/today", "Демо без регистрации"]] },
              ].map((group) => (
                <nav key={group.id} aria-label={group.label} className="min-w-0">
                  <div className="text-[11px] font-medium uppercase tracking-[0.07em] text-muted">{group.label}</div>
                  <ul className="mt-2">
                    {group.links.map(([href, label]) => (
                      <li key={href as string}>
                        <Link href={href as string} className="inline-flex h-11 items-center text-[13px] text-secondary transition-colors duration-[120ms] ease-out hover:text-navy md:h-[30px]">
                          {label as string}
                        </Link>
                      </li>
                    ))}
                  </ul>
                </nav>
              ))}
            </div>
          </div>
          <div className="mt-9 flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-t border-line py-4 text-[12px] text-muted">
            <span>© 2026 Samad · цифры в демо учебные</span>
            <div className="flex items-center gap-6">
              <a href="https://www.webrand.tj/" className="inline-flex min-h-11 items-center transition-colors duration-[120ms] ease-out hover:text-ink md:min-h-0">
                Студия WeBrand
              </a>
              <a href="#" className="inline-flex min-h-11 items-center gap-1.5 transition-colors duration-[120ms] ease-out hover:text-ink md:min-h-0">
                Наверх
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M12 19V5M6 11l6-6 6 6" />
                </svg>
              </a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}

import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { RouteWarmup } from "@/components/shell/route-warmup";

const WARM = ["/", "/developer", "/chessboard", "/pricing", "/pricing-details", "/changelog", "/about", "/installments", "/buyer-portal", "/property-management", "/region-tj", "/app/today"];

const LINKS = [
  { href: "/developer", label: "Застройщику" },
  { href: "/chessboard", label: "Шахматка" },
  { href: "/pricing", label: "Тариф" },
  { href: "/changelog", label: "Журнал" },
  { href: "/about", label: "О нас" },
];

export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <RouteWarmup hrefs={WARM} />
      <header className="sticky top-0 z-20 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-5">
          <Link href="/" aria-label="WeEstate" className="inline-flex h-11 shrink-0 items-center">
            <Wordmark size={24} />
          </Link>
          <nav className="flex min-w-0 flex-1 items-center gap-5 overflow-x-auto text-[13px] text-secondary">
            {LINKS.map((link) => (
              <Link key={link.href} href={link.href} className="inline-flex h-11 shrink-0 items-center whitespace-nowrap transition-colors duration-[120ms] ease-out hover:text-ink">
                {link.label}
              </Link>
            ))}
          </nav>
          <Link href="/app/today" className="ml-auto inline-flex h-11 items-center bg-navy px-3.5 text-[13px] font-medium text-white transition-colors duration-[120ms] ease-out hover:bg-navy-hover md:h-9" style={{ borderRadius: 6 }}>
            Открыть демо
          </Link>
        </div>
      </header>
      {children}
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto grid max-w-6xl gap-6 px-5 py-8 text-[13px] text-secondary md:grid-cols-4">
          <div>
            <Wordmark size={20} />
            <p className="mt-3 leading-5">Учёт застройщика: шахматка, рассрочка, касса в USD и TJS, склад и ЖКХ.</p>
            <a href="https://www.webrand.tj/" className="mt-2 inline-flex min-h-11 items-center text-ink transition-colors duration-[120ms] ease-out hover:text-navy md:min-h-0">
              Студия WeBrand
            </a>
          </div>
          <div className="flex flex-col md:gap-1 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:transition-colors [&_a]:duration-[120ms] [&_a]:ease-out hover:[&_a]:text-ink md:[&_a]:min-h-0">
            <Link href="/developer">Программа для застройщика</Link>
            <Link href="/chessboard">Шахматка продаж</Link>
            <Link href="/installments">Учёт рассрочки</Link>
            <Link href="/buyer-portal">Кабинет покупателя</Link>
          </div>
          <div className="flex flex-col md:gap-1 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:transition-colors [&_a]:duration-[120ms] [&_a]:ease-out hover:[&_a]:text-ink md:[&_a]:min-h-0">
            <Link href="/property-management">Управляющей компании</Link>
            <Link href="/region-tj">Застройщику в Таджикистане</Link>
            <Link href="/pricing">Тариф</Link>
            <Link href="/pricing-details">Разбор тарифа</Link>
          </div>
          <div className="flex flex-col md:gap-1 [&_a]:inline-flex [&_a]:min-h-11 [&_a]:items-center [&_a]:transition-colors [&_a]:duration-[120ms] [&_a]:ease-out hover:[&_a]:text-ink md:[&_a]:min-h-0">
            <Link href="/changelog">Журнал обновлений</Link>
            <Link href="/about">О нас</Link>
            <Link href="/app/today">Демо без регистрации</Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

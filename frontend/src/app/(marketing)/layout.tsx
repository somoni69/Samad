import "@/styles/landing-chess.css";
import "@/styles/landing-light.css";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { landingFonts } from "@/features/landing/fonts";
import { LandingFooter } from "@/features/landing/footer";
import { LandingHeader } from "@/features/landing/header";
import { RevealRoot } from "@/features/landing/reveal";

const WARM = [
  "/", "/developer", "/chessboard", "/about",
  "/installments", "/analytics", "/buyer-portal", "/property-management", "/region-tj",
  "/lk", "/crm/contact", "/crm/login",
];

/**
 * Лендинг «Светлый чертёж»: всегда светлый, свои шрифты и токены (landing-light.css) — CRM их не видит.
 * Светлые значения общих токенов заданы на .lp явно, поэтому тёмная тема системы посетителя сюда не проникает.
 */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={`lp ${landingFonts}`} data-theme="light" id="top">
      <RouteWarmup hrefs={WARM} />
      <RevealRoot />
      <a href="#main" className="lp-skip">
        Перейти к содержанию
      </a>
      <LandingHeader />
      {children}
      <LandingFooter />
    </div>
  );
}

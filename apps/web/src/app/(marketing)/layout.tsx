import "@/styles/landing-chess.css";
import { RouteWarmup } from "@/components/shell/route-warmup";
import { SiteFooter, SiteHeader } from "@/features/marketing/chrome";

const WARM = [
  "/", "/developer", "/chessboard", "/changelog", "/about",
  "/installments", "/analytics", "/buyer-portal", "/property-management", "/region-tj",
  "/lk", "/crm/contact", "/crm/login",
];

/** Лендинг всегда тёмный: корень несёт data-theme="dark", тёмные токены globals.css действуют на всё внутри. */
export default function MarketingLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="mkt" data-theme="dark" id="top">
      <RouteWarmup hrefs={WARM} />
      <SiteHeader />
      {children}
      <SiteFooter />
    </div>
  );
}

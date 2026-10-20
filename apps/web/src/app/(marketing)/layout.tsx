import { RouteWarmup } from "@/components/shell/route-warmup";
import { SiteFooter, SiteHeader } from "@/features/marketing/chrome";

const WARM = [
  "/", "/developer", "/chessboard", "/pricing", "/pricing-details", "/changelog", "/about",
  "/installments", "/buyer-portal", "/property-management", "/region-tj",
  "/app/today", "/app/chess", "/app/contracts", "/app/cashbox", "/app/housing",
  "/app/client-portal", "/app/projects", "/app/modules", "/lk",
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

import type { NextConfig } from "next";

// Qoder Sites hosts frozen static files only, so the hosted build must be a full export.
const staticExport = process.env.WEB_STATIC_EXPORT === "1";
// Отдельный каталог сборки для параллельного dev-сервера: он не должен делить .next
// с работающим `next start` — иначе инстансы затирают чанки друг друга.
const distDir = process.env.WEDOM_DIST_DIR || (staticExport ? ".next/static-build" : ".next");
// Хостинг с API на другом домене (Vercel + Railway): сайт сам пересылает /api/* на API_PROXY_URL, чтобы браузер
// видел API на своём домене. Иначе cookie сессии (SameSite=Lax, у админки Strict) не уйдёт в запросах к API.
// Пусто — пересылки нет (свой сервер с nginx, локальная разработка).
const apiProxyTarget = process.env.API_PROXY_URL?.trim().replace(/\/+$/, "") || "";

/**
 * Content-Security-Policy of every page. What it buys: a script that got onto a page cannot send data anywhere but
 * this site and its API, cannot load code from another site, and the pages cannot be framed or have their forms
 * pointed elsewhere. Inline scripts stay allowed: Next.js boots the page with them and the theme is set by one
 * before paint; closing that needs per-request nonces, which a statically built page cannot carry.
 */
function contentSecurityPolicy(): string {
  const dev = process.env.NODE_ENV !== "production";
  let api = "";
  try {
    api = new URL(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000/api").origin;
  } catch {
    // A relative or broken address: the API is then the same origin, which 'self' covers.
  }
  const rules = [
    "default-src 'self'",
    // React's development build evaluates code for fast refresh; the production build never does.
    `script-src 'self' 'unsafe-inline'${dev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    // Facade images and scans come from the API; previews and printed forms are data: and blob: addresses.
    `img-src 'self' data: blob: ${api}`.trim(),
    "font-src 'self' data:",
    `connect-src 'self' ${api}${dev ? " ws: wss:" : ""}`.trim(),
    "worker-src 'self' blob:",
    "media-src 'self' blob:",
    "object-src 'none'",
    "frame-src 'self' blob:",
    "frame-ancestors 'none'",
    "base-uri 'self'",
    "form-action 'self'",
  ];
  return rules.join("; ");
}

const nextConfig: NextConfig = {
  transpilePackages: ["@wedom/ui", "@wedom/shared"],
  poweredByHeader: false,
  devIndicators: { position: "bottom-left" },
  distDir,
  // A dev server may be running in this directory; the export must not share its .next cache.
  ...(staticExport ? { output: "export" as const, images: { unoptimized: true } } : {}),
  async rewrites() {
    if (staticExport || !apiProxyTarget) return [];
    return [{ source: "/api/:path*", destination: `${apiProxyTarget}/api/:path*` }];
  },
  // The built-in demo (/app, /demo) is gone: old links and bookmarks open the same section of the CRM.
  async redirects() {
    if (staticExport) return [];
    return [
      { source: "/app", destination: "/crm", permanent: false },
      { source: "/app/:path*", destination: "/crm/:path*", permanent: false },
      { source: "/demo", destination: "/crm", permanent: false },
      { source: "/demo/:path*", destination: "/crm/:path*", permanent: false },
      // Prices are discussed at a meeting, not on the site: old tariff links lead to the request form.
      { source: "/pricing", destination: "/crm/contact", permanent: false },
      { source: "/pricing-details", destination: "/crm/contact", permanent: false },
    ];
  },
  // The API already sends these; the pages must not stay behind (clickjacking, MIME sniffing).
  // Next marks prerendered pages with Cache-Control: s-maxage=31536000 — a shared cache (CDN, proxy)
  // would be told to keep the signed-in CRM and buyer cabinet for a year, so those zones force no-store.
  async headers() {
    if (staticExport) return [];
    const security = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
      { key: "Content-Security-Policy", value: contentSecurityPolicy() },
    ];
    const privateZone = [...security, { key: "Cache-Control", value: "private, no-store" }];
    return [
      { source: "/crm", headers: privateZone },
      { source: "/crm/:path*", headers: privateZone },
      { source: "/lk", headers: privateZone },
      { source: "/lk/:path*", headers: privateZone },
      { source: "/:path*", headers: security },
    ];
  },
};

export default nextConfig;

import type { NextConfig } from "next";

// Qoder Sites hosts frozen static files only, so the hosted build must be a full export.
const staticExport = process.env.WEB_STATIC_EXPORT === "1";
// Отдельный каталог сборки для параллельного dev-сервера: он не должен делить .next
// с работающим `next start` — иначе инстансы затирают чанки друг друга.
const distDir = process.env.WEDOM_DIST_DIR || (staticExport ? ".next/static-build" : ".next");

const nextConfig: NextConfig = {
  transpilePackages: ["@wedom/ui", "@wedom/shared"],
  poweredByHeader: false,
  devIndicators: { position: "bottom-left" },
  distDir,
  // A dev server may be running in this directory; the export must not share its .next cache.
  ...(staticExport ? { output: "export" as const, images: { unoptimized: true } } : {}),
  async rewrites() {
    if (staticExport) return [];
    return [{ source: "/demo", destination: "/app/today" }, { source: "/demo/:path*", destination: "/app/:path*" }];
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

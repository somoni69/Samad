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
};

export default nextConfig;

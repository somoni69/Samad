import type { NextConfig } from "next";

// Qoder Sites hosts frozen static files only, so the hosted build must be a full export.
const staticExport = process.env.WEB_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  transpilePackages: ["@wedom/ui", "@wedom/shared"],
  poweredByHeader: false,
  devIndicators: { position: "bottom-left" },
  // A dev server may be running in this directory; the export must not share its .next cache.
  ...(staticExport ? { output: "export" as const, distDir: ".next/static-build", images: { unoptimized: true } } : {}),
  async rewrites() {
    if (staticExport) return [];
    return [{ source: "/demo", destination: "/app/today" }, { source: "/demo/:path*", destination: "/app/:path*" }];
  },
};

export default nextConfig;

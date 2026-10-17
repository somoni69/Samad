import type { NextConfig } from "next";

// Qoder Sites hosts frozen static files only, so the hosted build must be a full export.
const staticExport = process.env.WEB_STATIC_EXPORT === "1";

const nextConfig: NextConfig = {
  transpilePackages: ["@wedom/ui", "@wedom/shared"],
  poweredByHeader: false,
  devIndicators: { position: "bottom-left" },
  ...(staticExport ? { output: "export" as const, images: { unoptimized: true } } : {}),
  async rewrites() {
    if (staticExport) return [];
    return [{ source: "/demo", destination: "/app/today" }, { source: "/demo/:path*", destination: "/app/:path*" }];
  },
};

export default nextConfig;

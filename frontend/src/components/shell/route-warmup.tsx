"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function RouteWarmup({ hrefs }: { hrefs: readonly string[] }) {
  const router = useRouter();

  useEffect(() => {
    // In dev every prefetch compiles the route on demand and saturates the main thread.
    if (process.env.NODE_ENV !== "production") return;
    // Каждый экран теперь отдельный маршрут со своим кодом: на «экономии трафика» и медленной сети не тянем ~200 КБ впрок.
    const link = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (link?.saveData || link?.effectiveType === "slow-2g" || link?.effectiveType === "2g") return;
    let index = 0;
    let handle = 0;
    const hasIdle = "requestIdleCallback" in window;
    const step = () => {
      if (document.hidden) {
        handle = window.setTimeout(step, 1000);
        return;
      }
      const href = hrefs[index];
      index += 1;
      if (href && href !== window.location.pathname) router.prefetch(href);
      if (index < hrefs.length) schedule();
    };
    const schedule = () => {
      handle = hasIdle ? window.requestIdleCallback(step, { timeout: 2000 }) : window.setTimeout(step, 400);
    };
    handle = window.setTimeout(step, 800);
    return () => {
      window.clearTimeout(handle);
      if (hasIdle) window.cancelIdleCallback(handle);
    };
  }, [hrefs, router]);

  return null;
}

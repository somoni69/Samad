"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

export function RouteWarmup({ hrefs }: { hrefs: readonly string[] }) {
  const router = useRouter();

  useEffect(() => {
    let index = 0;
    let timer = 0;
    const step = () => {
      const href = hrefs[index];
      index += 1;
      if (href && href !== window.location.pathname) router.prefetch(href);
      if (index < hrefs.length) timer = window.setTimeout(step, 280);
    };
    timer = window.setTimeout(step, 500);
    return () => window.clearTimeout(timer);
  }, [hrefs, router]);

  return null;
}

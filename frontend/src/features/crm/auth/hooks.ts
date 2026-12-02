"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { apiMe } from "@/lib/api-client";
import { safeCrmTarget } from "./session";

/** The post-sign-in destination from ?next=, limited to this CRM's own routes. */
export function useCrmTarget(): string {
  const params = useSearchParams();
  return safeCrmTarget(params.get("next"));
}

/** A live cookie session skips the forms: the person already belongs in the CRM. */
export function useRedirectIfSignedIn(target: string): void {
  const router = useRouter();

  useEffect(() => {
    let active = true;
    void apiMe()
      .then(() => {
        if (!active) return;
        router.replace(target);
        router.refresh();
      })
      .catch(() => {
        // No valid cookie: the form below is the correct screen.
      });
    return () => {
      active = false;
    };
  }, [router, target]);
}

/** Seconds left before a code can be requested again. */
export function useResendCountdown(seconds = 60) {
  const [deadline, setDeadline] = useState<number | null>(null);
  const [remaining, setRemaining] = useState(0);

  useEffect(() => {
    if (deadline === null) return;
    const update = () => {
      const left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(left);
      if (left === 0) setDeadline(null);
    };
    update();
    const timer = window.setInterval(update, 500);
    return () => window.clearInterval(timer);
  }, [deadline]);

  const start = useCallback(() => {
    setRemaining(seconds);
    setDeadline(Date.now() + seconds * 1000);
  }, [seconds]);

  const reset = useCallback(() => {
    setDeadline(null);
    setRemaining(0);
  }, []);

  return { remaining, start, reset };
}

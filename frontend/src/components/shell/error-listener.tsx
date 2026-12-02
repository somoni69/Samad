"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/**
 * error.tsx only sees crashes during rendering. A click handler or a promise that throws leaves the screen standing
 * with a button that did nothing, and nobody would know: those are reported from here. Renders nothing.
 */
export function ErrorListener() {
  useEffect(() => {
    const onError = (event: ErrorEvent) => {
      // Errors of scripts from other origins and of browser extensions arrive without an error object.
      if (event.error) void reportError(event.error, "обработчик");
    };
    const onRejection = (event: PromiseRejectionEvent) => {
      if (event.reason instanceof Error) void reportError(event.reason, "промис");
    };
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, []);
  return null;
}

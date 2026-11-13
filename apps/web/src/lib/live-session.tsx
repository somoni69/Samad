"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Button } from "@wedom/ui";
import { Wordmark } from "@/components/brand/wordmark";
import { apiMe, hasSession, isSessionError, reasonOf } from "@/lib/api-client";
import { activeSlice, hydrate, setLiveBase } from "@/lib/api-sync";
import { DataModeProvider } from "@/lib/data-mode";
import { setProfileLicence } from "@/lib/licence";
import { createLiveBase } from "@/lib/live-state";
import { getScope, setScope } from "@/lib/project-scope";

type Status = "checking" | "ready" | "error" | "unauthorized";

/**
 * Restores the httpOnly cookie session before any CRM screen mounts, then loads every domain
 * the role may read. Unauthenticated visitors are sent to the login screen; an unreachable API
 * shows a retry instead of pretending the company has no data.
 */
export function LiveSession({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const [status, setStatus] = useState<Status>("checking");
  const [message, setMessage] = useState("");
  const pathRef = useRef(pathname);
  pathRef.current = pathname;

  const load = useCallback(async () => {
    setStatus("checking");
    setMessage("");
    try {
      const profile = await apiMe();
      setProfileLicence(profile);
      setLiveBase(createLiveBase(profile));
      await hydrate(true, profile);
      if (!hasSession()) {
        setStatus("unauthorized");
        router.replace(`/crm/login?next=${encodeURIComponent(pathRef.current)}`);
        return;
      }
      // A complex picked in the demo must not silently filter the company's real projects.
      const scope = getScope();
      if (scope && !(activeSlice()?.projects ?? []).some((project) => project.id === scope)) setScope("");
      setStatus("ready");
    } catch (error) {
      if (isSessionError(error)) {
        setStatus("unauthorized");
        // pathRef.current, not the render-time pathname: the closure would keep the first section.
        router.replace(`/crm/login?next=${encodeURIComponent(pathRef.current)}`);
        return;
      }
      setStatus("error");
      setMessage(reasonOf(error));
    }
  }, [router]);

  // Hydrate once per page load: re-running on navigation unmounts ErpShell and resets sidebar scroll.
  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    const onEnded = () => router.replace("/crm/login");
    window.addEventListener("samad:session-ended", onEnded);
    return () => window.removeEventListener("samad:session-ended", onEnded);
  }, [router]);

  useEffect(() => () => setLiveBase(null), []);

  if (status === "ready") {
    return <DataModeProvider mode="live">{children}</DataModeProvider>;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-canvas px-5">
      <div className="w-full max-w-sm">
        <Wordmark size={28} />
        {status === "error" ? (
          <div className="mt-5 border border-line bg-surface p-5" style={{ borderRadius: "var(--r-ctl)", boxShadow: "var(--shadow-popover)" }} role="alert">
            <h1 className="font-display text-[18px] font-normal tracking-[-0.02em] text-ink">Сервер недоступен</h1>
            <p className="mt-2 text-[13px] leading-5 text-secondary">
              Не удалось открыть рабочее пространство компании. {message}
            </p>
            <Button variant="primary" className="mt-4 w-full" onClick={() => void load()}>
              Повторить
            </Button>
          </div>
        ) : (
          <p className="mt-4 text-[13px] text-secondary" role="status" aria-live="polite">
            {status === "unauthorized" ? "Перенаправляю на вход…" : "Открываю рабочее пространство…"}
          </p>
        )}
      </div>
    </div>
  );
}

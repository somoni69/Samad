"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button, Panel } from "@wedom/ui";
import { reportError } from "@/lib/report-error";

/** What Next.js hands to error.tsx. */
export interface ScreenErrorProps {
  error: Error & { digest?: string };
  reset: () => void;
}

/**
 * Shown instead of a screen that crashed while rendering. The shell around it (menu, search) keeps working, so the
 * user can go elsewhere; the data is on the server and is not lost. The crash is reported by itself, and the
 * reference number lets the user name it to support.
 */
export function ErrorScreen({ error, reset, homeHref, homeLabel = "На главную" }: ScreenErrorProps & { homeHref: string; homeLabel?: string }) {
  const [reference, setReference] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void reportError(error, "экран").then((value) => {
      if (alive) setReference(value);
    });
    return () => {
      alive = false;
    };
  }, [error]);

  return (
    <Panel className="mx-auto mt-6 max-w-xl p-5">
      <div role="alert">
        <h1 className="font-display text-[18px] font-normal tracking-[-0.02em] text-ink">Экран не открылся</h1>
        <p className="mt-2 text-[13px] leading-5 text-secondary">
          В этом разделе произошла ошибка. Введённые и сохранённые данные на месте: они хранятся на сервере. Попробуйте открыть раздел ещё раз
          или перейдите в другой.
        </p>
        {reference ? (
          <p className="mt-2 text-[12px] leading-4 text-muted">
            Мы уже получили сообщение об ошибке. Номер для поддержки: <span className="num select-all text-ink">{reference}</span>
          </p>
        ) : null}
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button variant="primary" onClick={reset}>
          Попробовать снова
        </Button>
        <Button onClick={() => window.location.reload()}>Обновить страницу</Button>
        <Link href={homeHref} className="inline-flex h-11 items-center px-3 text-[13px] text-accent underline-offset-2 hover:underline md:h-9">
          {homeLabel}
        </Link>
      </div>
    </Panel>
  );
}

/** An address that leads nowhere: a mistyped link or a section that was renamed. */
/** `inShell`: the workspace menu and search are on the page, so the text can point at them. */
export function NotFoundScreen({ homeHref, homeLabel = "На главную", inShell = false }: { homeHref: string; homeLabel?: string; inShell?: boolean }) {
  return (
    <Panel className="mx-auto mt-6 max-w-xl p-5">
      <h1 className="font-display text-[18px] font-normal tracking-[-0.02em] text-ink">Такой страницы нет</h1>
      <p className="mt-2 text-[13px] leading-5 text-secondary">
        {inShell
          ? "Адрес набран с ошибкой или раздел переехал. Откройте нужный раздел из меню слева или найдите его через поиск (Ctrl+K)."
          : "Адрес набран с ошибкой или страница переехала."}
      </p>
      <div className="mt-4">
        <Link href={homeHref} className="inline-flex h-11 items-center text-[13px] text-accent underline-offset-2 hover:underline md:h-9">
          {homeLabel}
        </Link>
      </div>
    </Panel>
  );
}

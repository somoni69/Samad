"use client";

import { useEffect } from "react";
import { reportError } from "@/lib/report-error";

/**
 * The last line of defence: the root layout itself crashed, so nothing of the site is on the page, not even its
 * styles. Plain markup with inline styles, because the stylesheet may be what failed to load.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    void reportError(error, "корень");
  }, [error]);

  return (
    <html lang="ru">
      <body style={{ margin: 0, fontFamily: "system-ui, sans-serif", background: "#f4f5f7", color: "#111315" }}>
        <main style={{ maxWidth: 520, margin: "0 auto", padding: "64px 16px" }} role="alert">
          <h1 style={{ fontSize: 20, fontWeight: 500, margin: 0 }}>Samad не открылся</h1>
          <p style={{ fontSize: 14, lineHeight: "22px", color: "#4b5158" }}>
            Произошла ошибка при загрузке. Сохранённые данные на месте: они хранятся на сервере. Обновите страницу; если не поможет, напишите
            в поддержку Samad.
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={reset} style={{ height: 40, padding: "0 16px", border: 0, borderRadius: 6, background: "#1f4fd8", color: "#fff", fontSize: 14, cursor: "pointer" }}>
              Попробовать снова
            </button>
            <button type="button" onClick={() => window.location.reload()} style={{ height: 40, padding: "0 16px", border: "1px solid #c9cdd3", borderRadius: 6, background: "#fff", color: "#111315", fontSize: 14, cursor: "pointer" }}>
              Обновить страницу
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}

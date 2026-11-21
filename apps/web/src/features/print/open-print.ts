import { API_URL, hasSession } from "@/lib/api-client";

/** Server-built form (PDF) behind a print button: GET /documents/:kind/:id. */
export interface PrintDocRef {
  kind: "contract" | "cash" | "payroll" | "receipt" | "requisition" | "invoice" | "payment" | "refund";
  id: string;
}

export function openPrint(title: string, bodyHtml: string, doc?: PrintDocRef) {
  const popup = window.open("", "_blank", "width=840,height=720");
  if (!popup) return;
  const signedIn = hasSession();
  if (!doc || !signedIn) {
    printHtml(popup, title, bodyHtml);
    return;
  }
  // With the API on, the PDF comes from the server. A refused export must not print the local form: that would bypass the server's right check.
  fetch(`${API_URL}/documents/${doc.kind}/${encodeURIComponent(doc.id)}?format=pdf`, { credentials: "include" })
    .then((response) => (response.status === 401 || response.status === 403 ? Promise.reject(new Error("denied")) : response.ok ? response.blob() : Promise.reject(new Error(String(response.status)))))
    .then((blob) => {
      popup.location.href = URL.createObjectURL(blob);
    })
    .catch((error: unknown) => {
      if (error instanceof Error && error.message === "denied") {
        printHtml(popup, title, "<p>Сервер отказал в выдаче этого документа. Обратитесь к руководителю.</p>");
        return;
      }
      printHtml(popup, title, bodyHtml);
    });
}

/**
 * Шрифты сайта живут в странице, а печатная форма открывается в новом окне: без переноса правил @font-face оно рисовало бы
 * документ запасным Segoe UI, а цифры — запасным моноширинным. Переносим только Golos Text с абсолютными адресами файлов.
 */
function golosFontFaces(): string {
  const rules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let list: CSSRuleList;
    try {
      list = sheet.cssRules;
    } catch {
      continue;
    }
    for (const rule of Array.from(list)) {
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const family = rule.style.getPropertyValue("font-family");
      if (!/Golos Text/.test(family) || /Fallback/.test(family)) continue;
      rules.push(rule.cssText.replace(/url\((["']?)([^)"']+)\1\)/g, (_all, _quote, href: string) => `url("${new URL(href, location.href).href}")`));
    }
  }
  return rules.join("\n");
}

function printHtml(popup: Window, title: string, bodyHtml: string) {
  popup.document.write(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  ${golosFontFaces()}
  body{margin:24px;color:oklch(0.23 0.01 70);font-family:"Golos Text","Segoe UI",sans-serif;font-size:13px;line-height:1.45}
  h1{font-size:18px;font-weight:600;letter-spacing:-0.015em;margin:0 0 8px}
  p{color:oklch(0.43 0.012 72)}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  th,td{border:1px solid oklch(0.905 0.008 80);padding:6px 8px;text-align:left}
  th{background:oklch(0.952 0.006 84);font-weight:600}
  .num{font-variant-numeric:tabular-nums lining-nums;white-space:nowrap}
  .right{text-align:right}
</style></head><body>${bodyHtml}</body></html>`);
  popup.document.close();
  popup.focus();
  // Печатаем, когда шрифт подгружен; если он не отозвался, ждём не дольше секунды.
  const ready = popup.document.fonts ? Promise.race([popup.document.fonts.ready, new Promise((resolve) => setTimeout(resolve, 1000))]) : Promise.resolve();
  void ready.then(() => popup.print());
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

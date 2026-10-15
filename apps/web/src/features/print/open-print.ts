export function openPrint(title: string, bodyHtml: string) {
  const popup = window.open("", "_blank", "noopener,noreferrer,width=840,height=720");
  if (!popup) return;
  popup.document.write(`<!DOCTYPE html><html lang="ru"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style>
  body{margin:24px;color:#0B0D12;font-family:Inter,Segoe UI,sans-serif;font-size:13px}
  h1{font-size:18px;font-weight:600;letter-spacing:-0.02em;margin:0 0 8px}
  p{color:#4B5565}
  table{width:100%;border-collapse:collapse;margin-top:12px}
  th,td{border:1px solid #E1E6EE;padding:6px 8px;text-align:left}
  th{background:#E8ECF3;font-weight:500}
  .num{font-family:ui-monospace,monospace;font-variant-numeric:tabular-nums}
  .right{text-align:right}
</style></head><body>${bodyHtml}</body></html>`);
  popup.document.close();
  popup.focus();
  popup.print();
}

export function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char] ?? char);
}

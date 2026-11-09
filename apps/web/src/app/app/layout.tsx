import { ErpShell } from "@/components/shell/erp-shell";
import "@/styles/workspace.css";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="erp-theme">
      <ErpShell>{children}</ErpShell>
    </div>
  );
}

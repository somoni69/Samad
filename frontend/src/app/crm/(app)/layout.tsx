import { ErpShell } from "@/components/shell/erp-shell";
import { LiveSession } from "@/lib/live-session";

export default function CrmLayout({ children }: { children: React.ReactNode }) {
  return (
    <LiveSession>
      <ErpShell>{children}</ErpShell>
    </LiveSession>
  );
}

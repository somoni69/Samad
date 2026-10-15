import { ErpShell } from "@/components/shell/erp-shell";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <ErpShell>{children}</ErpShell>;
}

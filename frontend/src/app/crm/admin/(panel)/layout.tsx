import { AdminShell } from "../admin-shell";

/** Every section of the admin panel lives in one shell; the sign-in page (/crm/admin/login) stays outside it. */
export default function AdminPanelLayout({ children }: { children: React.ReactNode }) {
  return <AdminShell>{children}</AdminShell>;
}

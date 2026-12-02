import type { Metadata } from "next";

export const metadata: Metadata = { title: "Журнал администраторов · Админ-панель" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

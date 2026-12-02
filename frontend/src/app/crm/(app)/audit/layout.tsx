import type { Metadata } from "next";

export const metadata: Metadata = { title: "Журнал действий" };

/** Страница клиентская, поэтому имя вкладки браузера задаёт этот layout. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

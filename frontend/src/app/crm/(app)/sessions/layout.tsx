import type { Metadata } from "next";

export const metadata: Metadata = { title: "Активные сессии" };

/** Страница клиентская, поэтому имя вкладки браузера задаёт этот layout. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

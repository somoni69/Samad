import type { Metadata } from "next";

export const metadata: Metadata = { title: "Связаться с менеджером" };

/** Страница клиентская, поэтому имя вкладки браузера задаёт этот layout. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

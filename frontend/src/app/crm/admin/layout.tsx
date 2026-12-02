import type { Metadata } from "next";

// absolute + template: иначе строка без шаблона обрывает «· Samad CRM» у вложенной страницы входа.
export const metadata: Metadata = { title: { absolute: "Админ-панель · Samad CRM", template: "%s · Samad CRM" } };

/** Страница клиентская, поэтому имя вкладки браузера задаёт этот layout. */
export default function Layout({ children }: { children: React.ReactNode }) {
  return children;
}

import { notFound } from "next/navigation";

/** Экраны CRM — отдельные маршруты рядом (<slug>/page.tsx). Сюда попадает только неизвестный адрес. */
export function generateStaticParams() {
  return [{ slug: ["_"] }];
}

export default function CrmUnknownScreen() {
  notFound();
}

import type { Metadata } from "next";
import { ContactPage } from "@/features/landing/contact";

export const metadata: Metadata = {
  title: "Оставить заявку",
  description: "Заявка на подключение Samad: менеджер позвонит, покажет систему на ваших объектах и подключит компанию.",
};

/** Форма заявки живёт в лендинге (шапка, подвал, светлый вид), адрес прежний — /crm/contact. */
export default function ContactRoute() {
  return <ContactPage />;
}

import { ContactManagerScreen } from "@/features/crm/auth/contact-form";

/**
 * Самостоятельной регистрации больше нет: компании подключают менеджеры Samad. Старые ссылки на /crm/register
 * ведут на ту же форму заявки, что и /crm/contact.
 */
export default function CrmRegisterPage() {
  return <ContactManagerScreen />;
}

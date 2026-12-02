import { NotFoundScreen } from "@/components/shell/error-screen";

/** Unknown /crm address: shown inside the shell, so the menu is right there. */
export default function CrmNotFound() {
  return <NotFoundScreen homeHref="/crm/today" homeLabel="На «Сегодня»" inShell />;
}

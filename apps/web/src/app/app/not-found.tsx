import { NotFoundScreen } from "@/components/shell/error-screen";

/** Unknown /app address: shown inside the shell, so the menu is right there. */
export default function AppNotFound() {
  return <NotFoundScreen homeHref="/app/today" homeLabel="На «Сегодня»" inShell />;
}

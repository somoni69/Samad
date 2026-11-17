"use client";

import { ErrorScreen, type ScreenErrorProps } from "@/components/shell/error-screen";

/** A CRM screen crashed while rendering: the shell stays, this takes the place of the screen. */
export default function CrmError(props: ScreenErrorProps) {
  return <ErrorScreen {...props} homeHref="/crm/today" homeLabel="На «Сегодня»" />;
}

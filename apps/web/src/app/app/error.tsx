"use client";

import { ErrorScreen, type ScreenErrorProps } from "@/components/shell/error-screen";

/** A demo-workspace screen crashed while rendering: the shell stays, this takes the place of the screen. */
export default function AppError(props: ScreenErrorProps) {
  return <ErrorScreen {...props} homeHref="/app/today" homeLabel="На «Сегодня»" />;
}

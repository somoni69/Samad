"use client";

import { ErrorScreen, type ScreenErrorProps } from "@/components/shell/error-screen";

/** Pages outside the workspace (site, sign-in, buyer cabinet): the same screen on a plain background. */
export default function RootError(props: ScreenErrorProps) {
  return (
    <main className="min-h-screen bg-canvas px-4 py-10">
      <ErrorScreen {...props} homeHref="/" />
    </main>
  );
}

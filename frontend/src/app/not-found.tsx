import type { Metadata } from "next";
import { NotFoundScreen } from "@/components/shell/error-screen";

export const metadata: Metadata = { title: "Страница не найдена" };

/** Any address the site does not have. */
export default function RootNotFound() {
  return (
    <main className="min-h-screen bg-canvas px-4 py-10">
      <NotFoundScreen homeHref="/" />
    </main>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";

export const metadata: Metadata = {
  title: "Кабинет покупателя",
};

export default function LkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas px-3 py-3 sm:px-5 sm:py-5">
      <div
        className="mx-auto flex min-h-[calc(100vh-1.5rem)] w-full min-w-0 max-w-6xl flex-col border border-line bg-surface sm:min-h-[calc(100vh-2.5rem)]"
        style={{ borderRadius: 6 }}
      >
        <header className="flex h-12 shrink-0 items-center gap-3 border-b border-line px-4 sm:px-5">
          <Link href="/" aria-label="WeEstate" className="shrink-0">
            <Wordmark size={22} />
          </Link>
          <div className="min-w-0 truncate text-[13px] text-secondary">Кабинет покупателя</div>
          <Link href="/" className="ml-auto shrink-0 text-[13px] text-secondary hover:text-ink">
            На сайт
          </Link>
        </header>
        <div className="min-w-0 px-4 py-5 sm:px-5">{children}</div>
      </div>
    </div>
  );
}

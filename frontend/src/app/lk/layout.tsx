import type { Metadata } from "next";
import Link from "next/link";
import { Wordmark } from "@/components/brand/wordmark";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const metadata: Metadata = {
  title: "Кабинет покупателя",
};

export default function LkLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-20 border-b border-line bg-canvas">
        <div className="mx-auto flex h-14 w-full max-w-6xl items-center gap-3 px-4 md:px-8">
          <Link href="/" aria-label="Samad — на сайт" className="inline-flex min-h-11 shrink-0 items-center">
            <Wordmark size={22} />
          </Link>
          <span aria-hidden className="h-4 w-px shrink-0 bg-strong" />
          <div className="min-w-0 truncate text-[13px] text-secondary">Кабинет покупателя</div>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <ThemeToggle />
            <Link href="/" className="inline-flex min-h-11 items-center px-2 text-[13px] text-secondary transition-colors duration-[120ms] hover:text-ink">
              На сайт
            </Link>
          </div>
        </div>
      </header>
      <div className="mx-auto w-full min-w-0 max-w-6xl px-4 py-6 md:px-8 md:py-10">{children}</div>
      <footer className="mx-auto flex w-full max-w-6xl flex-wrap gap-x-6 border-t border-line px-4 py-3 text-[13px] text-secondary md:px-8">
        <Link href="/privacy" className="inline-flex min-h-11 items-center transition-colors duration-[120ms] hover:text-ink">
          Политика конфиденциальности
        </Link>
        <Link href="/privacy#delete" className="inline-flex min-h-11 items-center transition-colors duration-[120ms] hover:text-ink">
          Удалить аккаунт
        </Link>
      </footer>
    </div>
  );
}

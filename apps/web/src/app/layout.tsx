import type { Metadata } from "next";
import { Golos_Text, Martian_Mono, Unbounded } from "next/font/google";
import { ErrorListener } from "@/components/shell/error-listener";
import { THEME_SCRIPT } from "@/lib/theme-script";
import "./globals.css";

// Три гарнитуры v2 «Проект»: Unbounded — заголовки, Golos Text — текст и интерфейс,
// Martian Mono (ширина 87.5) — деньги, даты, телефоны, номера квартир и договоров.
// Переменные --ff-* объявляются на <html>, чтобы токены :root (font-display, font-sans, .num) их видели.
const display = Unbounded({
  subsets: ["latin", "cyrillic"],
  variable: "--ff-display",
  display: "swap",
});

const body = Golos_Text({
  subsets: ["latin", "cyrillic"],
  variable: "--ff-body",
  display: "swap",
});

const figures = Martian_Mono({
  subsets: ["latin", "cyrillic"],
  axes: ["wdth"],
  variable: "--ff-num",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "Samad", template: "%s · Samad" },
  description: "Система учёта для застройщика. Весь дом на одних цифрах.",
  icons: { icon: "/icon.svg", apple: "/brand/samad-apple-icon.jpg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    // data-theme ставит скрипт ниже до гидрации, поэтому React не должен сверять этот атрибут.
    <html lang="ru" className={`${display.variable} ${body.variable} ${figures.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="antialiased">
        {children}
        <ErrorListener />
        <script
          dangerouslySetInnerHTML={{
            // Static hosts serve exact paths, so a deep link such as /pricing only resolves
            // when the home fallback document is redirected to the exported /pricing.html.
            __html: `(function(){var p=location.pathname;if(p==="/"||/\\.html$/.test(p))return;if(!document.querySelector("[data-wedom-home]"))return;location.replace(p+".html"+location.search+location.hash)})();`,
          }}
        />
      </body>
    </html>
  );
}

import type { Metadata } from "next";
import { Inter, JetBrains_Mono, Onest, Playfair_Display } from "next/font/google";
import "./globals.css";

const sans = Inter({
  subsets: ["latin", "cyrillic"],
  variable: "--font-inter",
  display: "swap",
});

// Лендинг живёт на Onest (тело) + Playfair Display (заголовки): /app остаётся на Inter.
const onest = Onest({
  subsets: ["latin", "cyrillic-ext", "cyrillic"],
  variable: "--font-onest",
  display: "swap",
});

const playfair = Playfair_Display({
  subsets: ["latin", "cyrillic"],
  style: ["normal", "italic"],
  variable: "--font-playfair",
  display: "swap",
});

const mono = JetBrains_Mono({
  subsets: ["latin", "cyrillic"],
  variable: "--font-jetbrains",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "WeEstate", template: "%s · WeEstate" },
  description: "Система учёта для застройщика. Весь дом на одних цифрах.",
  icons: { icon: "/icon.svg" },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ru">
      <body className={`${sans.variable} ${onest.variable} ${playfair.variable} ${mono.variable} antialiased`}>
        {children}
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

import type { Metadata } from "next";

export const metadata: Metadata = {
  // Absolute keeps the root layout's "%s · Samad" template from producing "CRM · Samad · Samad";
  // the template below still titles every deeper CRM page.
  title: { absolute: "CRM · Samad", template: "%s · Samad CRM" },
  description: "Рабочее пространство застройщика: шахматка, рассрочка, кассы и стройка в одном месте.",
  robots: { index: false, follow: false },
};

export default function CrmRootLayout({ children }: { children: React.ReactNode }) {
  return <div className="min-h-screen bg-canvas">{children}</div>;
}

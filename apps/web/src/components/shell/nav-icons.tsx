"use client";

/** Lucide-style 24px line icons for the menu, inline so there is no icon dependency. */
const PATHS: Record<string, string[]> = {
  home: ["M3 3h7v9H3z", "M14 3h7v5h-7z", "M14 12h7v9h-7z", "M3 16h7v5H3z"],
  notifications: ["M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9", "M10.3 21a1.94 1.94 0 0 0 3.4 0"],
  today: ["M3 6a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z", "M8 2v4", "M16 2v4", "M3 10h18", "M9 16l2 2 4-4"],
  leads: ["M22 3H2l8 9.46V19l4 2v-8.54z"],
  clients: ["M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2", "M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8", "M22 21v-2a4 4 0 0 0-3-3.87", "M16 3.13a4 4 0 0 1 0 7.75"],
  income: ["M2 7a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2z", "M2 10h20"],
  contracts: ["M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z", "M14 2v6h6", "M8 13h8", "M8 17h8"],
  twin: ["M4 21V8l5-3v16", "M9 21V3l7 4v14", "M16 21v-9l4 2v7", "M2 21h20"],
  chess: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"],
  "client-portal": ["M18 20a6 6 0 0 0-12 0", "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8"],
  warehouse: ["M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z", "M3.27 6.96 12 12.01l8.73-5.05", "M12 22.08V12"],
  requisitions: ["M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2", "M9 2h6v4H9z", "M9 12h6", "M9 16h6"],
  invoices: ["M4 2v20l3-2 3 2 3-2 3 2 3-2V2l-3 2-3-2-3 2-3-2z", "M8 8h8", "M8 12h8"],
  schedule: ["M3 5h8", "M7 12h10", "M11 19h10"],
  cashbox: ["M2 6h20v12H2z", "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6"],
  payroll: ["M3 7h18v12H3z", "M3 7l3-4h12l3 4", "M12 11v4"],
  receipts: ["M12 3v12", "M7 10l5 5 5-5", "M4 21h16"],
  expenses: ["M12 21V9", "M7 14l5-5 5 5", "M4 3h16"],
  assets: ["M3 21h18", "M5 21V7l7-4 7 4v14", "M9 9h1", "M14 9h1", "M9 13h1", "M14 13h1"],
  payables: ["M7 17L17 7", "M8 7h9v9"],
  debts: ["M17 7L7 17", "M16 17H7V8"],
  housing: ["M3 10l9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z", "M9 21v-7h6v7"],
  reports: ["M3 3v18h18", "M7 16v-5", "M12 16V7", "M17 16v-3"],
  projects: ["M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18z", "M10 6h4", "M10 10h4", "M10 14h4", "M10 18h4"],
  employees: ["M3 5h18v14H3z", "M8 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4", "M5 16a3 3 0 0 1 6 0", "M14 9h4", "M14 13h4"],
  counterparties: ["M3 7h18v13H3z", "M8 7V4h8v3", "M3 13h18"],
  accounts: ["M3 22h18", "M6 18v-7", "M10 18v-7", "M14 18v-7", "M18 18v-7", "M12 2l9 5H3z"],
  categories: ["M3 6a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"],
  users: ["M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"],
  exchangerates: ["M3 12a9 9 0 0 1 15-6.7L21 8", "M21 3v5h-5", "M21 12a9 9 0 0 1-15 6.7L3 16", "M3 21v-5h5"],
  sms: ["M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"],
  modules: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M3 14h7v7H3z", "M17.5 14v7", "M14 17.5h7"],
  rules: ["M4 21v-7", "M4 10V3", "M12 21v-9", "M12 8V3", "M20 21v-5", "M20 12V3", "M1 14h6", "M9 8h6", "M17 16h6"],
  assistant: ["M12 3l1.9 5.8L20 10l-6.1 1.9L12 18l-1.9-6.1L4 10l6.1-1.2z"],
  audit: ["M3 12a9 9 0 1 0 3-6.7L3 8", "M3 3v5h5", "M12 7v5l3 2"],
  company: ["M3 21h18", "M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16", "M15 9h2a2 2 0 0 1 2 2v10", "M9 7h2", "M9 11h2", "M9 15h2"],
  sessions: ["M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4", "M10 17l5-5-5-5", "M15 12H3"],
};

export function NavIcon({ name, size = 16 }: { name: string; size?: number }) {
  const paths = PATHS[name] ?? PATHS.home;
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden className="shrink-0">
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}

"use client";

import { createContext, useContext, type ReactNode } from "react";

export type DataMode = "demo" | "live";

const DataModeContext = createContext<DataMode>("demo");

/** /app renders the built-in demo, /crm renders only company data from the API. */
export function DataModeProvider({ mode, children }: { mode: DataMode; children: ReactNode }) {
  return <DataModeContext.Provider value={mode}>{children}</DataModeContext.Provider>;
}

export function useDataMode(): DataMode {
  return useContext(DataModeContext);
}

/** Keeps in-screen links inside the current module instead of jumping back to the demo. */
export function useAppHref(): (href: string) => string {
  const mode = useDataMode();
  return (href: string) => (mode === "live" && href.startsWith("/app") ? `/crm${href.slice("/app".length)}` : href);
}

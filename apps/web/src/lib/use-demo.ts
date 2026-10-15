"use client";

import { demoStore, type DemoState } from "@wedom/shared";
import { useSyncExternalStore } from "react";

export function useDemo(): DemoState {
  return useSyncExternalStore(demoStore.subscribe, demoStore.getState, demoStore.getState);
}

export function useDemoActions() {
  return demoStore;
}

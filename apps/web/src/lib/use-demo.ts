"use client";

import { demoStore, type DemoState } from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { activeSlice, sliceVersion, subscribeSlice, syncedStore } from "@/lib/api-sync";

let cache: { base: DemoState; version: number; value: DemoState } | null = null;

function subscribe(listener: () => void) {
  const offDemo = demoStore.subscribe(listener);
  const offSlice = subscribeSlice(listener);
  return () => {
    offDemo();
    offSlice();
  };
}

function getSnapshot(): DemoState {
  const base = demoStore.getState();
  const slice = activeSlice();
  if (!slice) return base;
  const version = sliceVersion();
  if (cache && cache.base === base && cache.version === version) return cache.value;
  const value = { ...base, ...slice };
  cache = { base, version, value };
  return value;
}

export function useDemo(): DemoState {
  return useSyncExternalStore(subscribe, getSnapshot, demoStore.getState);
}

export function useDemoActions() {
  return syncedStore;
}

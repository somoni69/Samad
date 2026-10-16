"use client";

import { demoStore, type DemoState } from "@wedom/shared";
import { useSyncExternalStore } from "react";
import { getScope, subscribeScope, scopeState } from "@/lib/project-scope";
import { activeSlice, sliceVersion, subscribeSlice, syncedStore } from "@/lib/api-sync";

let cache: { base: DemoState; version: number; scope: string; value: DemoState } | null = null;

function subscribe(listener: () => void) {
  const offDemo = demoStore.subscribe(listener);
  const offSlice = subscribeSlice(listener);
  const offScope = subscribeScope(listener);
  return () => {
    offDemo();
    offSlice();
    offScope();
  };
}

function getSnapshot(): DemoState {
  const base = demoStore.getState();
  const slice = activeSlice();
  const scope = getScope();
  if (!slice && !scope) return base;
  const version = slice ? sliceVersion() : -1;
  if (cache && cache.base === base && cache.version === version && cache.scope === scope) return cache.value;
  const value = scopeState(slice ? { ...base, ...slice } : base, scope);
  cache = { base, version, scope, value };
  return value;
}

export function useDemo(): DemoState {
  return useSyncExternalStore(subscribe, getSnapshot, demoStore.getState);
}

export function useDemoActions() {
  return syncedStore;
}

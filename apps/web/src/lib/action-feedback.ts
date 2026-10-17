"use client";

import { useSyncExternalStore } from "react";
import type { ActionResult } from "@wedom/shared";

// A write either reaches the database or comes back refused with a reason. The reason must not disappear:
// screens without their own inline error slot announce it here and the shell renders the banner.
let message: string | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

function publish(next: string | null) {
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
  if (message !== next) {
    message = next;
    for (const listener of listeners) listener();
  }
  if (next) timer = setTimeout(() => publish(null), 12_000);
}

export function subscribeActionMessage(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function actionMessage(): string | null {
  return message;
}

export function clearActionMessage() {
  publish(null);
}

/** Awaits a store write and surfaces a refusal; pass onError to show it inside the dialog instead. */
export async function run(result: Promise<ActionResult>, onError?: (reason: string) => void): Promise<ActionResult> {
  const value = await result;
  if (value.ok) publish(null);
  else if (onError) onError(value.reason);
  else publish(value.reason);
  return value;
}

export function useActionMessage(): string | null {
  return useSyncExternalStore(subscribeActionMessage, actionMessage, () => null);
}

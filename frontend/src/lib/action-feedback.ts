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

// Подтверждение успеха: короткая плашка «Ордер проведён». Отказ остаётся красным банером выше; здесь только «получилось».
let notice: string | null = null;
let noticeTimer: ReturnType<typeof setTimeout> | null = null;
const noticeListeners = new Set<() => void>();

function publishNotice(next: string | null) {
  if (noticeTimer) {
    clearTimeout(noticeTimer);
    noticeTimer = null;
  }
  if (notice !== next) {
    notice = next;
    for (const listener of noticeListeners) listener();
  }
  if (next) noticeTimer = setTimeout(() => publishNotice(null), 4_500);
}

export function announceDone(text: string) {
  publishNotice(text);
}

export function clearNotice() {
  publishNotice(null);
}

function subscribeNotice(listener: () => void) {
  noticeListeners.add(listener);
  return () => {
    noticeListeners.delete(listener);
  };
}

export function useActionNotice(): string | null {
  return useSyncExternalStore(subscribeNotice, () => notice, () => null);
}

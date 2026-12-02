"use client";

import { useSyncExternalStore } from "react";
import { THEME_KEY } from "@/lib/theme-script";

/**
 * Тема CRM, входа и кабинета покупателя: светлая, тёмная или как в системе.
 * Выбор хранится в localStorage["samad-theme"]; отсутствие записи значит «как в системе».
 * Атрибут html[data-theme] ставит THEME_SCRIPT (lib/theme-script.ts) в <head> до первой отрисовки (без «вспышки»),
 * дальше им управляют setThemeMode и подписка на смену системной темы.
 * Лендинг всегда тёмный: его корень сам несёт data-theme="dark".
 */

export type ThemeMode = "light" | "dark" | "system";
export type ResolvedTheme = "light" | "dark";

const listeners = new Set<() => void>();

function readMode(): ThemeMode {
  try {
    const value = window.localStorage.getItem(THEME_KEY);
    return value === "light" || value === "dark" ? value : "system";
  } catch {
    return "system";
  }
}

function systemDark() {
  return typeof window.matchMedia === "function" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolve(mode: ThemeMode): ResolvedTheme {
  if (mode === "system") return systemDark() ? "dark" : "light";
  return mode;
}

function apply(theme: ResolvedTheme) {
  document.documentElement.setAttribute("data-theme", theme);
}

function emit() {
  listeners.forEach((listener) => listener());
}

export function getThemeMode(): ThemeMode {
  return readMode();
}

/** Сохраняет выбор и сразу перекрашивает документ (синхронно — это нужно View Transitions). */
export function setThemeMode(mode: ThemeMode): void {
  try {
    if (mode === "system") window.localStorage.removeItem(THEME_KEY);
    else window.localStorage.setItem(THEME_KEY, mode);
  } catch {
    /* приватный режим: тема живёт до перезагрузки */
  }
  apply(resolve(mode));
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const media = window.matchMedia("(prefers-color-scheme: dark)");
  const onSystem = () => {
    if (readMode() !== "system") return;
    apply(resolve("system"));
    emit();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key !== null && event.key !== THEME_KEY) return;
    apply(resolve(readMode()));
    emit();
  };
  media.addEventListener("change", onSystem);
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    media.removeEventListener("change", onSystem);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot(): ResolvedTheme {
  return document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
}

/** Текущая тема документа. На сервере — светлая; после гидрации — настоящая. */
export function useResolvedTheme(): ResolvedTheme {
  return useSyncExternalStore(subscribe, snapshot, () => "light");
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, apiGet, apiPost, apiPut, hasSession, reasonOf } from "@/lib/api-client";

/** Small JSON documents (permissions, online payments, campaigns, links, task extras, scan metadata). API-backed with a token, browser storage otherwise. */
export type RecordKind = "permissions" | "online_payment" | "campaign" | "link" | "task_meta" | "client_scan" | "twin_mapping";

export interface RecordRow<T> {
  key: string;
  data: T;
  createdAt: string;
}

const EVENT = "wedom:records";

function readLocal<T>(kind: RecordKind): RecordRow<T>[] {
  try {
    return JSON.parse(window.localStorage.getItem(`wedom.rec.${kind}`) ?? "[]") as RecordRow<T>[];
  } catch {
    return [];
  }
}

import { useDataMode } from "@/lib/data-mode";
import { serverPermissions } from "@/lib/api-sync";

/**
 * Mirror of the server's kind→module table in `record-permission.guard.ts`: a document whose section this role
 * may not view would only answer 403, so it is not asked at all. Rights that are still unknown ask as before.
 */
const KIND_MODULE: Record<RecordKind, string> = {
  permissions: "users",
  online_payment: "income",
  campaign: "leads",
  link: "leads",
  task_meta: "today",
  client_scan: "clients",
  twin_mapping: "chess",
};

function kindReadable(kind: RecordKind): boolean {
  const rights = serverPermissions();
  if (!rights) return true;
  return rights[KIND_MODULE[kind]]?.includes("view") ?? false;
}

export function useRecords<T>(kind: RecordKind) {
  const live = useDataMode() === "live";
  const [items, setItems] = useState<RecordRow<T>[]>([]);
  const [ready, setReady] = useState(false);
  const [remote, setRemote] = useState(false);

  const reload = useCallback(async () => {
    // A session that may not read this kind lands in the same empty state as a 403, never in browser storage.
    const unreadable = hasSession() && !kindReadable(kind);
    if (!unreadable && hasSession()) {
      try {
        const rows = await apiGet<{ key: string; data: T; createdAt: string }[]>(`/records/${kind}`);
        setItems(rows.map((row) => ({ key: row.key, data: row.data, createdAt: row.createdAt })));
        setRemote(true);
        setReady(true);
        return;
      } catch {
        // The CRM never shows browser-storage leftovers as if they were company data.
        if (live) {
          setRemote(false);
          setItems([]);
          setReady(true);
          return;
        }
      }
    }
    if (live) {
      setRemote(false);
      setItems([]);
      setReady(true);
      return;
    }
    setRemote(false);
    setItems(readLocal<T>(kind));
    setReady(true);
  }, [kind, live]);

  useEffect(() => {
    void reload();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === kind) void reload();
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [kind, reload]);

  /** Creates a record (no key) or updates the one with this key. Throws with the server's reason on a refusal. */
  const save = useCallback(
    async (data: T, key?: string) => {
      if (remote) {
        if (key) await apiPut(`/records/${kind}/${encodeURIComponent(key)}`, { data });
        else await apiPost(`/records/${kind}`, { data });
      } else if (live) {
        throw new Error("Сервер недоступен: запись не сохранена.");
      } else {
        const list = readLocal<T>(kind);
        const id = key ?? `loc-${Date.now().toString(36)}`;
        const next = list.some((row) => row.key === id) ? list.map((row) => (row.key === id ? { ...row, data } : row)) : [...list, { key: id, data, createdAt: new Date().toISOString() }];
        window.localStorage.setItem(`wedom.rec.${kind}`, JSON.stringify(next));
      }
      window.dispatchEvent(new CustomEvent(EVENT, { detail: kind }));
    },
    [kind, remote, live],
  );

  return { items, ready, remote, save, reload };
}

/**
 * Uploads a file (png/jpeg/webp/pdf up to 1.5 MB) to the API scan storage; null without an API session.
 * `scope` decides which rights the file will need to be read back: a passport scan follows the clients
 * section, an attachment to a task follows the tasks one.
 */
export async function uploadScan(file: File, scope: "client" | "task" = "client"): Promise<{ name: string } | { error: string }> {
  if (!hasSession()) return { error: "Загрузка файлов работает при подключённом API." };
  if (file.size > 1_400_000) return { error: "Файл больше 1,4 МБ." };
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  try {
    return await apiPost<{ name: string }>("/files/scans", { dataUrl, scope });
  } catch (error) {
    return { error: reasonOf(error) };
  }
}

/** Authenticated download of a stored scan as an object URL. */
export async function scanObjectUrl(name: string): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/files/scans/${name}`, { credentials: "include" });
    if (!response.ok) return null;
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}

"use client";

import { useCallback, useEffect, useState } from "react";
import { API_URL, getToken } from "@/lib/api-client";

/** Small JSON documents (permissions, online payments, campaigns, links, task extras, scan metadata). API-backed with a token, browser storage otherwise. */
export type RecordKind = "permissions" | "online_payment" | "campaign" | "link" | "task_meta" | "client_scan";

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

async function call(method: string, path: string, body?: unknown): Promise<unknown> {
  const token = getToken();
  const response = await fetch(`${API_URL}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, ...(body ? { "Content-Type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) throw new Error(response.status === 403 ? "Недостаточно прав" : `Ошибка API ${response.status}`);
  return response.json();
}

export function useRecords<T>(kind: RecordKind) {
  const [items, setItems] = useState<RecordRow<T>[]>([]);
  const [ready, setReady] = useState(false);
  const [remote, setRemote] = useState(false);

  const reload = useCallback(async () => {
    if (getToken()) {
      try {
        const rows = (await call("GET", `/records/${kind}`)) as { key: string; data: T; createdAt: string }[];
        setItems(rows.map((row) => ({ key: row.key, data: row.data, createdAt: row.createdAt })));
        setRemote(true);
        setReady(true);
        return;
      } catch {
        /* falls back to browser storage */
      }
    }
    setRemote(false);
    setItems(readLocal<T>(kind));
    setReady(true);
  }, [kind]);

  useEffect(() => {
    void reload();
    const onChange = (event: Event) => {
      if ((event as CustomEvent<string>).detail === kind) void reload();
    };
    window.addEventListener(EVENT, onChange);
    return () => window.removeEventListener(EVENT, onChange);
  }, [kind, reload]);

  /** Creates a record (no key) or updates the one with this key. Throws with a readable message on a server refusal. */
  const save = useCallback(
    async (data: T, key?: string) => {
      if (remote) {
        await call(key ? "PUT" : "POST", key ? `/records/${kind}/${encodeURIComponent(key)}` : `/records/${kind}`, { data });
      } else {
        const list = readLocal<T>(kind);
        const id = key ?? `loc-${Date.now().toString(36)}`;
        const next = list.some((row) => row.key === id) ? list.map((row) => (row.key === id ? { ...row, data } : row)) : [...list, { key: id, data, createdAt: new Date().toISOString() }];
        window.localStorage.setItem(`wedom.rec.${kind}`, JSON.stringify(next));
      }
      window.dispatchEvent(new CustomEvent(EVENT, { detail: kind }));
    },
    [kind, remote],
  );

  return { items, ready, remote, save, reload };
}

/** Uploads a file (png/jpeg/webp/pdf up to 1.5 MB) to the API scan storage; null without an API session. */
export async function uploadScan(file: File): Promise<{ name: string } | { error: string }> {
  if (!getToken()) return { error: "Загрузка файлов работает при подключённом API." };
  if (file.size > 1_400_000) return { error: "Файл больше 1,4 МБ." };
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
  try {
    const result = (await call("POST", "/files/scans", { dataUrl })) as { name: string };
    return { name: result.name };
  } catch {
    return { error: "Формат не подходит: нужны PNG, JPEG, WebP или PDF." };
  }
}

/** Authenticated download of a stored scan as an object URL. */
export async function scanObjectUrl(name: string): Promise<string | null> {
  try {
    const response = await fetch(`${API_URL}/files/scans/${name}`, { headers: { Authorization: `Bearer ${getToken()}` } });
    if (!response.ok) return null;
    return URL.createObjectURL(await response.blob());
  } catch {
    return null;
  }
}

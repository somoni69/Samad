"use client";

import { useEffect, useRef, useState } from "react";
import { setScope } from "@/lib/project-scope";
import { useDataMode } from "@/lib/data-mode";

/**
 * Ctrl+K hands a found record to its screen through the URL: /crm/clients?find=Иванов, and for one flat also
 * /crm/chess?find=15/4&project=…&block=…, because that screen shows a single ЖК and блок at a time.
 * The palette fires this event just before it navigates, so a screen that is already open re-filters without
 * a remount; a screen that mounts reads the same values straight from the address.
 */
const JUMP_EVENT = "wedom:find";

export interface Jump {
  find: string;
  projectId: string;
  blockId: string;
  /** Row id of a record the screen can open as a card, when the hit was such a record. */
  cardId: string;
}

const NO_JUMP: Jump = { find: "", projectId: "", blockId: "", cardId: "" };

function parseQuery(query: string): Jump {
  const params = new URLSearchParams(query);
  return {
    find: params.get("find") ?? "",
    projectId: params.get("project") ?? "",
    blockId: params.get("block") ?? "",
    cardId: params.get("card") ?? "",
  };
}

function fromLocation(): Jump {
  return parseQuery(window.location.search);
}

/** Live mode only: the demo never receives a jump, so /app screens keep their own filters and selectors. */
export function useJump(): Jump {
  const mode = useDataMode();
  const [jump, setJump] = useState<Jump>(NO_JUMP);

  useEffect(() => {
    if (mode !== "live") return;
    // Закреплённый в сайдбаре ЖК сужает все разделы: запись из другого комплекса исчезла бы со списка, хотя
    // палитра её нашла. Переход, который привязан к ЖК (помещение, блок), переставляет закрепление на него,
    // любой другой — снимает.
    const widen = (next: Jump) => {
      if (next.find) setScope(next.projectId);
      return next;
    };
    setJump(widen(fromLocation()));
    const onJump = (event: Event) => {
      const href = (event as CustomEvent<{ href?: string }>).detail?.href;
      setJump(widen(href ? parseQuery(new URL(href, window.location.origin).search) : fromLocation()));
    };
    const onPop = () => setJump(widen(fromLocation()));
    window.addEventListener(JUMP_EVENT, onJump);
    window.addEventListener("popstate", onPop);
    return () => {
      window.removeEventListener(JUMP_EVENT, onJump);
      window.removeEventListener("popstate", onPop);
    };
  }, [mode]);

  return mode === "live" ? jump : NO_JUMP;
}

export function useFindTerm(): string {
  return useJump().find;
}

export function announceJump(href: string): void {
  window.dispatchEvent(new CustomEvent(JUMP_EVENT, { detail: { href } }));
}

/**
 * Применить переход один раз на каждое событие. Экран держит список в состоянии и перерисовывает его часто, а
 * карточку, которую человек уже закрыл, никто не должен открывать снова: поэтому сравнение по ссылке на объект,
 * а не поdeps-массиву с данными списка.
 */
export function useJumpApply(apply: (jump: Jump) => void): void {
  const jump = useJump();
  const seen = useRef<Jump | null>(null);
  useEffect(() => {
    if (seen.current === jump) return;
    seen.current = jump;
    apply(jump);
  });
}

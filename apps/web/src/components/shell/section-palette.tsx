"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CornerDownLeft, Search, X } from "lucide-react";
import type { ModuleDef } from "@wedom/shared";
import { Modal } from "@wedom/ui";
import { NavIcon } from "./nav-icons";

export interface PaletteGroup {
  id: string;
  title: string;
  items: ModuleDef[];
}

export function SectionPalette({
  open,
  onClose,
  groups,
  currentPath,
}: {
  open: boolean;
  onClose: () => void;
  groups: PaletteGroup[];
  currentPath: string;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const needle = query.trim().toLowerCase();
  const filtered = groups
    .map((group) => ({
      ...group,
      items:
        !needle || group.title.toLowerCase().includes(needle)
          ? group.items
          : group.items.filter((item) => item.title.toLowerCase().includes(needle)),
    }))
    .filter((group) => group.items.length > 0);
  const flat = filtered.flatMap((group) => group.items);
  const safeActive = flat.length ? Math.min(active, flat.length - 1) : -1;
  const activeItem = safeActive >= 0 ? flat[safeActive] : undefined;
  const activeKey = activeItem?.key;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !activeKey) return;
    document.getElementById(`palette-item-${activeKey}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeKey]);

  function choose(item: ModuleDef) {
    onClose();
    router.push(item.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (flat.length) setActive((value) => (Math.min(value, flat.length - 1) + 1) % flat.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (flat.length) setActive((value) => (Math.max(value, 0) - 1 + flat.length) % flat.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (activeItem) choose(activeItem);
    }
  }

  return (
    <Modal
      open={open}
      title="Найти раздел"
      onClose={onClose}
      footer={
        <div className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted">
          <span>↑ ↓ выбрать</span>
          <span>Enter открыть</span>
          <span>Esc закрыть</span>
        </div>
      }
    >
      <div className="flex flex-col">
        <div className="relative">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded="true"
            aria-controls="section-palette-list"
            aria-autocomplete="list"
            aria-activedescendant={activeItem ? `palette-item-${activeItem.key}` : undefined}
            aria-label="Поиск раздела"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder="Название раздела или группы…"
            className="h-10 w-full border border-field bg-surface pl-9 pr-9 text-[14px] text-ink placeholder:text-muted focus-visible:border-navy focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-navy"
            style={{ borderRadius: 2 }}
          />
          {query ? (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActive(0);
                inputRef.current?.focus();
              }}
              aria-label="Очистить поиск"
              className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-[2px] text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
            >
              <X size={14} aria-hidden />
            </button>
          ) : null}
        </div>
        <div id="section-palette-list" role="listbox" aria-label="Разделы" className="mt-2 max-h-[min(52vh,440px)] overflow-y-auto overscroll-contain">
          {filtered.length === 0 ? (
            <p className="px-2 py-8 text-center text-[13px] leading-5 text-secondary">Раздел не найден. Попробуйте другое слово.</p>
          ) : (
            filtered.map((group) => (
              <div key={group.id} role="group" aria-labelledby={`palette-group-${group.id}`} className="py-1">
                <div id={`palette-group-${group.id}`} className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-surface px-2 pb-1 pt-1.5 text-[11px] font-semibold text-muted">
                  <span>{group.title}</span>
                  {needle ? null : <span className="num text-[10px] font-normal" aria-hidden>{group.items.length}</span>}
                </div>
                {group.items.map((item) => {
                  const index = flat.indexOf(item);
                  const isActive = index === safeActive;
                  // Home is only current on the exact base route; every other section also matches its children.
                  const isCurrent = item.key === "home" ? currentPath === item.href : currentPath === item.href || currentPath.startsWith(`${item.href}/`);
                  return (
                    <button
                      key={item.key}
                      id={`palette-item-${item.key}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      tabIndex={-1}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose(item)}
                      className={`flex h-10 w-full items-center gap-2.5 rounded-[2px] px-2 text-left text-[13px] transition-colors duration-100 ${isActive ? "bg-subtle text-ink" : "text-ink hover:bg-subtle"}`}
                    >
                      <span className={isCurrent ? "text-accent-ink" : "text-muted"}>
                        <NavIcon name={item.key} size={16} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      {isCurrent ? (
                        <span className="shrink-0 text-[10px] text-muted">сейчас</span>
                      ) : isActive ? (
                        <CornerDownLeft size={14} className="shrink-0 text-muted" aria-hidden />
                      ) : null}
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
}

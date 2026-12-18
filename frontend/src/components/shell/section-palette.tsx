"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icons/icon";
import type { ModuleDef } from "@wedom/shared";
import { Modal } from "@wedom/ui";
import { announceJump } from "@/lib/find-param";
import type { SearchGroup } from "@/lib/search";
import { NavIcon } from "./nav-icons";

export interface PaletteGroup {
  id: string;
  title: string;
  items: ModuleDef[];
}

/** A row is either a found record or a section; one arrow-key list covers both. */
type PaletteRow =
  | {
      kind: "record";
      rowId: string;
      module: string;
      title: string;
      subtitle: string;
      href: string;
      find: string;
      card?: string;
      groupLabel: string;
      groupTruncated: boolean;
      scope?: { projectId: string; blockId?: string };
    }
  | { kind: "section"; rowId: string; item: ModuleDef };

type RecordRow = Extract<PaletteRow, { kind: "record" }>;

const MIN_TERM = 2;
const DEBOUNCE_MS = 250;

export function SectionPalette({
  open,
  onClose,
  groups,
  currentPath,
  search,
}: {
  open: boolean;
  onClose: () => void;
  groups: PaletteGroup[];
  currentPath: string;
  /** Record search over the API; without it the palette is a section list. */
  search?: (term: string) => Promise<SearchGroup[]>;
}) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const [hits, setHits] = useState<SearchGroup[]>([]);
  const [searching, setSearching] = useState(false);
  // Слово, по которому поиск записей уже ответил: до ответа пустое состояние не показывается.
  const [doneTerm, setDoneTerm] = useState("");
  const [searchFailed, setSearchFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  // Responses arrive out of order while the user types: only the newest term may paint the list.
  const requestId = useRef(0);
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

  // A record is only useful if its section is reachable for this user, so hits reuse the section list.
  // The lookup must use every visible section: the typed term is a person's name, not a section title.
  const sectionByKey = new Map(groups.flatMap((group) => group.items).map((item) => [item.key, item]));
  const recordRows: RecordRow[] = needle.length >= MIN_TERM && search
    ? hits.flatMap((group) => {
        const section = sectionByKey.get(group.module);
        if (!section) return [];
        return group.items.map((item) => ({
          kind: "record" as const,
          rowId: `record-${group.module}-${item.id}`,
          module: group.module,
          title: item.title,
          subtitle: item.subtitle,
          href: section.href,
          // A place opens as it is; a record is looked for by the text the screen really filters on.
          find: item.filter ?? item.title,
          card: item.openId,
          groupLabel: group.label,
          groupTruncated: group.truncated === true,
          scope: item.scope,
        }));
      })
    : [];
  const sectionRows: PaletteRow[] = filtered.flatMap((group) => group.items.map((item) => ({ kind: "section" as const, rowId: `section-${item.key}`, item })));
  const rows = [...recordRows, ...sectionRows];
  const safeActive = rows.length ? Math.min(active, rows.length - 1) : -1;
  const activeRow = safeActive >= 0 ? rows[safeActive] : undefined;
  const activeRowId = activeRow?.rowId;

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActive(0);
    setHits([]);
    setSearching(false);
    setSearchFailed(false);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 0);
    return () => window.clearTimeout(timer);
  }, [open]);

  useEffect(() => {
    if (!open || !search) {
      setSearching(false);
      return;
    }
    const term = query.trim();
    if (term.length < MIN_TERM) {
      requestId.current += 1;
      setHits([]);
      setSearching(false);
      setSearchFailed(false);
      return;
    }
    const id = ++requestId.current;
    setSearching(true);
    const timer = window.setTimeout(() => {
      search(term)
        .then((groups) => {
          if (requestId.current !== id) return;
          setHits(groups);
          setSearchFailed(false);
        })
        .catch(() => {
          if (requestId.current !== id) return;
          setHits([]);
          setSearchFailed(true);
        })
        .finally(() => {
          if (requestId.current !== id) return;
          setSearching(false);
          setDoneTerm(term);
        });
    }, DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [open, query, search]);

  useEffect(() => {
    if (!open || !activeRowId) return;
    document.getElementById(`palette-item-${activeRowId}`)?.scrollIntoView({ block: "nearest" });
  }, [open, activeRowId]);

  function choose(row: PaletteRow) {
    onClose();
    if (row.kind === "record") {
      const params = new URLSearchParams();
      if (row.find) params.set("find", row.find);
      if (row.card) params.set("card", row.card);
      if (row.scope) {
        params.set("project", row.scope.projectId);
        if (row.scope.blockId) params.set("block", row.scope.blockId);
      }
      const query = params.toString();
      const target = query ? `${row.href}?${query}` : row.href;
      announceJump(target);
      router.push(target);
      return;
    }
    router.push(row.item.href);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (rows.length) setActive((value) => (Math.min(value, rows.length - 1) + 1) % rows.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      if (rows.length) setActive((value) => (Math.max(value, 0) - 1 + rows.length) % rows.length);
    } else if (event.key === "Enter") {
      event.preventDefault();
      if (activeRow) choose(activeRow);
    }
  }

  const groupedHits = recordRows.reduce<Array<{ label: string; rows: typeof recordRows; truncated: boolean }>>((acc, row) => {
    const last = acc[acc.length - 1];
    if (last && last.label === row.groupLabel) last.rows.push(row);
    else acc.push({ label: row.groupLabel, rows: [row], truncated: row.groupTruncated });
    return acc;
  }, []);
  const someTruncated = groupedHits.some((group) => group.truncated);

  return (
    <Modal
      open={open}
      title="Найти раздел или запись"
      onClose={onClose}
      footer={
        <div className="mr-auto flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-muted">
          <span>↑ ↓ выбрать</span>
          <span>Enter открыть</span>
          <span>Esc закрыть</span>
          {search ? <span>2 буквы — поиск по записям</span> : null}
        </div>
      }
    >
      <div className="flex flex-col">
        <div className="relative">
          <Icon name="magnifying-glass" size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input
            ref={inputRef}
            type="text"
            autoComplete="off"
            spellCheck={false}
            role="combobox"
            aria-expanded="true"
            aria-controls="section-palette-list"
            aria-autocomplete="list"
            aria-activedescendant={activeRow ? `palette-item-${activeRowId}` : undefined}
            aria-label="Поиск раздела или записи"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActive(0);
            }}
            onKeyDown={onKeyDown}
            placeholder={search ? "ФИО, телефон, номер договора, контрагент…" : "Название раздела или группы…"}
            className="h-10 w-full border border-field bg-surface pl-9 pr-9 text-[14px] text-ink placeholder:text-muted focus-visible:border-navy focus-visible:outline-2 focus-visible:-outline-offset-1 focus-visible:outline-navy"
            style={{ borderRadius: "var(--r-ctl)" }}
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
              className="absolute right-1.5 top-1/2 inline-flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-ctl text-muted transition-colors hover:bg-canvas hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy"
            >
              <Icon name="x" size={14} aria-hidden />
            </button>
          ) : null}
        </div>

        {search && needle.length >= MIN_TERM ? (
          <div className="mt-2 flex items-center gap-2 px-2 text-[12px] text-muted" aria-live="polite">
            {searching ? (
              <span>Ищу записи…</span>
            ) : searchFailed ? (
              <span>Поиск по записям сейчас недоступен — ищем только по разделам.</span>
            ) : recordRows.length ? (
              <span>
                {`Найдено записей: ${recordRows.length}`}
                {someTruncated ? " · «ещё» значит, что в разделе таких записей больше — они видны на экране раздела" : ""}
              </span>
            ) : (
              <span>Записей с таким текстом нет.</span>
            )}
          </div>
        ) : null}

        <div id="section-palette-list" role="listbox" aria-label="Разделы и записи" className="mt-2 max-h-[min(52vh,440px)] overflow-y-auto overscroll-contain bg-surface">
          {groupedHits.map((group) => (
            <div key={`hits-${group.label}`} role="group" className="py-1">
              <div className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-surface px-2 pb-1 pt-1.5 text-[12px] font-semibold text-muted">
                <span>{group.label}</span>
                {group.truncated ? (
                  <span className="text-[12px] font-normal" title={`Показаны первые ${group.rows.length} — в разделе есть и другие`}>
                    ещё
                  </span>
                ) : null}
              </div>
              {group.rows.map((row) => {
                const index = rows.indexOf(row);
                const isActive = index === safeActive;
                return (
                  <button
                    key={row.rowId}
                    id={`palette-item-${row.rowId}`}
                    type="button"
                    role="option"
                    aria-selected={isActive}
                    tabIndex={-1}
                    onMouseEnter={() => setActive(index)}
                    onClick={() => choose(row)}
                    className={`flex h-10 w-full items-center gap-2.5 rounded-ctl px-2 text-left text-[13px] transition-colors duration-100 ${isActive ? "bg-subtle text-ink" : "text-ink hover:bg-subtle"}`}
                  >
                    <span className="shrink-0 text-secondary">
                      <NavIcon name={row.module} size={18} />
                    </span>
                    <span className="min-w-0 truncate font-medium">{row.title}</span>
                    <span className="min-w-0 flex-1 truncate text-[12px] text-muted">{row.subtitle}</span>
                    {isActive ? <Icon name="arrow-elbow-down-left" size={14} className="shrink-0 text-muted" aria-hidden /> : null}
                  </button>
                );
              })}
            </div>
          ))}

          {rows.length === 0 && Boolean(search) && query.trim().length >= MIN_TERM && (searching || doneTerm !== query.trim()) ? null : rows.length === 0 ? (
            <p className="px-2 py-8 text-center text-[13px] leading-5 text-secondary">
              {needle ? "Ни раздел, ни запись не найдены. Попробуйте другое слово." : "Разделы недоступны для этой роли."}
            </p>
          ) : (
            filtered.map((group) => (
              <div key={group.id} role="group" aria-labelledby={`palette-group-${group.id}`} className="py-1">
                <div
                  id={`palette-group-${group.id}`}
                  className="sticky top-0 z-10 flex items-center justify-between gap-2 bg-surface px-2 pb-1 pt-1.5 text-[12px] font-semibold text-muted"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="text-navy">
                      <NavIcon name={`hub-${group.id}`} size={16} active />
                    </span>
                    <span className="truncate">{group.title}</span>
                  </span>
                  {needle ? null : <span className="num text-[12px] font-normal" aria-hidden>{group.items.length}</span>}
                </div>
                {group.items.map((item) => {
                  const rowId = `section-${item.key}`;
                  const index = rows.findIndex((row) => row.rowId === rowId);
                  const isActive = index === safeActive;
                  // Home is only current on the exact base route; every other section also matches its children.
                  const isCurrent = item.key === "home" ? currentPath === item.href : currentPath === item.href || currentPath.startsWith(`${item.href}/`);
                  return (
                    <button
                      key={item.key}
                      id={`palette-item-${rowId}`}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      tabIndex={-1}
                      onMouseEnter={() => setActive(index)}
                      onClick={() => choose({ kind: "section", rowId, item })}
                      className={`flex h-10 w-full items-center gap-2.5 rounded-ctl px-2 text-left text-[13px] transition-colors duration-100 ${isActive ? "bg-subtle text-ink" : "text-ink hover:bg-subtle"}`}
                    >
                      <span className={isCurrent ? "text-navy" : "text-secondary"}>
                        <NavIcon name={item.key} size={18} />
                      </span>
                      <span className="min-w-0 flex-1 truncate">{item.title}</span>
                      {isCurrent ? (
                        <span className="shrink-0 text-[12px] text-muted">сейчас</span>
                      ) : isActive ? (
                        <Icon name="arrow-elbow-down-left" size={14} className="shrink-0 text-muted" aria-hidden />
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

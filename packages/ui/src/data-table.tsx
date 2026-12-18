"use client";

import { isValidElement, useContext, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { flexRender, getCoreRowModel, getSortedRowModel, useReactTable, type ColumnDef, type SortingState } from "@tanstack/react-table";
import { cn } from "./cn";
import { Checkbox } from "./checkbox";
import { ActionMenu, type MenuItem } from "./menu";
import { usePresence } from "./presence";
import { Select } from "./select";
import { TableFitContext } from "./table-fit";

/** Подстрока — прежнее поведение таблицы, ничего кроме неё экранам не обещается. */
function textIn(text: string, term: string): boolean {
  return text.includes(term.trim().toLowerCase());
}

export interface DataColumn<T> {
  id: string;
  header: string;
  /** Пояснение к заголовку: подсказка при наведении на заголовок колонки. */
  headerHint?: string;
  cell: (row: T) => ReactNode;
  numeric?: boolean;
  footer?: (rows: T[]) => ReactNode;
  sortValue?: (row: T) => string | number;
  /** Plain value for the Excel export and the search; falls back to sortValue and then to the text found in the cell. */
  exportValue?: (row: T) => string | number;
  width?: string;
  /** Free text (notes, message bodies) wraps. Every other cell stays on one line and the table scrolls sideways. */
  wrap?: boolean;
  /** Колонка, которая остаётся на месте при прокрутке вбок. По умолчанию — первая. */
  pin?: boolean;
  /** Редкая колонка: скрыта, пока её не включат в «Колонках». В выгрузку попадает всё равно. */
  hideByDefault?: boolean;
  /** Роль в карточке на телефоне. Без подсказки: первая текстовая — заголовок, колонка без сортировки — действия, ещё три — на виду. */
  card?: "title" | "sub" | "value" | "detail" | "actions";
}

const PHONE_QUERY = "(max-width: 767px)";

function subscribePhone(notify: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", notify);
  return () => query.removeEventListener("change", notify);
}

/** Как расставить колонки в карточке телефона: заголовок, подзаголовок, главное на виду, остальное по кнопке. */
function cardLayout<T>(columns: DataColumn<T>[], pinId?: string) {
  const isAction = (column: DataColumn<T>) => column.card === "actions" || (!column.card && !column.sortValue && !column.exportValue && !column.numeric);
  const actions = columns.filter(isAction);
  const rest = columns.filter((column) => !isAction(column));
  const title =
    rest.find((column) => column.card === "title") ?? rest.find((column) => column.id === pinId && !column.numeric) ?? rest.find((column) => !column.numeric) ?? rest[0];
  const sub = rest.find((column) => column.card === "sub");
  const others = rest.filter((column) => column !== title && column !== sub);
  const chosen = others.filter((column) => column.card === "value");
  const main = chosen.length ? chosen : others.filter((column) => !column.card && !column.hideByDefault).slice(0, 3);
  const details = others.filter((column) => !main.includes(column));
  return { title, sub, main, details, actions };
}

function DataCard<T>({
  row,
  layout,
  onOpen,
}: {
  row: T;
  layout: ReturnType<typeof cardLayout<T>>;
  onOpen?: (row: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const { title, sub, main, details, actions } = layout;
  const lines = (columns: DataColumn<T>[]) =>
    columns.map((column) => (
      <div key={column.id} className="wedom-card-line">
        <dt>{column.header}</dt>
        <dd className={column.numeric ? "num" : undefined}>{column.cell(row)}</dd>
      </div>
    ));
  return (
    <li
      className="wedom-card"
      data-clickable={onOpen ? "" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={
        onOpen
          ? (event) => {
              if ((event.target as Element).closest('a, button, input, select, textarea, label, [role="button"], [role="link"], [role="combobox"]')) return;
              onOpen(row);
            }
          : undefined
      }
      onKeyDown={
        onOpen
          ? (event) => {
              if (event.target !== event.currentTarget || (event.key !== "Enter" && event.key !== " ")) return;
              event.preventDefault();
              onOpen(row);
            }
          : undefined
      }
    >
      {title ? <div className="wedom-card-title">{title.cell(row)}</div> : null}
      {sub ? <div className="wedom-card-sub">{sub.cell(row)}</div> : null}
      {main.length ? <dl className="wedom-card-lines">{lines(main)}</dl> : null}
      {open && details.length ? <dl className="wedom-card-lines wedom-card-more">{lines(details)}</dl> : null}
      {actions.length || details.length ? (
        <div className="wedom-card-foot">
          {actions.map((column) => (
            <span key={column.id}>{column.cell(row)}</span>
          ))}
          {details.length ? (
            <button type="button" className="wedom-card-toggle" aria-expanded={open} onClick={() => setOpen((value) => !value)}>
              {open ? "Свернуть" : "Подробнее"}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

const PAGE_SIZES = [25, 50, 100];

/** Text of a node tree without rendering components (strings, numbers, nested element children). */
function nodeText(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (isValidElement(node)) return nodeText((node.props as { children?: ReactNode }).children);
  return "";
}

/**
 * Excel выполняет ячейку, которая начинается с `=`, `+`, `-` или `@`, как формулу. Имя лида или назначение платежа
 * вводят люди (а лид может прийти и с сайта), поэтому такой текст получает апостроф впереди и остаётся текстом.
 * Числа со знаком («-1 250,00», «+992 90…») формулами не являются и идут как есть.
 */
const FORMULA_START = /^[=+\-@]/;
const SIGNED_NUMBER = /^[+-]?[\d\s.,]+(?:\s?[%$€₽a-zа-яё.]{0,6})?$/i;

function csvCell(value: string) {
  const flat = value.replace(/\s+/g, " ").trim();
  const text = FORMULA_START.test(flat) && !SIGNED_NUMBER.test(flat) ? `'${flat}` : flat;
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function download(filename: string, lines: string[]) {
  const blob = new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

const toolButton =
  "inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-ctl border border-strong bg-surface px-3 text-[12px] font-medium text-secondary transition-colors duration-[var(--motion-fast)] hover:border-strong hover:bg-canvas hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy disabled:pointer-events-none disabled:opacity-50 motion-reduce:transition-none md:h-8";

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  empty = "Нет записей",
  onRowClick,
  onVisibleRowsChange,
  dense = false,
  search,
  initialQuery,
  rowMatches = textIn,
  columnPicker,
  exportName,
  pageSize: initialPageSize = 50,
  toolbar,
  compactTools = false,
  moreItems,
  label,
}: {
  /** Имя таблицы для скринридера. Без него таблица называется по заголовку страницы (`#wedom-page-title`). */
  label?: string;
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  empty?: string;
  onRowClick?: (row: T) => void;
  /** Строки после поиска по таблице: экран с панелью деталей не должен показывать скрытую поиском запись. */
  onVisibleRowsChange?: (rows: T[]) => void;
  dense?: boolean;
  /** Search box above the table: true/false, default on for more than 8 rows. */
  search?: boolean;
  /** Term handed over by a Ctrl+K jump: fills the search box so the found row is on screen. */
  initialQuery?: string;
  /** How row text is compared with the term. Pass the shared `textMatches` where a phone may be typed without separators. */
  rowMatches?: (text: string, term: string) => boolean;
  /** «Колонки» selector: default on for more than 5 columns. */
  columnPicker?: boolean;
  /** File name (without extension) turns on the Excel and Печать buttons. */
  exportName?: string;
  pageSize?: number;
  /** Extra controls rendered on the left of the table toolbar. */
  toolbar?: ReactNode;
  /** Панель тише: «Скрыть итоги», «Excel» и «Печать» уходят под «Ещё», на виду остаются поиск и колонки. */
  compactTools?: boolean;
  /** Свои пункты («Печать», «CSV») в меню «Ещё»; наличие пунктов само включает компактную панель. */
  moreItems?: MenuItem[];
}) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [query, setQuery] = useState(initialQuery ?? "");
  const [hidden, setHidden] = useState<string[]>(() => columns.filter((column) => column.hideByDefault).map((column) => column.id));
  const [pickerOpen, setPickerOpen] = useState(false);
  // Список колонок уходит анимацией (wedom-pop-out, 120 мс) и только потом снимается.
  const pickerPresent = usePresence(pickerOpen, 130);
  const [totals, setTotals] = useState(true);
  const [pageSize, setPageSize] = useState(initialPageSize);
  const [page, setPage] = useState(0);
  const [printing, setPrinting] = useState(false);
  const pickerRef = useRef<HTMLDivElement>(null);
  const pickerButtonRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const pickerId = useId();
  // Column choice is daily setup work, so it persists per table shape; read after mount to keep SSR and hydration equal.
  const storeKey = `wedom.table.cols.${columns.map((column) => column.id).join(".")}`;

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storeKey);
      const next: string[] = saved ? JSON.parse(saved) : columns.filter((column) => column.hideByDefault).map((column) => column.id);
      // Тот же набор оставляем прежним массивом: новый заставил бы таблицу отрисоваться второй раз сразу после показа.
      setHidden((current) => (current.length === next.length && current.every((id, index) => id === next[index]) ? current : next));
    } catch {
      /* storage is optional */
    }
    // The key already encodes the column set.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);

  // A Ctrl+K jump can land on a table that is already mounted: adopt the new term instead of keeping the old one.
  useEffect(() => {
    if (initialQuery !== undefined) setQuery(initialQuery);
  }, [initialQuery]);

  function changeHidden(next: string[]) {
    setHidden(next);
    try {
      localStorage.setItem(storeKey, JSON.stringify(next));
    } catch {
      /* storage is optional */
    }
  }

  const shown = useMemo(() => columns.filter((column) => !hidden.includes(column.id)), [columns, hidden]);
  const showSearch = (search ?? rows.length > 8) || Boolean(initialQuery?.trim());
  const showPicker = columnPicker ?? columns.length > 5;
  // Поле поиска откликается сразу, а строки пересчитываются в низком приоритете и не задерживают ввод.
  const deferredQuery = useDeferredValue(query);
  const needle = deferredQuery.trim().toLowerCase();
  // Тексты строк нужны только для поиска: пока запроса нет, каждую ячейку зря не строим.
  const needsSearchText = needle !== "";

  const texts = useMemo(
    () =>
      needsSearchText
        ? rows.map((row) =>
            columns
              .map((column) => {
                const value = column.exportValue?.(row) ?? column.sortValue?.(row);
                return value !== undefined && value !== "" ? String(value) : nodeText(column.cell(row));
              })
              .join(" ")
              .toLowerCase(),
          )
        : null,
    [rows, columns, needsSearchText],
  );
  const filtered = useMemo(() => (needle && texts ? rows.filter((_, index) => rowMatches(texts[index] ?? "", deferredQuery)) : rows), [rows, texts, needle, deferredQuery, rowMatches]);
  useEffect(() => {
    onVisibleRowsChange?.(filtered);
  }, [filtered, onVisibleRowsChange]);

  const columnDefs = useMemo<ColumnDef<T>[]>(
    () =>
      shown.map((column) => ({
        id: column.id,
        header: column.header,
        accessorFn: (row) => column.sortValue?.(row) ?? "",
        cell: ({ row }) => column.cell(row.original),
        enableSorting: Boolean(column.sortValue),
      })),
    [shown],
  );
  const table = useReactTable({
    data: filtered,
    columns: columnDefs,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getRowId,
  });
  const height = dense ? "h-[30px]" : "h-9";
  const model = table.getRowModel().rows;
  const pages = Math.max(1, Math.ceil(model.length / pageSize));
  const current = Math.min(page, pages - 1);
  const first = model.length === 0 ? 0 : current * pageSize + 1;
  const last = Math.min(model.length, (current + 1) * pageSize);
  const visible = useMemo(() => (printing ? model : model.slice(current * pageSize, current * pageSize + pageSize)), [printing, model, current, pageSize]);

  useEffect(() => setPage(0), [needle, pageSize, sorting]);
  useEffect(() => {
    if (!printing) return;
    const restore = () => setPrinting(false);
    window.addEventListener("afterprint", restore, { once: true });
    // The extra rows must reach the DOM before the dialog opens: window.print() blocks this task.
    const frame = requestAnimationFrame(() => {
      window.print();
      restore();
    });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("afterprint", restore);
    };
  }, [printing]);
  useEffect(() => {
    if (!pickerOpen) return;
    pickerRef.current?.querySelector<HTMLInputElement>("input:not(:disabled)")?.focus({ preventScroll: true });
    const close = (event: Event) => {
      if (pickerRef.current && !pickerRef.current.contains(event.target as Node)) setPickerOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("focusin", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("focusin", close);
    };
  }, [pickerOpen]);

  function clearSearch() {
    setQuery("");
    searchRef.current?.focus();
  }

  function exportExcel() {
    const sorted = model.map((row) => row.original);
    // Колонки, скрытые по умолчанию ради ширины экрана, в файле нужны; убранные человеком — нет.
    const exported = columns.filter((column) => column.hideByDefault || !hidden.includes(column.id));
    const lines = [
      exported.map((column) => csvCell(column.header)).join(";"),
      ...sorted.map((row) =>
        exported
          .map((column) => {
            const value = column.exportValue?.(row) ?? column.sortValue?.(row);
            return csvCell(value !== undefined && value !== "" ? String(value) : nodeText(column.cell(row)));
          })
          .join(";"),
      ),
    ];
    download(`${exportName ?? "table"}.csv`, lines);
  }

  const hasFooter = shown.some((column) => column.footer);
  const compact = compactTools || Boolean(moreItems?.length);
  const moreTools: MenuItem[] = [
    ...(hasFooter ? [{ label: totals ? "Скрыть итоги" : "Показать итоги", onSelect: () => setTotals((value) => !value) }] : []),
    ...(exportName ? [{ label: "Скачать Excel", onSelect: exportExcel }, { label: "Печать", onSelect: () => setPrinting(true) }] : []),
    ...(moreItems ?? []),
  ];
  const hasTools = showSearch || showPicker || exportName || toolbar || hasFooter || Boolean(moreItems?.length);
  const showPagination = model.length > 10 || Boolean(needle) || filtered.length !== rows.length;
  const pinId = (shown.find((column) => column.pin) ?? shown[0])?.id;

  // Внутри оболочки таблица занимает ровно то место, что осталось под ней: иначе над таблицей могут лежать вкладки,
  // итоги и фильтры, а фиксированная высота выталкивает пагинацию за экран и даёт вложенную прокрутку.
  const fit = useContext(TableFitContext);
  const scrollerRef = useRef<HTMLDivElement>(null);
  // Карточки вместо таблицы — только внутри оболочки CRM: кабинет покупателя остаётся как был. Печать всегда таблицей.
  const narrow = useSyncExternalStore(subscribePhone, () => window.matchMedia(PHONE_QUERY).matches, () => false);
  const asCards = Boolean(fit) && narrow && !printing;
  const layout = useMemo(() => cardLayout(columns, columns.find((column) => column.pin)?.id ?? columns[0]?.id), [columns]);
  const sortable = columns.filter((column) => column.sortValue);
  // На телефоне длинная страница карточек тяжела: страница короче.
  useEffect(() => {
    if (asCards) setPageSize((value) => Math.min(value, 25));
  }, [asCards]);
  useLayoutEffect(() => {
    if (!fit) return;
    const scroller = scrollerRef.current;
    if (!scroller) return;
    let applied = -1;
    const measure = () => {
      const top = scroller.getBoundingClientRect().top + window.scrollY;
      // Под прокруткой остаются строка пагинации и нижний отступ страницы (32px у `main`).
      const room = window.innerHeight - top - (showPagination ? 56 : 8) - 32;
      const next = Math.max(280, Math.round(room));
      if (next === applied) return;
      applied = next;
      // Сразу в стиль, без состояния: иначе вся таблица рендерится при открытии дважды.
      scroller.style.setProperty("--table-fit", `${next}px`);
    };
    measure();
    window.addEventListener("resize", measure);
    // Высота того, что над таблицей, меняется (баннер, раскрытые фильтры, итоги): тогда меняется и высота страницы.
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    observer?.observe(document.body);
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
    };
  }, [fit, showPagination, hasTools, asCards]);

  // Строки отдельным элементом: ввод в поиск, меню колонок и итоги не перерисовывают каждую ячейку.
  const rowNodes = useMemo(
    () =>
      asCards
        ? null
        : visible.map((row) => (
            <tr
              key={row.id}
              tabIndex={onRowClick ? 0 : undefined}
              aria-keyshortcuts={onRowClick ? "Enter Space" : undefined}
              className={cn("hover:bg-subtle", onRowClick && "cursor-pointer focus-visible:bg-tint focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-navy")}
              onClick={onRowClick ? (event) => {
                const control = (event.target as Element).closest('a, button, input, select, textarea, label, [role="button"], [role="link"], [role="checkbox"], [role="combobox"], [contenteditable="true"], [tabindex]');
                if (control && control !== event.currentTarget) return;
                onRowClick(row.original);
              } : undefined}
              onKeyDown={onRowClick ? (event) => {
                if (event.target !== event.currentTarget || event.defaultPrevented || (event.key !== "Enter" && event.key !== " ")) return;
                event.preventDefault();
                onRowClick(row.original);
              } : undefined}
            >
              {row.getVisibleCells().map((cell, index) => {
                const source = shown[index];
                return (
                  <td key={cell.id} data-pin={source?.id === pinId ? "" : undefined} data-wrap={source?.wrap ? "" : undefined} className={cn("border-b border-line px-3 text-ink", height, source?.wrap ? "min-w-64 [overflow-wrap:anywhere]" : "whitespace-nowrap", source?.numeric && "num text-right")}>
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </td>
                );
              })}
            </tr>
          )),
    [asCards, visible, shown, pinId, height, onRowClick],
  );

  const emptyState = (
    <div className="flex flex-col items-center gap-2">
      <span className="font-medium text-ink">{needle ? "Ничего не найдено" : empty}</span>
      {needle ? (
        <>
          <span className="text-[12px] text-muted">Измените запрос или сбросьте поиск</span>
          <button type="button" className={cn(toolButton, "mt-2 text-navy")} onClick={clearSearch}>Сбросить поиск</button>
        </>
      ) : null}
    </div>
  );

  return (
    <div className="min-w-0 border border-line bg-surface" style={{ borderRadius: "var(--radius-panel, 2px)", boxShadow: "var(--shadow-panel, 0 1px 2px oklch(0.23 0.01 70 / 0.04))" }}>
      {hasTools ? (
        <div className="wedom-table-tools flex flex-wrap items-center gap-3 rounded-t-card border-b border-line px-3 py-3 print:hidden">
          {toolbar}
          {showSearch ? (
            <div className="flex h-11 w-full min-w-0 items-center gap-2 rounded-ctl border border-field bg-surface pl-3 transition-[border-color,box-shadow] duration-[var(--motion-fast)] focus-within:border-navy focus-within:shadow-[0_0_0_3px_var(--color-tint-line)] hover:border-strong focus-within:hover:border-navy motion-reduce:transition-none sm:w-60 md:h-8">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true" className="shrink-0 text-muted">
                <circle cx="10.5" cy="10.5" r="6.5" />
                <path d="m16 16 4.5 4.5" />
              </svg>
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Поиск по таблице"
                aria-label="Поиск по таблице"
                className="h-full w-full min-w-0 flex-1 bg-transparent pr-2 text-[13px] text-ink outline-none placeholder:text-muted focus-visible:outline-none md:text-[12px] [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
              />
              {query ? (
                <button type="button" onClick={clearSearch} aria-label="Очистить поиск" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl text-secondary hover:bg-canvas hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy md:h-8 md:w-8">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" aria-hidden="true">
                    <path d="m6 6 12 12M18 6 6 18" />
                  </svg>
                </button>
              ) : null}
            </div>
          ) : null}
          <div className="relative ml-auto flex flex-wrap items-center gap-2">
            {asCards && sortable.length ? (
              <span className="flex items-center gap-1">
                <Select
                  size="sm"
                  aria-label="Сортировка"
                  className="min-w-36"
                  value={sorting[0]?.id ?? ""}
                  onChange={(event) => setSorting(event.target.value ? [{ id: event.target.value, desc: sorting[0]?.desc ?? false }] : [])}
                >
                  <option value="">Сортировка</option>
                  {sortable.map((column) => (
                    <option key={column.id} value={column.id}>
                      {column.header}
                    </option>
                  ))}
                </Select>
                {sorting[0] ? (
                  <button
                    type="button"
                    className={toolButton}
                    aria-label={sorting[0].desc ? "По убыванию, сменить" : "По возрастанию, сменить"}
                    onClick={() => setSorting([{ id: sorting[0].id, desc: !sorting[0].desc }])}
                  >
                    {sorting[0].desc ? "↓" : "↑"}
                  </button>
                ) : null}
              </span>
            ) : null}
            {hasFooter && !compact ? (
              <button type="button" className={toolButton} aria-pressed={totals} onClick={() => setTotals((value) => !value)}>
                {totals ? "Скрыть итоги" : "Показать итоги"}
              </button>
            ) : null}
            {showPicker && !asCards ? (
              <div
                ref={pickerRef}
                onKeyDown={(event) => {
                  if (pickerOpen && event.key === "Escape") {
                    event.preventDefault();
                    event.stopPropagation();
                    setPickerOpen(false);
                    pickerButtonRef.current?.focus();
                  }
                }}
              >
                <button ref={pickerButtonRef} type="button" className={toolButton} aria-haspopup="dialog" aria-controls={pickerOpen ? pickerId : undefined} aria-expanded={pickerOpen} onClick={() => setPickerOpen((value) => !value)}>
                  {hidden.length ? `Колонки · ${shown.length}/${columns.length}` : "Все колонки"}
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="text-muted">
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
                {pickerPresent ? (
                  <div id={pickerId} role="dialog" aria-label="Видимые колонки" inert={!pickerOpen} data-state={pickerOpen ? "open" : "closed"} className="wedom-popover absolute right-0 top-full z-20 mt-1.5 max-h-72 w-56 max-w-[calc(100vw-2rem)] origin-top-right overflow-auto overscroll-contain border border-line bg-surface p-1.5 text-[13px]" style={{ borderRadius: "var(--radius-panel, 2px)", boxShadow: "var(--shadow-popover, 0 16px 40px -18px oklch(0.23 0.01 70 / 0.35))" }}>
                    <div className="px-2 py-1.5 text-[11px] font-medium text-muted">Видимые колонки</div>
                    {columns.map((column) => {
                      const on = !hidden.includes(column.id);
                      return (
                        <Checkbox
                          key={column.id}
                          className="min-h-11 rounded-ctl px-2 hover:bg-canvas focus-within:bg-tint md:min-h-8"
                          checked={on}
                          disabled={on && shown.length === 1}
                          onChange={() => changeHidden(on ? [...hidden, column.id] : hidden.filter((id) => id !== column.id))}
                          label={<span className="truncate">{column.header || column.id}</span>}
                        />
                      );
                    })}
                    {hidden.length ? (
                      <div className="mt-1 border-t border-line pt-1">
                        <button type="button" className="h-11 w-full rounded-ctl text-[12px] font-medium text-navy hover:bg-tint md:h-8" onClick={() => changeHidden([])}>
                          Показать все
                        </button>
                      </div>
                    ) : null}
                  </div>
                ) : null}
              </div>
            ) : null}
            {exportName && !compact ? (
              <>
                <button type="button" className={toolButton} onClick={exportExcel}>
                  Excel
                </button>
                <button type="button" className={toolButton} onClick={() => setPrinting(true)}>
                  Печать
                </button>
              </>
            ) : null}
            {compact ? <ActionMenu items={moreTools} className="h-11 px-3 text-[12px] text-secondary md:h-8" /> : null}
          </div>
        </div>
      ) : null}
      {asCards ? (
        <>
          {model.length === 0 ? (
            <div className="px-4 py-12 text-center text-[13px] text-secondary">{emptyState}</div>
          ) : (
            <ul className="wedom-cards">
              {visible.map((row) => (
                <DataCard key={row.id} row={row.original} layout={layout} onOpen={onRowClick} />
              ))}
            </ul>
          )}
          {hasFooter && totals && model.length ? (
            <dl className="wedom-card-lines wedom-card-totals">
              {columns
                .filter((column) => column.footer)
                .map((column) => (
                  <div key={column.id} className="wedom-card-line">
                    <dt>{column.header}</dt>
                    <dd className={cn("whitespace-pre-line", column.numeric && "num")}>{column.footer?.(filtered)}</dd>
                  </div>
                ))}
            </dl>
          ) : null}
        </>
      ) : (
      <div
        ref={scrollerRef}
        onScroll={(event) => {
          const element = event.currentTarget;
          // Пишем только при смене: запись атрибута на каждый кадр пересчитывает стили всех закреплённых ячеек.
          const scrolled = element.scrollLeft > 0;
          if (scrolled === "scrolled" in element.dataset) return;
          if (scrolled) element.dataset.scrolled = "";
          else delete element.dataset.scrolled;
        }}
        className={cn(
          // Непрозрачный фон обязателен: на экране 100 % прозрачный контейнер браузер прокручивает основным потоком.
          "max-h-[var(--table-fit,calc(100vh-236px))] overflow-auto bg-surface print:max-h-none print:overflow-visible",
          // На телефоне над таблицей много фильтров, окно получилось бы крошечным: там страница прокручивается целиком.
          fit && "max-md:max-h-none",
          !hasTools && "rounded-t-card",
          !showPagination && "rounded-b-card",
        )}
      >
        <table aria-label={label} aria-labelledby={label ? undefined : "wedom-page-title"} data-dense={dense ? "" : undefined} className="wedom-table w-full border-separate border-spacing-0 text-left text-[13px] leading-5">
          <thead className="sticky top-0 z-10">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header, index) => {
                  const source = shown[index];
                  const dir = header.column.getIsSorted();
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      title={source?.headerHint}
                      style={{ width: source?.width }}
                      aria-sort={dir === "asc" ? "ascending" : dir === "desc" ? "descending" : undefined}
                      data-pin={source?.id === pinId ? "" : undefined}
                      data-wrap={source?.wrap ? "" : undefined}
                      className={cn("border-b border-line bg-canvas px-3 text-[12px] font-medium text-secondary", height, source?.wrap ? "min-w-64" : "whitespace-nowrap", source?.numeric && "num text-right")}
                    >
                      {header.column.getCanSort() ? (
                        <button type="button" className={cn("inline-flex h-full w-full items-center gap-1.5 rounded-ctl text-left hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy", dense ? "min-h-7" : "min-h-[34px]", source?.numeric && "justify-end")} onClick={header.column.getToggleSortingHandler()}>
                          {flexRender(header.column.columnDef.header, header.getContext())}
                          {/* Не отсортировано: значок виден (4,5:1), но на экранах с мышью показывается только под курсором (workspace.css). */}
                          <span aria-hidden data-sort={dir || "none"} className={cn("wedom-sort text-[12px] leading-none", dir ? "text-navy" : "text-muted")}>
                            {dir === "asc" ? "▲" : dir === "desc" ? "▼" : "↕"}
                          </span>
                        </button>
                      ) : (
                        flexRender(header.column.columnDef.header, header.getContext())
                      )}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {model.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, shown.length)} className="px-4 py-12 text-center text-[13px] text-secondary">
                  {emptyState}
                </td>
              </tr>
            ) : (
              rowNodes
            )}
          </tbody>
          {hasFooter && totals ? (
            <tfoot className="sticky bottom-0 z-10">
              <tr>
                {shown.map((column, index) => (
                  <td key={column.id} data-pin={column.id === pinId ? "" : undefined} className={cn("whitespace-pre border-t border-line bg-subtle px-3 font-medium text-ink", height, column.numeric && "num text-right")}>
                    {column.footer ? column.footer(filtered) : index === 0 ? "Итого" : null}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      )}
      {showPagination ? (
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-b-card border-t border-line px-3 py-2.5 text-[12px] text-secondary print:hidden">
          <span className="num" role="status" aria-live="polite" aria-atomic="true">
            {first}–{last} из {model.length}
            {filtered.length !== rows.length ? ` (всего ${rows.length})` : ""}
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2">
              Строк
              <Select size="sm" aria-label="Строк на странице" value={pageSize} onChange={(event) => setPageSize(Number(event.target.value))} className="min-w-16">
                {PAGE_SIZES.map((size) => (
                  <option key={size} value={size}>
                    {size}
                  </option>
                ))}
              </Select>
            </label>
            <span className="num whitespace-nowrap">
              Стр. {current + 1} из {pages}
            </span>
            <nav aria-label="Страницы таблицы" className="flex items-center gap-1">
              {([
                ["«", 0, "Первая страница"],
                ["‹", current - 1, "Предыдущая страница"],
                ["›", current + 1, "Следующая страница"],
                ["»", pages - 1, "Последняя страница"],
              ] as const).map(([label, target, name]) => (
                <button
                  key={label}
                  type="button"
                  aria-label={name}
                  disabled={target < 0 || target > pages - 1 || target === current}
                  onClick={() => setPage(target)}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-ctl border border-strong bg-surface text-[16px] text-secondary transition-colors duration-[var(--motion-fast)] hover:border-field hover:bg-canvas hover:text-ink focus-visible:outline focus-visible:outline-2 focus-visible:outline-navy disabled:pointer-events-none disabled:opacity-40 motion-reduce:transition-none md:h-8 md:w-8"
                >
                  {label}
                </button>
              ))}
            </nav>
          </div>
        </div>
      ) : null}
    </div>
  );
}
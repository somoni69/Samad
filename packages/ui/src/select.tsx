"use client";

import {
  Children,
  Fragment,
  isValidElement,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type CSSProperties,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { cn } from "./cn";

/** Минимальный контракт события: достаточно для `event.target.value` / `event.currentTarget.value`. */
export type SelectChangeEvent = {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
};

export type SelectProps = Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "onChange" | "value" | "defaultValue" | "children" | "type"
> & {
  value?: string | number;
  defaultValue?: string | number;
  onChange?: (event: SelectChangeEvent) => void;
  /** `md` — поля форм, `sm` — компактные контролы внутри таблиц и карточек. */
  size?: "md" | "sm";
  placeholder?: string;
  children: ReactNode;
};

type OptionEntry = { kind: "option"; value: string; label: ReactNode; text: string; disabled: boolean };
type GroupEntry = { kind: "group"; label: string };
type Entry = OptionEntry | GroupEntry;

type ElementProps = { children?: ReactNode; value?: string | number; disabled?: boolean; label?: string };

const MAX_HEIGHT = 288;
const MIN_WIDTH = 148;
const GAP = 4;
const MARGIN = 8;
// Уход списка (wedom-select-out, 120 мс) плюс кадр запаса.
const CLOSE_MS = 130;
const ROW_ESTIMATE = 34;

function textOf(node: ReactNode): string {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<ElementProps>(node)) return textOf(node.props.children);
  return "";
}

/** Разбирает `<option>`/`<optgroup>` (в т.ч. внутри Fragment и .map) в плоский список. */
function collect(children: ReactNode, out: Entry[], groupDisabled = false) {
  Children.forEach(children, (child) => {
    if (!isValidElement<ElementProps>(child)) return;
    const props = child.props;
    if (child.type === "option") {
      const text = textOf(props.children);
      out.push({
        kind: "option",
        value: props.value !== undefined ? String(props.value) : text,
        label: props.children,
        text,
        disabled: Boolean(props.disabled) || groupDisabled,
      });
    } else if (child.type === "optgroup") {
      out.push({ kind: "group", label: props.label ?? "" });
      collect(props.children, out, Boolean(props.disabled) || groupDisabled);
    } else if (child.type === Fragment) {
      collect(props.children, out, groupDisabled);
    }
  });
}

type Position = { left: number; width: number; maxHeight: number; top?: number; bottom?: number; up: boolean };
type Phase = "idle" | "open" | "closing";

function Chevron({ open }: { open: boolean }) {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.25}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className={cn(
        "shrink-0 text-muted transition-[transform,color] duration-[var(--motion-slow,340ms)] ease-[var(--ease-emph,cubic-bezier(0.2,0,0,1))] group-hover:text-secondary",
        open && "rotate-180 text-navy group-hover:text-navy",
      )}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function Check() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
      className="wedom-select-check ml-2 shrink-0"
    >
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  );
}

export function Select({
  value: valueProp,
  defaultValue,
  onChange,
  size = "md",
  placeholder = "Выбрать",
  children,
  className,
  disabled,
  name,
  id,
  ...rest
}: SelectProps) {
  const listId = useId();
  const triggerRef = useRef<HTMLButtonElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLDivElement | null)[]>([]);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const typeahead = useRef({ buffer: "", at: 0 });
  const barReady = useRef(false);

  const [inner, setInner] = useState(defaultValue !== undefined ? String(defaultValue) : "");
  const [phase, setPhase] = useState<Phase>("idle");
  const [active, setActive] = useState(-1);
  const [pos, setPos] = useState<Position | null>(null);
  const [bar, setBar] = useState<{ top: number; height: number } | null>(null);
  const [barOn, setBarOn] = useState(false);

  const controlled = valueProp !== undefined;
  const current = controlled ? String(valueProp) : inner;

  const entries = useMemo(() => {
    const out: Entry[] = [];
    collect(children, out);
    return out;
  }, [children]);

  const selectedIndex = entries.findIndex((entry) => entry.kind === "option" && entry.value === current);
  const selected = selectedIndex >= 0 ? (entries[selectedIndex] as OptionEntry) : null;
  const visible = phase !== "idle";

  const isEnabled = (index: number) => {
    const entry = entries[index];
    return entry?.kind === "option" && !entry.disabled;
  };

  const step = useCallback(
    (from: number, dir: 1 | -1) => {
      for (let i = from + dir; i >= 0 && i < entries.length; i += dir) {
        const entry = entries[i];
        if (entry?.kind === "option" && !entry.disabled) return i;
      }
      return from;
    },
    [entries],
  );

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const width = Math.max(rect.width, MIN_WIDTH);
    const left = Math.min(Math.max(MARGIN, rect.left), Math.max(MARGIN, vw - width - MARGIN));
    const below = vh - rect.bottom - MARGIN - GAP;
    const above = rect.top - MARGIN - GAP;
    const wanted = Math.min(MAX_HEIGHT, entries.length * ROW_ESTIMATE + 8);
    const up = below < wanted && above > below;
    const maxHeight = Math.max(120, Math.min(MAX_HEIGHT, up ? above : below));
    setPos(up ? { left, width, maxHeight, bottom: vh - rect.top + GAP, up } : { left, width, maxHeight, top: rect.bottom + GAP, up });
  }, [entries.length]);

  const openList = useCallback(() => {
    if (disabled) return;
    clearTimeout(closeTimer.current);
    barReady.current = false;
    setBarOn(false);
    setBar(null);
    setActive(selectedIndex >= 0 && isEnabled(selectedIndex) ? selectedIndex : step(-1, 1));
    setPhase("open");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [disabled, selectedIndex, step]);

  const closeList = useCallback(() => {
    setPhase((prev) => (prev === "open" ? "closing" : prev));
    clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => setPhase("idle"), CLOSE_MS);
  }, []);

  useEffect(() => () => clearTimeout(closeTimer.current), []);

  // Позиционирование до первой отрисовки, чтобы поповер не «прыгал».
  useLayoutEffect(() => {
    if (visible) place();
  }, [visible, place]);

  // Подвижная подсветка активной строки + автоскролл списка.
  useLayoutEffect(() => {
    if (!visible || active < 0) return;
    const item = itemRefs.current[active];
    const list = listRef.current;
    if (!item || !list) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < list.scrollTop) list.scrollTop = top - 4;
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight + 4;
    setBar({ top, height: item.offsetHeight });
    if (!barReady.current) {
      const raf = requestAnimationFrame(() => {
        barReady.current = true;
        setBarOn(true);
      });
      return () => cancelAnimationFrame(raf);
    }
  }, [visible, active, pos]);

  useEffect(() => {
    if (phase !== "open") return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || popoverRef.current?.contains(target)) return;
      closeList();
    };
    let frame = 0;
    const onReflow = (event: Event) => {
      if (event.type === "scroll" && popoverRef.current?.contains(event.target as Node)) return;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        place();
      });
    };
    document.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("resize", onReflow);
    window.addEventListener("scroll", onReflow, { capture: true, passive: true });
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("resize", onReflow);
      window.removeEventListener("scroll", onReflow, true);
    };
  }, [phase, closeList, place]);

  function choose(index: number) {
    const entry = entries[index];
    if (entry?.kind !== "option" || entry.disabled) return;
    if (!controlled) setInner(entry.value);
    if (entry.value !== current) {
      const payload = { value: entry.value, name };
      onChange?.({ target: payload, currentTarget: payload });
    }
    closeList();
    triggerRef.current?.focus();
  }

  function runTypeahead(key: string) {
    const now = Date.now();
    const state = typeahead.current;
    state.buffer = now - state.at > 600 ? key.toLowerCase() : state.buffer + key.toLowerCase();
    state.at = now;
    const from = state.buffer.length === 1 ? active : active - 1;
    for (let offset = 1; offset <= entries.length; offset += 1) {
      const index = (from + offset + entries.length) % entries.length;
      const entry = entries[index];
      if (entry?.kind === "option" && !entry.disabled && entry.text.toLowerCase().startsWith(state.buffer)) {
        setActive(index);
        return;
      }
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (disabled) return;
    const key = event.key;
    if (phase !== "open") {
      if (key === "ArrowDown" || key === "ArrowUp" || key === "Enter" || key === " ") {
        event.preventDefault();
        openList();
      }
      return;
    }
    switch (key) {
      case "Escape":
        event.preventDefault();
        event.stopPropagation();
        // Не даём закрыться родительскому модальному окну.
        event.nativeEvent.stopPropagation();
        closeList();
        return;
      case "Tab":
        closeList();
        return;
      case "ArrowDown":
        event.preventDefault();
        setActive((index) => step(index, 1));
        return;
      case "ArrowUp":
        event.preventDefault();
        setActive((index) => step(index, -1));
        return;
      case "Home":
        event.preventDefault();
        setActive(step(-1, 1));
        return;
      case "End":
        event.preventDefault();
        setActive(step(entries.length, -1));
        return;
      case "Enter":
        event.preventDefault();
        choose(active);
        return;
      case " ":
        event.preventDefault();
        if (typeahead.current.buffer && Date.now() - typeahead.current.at < 600) runTypeahead(" ");
        else choose(active);
        return;
      default:
        if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) runTypeahead(key);
    }
  }

  const small = size === "sm";
  const shift = pos?.up ? 6 : -6;

  const chooseRef = useRef(choose);
  chooseRef.current = choose;

  // Активную строку показывает отдельная подсветка, строкам она не нужна: движение мыши не перерисовывает длинный список.
  const rows = useMemo(
    () =>
      visible
        ? entries.map((entry, index) => {
            if (entry.kind === "group") {
              return (
                <div key={`g-${index}`} role="presentation" className="relative px-2.5 pb-1 pt-2 text-[11px] font-medium text-muted">
                  {entry.label}
                </div>
              );
            }
            const isSelected = index === selectedIndex;
            return (
              <div
                key={`${entry.value}-${index}`}
                id={`${listId}-${index}`}
                ref={(node) => {
                  itemRefs.current[index] = node;
                }}
                role="option"
                aria-selected={isSelected}
                aria-disabled={entry.disabled || undefined}
                title={entry.text}
                className={cn(
                  "wedom-select-item relative flex min-h-11 cursor-pointer select-none items-center px-2.5 py-1.5 text-[13px] leading-5 text-ink md:min-h-8",
                  small && "text-[12px]",
                  isSelected && "font-medium text-navy",
                  entry.disabled && "cursor-not-allowed opacity-45",
                )}
                style={{ "--i": Math.min(index, 8), borderRadius: "var(--r-ctl)" } as CSSProperties}
                onMouseMove={() => {
                  if (!entry.disabled) setActive(index);
                }}
                onClick={() => chooseRef.current(index)}
              >
                <span className="min-w-0 flex-1 truncate">{entry.label}</span>
                {isSelected ? <Check /> : null}
              </div>
            );
          })
        : null,
    [visible, entries, selectedIndex, small, listId],
  );

  const popover =
    visible && pos && typeof document !== "undefined"
      ? createPortal(
          <div
            ref={popoverRef}
            data-state={phase === "open" ? "open" : "closed"}
            className="wedom-select-pop fixed z-[70] flex flex-col overflow-hidden border border-line bg-surface"
            style={
              {
                left: pos.left,
                width: pos.width,
                top: pos.top,
                bottom: pos.bottom,
                maxHeight: pos.maxHeight,
                borderRadius: "var(--r-ctl)",
                boxShadow: "0 16px 40px -18px oklch(0.23 0.01 70 / 0.35), 0 2px 6px oklch(0.23 0.01 70 / 0.06)",
                transformOrigin: pos.up ? "bottom center" : "top center",
                "--select-shift": `${shift}px`,
              } as CSSProperties
            }
            // Поповер в портале всё равно «всплывает» по React-дереву (например, до оверлея модалки).
            onMouseDown={(event) => {
              event.stopPropagation();
              event.preventDefault();
            }}
            onClick={(event) => event.stopPropagation()}
          >
            <div
              ref={listRef}
              id={listId}
              role="listbox"
              aria-label={rest["aria-label"]}
              aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
              className="relative min-h-0 flex-1 overflow-y-auto overscroll-contain bg-surface p-1"
            >
              {bar ? (
                <div
                  aria-hidden
                  className="pointer-events-none absolute left-1 right-1 top-0 bg-tint"
                  style={{
                    height: bar.height,
                    transform: `translateY(${bar.top}px)`,
                    borderRadius: "var(--r-ctl)",
                    willChange: "transform",
                    transition: barOn ? "transform 160ms var(--ease-emph, var(--ease-out))" : "none",
                  }}
                />
              ) : null}
              {rows}
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        {...rest}
        ref={triggerRef}
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={phase === "open"}
        aria-controls={visible ? listId : undefined}
        disabled={disabled}
        onClick={() => (phase === "open" ? closeList() : openList())}
        onKeyDown={onKeyDown}
        className={cn(
          "group flex min-w-0 items-center justify-between gap-2 border bg-surface text-left text-ink outline-none transition-[border-color,box-shadow,background-color] duration-[120ms] ease-out",
          small ? "h-11 min-w-11 px-2 text-[12px] md:h-8" : "h-11 w-full pl-2.5 pr-2 text-[13px] md:h-9",
          phase === "open"
            ? "border-navy shadow-[0_0_0_3px_var(--c-wash-line)]"
            : "border-field hover:border-secondary focus-visible:border-navy focus-visible:shadow-[0_0_0_3px_var(--c-wash-line)]",
          disabled && "cursor-not-allowed bg-canvas text-muted hover:border-line",
          className,
        )}
        style={{ borderRadius: "var(--r-ctl)" }}
      >
        <span className={cn("min-w-0 flex-1 truncate", !selected && "text-muted")}>{selected ? selected.label : placeholder}</span>
        <Chevron open={phase === "open"} />
      </button>
      {name ? <input type="hidden" name={name} value={current} /> : null}
      {popover}
    </>
  );
}

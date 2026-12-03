"use client";

import { useEffect, useId, useMemo, useRef, useState, type CSSProperties } from "react";
import type { AppState, UnitStatus } from "@wedom/shared";
import { slotOf, towersOf } from "./towers";

// Геометрия чертежа в единицах viewBox. Этаж — 3 м, отсюда отметки высот над корпусами.
const CW = 12; // ширина окна-квартиры
const CH = 9; // высота окна
const GX = 3; // между окнами в подъезде
const GE = 9; // между подъездами
const FH = 14; // шаг этажа
const PX = 9; // поле корпуса по бокам
const PT = 12; // парапет над верхним этажом
const PB = 6; // цоколь
const GAP = 30; // между корпусами
const SIDE = 10;
const TOP = 26; // место под отметки высот
const BOTTOM = 46; // земля, штриховка и подписи

type Counts = Record<UnitStatus, number>;

// Слова и цвета статусов — как в шахматке CRM.
const LABEL: Record<UnitStatus, string> = {
  available: "в продаже",
  reserved: "в оформлении",
  installment: "в рассрочке",
  sold: "продана",
};

const LEGEND: { key: UnitStatus; label: string }[] = [
  { key: "available", label: "В продаже" },
  { key: "reserved", label: "В оформлении" },
  { key: "installment", label: "В рассрочке" },
  { key: "sold", label: "Продано" },
];

/**
 * Первый экран: корпуса из учебных данных как фасадный чертёж. Каждая клетка — квартира, цвет — её статус.
 * Клетки один раз проявляются снизу вверх, затем время от времени одна свободная квартира уходит в бронь
 * и продаётся — счётчики меняются вместе с ней. Не на экране или вкладка скрыта — пауза;
 * «уменьшить движение» — чертёж сразу целиком и без оживления. Данные учебные, сервер не трогается.
 */
export function Facade({ state, ids, className = "" }: { state: AppState; ids: string[]; className?: string }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const root = useRef<HTMLElement>(null);
  const svg = useRef<SVGSVGElement>(null);
  const [shown, setShown] = useState(false);

  const plan = useMemo(() => {
    const towers = towersOf(state, ids);
    let x = SIDE;
    const maxFloors = Math.max(1, ...towers.map((tower) => tower.floors));
    const ground = TOP + PT + maxFloors * FH + PB;
    const placed = towers.map((tower, index) => {
      const entranceWidth = tower.per * CW + (tower.per - 1) * GX;
      const inner = tower.entrances.length * entranceWidth + (tower.entrances.length - 1) * GE;
      const width = inner + PX * 2;
      const height = PT + tower.floors * FH + PB;
      const left = x;
      const top = ground - height;
      x += width + GAP;
      const cells = tower.units.map((unit, order) => {
        const entrance = Math.max(0, tower.entrances.indexOf(unit.entrance));
        const slot = slotOf(unit, tower.per, order % tower.per);
        return {
          id: unit.id,
          number: unit.unitNumber,
          status: unit.status,
          x: left + PX + entrance * (entranceWidth + GE) + slot * (CW + GX),
          y: ground - PB - unit.floor * FH + (FH - CH) / 2,
          delay: unit.floor * 55 + index * 120 + slot * 12,
        };
      });
      return { ...tower, left, top, width, height, cells, mark: `+${(tower.floors * 3).toFixed(1).replace(".", ",")}` };
    });
    const width = x - GAP + SIDE;
    const counts: Counts = { sold: 0, installment: 0, reserved: 0, available: 0 };
    for (const tower of placed) for (const cell of tower.cells) counts[cell.status] += 1;
    return { towers: placed, width, height: ground + BOTTOM, ground, counts };
  }, [state, ids]);

  const [counts, setCounts] = useState<Counts>(plan.counts);
  const [news, setNews] = useState("");

  // Проявление один раз, когда чертёж попадает на экран.
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(true);
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setShown(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Оживление: свободная квартира → бронь → продана или рассрочка. Не больше 36 сделок за визит.
  useEffect(() => {
    if (!shown || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const el = root.current;
    const drawing = svg.current;
    if (!el || !drawing) return;
    let visible = true;
    let deals = 0;
    const timers = new Set<number>();
    const later = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        timers.delete(id);
        fn();
      }, ms);
      timers.add(id);
    };
    const shift = (cell: SVGRectElement, from: UnitStatus, to: UnitStatus) => {
      cell.setAttribute("data-s", to);
      cell.setAttribute("data-flash", "");
      later(() => cell.removeAttribute("data-flash"), 900);
      setCounts((prev) => ({ ...prev, [from]: prev[from] - 1, [to]: prev[to] + 1 }));
      setNews(`Кв. ${cell.dataset.n} · ${cell.dataset.b} — ${LABEL[to]}`);
    };
    const tick = () => {
      if (visible && !document.hidden && deals < 36) {
        const free = drawing.querySelectorAll<SVGRectElement>('rect[data-s="available"]');
        const cell = free[Math.floor(Math.random() * free.length)];
        if (cell) {
          deals += 1;
          shift(cell, "available", "reserved");
          later(() => {
            if (cell.getAttribute("data-s") === "reserved") shift(cell, "reserved", Math.random() < 0.6 ? "sold" : "installment");
          }, 3200);
        }
      }
      later(tick, 2600);
    };
    later(tick, 2400);
    const observer = new IntersectionObserver((entries) => {
      visible = entries.some((entry) => entry.isIntersecting);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [shown]);

  const total = counts.sold + counts.installment + counts.reserved + counts.available;

  return (
    <figure ref={root} className={`lp-facade ${className}`} data-in={shown || undefined}>
      <svg
        ref={svg}
        viewBox={`0 0 ${plan.width} ${plan.height}`}
        className="lp-facade-svg"
        role="img"
        aria-label={`Фасады на примере: ${total} квартир, продано ${counts.sold + counts.installment}. Каждая клетка — квартира, цвет — её статус.`}
      >
        <defs>
          <pattern id={`${uid}-earth`} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" className="lp-facade-hatch" />
          </pattern>
        </defs>
        <rect x={0} y={plan.ground + 1} width={plan.width} height={12} fill={`url(#${uid}-earth)`} className="lp-facade-earth" />
        <line x1={0} x2={plan.width} y1={plan.ground} y2={plan.ground} className="lp-facade-ground" />
        {plan.towers.map((tower) => (
          <g key={tower.id}>
            <rect x={tower.left} y={tower.top} width={tower.width} height={tower.height} className="lp-facade-body" />
            <line x1={tower.left - 4} x2={tower.left + tower.width + 4} y1={tower.top} y2={tower.top} className="lp-facade-roof" />
            <g className="lp-facade-mark" transform={`translate(${tower.left} ${tower.top - 10})`}>
              <path d="M0 -5 L5 -5 L2.5 -1 Z" />
              <text x={8} y={-1.5}>
                {tower.mark}
              </text>
            </g>
            {tower.cells.map((cell) => (
              <rect
                key={cell.id}
                x={cell.x}
                y={cell.y}
                width={CW}
                height={CH}
                rx={1.6}
                className="lp-u"
                data-s={cell.status}
                data-n={cell.number}
                data-b={tower.block}
                style={{ "--d": `${cell.delay}ms` } as CSSProperties}
              />
            ))}
            <text x={tower.left} y={plan.ground + 26} className="lp-facade-label">
              {tower.block}
            </text>
            <text x={tower.left} y={plan.ground + 37} className="lp-facade-sub">
              {tower.title}
            </text>
          </g>
        ))}
      </svg>
      <figcaption className="lp-facade-legend">
        {LEGEND.map((item) => (
          <span key={item.key} className="lp-facade-legend-item">
            <i data-s={item.key} aria-hidden />
            {item.label}
            <b className="lp-mono">{counts[item.key]}</b>
          </span>
        ))}
        <span className="lp-facade-news lp-mono" aria-hidden>
          {news}
        </span>
      </figcaption>
    </figure>
  );
}

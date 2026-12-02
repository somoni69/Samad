"use client";

import { useEffect, useRef } from "react";
import type { AppState, UnitStatus } from "@wedom/shared";
import { slotOf, towersOf } from "./elevation";

/** Цвет точки по статусу квартиры: зелёный — фирменный, остальные приглушены, чтобы поле не пестрило. */
const COLOR: Record<UnitStatus, string> = {
  sold: "oklch(0.77 0.15 163)",
  installment: "oklch(0.66 0.13 255)",
  reserved: "oklch(0.8 0.12 78)",
  available: "oklch(0.36 0.012 264)",
};
const DUST = "oklch(0.24 0.01 264)";

type Dot = { x: number; y: number; color: string; delay: number; r: number };

/**
 * Жилой комплекс из учебных данных, нарисованный точками: каждая точка — квартира, цвет — её статус.
 * Блоки стоят в ряд на земле, за ними редкая «пыль» из точек. Поле проявляется снизу вверх один раз
 * (только прозрачность, без сдвигов); при reduced-motion рисуется сразу.
 */
export function DotField({ state, ids, className = "" }: { state: AppState; ids: string[]; className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    if (!el) return;
    const ctx = el.getContext("2d");
    if (!ctx) return;
    const towers = towersOf(state, ids);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let start = 0;
    let dots: Dot[] = [];
    let dust: Dot[] = [];
    let size = { w: 0, h: 0 };

    const layout = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      size = { w, h };

      const cols = towers.map((tower) => tower.entrances.length * tower.per);
      const maxFloors = Math.max(1, ...towers.map((tower) => tower.floors));
      const gapCols = 3;
      const totalCols = cols.reduce((sum, n) => sum + n, 0) + gapCols * (towers.length - 1);
      const ground = Math.round(h * 0.8);
      const step = Math.max(4, Math.min(w / (totalCols + 2), (ground - 8) / (maxFloors + 1)));
      const r = Math.max(1.2, Math.min(3.4, step * 0.3));
      let left = (w - (totalCols - 1) * step) / 2;

      dots = [];
      towers.forEach((tower, index) => {
        const perEntrance = tower.per;
        for (const unit of tower.units) {
          const entrance = tower.entrances.indexOf(unit.entrance);
          const col = entrance * perEntrance + slotOf(unit, perEntrance, 0);
          dots.push({
            x: left + col * step,
            y: ground - unit.floor * step,
            color: COLOR[unit.status],
            delay: unit.floor * 38 + index * 60,
            r,
          });
        }
        left += (cols[index] + gapCols) * step;
      });

      // Редкая «пыль» над землёй и плоскость земли в перспективе: ряды точек сгущаются к горизонту.
      dust = [];
      let seed = 11;
      const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      const count = Math.round((w * ground) / 2600);
      for (let i = 0; i < count; i += 1) {
        dust.push({ x: rnd() * w, y: rnd() * (ground - 6), color: DUST, delay: 0, r: 0.6 + rnd() * 0.5 });
      }
      const rows = 9;
      for (let i = 0; i < rows; i += 1) {
        const depth = (i + 1) / rows;
        const y = ground + 6 + (h - ground - 8) * depth ** 1.5;
        const gap = step * (0.45 + depth * 0.9);
        const shade = 0.2 + depth * 0.16;
        for (let x = (w / 2) % gap; x < w; x += gap) {
          const accent = rnd() < 0.04;
          dust.push({ x, y, color: accent ? `oklch(0.6 0.12 163 / ${0.4 + depth * 0.5})` : `oklch(${shade} 0.01 264)`, delay: 0, r: 0.8 + depth * 0.9 });
        }
      }
    };

    const paint = (elapsed: number) => {
      ctx.clearRect(0, 0, size.w, size.h);
      ctx.globalAlpha = calm ? 1 : Math.min(1, elapsed / 900);
      for (const dot of dust) {
        ctx.fillStyle = dot.color;
        ctx.fillRect(dot.x, dot.y, dot.r, dot.r);
      }
      let pending = false;
      for (const dot of dots) {
        const t = calm ? 1 : Math.max(0, Math.min(1, (elapsed - dot.delay) / 420));
        if (t < 1) pending = true;
        if (t <= 0) continue;
        ctx.globalAlpha = t;
        ctx.fillStyle = dot.color;
        ctx.beginPath();
        ctx.arc(dot.x, dot.y, dot.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      return pending;
    };

    const tick = (now: number) => {
      if (!start) start = now;
      raf = paint(now - start) ? requestAnimationFrame(tick) : 0;
    };

    layout();
    if (calm) paint(Infinity);
    else raf = requestAnimationFrame(tick);

    const observer = new ResizeObserver(() => {
      layout();
      if (!raf) paint(Infinity);
    });
    observer.observe(el);
    return () => {
      observer.disconnect();
      if (raf) cancelAnimationFrame(raf);
    };
  }, [state, ids]);

  return <canvas ref={canvas} className={className} role="img" aria-label="Жилой комплекс на примере: каждая точка — квартира, цвет показывает, продана ли она" />;
}

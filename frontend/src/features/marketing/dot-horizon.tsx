"use client";

import { useEffect, useRef } from "react";

/**
 * Полоса подвала: земля из точек в перспективе, как под домами на первом экране. Ряды сгущаются к горизонту
 * наверху, редкие точки — фирменного зелёного. Статичная картинка, без анимации.
 */
export function DotHorizon({ className = "" }: { className?: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx) return;

    const paint = () => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      const ratio = window.devicePixelRatio || 1;
      el.width = Math.round(w * ratio);
      el.height = Math.round(h * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);

      let seed = 23;
      const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
      const rows = 14;
      for (let i = 0; i < rows; i += 1) {
        const depth = (i + 1) / rows;
        const y = 2 + (h - 4) * depth ** 1.7;
        const gap = 6 + depth * 18;
        const r = 0.6 + depth * 1.3;
        const light = 0.2 + depth * 0.18;
        for (let x = (w / 2) % gap; x < w; x += gap) {
          const accent = rnd() < 0.05;
          ctx.fillStyle = accent ? `oklch(0.72 0.14 163 / ${0.35 + depth * 0.6})` : `oklch(${light} 0.01 264)`;
          ctx.beginPath();
          ctx.arc(x, y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    };

    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return <canvas ref={canvas} className={className} aria-hidden />;
}

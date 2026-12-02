export type FacadeFit = { top: number; bottom: number };

export const DEFAULT_FACADE_FIT: FacadeFit = { top: 0, bottom: 0 };
export const MAX_FACADE_EDGE = 0.45;
export const MIN_FACADE_SPAN = 0.2;
export const MAX_FACADE_PADDING = 1 - MIN_FACADE_SPAN;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** Keeps both edges inside the frame and at least 20% of its height for the floors. */
export function clampFacadeFit(fit: FacadeFit): FacadeFit {
  const top = clamp(Number.isFinite(fit.top) ? fit.top : 0, 0, MAX_FACADE_EDGE);
  const bottom = clamp(Number.isFinite(fit.bottom) ? fit.bottom : 0, 0, Math.min(MAX_FACADE_EDGE, MAX_FACADE_PADDING - top));
  return { top, bottom };
}

/** Facade URLs carry the saved calibration as ?fit=top,bottom (fractions of the image frame). */
export function parseFacadeFit(url: string | null): FacadeFit {
  if (!url) return DEFAULT_FACADE_FIT;
  try {
    const raw = new URL(url, "http://facade.local").searchParams.get("fit");
    if (!raw) return DEFAULT_FACADE_FIT;
    const [top, bottom] = raw.split(",").map(Number);
    return clampFacadeFit({ top, bottom });
  } catch {
    return DEFAULT_FACADE_FIT;
  }
}

export function isDefaultFacadeFit(fit: FacadeFit): boolean {
  return fit.top < 0.0005 && fit.bottom < 0.0005;
}

export function percentLabel(fraction: number): string {
  const percent = Math.round(fraction * 1000) / 10;
  return `${percent.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;
}

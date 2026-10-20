import type { CSSProperties } from "react";

/**
 * Фото из /public/img/photo: AVIF → WebP → WebP-запасной. Ширины должны совпадать с нарезкой
 * (city-dusk 960/1600/2560, tower-dusk 800/1400/2200, balcony-warm 700/1200/1800).
 * Лицензия Unsplash и авторы — см. .superdesign/design-system.md § Imagery.
 */
export function Photo({
  name,
  widths,
  sizes,
  alt = "",
  className,
  style,
  priority = false,
}: {
  name: string;
  widths: number[];
  sizes: string;
  alt?: string;
  className?: string;
  style?: CSSProperties;
  priority?: boolean;
}) {
  const set = (ext: string) => widths.map((w) => `/img/photo/${name}-${w}.${ext} ${w}w`).join(", ");
  const fallback = widths[Math.min(1, widths.length - 1)];
  return (
    <picture>
      <source type="image/avif" srcSet={set("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={set("webp")} sizes={sizes} />
      <img
        src={`/img/photo/${name}-${fallback}.webp`}
        alt={alt}
        className={className}
        style={style}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
      />
    </picture>
  );
}

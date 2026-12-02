import { PH_ICONS, type PhName, type PhWeight } from "./ph-icons";

export type { PhName, PhWeight };

/**
 * Иконка Phosphor (MIT), встроенная в разметку: цвет берётся из currentColor, внешних запросов и зависимостей нет.
 * Мелкие значки (до 14 px) по умолчанию жирные, чтобы линия не пропадала; крупные — обычные.
 * Если нужного начертания у иконки нет, берётся обычное.
 */
export function Icon({
  name,
  weight,
  size = 16,
  className,
  title,
  ...rest
}: {
  name: PhName;
  weight?: PhWeight;
  size?: number;
  className?: string;
  title?: string;
  "aria-hidden"?: boolean;
}) {
  const set = PH_ICONS[name] as Partial<Record<PhWeight, string>>;
  const wanted = weight ?? (size <= 14 ? "bold" : "regular");
  const body = set[wanted] ?? set.regular ?? "";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 256 256"
      fill="currentColor"
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : (rest["aria-hidden"] ?? true)}
      className={`shrink-0${className ? ` ${className}` : ""}`}
      dangerouslySetInnerHTML={{ __html: body }}
    />
  );
}

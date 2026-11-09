import type { ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

type Variant = "primary" | "secondary" | "danger" | "ghost";

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      data-variant={variant}
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-transparent px-3 text-[13px] font-medium leading-5 outline-none transition-[background-color,border-color,color,transform,opacity] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy motion-safe:enabled:active:[transform:scale(0.98)] disabled:cursor-not-allowed disabled:transform-none disabled:opacity-50 disabled:transition-none md:h-9 [&>svg]:shrink-0",
        variant === "primary" && "bg-primary text-on-primary enabled:hover:bg-primary-hover",
        variant === "secondary" && "border-strong bg-surface text-ink enabled:hover:border-field enabled:hover:bg-canvas",
        variant === "danger" && "border-bad bg-surface text-bad-ink enabled:hover:bg-bad-bg",
        variant === "ghost" && "text-secondary enabled:hover:bg-subtle enabled:hover:text-ink",
        className,
      )}
      style={{ borderRadius: "var(--r-ctl)" }}
      {...props}
    />
  );
}

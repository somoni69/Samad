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
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-2 whitespace-nowrap border border-transparent px-3 text-[13px] font-medium leading-5 outline-none transition-[background-color,border-color,color,transform,opacity] duration-[var(--motion-fast,120ms)] ease-[var(--ease-out,cubic-bezier(0.23,1,0.32,1))] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-navy motion-safe:enabled:active:[transform:scale(0.98)] disabled:cursor-not-allowed disabled:transform-none disabled:opacity-50 disabled:transition-none md:h-8 [&>svg]:shrink-0",
        variant === "primary" && "bg-navy text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] enabled:hover:bg-navy-hover",
        variant === "secondary" && "border-line bg-surface text-ink enabled:hover:border-strong enabled:hover:bg-canvas",
        variant === "danger" && "border-[#B91C1C] bg-surface text-[#7F1D1D] enabled:hover:bg-[#FEE2E2]",
        variant === "ghost" && "text-secondary enabled:hover:bg-subtle enabled:hover:text-ink",
        className,
      )}
      style={{ borderRadius: 6 }}
      {...props}
    />
  );
}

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
        "inline-flex h-11 items-center justify-center gap-1.5 px-3 text-[13px] font-medium transition-[background-color,border-color,transform,opacity] duration-[120ms] md:h-8 ease-[cubic-bezier(0.23,1,0.32,1)] active:scale-[0.98] motion-reduce:transform-none disabled:cursor-not-allowed disabled:opacity-50",
        variant === "primary" && "bg-navy text-white hover:bg-navy-hover",
        variant === "secondary" && "border border-line bg-surface text-ink hover:border-strong hover:bg-canvas",
        variant === "danger" && "border border-[#B91C1C] bg-surface text-[#7F1D1D] hover:bg-[#FEE2E2]",
        variant === "ghost" && "text-secondary hover:bg-subtle hover:text-ink",
        className,
      )}
      style={{ borderRadius: 6 }}
      {...props}
    />
  );
}

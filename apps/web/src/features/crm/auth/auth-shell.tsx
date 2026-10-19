import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { TextField } from "@wedom/ui";
import { Wordmark } from "@/components/brand/wordmark";

export const AUTH_ERROR_ID = "crm-auth-error";

const cardStyle: CSSProperties = {
  borderRadius: 6,
  boxShadow: "0 8px 24px rgba(17, 19, 21, 0.08)",
};

/** The single card used by both auth screens: wordmark, 20px heading, quiet utility footer. */
export function AuthCard({
  title,
  description,
  width = "sm",
  footer,
  children,
}: {
  title: string;
  description: ReactNode;
  width?: "sm" | "md";
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8">
      <section
        aria-labelledby="crm-auth-title"
        className={`w-full border border-line bg-surface p-6 ${width === "md" ? "max-w-sm md:max-w-md" : "max-w-sm"}`}
        style={cardStyle}
      >
        <Wordmark size={28} />
        <h1 id="crm-auth-title" className="mt-4 text-[20px] font-semibold tracking-[-0.02em] text-ink">
          {title}
        </h1>
        <div className="mt-1 text-[13px] leading-5 text-secondary">{description}</div>
        <div className="mt-4">{children}</div>
        <div className="mt-5 border-t border-line pt-4 text-center text-[13px] leading-5">
          {footer ? <div>{footer}</div> : null}
          <p className={footer ? "mt-1" : undefined}>
            <Link
              href="/"
              className="inline-flex min-h-11 items-center text-muted transition-colors duration-[120ms] ease-[var(--ease-out)] hover:text-ink md:min-h-0"
            >
              На главную
            </Link>
          </p>
        </div>
      </section>
    </main>
  );
}

/** Pre-hydration frame for the Suspense boundary around useSearchParams. */
export function AuthFallback({ width = "sm" }: { width?: "sm" | "md" }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas px-4 py-8">
      <div
        className={`w-full border border-line bg-surface p-6 ${width === "md" ? "max-w-sm md:max-w-md" : "max-w-sm"}`}
        style={cardStyle}
      >
        <Wordmark size={28} />
        <p className="mt-4 text-[13px] leading-5 text-secondary" role="status" aria-live="polite">
          Загружаю…
        </p>
      </div>
    </main>
  );
}

export function AuthFooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-medium text-navy underline-offset-2 transition-colors duration-[120ms] ease-[var(--ease-out)] hover:text-navy-hover hover:underline md:min-h-0"
    >
      {children}
    </Link>
  );
}

/** One live region per form, referenced by the field that failed validation. */
export function FormError({ children }: { children: ReactNode }) {
  return (
    <p id={AUTH_ERROR_ID} role="alert" className="text-[13px] leading-5 text-bad-ink">
      {children}
    </p>
  );
}

export function AuthNotice({ children }: { children: ReactNode }) {
  return (
    <p
      role="status"
      className="border border-tint-line bg-tint px-3 py-2 text-[13px] leading-5 text-secondary"
      style={{ borderRadius: 6 }}
    >
      {children}
    </p>
  );
}

export function DevCodeHint({ code }: { code: string }) {
  return (
    <p
      role="status"
      className="border border-tint-line bg-tint px-3 py-2 text-[13px] leading-5 text-secondary"
      style={{ borderRadius: 6 }}
    >
      Тестовый стенд: код <span className="num font-medium text-ink">{code}</span>
    </p>
  );
}

/** A single six-digit field: the whole code is pasted or typed into one input. */
export function CodeField({
  value,
  onChange,
  disabled,
  invalid,
  describedBy,
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  invalid?: boolean;
  describedBy?: string;
}) {
  return (
    <TextField
      label="Код из письма"
      value={value}
      onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
      inputMode="numeric"
      autoComplete="one-time-code"
      maxLength={6}
      pattern="[0-9]{6}"
      spellCheck={false}
      required
      autoFocus
      disabled={disabled}
      aria-invalid={invalid || undefined}
      aria-describedby={describedBy}
      className="[&_input]:text-center [&_input]:text-[18px] [&_input]:font-semibold [&_input]:tracking-[0.4em]"
    />
  );
}

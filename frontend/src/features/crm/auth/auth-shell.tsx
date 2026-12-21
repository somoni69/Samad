import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";
import { TextField } from "@wedom/ui";
import { Wordmark } from "@/components/brand/wordmark";
import { Photo } from "@/components/media/photo";
import { ThemeToggle } from "@/components/theme/theme-toggle";

export const AUTH_ERROR_ID = "crm-auth-error";

/**
 * Разворот входа: слева форма на бумаге (логотип, переключатель темы), справа фото дома в сумерках.
 * Уже 900px фото убирается, форма занимает экран. Лицензия фото — .superdesign/design-system.md § Imagery.
 */
function AuthFrame({ children }: { children: ReactNode }) {
  return (
    <main className="grid min-h-screen bg-canvas min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)]">
      <div className="flex min-h-screen min-w-0 flex-col px-5 pb-6 pt-4 sm:px-10 sm:pt-6">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" prefetch={false} aria-label="Samad — на главную" className="inline-flex min-h-11 items-center">
            <Wordmark size={24} />
          </Link>
          <ThemeToggle />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">{children}</div>
      </div>
      <figure className="relative hidden overflow-hidden bg-subtle min-[900px]:block">
        <Photo
          name="tower-dusk"
          widths={[800, 1400, 2200]}
          sizes="(min-width: 900px) 46vw, 1px"
          className="auth-photo absolute inset-0 h-full w-full object-cover"
        />
        <figcaption className="absolute bottom-4 right-4 bg-[oklch(0.16_0.006_70/0.72)] px-2 py-1 text-[11px] leading-4 text-[oklch(0.94_0.008_85)]">
          Фото: Aalo Lens / Unsplash
        </figcaption>
      </figure>
    </main>
  );
}

/** Экран входа и регистрации: заголовок Unbounded, форма, тихий подвал со ссылками. */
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
    <AuthFrame>
      <section aria-labelledby="crm-auth-title" className={`w-full ${width === "md" ? "max-w-[440px]" : "max-w-[380px]"}`}>
        <h1 id="crm-auth-title" className="auth-in font-display text-[30px] font-light leading-[1.08] tracking-[-0.04em] text-ink [text-wrap:balance] sm:text-[34px]">
          {title}
        </h1>
        <div className="auth-in mt-3 text-[14px] leading-[1.55] text-secondary" style={{ "--i": 1 } as CSSProperties}>{description}</div>
        <div className="auth-in mt-7" style={{ "--i": 2 } as CSSProperties}>{children}</div>
        <div className="auth-in mt-7 flex flex-wrap items-center justify-between gap-x-4 border-t border-line pt-3 text-[13px] leading-5" style={{ "--i": 3 } as CSSProperties}>
          {footer ? <div>{footer}</div> : null}
          <Link
            href="/"
            className="inline-flex min-h-11 items-center text-muted transition-colors duration-[120ms] ease-[var(--ease-out)] hover:text-ink md:min-h-0"
          >
            На главную
          </Link>
          <Link
            href="/privacy"
            className="inline-flex min-h-11 items-center text-muted transition-colors duration-[120ms] ease-[var(--ease-out)] hover:text-ink md:min-h-0"
          >
            Политика конфиденциальности
          </Link>
        </div>
      </section>
    </AuthFrame>
  );
}

/** Pre-hydration frame for the Suspense boundary around useSearchParams. */
export function AuthFallback({ width = "sm" }: { width?: "sm" | "md" }) {
  return (
    <AuthFrame>
      <div className={`w-full ${width === "md" ? "max-w-[440px]" : "max-w-[380px]"}`}>
        <p className="text-[14px] leading-5 text-secondary" role="status" aria-live="polite">
          Загружаю…
        </p>
      </div>
    </AuthFrame>
  );
}

export function AuthFooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex min-h-11 items-center font-medium text-navy underline decoration-[var(--c-wash-line)] underline-offset-[0.3em] transition-colors duration-[120ms] ease-[var(--ease-out)] hover:text-navy-hover hover:decoration-current md:min-h-0"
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
      style={{ borderRadius: "var(--r-ctl)" }}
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
      style={{ borderRadius: "var(--r-ctl)" }}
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
      label="Код из SMS"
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

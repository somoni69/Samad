"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { Button, TextField } from "@wedom/ui";
import { apiGoogleStatus, apiLogin, apiOtpRequest, apiOtpVerify, googleStartUrl, reasonOf } from "@/lib/api-client";
import {
  AUTH_ERROR_ID,
  AuthCard,
  AuthFooterLink,
  AuthNotice,
  CodeField,
  DevCodeHint,
  FormError,
} from "./auth-shell";
import { useCrmTarget, useRedirectIfSignedIn, useResendCountdown } from "./hooks";
import { clearPendingEmail, isEmail, readPendingEmail, rememberPendingEmail } from "./session";

type Mode = "password" | "code";
type Step = "email" | "code";
type Field = "email" | "password" | "code";
type Busy = "password" | "request" | "resend" | "verify" | "google" | null;

const GOOGLE_MESSAGES: Record<string, string> = {
  unconfigured: "Вход через Google ещё не настроен на сервере.",
  denied: "Вход через Google отменён.",
  failed: "Не удалось войти через Google. Попробуйте ещё раз.",
  no_email: "Google не передал подтверждённую почту. Войдите другим способом.",
  no_account: "Этот Google-аккаунт не зарегистрирован в CRM. Зарегистрируйте компанию или войдите почтой.",
};

export function LoginScreen() {
  const router = useRouter();
  const params = useSearchParams();
  const target = useCrmTarget();
  useRedirectIfSignedIn(target);

  const [mode, setMode] = useState<Mode>("password");
  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<Field | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const [googleReady, setGoogleReady] = useState(false);
  const [googleNotice, setGoogleNotice] = useState(GOOGLE_MESSAGES[params.get("google") ?? ""] ?? "");
  const countdown = useResendCountdown();

  // Only the address and the step survive a reload: passwords and codes never touch storage.
  useEffect(() => {
    const pendingEmail = readPendingEmail("login-code");
    if (!pendingEmail) return;
    setEmail(pendingEmail);
    setMode("code");
    setStep("code");
  }, []);

  useEffect(() => {
    let active = true;
    void apiGoogleStatus()
      .then((status) => {
        if (active) setGoogleReady(status.enabled);
      })
      .catch(() => {
        // The password and e-mail code paths work even when the provider check fails.
      });
    return () => {
      active = false;
    };
  }, []);

  const pending = busy !== null;

  function showError(message: string, field: Field | null = null) {
    setError(message);
    setErrorField(field);
  }

  function clearError() {
    if (!error) return;
    setError("");
    setErrorField(null);
  }

  function enterCrm() {
    clearPendingEmail();
    router.replace(target);
    router.refresh();
  }

  function startGoogle() {
    if (pending) return;
    setBusy("google");
    setError("");
    setErrorField(null);
    setGoogleNotice("");
    window.location.assign(googleStartUrl(target));
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = email.trim();
    if (!value) {
      showError("Укажите почту.", "email");
      return;
    }
    if (!isEmail(value)) {
      showError("Проверьте адрес почты.", "email");
      return;
    }
    if (!password) {
      showError("Введите пароль.", "password");
      return;
    }

    setBusy("password");
    setError("");
    setErrorField(null);
    try {
      await apiLogin(value, password);
      enterCrm();
    } catch (failure) {
      showError(reasonOf(failure));
      setBusy(null);
    }
  }

  async function requestCode(source: "request" | "resend") {
    if (pending) return;
    const value = email.trim();
    if (!value) {
      showError("Укажите почту.", "email");
      return;
    }
    if (!isEmail(value)) {
      showError("Проверьте адрес почты.", "email");
      return;
    }

    setBusy(source);
    setError("");
    setErrorField(null);
    try {
      const result = await apiOtpRequest(value);
      setEmail(value);
      setCode("");
      setDevCode(result.devCode ?? "");
      setStep("code");
      countdown.start();
      rememberPendingEmail("login-code", value);
    } catch (failure) {
      showError(reasonOf(failure), source === "request" ? "email" : null);
    } finally {
      setBusy(null);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (code.length !== 6) {
      showError("Введите шестизначный код из письма.", "code");
      return;
    }

    setBusy("verify");
    setError("");
    setErrorField(null);
    try {
      await apiOtpVerify(email.trim(), code);
      enterCrm();
    } catch (failure) {
      showError(reasonOf(failure), "code");
      setBusy(null);
    }
  }

  function usePasswordMode() {
    setMode("password");
    setStep("email");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    setGoogleNotice("");
    countdown.reset();
    clearPendingEmail();
  }

  function useCodeMode() {
    setMode("code");
    setStep("email");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    setGoogleNotice("");
    countdown.reset();
    clearPendingEmail();
  }

  function editEmail() {
    setStep("email");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    setGoogleNotice("");
    countdown.reset();
    clearPendingEmail();
  }

  const googleBlock = googleReady ? (
    <>
      <div className="my-3 flex items-center gap-2 text-[12px] leading-5 text-muted" aria-hidden="true">
        <span className="h-px flex-1 bg-line" />
        <span>или</span>
        <span className="h-px flex-1 bg-line" />
      </div>
      <Button type="button" variant="secondary" className="w-full" disabled={pending} onClick={startGoogle}>
        <GoogleMark />
        {busy === "google" ? "Перехожу…" : "Войти через Google"}
      </Button>
    </>
  ) : null;

  const title = mode === "password" ? "Вход в CRM" : step === "email" ? "Вход по коду" : "Введите код";
  const description =
    mode === "password" ? (
      "Войдите почтой сотрудника и паролем."
    ) : step === "email" ? (
      "Отправим одноразовый код на почту. Пароль не понадобится."
    ) : (
      <>
        Код отправлен на почту
        <span className="mt-0.5 block break-all text-ink">{email}</span>
      </>
    );

  return (
    <AuthCard
      title={title}
      description={description}
      footer={<AuthFooterLink href="/crm/register">Зарегистрировать компанию</AuthFooterLink>}
    >
      {googleNotice ? (
        <div className="mb-3">
          <AuthNotice>{googleNotice}</AuthNotice>
        </div>
      ) : null}
      {mode === "password" ? (
        <>
          <form className="flex flex-col gap-3" onSubmit={submitPassword} noValidate>
            <TextField
              label="Почта"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoFocus
              required
              spellCheck={false}
              value={email}
              disabled={pending}
              aria-invalid={errorField === "email" || undefined}
              aria-describedby={errorField === "email" ? AUTH_ERROR_ID : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError();
              }}
            />
            <TextField
              label="Пароль"
              name="password"
              type="password"
              autoComplete="current-password"
              required
              value={password}
              disabled={pending}
              aria-invalid={errorField === "password" || undefined}
              aria-describedby={errorField === "password" ? AUTH_ERROR_ID : undefined}
              onChange={(event) => {
                setPassword(event.target.value);
                clearError();
              }}
            />
            {error ? <FormError>{error}</FormError> : null}
            <Button type="submit" variant="primary" className="w-full" disabled={pending}>
              {busy === "password" ? "Проверяю…" : "Войти"}
            </Button>
          </form>
          {googleBlock}
          <Button
            type="button"
            variant="ghost"
            className="mt-1 w-full"
            onClick={useCodeMode}
            disabled={pending}
          >
            Войти по коду из письма
          </Button>
        </>
      ) : step === "email" ? (
        <>
          <form
            className="flex flex-col gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              void requestCode("request");
            }}
            noValidate
          >
            <TextField
              label="Почта"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="email"
              autoFocus
              required
              spellCheck={false}
              value={email}
              disabled={pending}
              aria-invalid={errorField === "email" || undefined}
              aria-describedby={errorField === "email" ? AUTH_ERROR_ID : undefined}
              onChange={(event) => {
                setEmail(event.target.value);
                clearError();
              }}
            />
            {error ? <FormError>{error}</FormError> : null}
            <Button type="submit" variant="primary" className="w-full" disabled={pending}>
              {busy === "request" ? "Отправляю…" : "Получить код"}
            </Button>
          </form>
          {googleBlock}
          <Button
            type="button"
            variant="ghost"
            className="mt-1 w-full"
            onClick={usePasswordMode}
            disabled={pending}
          >
            Войти с паролем
          </Button>
        </>
      ) : (
        <>
          <form className="flex flex-col gap-3" onSubmit={submitCode} noValidate>
            <CodeField
              value={code}
              onChange={(value) => {
                setCode(value);
                clearError();
              }}
              disabled={pending}
              invalid={errorField === "code"}
              describedBy={errorField === "code" ? AUTH_ERROR_ID : undefined}
            />
            {error ? <FormError>{error}</FormError> : null}
            <Button type="submit" variant="primary" className="w-full" disabled={pending}>
              {busy === "verify" ? "Проверяю…" : "Войти"}
            </Button>
          </form>
          {devCode ? (
            <div className="mt-3">
              <DevCodeHint code={devCode} />
            </div>
          ) : null}
          <div className="mt-2 flex flex-col gap-1 border-t border-line pt-2 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="ghost"
              className="px-2"
              disabled={pending || countdown.remaining > 0}
              onClick={() => void requestCode("resend")}
            >
              {busy === "resend" ? (
                "Отправляю…"
              ) : countdown.remaining > 0 ? (
                <>
                  Отправить ещё раз · <span className="num">{countdown.remaining} с</span>
                </>
              ) : (
                "Отправить ещё раз"
              )}
            </Button>
            <Button type="button" variant="ghost" className="px-2" disabled={pending} onClick={editEmail}>
              Изменить почту
            </Button>
          </div>
        </>
      )}
    </AuthCard>
  );
}

function GoogleMark() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true" focusable="false">
      <path
        fill="#4285F4"
        d="M17.64 9.2045c0-.638-.0573-1.2518-.1636-1.8409H9v3.4818h4.8436c-.2086 1.125-.8427 2.0782-1.7963 2.7163v2.2582h2.9082c1.7018-1.5668 2.6845-3.8741 2.6845-6.6154z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.4673-.8059 5.9564-2.1809l-2.9082-2.2582c-.8059.54-1.8368.8591-3.0482.8591-2.3441 0-4.3282-1.5832-5.0364-3.71H.9573v2.3318C2.4382 15.9832 5.4818 18 9 18z"
      />
      <path
        fill="#FBBC05"
        d="M3.9636 10.71c-.18-.54-.2827-1.1168-.2827-1.71s.1027-1.17.2827-1.71V4.9582H.9573C.3477 6.1732 0 7.5477 0 9s.3477 2.8268.9573 4.0418L3.9636 10.71z"
      />
      <path
        fill="#EA4335"
        d="M9 3.5809c1.3214 0 2.5077.4541 3.4418 1.3468l2.5814-2.5814C13.4632.8918 11.4259 0 9 0 5.4818 0 2.4382 2.0168.9573 4.9582L3.9636 7.29C4.6718 5.1632 6.6559 3.5809 9 3.5809z"
      />
    </svg>
  );
}

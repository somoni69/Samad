"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, TextField } from "@wedom/ui";
import { apiLogin, apiOtpRequest, apiOtpVerify, reasonOf } from "@/lib/api-client";
import {
  AUTH_ERROR_ID,
  AuthCard,
  AuthFooterLink,
  CodeField,
  DevCodeHint,
  FormError,
} from "./auth-shell";
import { useCrmTarget, useRedirectIfSignedIn, useResendCountdown } from "./hooks";
import { clearPendingEmail, isEmail, readPendingEmail, rememberPendingEmail } from "./session";

type Mode = "password" | "code";
type Step = "email" | "code";
type Field = "email" | "password" | "code";
type Busy = "password" | "request" | "resend" | "verify" | null;

export function LoginScreen() {
  const router = useRouter();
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
  const countdown = useResendCountdown();

  // Only the address and the step survive a reload: passwords and codes never touch storage.
  useEffect(() => {
    const pendingEmail = readPendingEmail("login-code");
    if (!pendingEmail) return;
    setEmail(pendingEmail);
    setMode("code");
    setStep("code");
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
    countdown.reset();
    clearPendingEmail();
  }

  function editEmail() {
    setStep("email");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    countdown.reset();
    clearPendingEmail();
  }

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

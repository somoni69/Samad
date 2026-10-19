"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MIN_PASSWORD } from "@wedom/shared";
import { Button, TextField } from "@wedom/ui";
import { apiRegisterStart, apiRegisterVerify, reasonOf } from "@/lib/api-client";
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

type Step = "form" | "code";
type Field = "name" | "company" | "email" | "password" | "code";
type Busy = "start" | "resend" | "verify" | null;

export function RegisterScreen() {
  const router = useRouter();
  const target = useCrmTarget();
  useRedirectIfSignedIn(target);

  const [step, setStep] = useState<Step>("form");
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<Field | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const countdown = useResendCountdown();

  // The pending address is the only value kept across a reload; the form fields are not saved.
  useEffect(() => {
    const pendingEmail = readPendingEmail("register-code");
    if (!pendingEmail) return;
    setEmail(pendingEmail);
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

  function validate(): { message: string; field: Field } | null {
    if (!name.trim()) return { message: "Укажите имя.", field: "name" };
    if (!company.trim()) return { message: "Укажите компанию.", field: "company" };
    if (!isEmail(email)) return { message: "Проверьте адрес почты.", field: "email" };
    if (password.length < MIN_PASSWORD) {
      return { message: `Пароль должен быть не короче ${MIN_PASSWORD} символов.`, field: "password" };
    }
    return null;
  }

  async function submitForm(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const problem = validate();
    if (problem) {
      showError(problem.message, problem.field);
      return;
    }

    setBusy("start");
    setError("");
    setErrorField(null);
    try {
      const result = await apiRegisterStart({
        name: name.trim(),
        company: company.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      const pendingEmail = (result.email ?? email).trim().toLowerCase();
      setEmail(pendingEmail);
      setCode("");
      setDevCode(result.devCode ?? "");
      setStep("code");
      countdown.start();
      rememberPendingEmail("register-code", pendingEmail);
    } catch (failure) {
      showError(reasonOf(failure));
    } finally {
      setBusy(null);
    }
  }

  async function resendCode() {
    if (pending || countdown.remaining > 0) return;

    // A reload keeps the code step but never the password, so a fresh code needs the form again.
    if (!password) {
      setStep("form");
      setCode("");
      setDevCode("");
      countdown.reset();
      clearPendingEmail();
      showError("Данные компании не сохраняются. Заполните форму заново, чтобы получить новый код.");
      return;
    }

    const problem = validate();
    if (problem) {
      setStep("form");
      setCode("");
      setDevCode("");
      countdown.reset();
      clearPendingEmail();
      showError(problem.message, problem.field);
      return;
    }

    setBusy("resend");
    setError("");
    setErrorField(null);
    try {
      const result = await apiRegisterStart({
        name: name.trim(),
        company: company.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      const pendingEmail = (result.email ?? email).trim().toLowerCase();
      setEmail(pendingEmail);
      setCode("");
      setDevCode(result.devCode ?? "");
      rememberPendingEmail("register-code", pendingEmail);
      countdown.start();
    } catch (failure) {
      showError(reasonOf(failure));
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
      await apiRegisterVerify(email.trim().toLowerCase(), code);
      clearPendingEmail();
      router.replace(target);
      router.refresh();
    } catch (failure) {
      showError(reasonOf(failure), "code");
      setBusy(null);
    }
  }

  function editData() {
    setStep("form");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    countdown.reset();
    clearPendingEmail();
  }

  const title = step === "form" ? "Регистрация компании" : "Подтвердите почту";
  const description =
    step === "form" ? (
      "Создайте рабочее пространство компании. Вы станете директором, а код подтверждения придёт на почту."
    ) : (
      <>
        Код подтверждения отправлен на почту
        <span className="mt-0.5 block break-all text-ink">{email}</span>
      </>
    );

  return (
    <AuthCard
      title={title}
      description={description}
      width="md"
      footer={<AuthFooterLink href="/crm/login">Уже есть аккаунт — войти</AuthFooterLink>}
    >
      {step === "form" ? (
        <form className="flex flex-col gap-3" onSubmit={submitForm} noValidate>
          <TextField
            label="Имя"
            name="name"
            autoComplete="name"
            autoFocus
            required
            value={name}
            disabled={pending}
            aria-invalid={errorField === "name" || undefined}
            aria-describedby={errorField === "name" ? AUTH_ERROR_ID : undefined}
            onChange={(event) => {
              setName(event.target.value);
              clearError();
            }}
          />
          <TextField
            label="Компания"
            name="company"
            autoComplete="organization"
            required
            value={company}
            disabled={pending}
            aria-invalid={errorField === "company" || undefined}
            aria-describedby={errorField === "company" ? AUTH_ERROR_ID : undefined}
            onChange={(event) => {
              setCompany(event.target.value);
              clearError();
            }}
          />
          <TextField
            label="Почта"
            name="email"
            type="email"
            inputMode="email"
            autoComplete="email"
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
            autoComplete="new-password"
            minLength={MIN_PASSWORD}
            required
            hint={`Не короче ${MIN_PASSWORD} символов.`}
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
            {busy === "start" ? "Отправляю код…" : "Создать компанию"}
          </Button>
        </form>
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
              {busy === "verify" ? "Создаю компанию…" : "Подтвердить и войти"}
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
              onClick={() => void resendCode()}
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
            <Button type="button" variant="ghost" className="px-2" disabled={pending} onClick={editData}>
              Изменить данные
            </Button>
          </div>
        </>
      )}
    </AuthCard>
  );
}

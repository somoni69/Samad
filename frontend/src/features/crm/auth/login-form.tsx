"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Button, Tabs, TextField } from "@wedom/ui";
import { formatPhoneKey, phoneKey } from "@wedom/shared";
import { apiLogin, apiSmsRequest, apiSmsVerify, reasonOf } from "@/lib/api-client";
import { AUTH_ERROR_ID, AuthCard, AuthFooterLink, CodeField, DevCodeHint, FormError } from "./auth-shell";
import { useCrmTarget, useRedirectIfSignedIn, useResendCountdown } from "./hooks";
import { clearPendingPhone, readPendingPhone, rememberPendingPhone } from "./session";

type Mode = "password" | "sms";
type Step = "phone" | "code";
type Field = "phone" | "code" | "login" | "password";
type Busy = "request" | "resend" | "verify" | "password" | null;

/**
 * Staff sign-in, two ways: login (e-mail or phone) and password, or the work phone and a 6-digit code by SMS.
 * The password comes first while the SMS gateway is not connected.
 */
export function LoginScreen() {
  const router = useRouter();
  const target = useCrmTarget();
  useRedirectIfSignedIn(target);

  const [mode, setMode] = useState<Mode>("password");
  const [login, setLogin] = useState("");
  const [password, setPassword] = useState("");
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("+992 ");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<Field | null>(null);
  const [busy, setBusy] = useState<Busy>(null);
  const countdown = useResendCountdown();

  // Only the number and the step survive a reload: the code never touches storage.
  useEffect(() => {
    const pending = readPendingPhone();
    if (!pending) return;
    setMode("sms");
    setPhone(pending);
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

  async function requestCode(source: "request" | "resend") {
    if (pending) return;
    const key = phoneKey(phone);
    if (!key) {
      showError("Введите номер: +992 и 9 цифр.", "phone");
      return;
    }
    setBusy(source);
    setError("");
    setErrorField(null);
    try {
      const result = await apiSmsRequest(key);
      const shown = formatPhoneKey(key);
      setPhone(shown);
      setCode("");
      setDevCode(result.devCode ?? "");
      setStep("code");
      countdown.start();
      rememberPendingPhone(shown);
    } catch (failure) {
      showError(reasonOf(failure), source === "request" ? "phone" : null);
    } finally {
      setBusy(null);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (code.length !== 6) {
      showError("Введите шестизначный код из SMS.", "code");
      return;
    }
    setBusy("verify");
    setError("");
    setErrorField(null);
    try {
      await apiSmsVerify(phoneKey(phone) ?? phone, code);
      clearPendingPhone();
      router.replace(target);
      router.refresh();
    } catch (failure) {
      showError(reasonOf(failure), "code");
      setBusy(null);
    }
  }

  async function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    if (!login.trim()) {
      showError("Введите почту или телефон.", "login");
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
      await apiLogin(login.trim(), password);
      router.replace(target);
      router.refresh();
    } catch (failure) {
      showError(reasonOf(failure), "password");
      setPassword("");
      setBusy(null);
    }
  }

  function switchMode(next: Mode) {
    if (pending || next === mode) return;
    setMode(next);
    setError("");
    setErrorField(null);
  }

  function editPhone() {
    setStep("phone");
    setCode("");
    setDevCode("");
    setError("");
    setErrorField(null);
    countdown.reset();
    clearPendingPhone();
  }

  const description =
    mode === "password" ? (
      "Войдите по почте или телефону и паролю."
    ) : step === "phone" ? (
      "Введите рабочий телефон — пришлём код в SMS."
    ) : (
      <>
        Код отправлен в SMS на номер
        <span className="num mt-0.5 block text-ink">{phone}</span>
      </>
    );

  return (
    <AuthCard
      title={mode === "sms" && step === "code" ? "Введите код" : "Вход в CRM"}
      description={description}
      footer={<AuthFooterLink href="/crm/contact">Подключить компанию</AuthFooterLink>}
    >
      {mode === "password" || step === "phone" ? (
        <Tabs
          variant="segmented"
          label="Способ входа"
          className="mb-3"
          tabs={[
            { id: "password", label: "По паролю" },
            { id: "sms", label: "По SMS" },
          ]}
          value={mode}
          onChange={(id) => switchMode(id as Mode)}
        />
      ) : null}
      {mode === "password" ? (
        <form className="flex flex-col gap-3" onSubmit={submitPassword} noValidate>
          <TextField
            label="Почта или телефон"
            name="username"
            autoComplete="username"
            autoFocus
            required
            spellCheck={false}
            value={login}
            disabled={pending}
            aria-invalid={errorField === "login" || undefined}
            aria-describedby={errorField === "login" ? AUTH_ERROR_ID : undefined}
            onChange={(event) => {
              setLogin(event.target.value);
              clearError();
            }}
            placeholder="name@company.tj или +992"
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
      ) : step === "phone" ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            void requestCode("request");
          }}
          noValidate
        >
          <TextField
            label="Телефон"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoFocus
            required
            spellCheck={false}
            className="num"
            value={phone}
            disabled={pending}
            aria-invalid={errorField === "phone" || undefined}
            aria-describedby={errorField === "phone" ? AUTH_ERROR_ID : undefined}
            onChange={(event) => {
              setPhone(event.target.value);
              clearError();
            }}
          />
          {error ? <FormError>{error}</FormError> : null}
          <Button type="submit" variant="primary" className="w-full" disabled={pending}>
            {busy === "request" ? "Отправляю…" : "Получить код"}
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
            <Button type="button" variant="ghost" className="px-2" disabled={pending} onClick={editPhone}>
              Изменить номер
            </Button>
          </div>
        </>
      )}
    </AuthCard>
  );
}

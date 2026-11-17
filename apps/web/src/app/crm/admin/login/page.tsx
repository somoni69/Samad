"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { QRCodeSVG } from "qrcode.react";
import { Alert, Button, focusFirstInvalid, TextField } from "@wedom/ui";
import { AuthCard } from "@/features/crm/auth/auth-shell";
import { apiGet, apiPost, reasonOf } from "@/lib/api-client";

type LoginAnswer = { step: "done" } | { step: "code" } | { step: "setup"; secret: string; uri: string };
type Step = { name: "password" } | { name: "code" } | { name: "setup"; secret: string; uri: string };

/** The secret in groups of four, for typing it into the app by hand when the camera is not at hand. */
const grouped = (secret: string) => secret.replace(/(.{4})/g, "$1 ").trim();

/**
 * Вход администратора Samad: пароль, затем код из приложения-аутентификатора. Учётная запись — сотрудника Samad,
 * а не компании-клиента: вход в CRM компании админ-панель не открывает, и наоборот. При первом входе
 * администратор привязывает приложение (QR-код) и подтверждает кодом.
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [step, setStep] = useState<Step>({ name: "password" });
  const [errors, setErrors] = useState<{ email?: string; password?: string; code?: string }>({});
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  // Уже вошли (cookie жив) — сразу в панель.
  useEffect(() => {
    apiGet("/admin/auth/me")
      .then(() => router.replace("/crm/admin"))
      .catch(() => undefined);
  }, [router]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const form = event.currentTarget;
    const found: typeof errors = {};
    const digits = code.replace(/\D/g, "");
    if (step.name === "password") {
      if (!email.trim()) found.email = "Укажите почту";
      if (!password) found.password = "Укажите пароль";
    } else if (digits.length !== 6) {
      found.code = "Шесть цифр из приложения";
    }
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid(form);
      return;
    }
    setPending(true);
    setError("");
    try {
      const answer = await apiPost<LoginAnswer>("/admin/auth/login", {
        email: email.trim(),
        password,
        ...(step.name === "password" ? {} : { code: digits }),
      });
      if (answer.step === "done") {
        router.replace("/crm/admin");
        return;
      }
      setStep(answer.step === "setup" ? { name: "setup", secret: answer.secret, uri: answer.uri } : { name: "code" });
      setCode("");
    } catch (reason) {
      setError(reasonOf(reason));
      setCode("");
    }
    setPending(false);
  }

  const back = () => {
    setStep({ name: "password" });
    setCode("");
    setError("");
    setErrors({});
  };

  const codeField = (
    <TextField
      label="Код из приложения"
      inputMode="numeric"
      autoComplete="one-time-code"
      autoFocus
      maxLength={7}
      className="num"
      value={code}
      error={errors.code}
      onChange={(event) => {
        setCode(event.target.value.replace(/[^\d ]/g, ""));
        setErrors((prev) => ({ ...prev, code: undefined }));
      }}
      placeholder="000000"
    />
  );

  return (
    <AuthCard
      title="Админ-панель Samad"
      description={
        step.name === "password"
          ? "Пакеты, места и доступ компаний-клиентов. Только для сотрудников Samad."
          : step.name === "code"
            ? "Введите код из приложения-аутентификатора."
            : "Первый вход: привяжите приложение-аутентификатор. Без кода из него панель не откроется."
      }
    >
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        {step.name === "password" ? (
          <>
            <TextField
              label="Почта"
              type="email"
              autoComplete="username"
              value={email}
              error={errors.email}
              onChange={(event) => {
                setEmail(event.target.value);
                setErrors((prev) => ({ ...prev, email: undefined }));
              }}
              placeholder="admin@samad.tj"
            />
            <TextField
              label="Пароль"
              type="password"
              autoComplete="current-password"
              value={password}
              error={errors.password}
              onChange={(event) => {
                setPassword(event.target.value);
                setErrors((prev) => ({ ...prev, password: undefined }));
              }}
            />
          </>
        ) : null}
        {step.name === "setup" ? (
          <>
            <ol className="grid list-decimal gap-1 pl-5 text-[13px] leading-5 text-ink">
              <li>Установите Google Authenticator, Microsoft Authenticator или похожее приложение.</li>
              <li>Отсканируйте QR-код или введите ключ вручную.</li>
              <li>Введите шесть цифр, которые покажет приложение.</li>
            </ol>
            <div className="flex justify-center rounded-ctl border border-line bg-white p-3">
              <QRCodeSVG value={step.uri} size={176} marginSize={2} bgColor="#FFFFFF" fgColor="#111315" level="M" title="QR-код для приложения-аутентификатора" />
            </div>
            <p className="text-[12px] leading-4 text-secondary">
              Ключ для ввода вручную: <span className="num select-all text-ink">{grouped(step.secret)}</span>
            </p>
            {codeField}
          </>
        ) : null}
        {step.name === "code" ? codeField : null}
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={pending}>
          {pending ? "Проверяю…" : step.name === "password" ? "Далее" : step.name === "setup" ? "Привязать и войти" : "Войти"}
        </Button>
        {step.name === "password" ? null : (
          <Button type="button" className="w-full" onClick={back} disabled={pending}>
            Назад
          </Button>
        )}
        {step.name === "code" ? (
          <p className="text-[12px] leading-4 text-secondary">Нет доступа к телефону? Код входа сбрасывает владелец в разделе «Администраторы».</p>
        ) : null}
      </form>
    </AuthCard>
  );
}

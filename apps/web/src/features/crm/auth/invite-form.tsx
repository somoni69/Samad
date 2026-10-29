"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { MIN_PASSWORD } from "@wedom/shared";
import { Button, TextField } from "@wedom/ui";
import { apiInviteVerify, reasonOf, type AuthResult } from "@/lib/api-client";
import {
  AUTH_ERROR_ID,
  AuthCard,
  AuthFooterLink,
  CodeField,
  DevCodeHint,
  FormError,
} from "./auth-shell";
import { useCrmTarget } from "./hooks";
import { clearPendingEmail, isEmail } from "./session";

type Field = "email" | "code" | "password";

/** The invited person confirms the code from the letter and sets their own password. */
export function InviteScreen() {
  const router = useRouter();
  const target = useCrmTarget();

  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [devCode, setDevCode] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<Field | null>(null);
  const [busy, setBusy] = useState(false);

  const pending = busy;

  function showError(message: string, field: Field | null = null) {
    setError(message);
    setErrorField(field);
  }

  function clearError() {
    if (!error) return;
    setError("");
    setErrorField(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const value = email.trim().toLowerCase();
    if (!value) {
      showError("Укажите почту.", "email");
      return;
    }
    if (!isEmail(value)) {
      showError("Проверьте адрес почты.", "email");
      return;
    }
    if (code.length !== 6) {
      showError("Введите шестизначный код из письма.", "code");
      return;
    }
    if (password.length < MIN_PASSWORD) {
      showError(`Пароль должен быть не короче ${MIN_PASSWORD} символов.`, "password");
      return;
    }

    setBusy(true);
    setError("");
    setErrorField(null);
    try {
      const result = await apiInviteVerify(value, code, password);
      // A local stand prints the code instead of sending it: show it the same way as elsewhere.
      setDevCode((result as AuthResult & { devCode?: string }).devCode ?? "");
      clearPendingEmail();
      router.replace(target);
      router.refresh();
    } catch (failure) {
      showError(reasonOf(failure), "code");
      setBusy(false);
    }
  }

  return (
    <AuthCard
      title="Приглашение в CRM"
      description="Директор пригласил вас в рабочее пространство компании. Введите код из письма, отправленного на почту, на которую пришло приглашение, и задайте свой пароль."
      width="md"
      footer={<AuthFooterLink href="/crm/login">Уже есть аккаунт — войти</AuthFooterLink>}
    >
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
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
        <TextField
          label="Новый пароль"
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
        {devCode ? (
          <div>
            <DevCodeHint code={devCode} />
          </div>
        ) : null}
        <Button type="submit" variant="primary" className="w-full" disabled={pending}>
          {busy ? "Проверяю…" : "Войти в CRM"}
        </Button>
      </form>
    </AuthCard>
  );
}

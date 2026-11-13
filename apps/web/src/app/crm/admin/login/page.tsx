"use client";

import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button, focusFirstInvalid, TextField } from "@wedom/ui";
import { AuthCard } from "@/features/crm/auth/auth-shell";
import { apiGet, apiPost, reasonOf } from "@/lib/api-client";

/**
 * Вход администратора Samad. Это отдельная учётная запись сервера (ADMIN_EMAIL), а не сотрудник какой-либо
 * компании-клиента: вход в CRM компании админ-панель не открывает, и наоборот.
 */
export default function AdminLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({});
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
    if (!email.trim()) found.email = "Укажите почту";
    if (!password) found.password = "Укажите пароль";
    setErrors(found);
    if (found.email || found.password) {
      focusFirstInvalid(form);
      return;
    }
    setPending(true);
    setError("");
    try {
      await apiPost("/admin/auth/login", { email: email.trim(), password });
      router.replace("/crm/admin");
    } catch (reason) {
      setError(reasonOf(reason));
      setPending(false);
    }
  }

  return (
    <AuthCard title="Админ-панель Samad" description="Пакеты, места и доступ компаний-клиентов. Только для сотрудников Samad.">
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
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
        {error ? <Alert>{error}</Alert> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={pending}>
          {pending ? "Вхожу…" : "Войти"}
        </Button>
      </form>
    </AuthCard>
  );
}

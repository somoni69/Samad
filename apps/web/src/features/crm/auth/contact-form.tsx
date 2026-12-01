"use client";

import { useState, type FormEvent } from "react";
import { Button, TextArea, TextField } from "@wedom/ui";
import { apiPost, reasonOf } from "@/lib/api-client";
import { AUTH_ERROR_ID, AuthCard, AuthFooterLink, AuthNotice, FormError } from "./auth-shell";

type Field = "name" | "phone" | "email";

const digits = (value: string) => value.replace(/\D/g, "");

/**
 * «Связаться с менеджером». Компанию в Samad подключают менеджеры: человек оставляет заявку, менеджер звонит,
 * администратор создаёт компанию, директор входит по своему телефону кодом из SMS. Самостоятельной регистрации нет.
 */
export function ContactManagerScreen() {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+992 ");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [comment, setComment] = useState("");
  // Ловушка для ботов: поле скрыто от людей и от программ чтения экрана.
  const [website, setWebsite] = useState("");
  const [error, setError] = useState("");
  const [errorField, setErrorField] = useState<Field | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  function fail(message: string, field: Field | null) {
    setError(message);
    setErrorField(field);
    if (field) window.setTimeout(() => document.querySelector<HTMLElement>(`[name="${field}"]`)?.focus(), 0);
  }

  function clearError() {
    if (!error) return;
    setError("");
    setErrorField(null);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    if (name.trim().length < 2) return fail("Как к вам обращаться?", "name");
    const count = digits(phone).length;
    if (count < 9 || count > 15) return fail("Укажите телефон, по которому менеджер вам позвонит.", "phone");
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return fail("Почта указана с ошибкой.", "email");
    setBusy(true);
    setError("");
    setErrorField(null);
    try {
      await apiPost("/contact-requests", {
        name: name.trim(),
        phone: phone.trim(),
        company: company.trim(),
        email: email.trim(),
        comment: comment.trim(),
        source: window.location.pathname,
        website,
      });
      setSent(true);
    } catch (reason) {
      fail(reasonOf(reason), null);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <AuthCard
        title="Заявка принята"
        description="Менеджер Samad позвонит вам в рабочее время, расскажет о подключении и ответит на вопросы."
        footer={<AuthFooterLink href="/crm/login">Вход для клиентов</AuthFooterLink>}
      >
        <AuthNotice>
          Мы перезвоним на номер <span className="num whitespace-nowrap text-ink">{phone.trim()}</span>. После подключения директор войдёт в CRM по своему телефону — код придёт в SMS.
        </AuthNotice>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Подключение Samad"
      width="md"
      description="Оставьте телефон — менеджер свяжется с вами, подберёт пакет и подключит компанию."
      footer={<AuthFooterLink href="/crm/login">Уже подключены? Войти</AuthFooterLink>}
    >
      <form className="flex flex-col gap-3" onSubmit={submit} noValidate>
        <TextField
          label="Имя"
          name="name"
          autoComplete="name"
          required
          value={name}
          disabled={busy}
          aria-invalid={errorField === "name" || undefined}
          aria-describedby={errorField === "name" ? AUTH_ERROR_ID : undefined}
          onChange={(event) => {
            setName(event.target.value);
            clearError();
          }}
        />
        <TextField
          label="Телефон"
          name="phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          value={phone}
          disabled={busy}
          aria-invalid={errorField === "phone" || undefined}
          aria-describedby={errorField === "phone" ? AUTH_ERROR_ID : undefined}
          onChange={(event) => {
            setPhone(event.target.value);
            clearError();
          }}
        />
        <TextField
          label="Компания"
          name="company"
          autoComplete="organization"
          hint="Необязательно"
          value={company}
          disabled={busy}
          onChange={(event) => setCompany(event.target.value)}
        />
        <TextField
          label="Почта"
          name="email"
          type="email"
          inputMode="email"
          autoComplete="email"
          spellCheck={false}
          hint="Необязательно"
          value={email}
          disabled={busy}
          aria-invalid={errorField === "email" || undefined}
          aria-describedby={errorField === "email" ? AUTH_ERROR_ID : undefined}
          onChange={(event) => {
            setEmail(event.target.value);
            clearError();
          }}
        />
        <TextArea
          label="Комментарий"
          name="comment"
          rows={3}
          maxLength={1000}
          placeholder="Сколько ЖК и квартир, что важно в первую очередь"
          value={comment}
          disabled={busy}
          onChange={(event) => setComment(event.target.value)}
        />
        <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
          <label>
            Сайт
            <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} />
          </label>
        </div>
        {error ? <FormError>{error}</FormError> : null}
        <Button type="submit" variant="primary" className="w-full" disabled={busy}>
          {busy ? "Отправляю…" : "Отправить заявку"}
        </Button>
      </form>
    </AuthCard>
  );
}

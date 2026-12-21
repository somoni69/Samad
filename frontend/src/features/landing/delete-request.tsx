"use client";

import { useId, useState, type FormEvent } from "react";
import { apiPost, reasonOf } from "@/lib/api-client";
import { FieldBox } from "./contact";
import { Check } from "./icons";

type Field = "name" | "phone";

const WHO = [
  { id: "staff", label: "Я сотрудник", note: "сотрудник, вход в CRM" },
  { id: "buyer", label: "Я покупатель", note: "покупатель, кабинет покупателя" },
] as const;

/**
 * Запрос на удаление аккаунта (/privacy#delete). Уходит тем же путём, что заявка на подключение, и виден администратору
 * в «Заявках»; первая строка комментария и адрес страницы отличают его от заявки. Сам аккаунт форма не трогает:
 * личность проверяет человек.
 */
export function DeleteRequestForm() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const id = (field: string) => `${uid}-${field}`;
  const [who, setWho] = useState<(typeof WHO)[number]["id"]>("staff");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+992 ");
  const [company, setCompany] = useState("");
  const [comment, setComment] = useState("");
  // Ловушка для ботов: поле скрыто от людей и от программ чтения экрана.
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const found: Partial<Record<Field, string>> = {};
    if (name.trim().length < 2) found.name = "Укажите имя, на которое открыт аккаунт.";
    const count = phone.replace(/\D/g, "").length;
    if (count < 9 || count > 15) found.phone = "Телефон, с которым вы входите: от 9 до 15 цифр.";
    setErrors(found);
    setServerError("");
    const first = (["name", "phone"] as Field[]).find((field) => found[field]);
    if (first) {
      window.setTimeout(() => document.getElementById(id(first))?.focus(), 0);
      return;
    }
    setBusy(true);
    try {
      const note = WHO.find((item) => item.id === who)?.note ?? "";
      await apiPost("/contact-requests", {
        name: name.trim(),
        phone: phone.trim(),
        company: company.trim(),
        comment: `УДАЛЕНИЕ АККАУНТА (${note}). ${comment.trim()}`.trim(),
        source: "/privacy",
        website,
      });
      setSent(true);
    } catch (reason) {
      setServerError(reasonOf(reason));
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <div className="lp-contact-panel">
        <div className="lp-contact-done" role="status">
          <span className="lp-contact-done-mark" aria-hidden>
            <Check size={22} />
          </span>
          <h2>Запрос принят</h2>
          <p>
            Мы свяжемся с вами по номеру <span className="lp-mono">{phone.trim()}</span>, чтобы подтвердить, что аккаунт ваш, и удалим его в течение 30
            дней.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="lp-contact-panel">
      <form className="lp-form" onSubmit={submit} noValidate aria-label="Запрос на удаление аккаунта">
        <h3 className="lp-form-title">Запрос на удаление</h3>
        <fieldset className="lp-choice" disabled={busy}>
          <legend>Кто вы</legend>
          {WHO.map((item) => (
            <label key={item.id}>
              <input type="radio" name="who" value={item.id} checked={who === item.id} onChange={() => setWho(item.id)} />
              {item.label}
            </label>
          ))}
        </fieldset>
        <FieldBox id={id("name")} label="Имя" error={errors.name}>
          <input
            id={id("name")}
            name="name"
            autoComplete="name"
            required
            maxLength={120}
            value={name}
            disabled={busy}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={errors.name ? `${id("name")}-error` : undefined}
            onChange={(event) => {
              setName(event.target.value);
              setErrors((prev) => ({ ...prev, name: undefined }));
            }}
          />
        </FieldBox>
        <FieldBox id={id("phone")} label="Телефон аккаунта" error={errors.phone}>
          <input
            id={id("phone")}
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            required
            maxLength={40}
            className="lp-mono"
            value={phone}
            disabled={busy}
            aria-invalid={errors.phone ? true : undefined}
            aria-describedby={errors.phone ? `${id("phone")}-error` : undefined}
            onChange={(event) => {
              setPhone(event.target.value);
              setErrors((prev) => ({ ...prev, phone: undefined }));
            }}
          />
        </FieldBox>
        <FieldBox id={id("company")} label="Застройщик" optional>
          <input
            id={id("company")}
            name="company"
            autoComplete="organization"
            maxLength={160}
            value={company}
            disabled={busy}
            onChange={(event) => setCompany(event.target.value)}
          />
        </FieldBox>
        <FieldBox id={id("comment")} label="Комментарий" optional>
          <textarea
            id={id("comment")}
            name="comment"
            rows={3}
            maxLength={800}
            placeholder="Например: удалить только аккаунт или все личные данные"
            value={comment}
            disabled={busy}
            onChange={(event) => setComment(event.target.value)}
          />
        </FieldBox>
        <div aria-hidden="true" className="lp-trap">
          <label>
            Сайт
            <input tabIndex={-1} autoComplete="off" name="website" value={website} onChange={(event) => setWebsite(event.target.value)} />
          </label>
        </div>
        {serverError ? (
          <p className="lp-form-alert" role="alert">
            {serverError}
          </p>
        ) : null}
        <button type="submit" className="lp-btn lp-btn-primary lp-form-submit" disabled={busy}>
          {busy ? "Отправляю…" : "Отправить запрос"}
        </button>
      </form>
    </div>
  );
}

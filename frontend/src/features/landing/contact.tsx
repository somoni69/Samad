"use client";

import Link from "next/link";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { telHref, whatsappHref } from "@wedom/shared";
import { apiPost, reasonOf } from "@/lib/api-client";
import { SALES_PHONE } from "./site";
import { ArrowRight, Check, Crosshair } from "./icons";

type Field = "name" | "phone" | "email";
type Errors = Partial<Record<Field, string>>;

const digits = (value: string) => value.replace(/\D/g, "");

const NEXT_STEPS = [
  { title: "Звонок менеджера", text: "В рабочее время: расскажет о подключении и ответит на вопросы." },
  { title: "Показ на ваших объектах", text: "Заводим ваш блок и показываем шахматку, договор и кассу на нём." },
  { title: "Подключение компании", text: "Подбираем пакеты, создаём компанию, директор получает доступ в CRM." },
];

/** Поле формы: подпись над полем, пометка «необязательно», ошибка под полем и связь через aria-describedby. */
export function FieldBox({
  id,
  label,
  optional,
  error,
  children,
}: {
  id: string;
  label: string;
  optional?: boolean;
  error?: string;
  children: ReactNode;
}) {
  return (
    <div className="lp-field" data-invalid={error ? "true" : undefined}>
      <label htmlFor={id}>
        {label}
        {optional ? <span className="lp-field-opt">необязательно</span> : null}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="lp-field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * «Оставить заявку» в виде лендинга. Компанию в Samad подключают менеджеры: человек оставляет заявку, менеджер звонит,
 * администратор создаёт компанию. Самостоятельной регистрации нет. Ошибка показывается у поля, курсор встаёт
 * в первое неверное поле; ответ сервера (лимит, сбой) — строкой над кнопкой.
 */
export function ContactPage() {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const ids = { name: `${uid}-name`, phone: `${uid}-phone`, company: `${uid}-company`, email: `${uid}-email`, comment: `${uid}-comment` };
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("+992 ");
  const [company, setCompany] = useState("");
  const [email, setEmail] = useState("");
  const [comment, setComment] = useState("");
  // Ловушка для ботов: поле скрыто от людей и от программ чтения экрана.
  const [website, setWebsite] = useState("");
  const [errors, setErrors] = useState<Errors>({});
  const [serverError, setServerError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);

  const clear = (field: Field) => setErrors((prev) => (prev[field] ? { ...prev, [field]: undefined } : prev));
  const describe = (field: Field) => (errors[field] ? `${ids[field]}-error` : undefined);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const found: Errors = {};
    if (name.trim().length < 2) found.name = "Как к вам обращаться?";
    const count = digits(phone).length;
    if (count < 9 || count > 15) found.phone = "Телефон, по которому менеджер вам позвонит: от 9 до 15 цифр.";
    if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) found.email = "Почта указана с ошибкой.";
    setErrors(found);
    setServerError("");
    const first = (["name", "phone", "email"] as Field[]).find((field) => found[field]);
    if (first) {
      window.setTimeout(() => document.getElementById(ids[first])?.focus(), 0);
      return;
    }
    setBusy(true);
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
      window.scrollTo({ top: 0, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    } catch (reason) {
      setServerError(reasonOf(reason));
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="lp-contact">
      <section className="lp-page-hero lp-contact-hero">
        <div className="lp-wrap lp-contact-grid">
          <div className="lp-contact-copy">
            <h1 className="lp-rise" style={{ "--i": 0 } as React.CSSProperties}>
              Подключение Samad
            </h1>
            <p className="lp-lead lp-rise" style={{ "--i": 1 } as React.CSSProperties}>
              Оставьте телефон — менеджер свяжется с вами, подберёт пакет и подключит компанию.
            </p>
            <ol className="lp-contact-steps lp-rise" style={{ "--i": 2 } as React.CSSProperties}>
              {NEXT_STEPS.map((step) => (
                <li key={step.title}>
                  <span className="lp-step-dot" aria-hidden>
                    <Check size={14} />
                  </span>
                  <div>
                    <h2 className="lp-contact-step-title">{step.title}</h2>
                    <p>{step.text}</p>
                  </div>
                </li>
              ))}
            </ol>
            <div className="lp-contact-direct lp-rise" style={{ "--i": 3 } as React.CSSProperties}>
              <p>Удобнее позвонить или написать:</p>
              <div className="lp-actions">
                <a href={telHref(SALES_PHONE)} className="lp-btn lp-btn-ghost lp-mono">
                  {SALES_PHONE}
                </a>
                <a href={whatsappHref(SALES_PHONE)} className="lp-btn lp-btn-ghost">
                  WhatsApp
                </a>
              </div>
            </div>
          </div>

          <div className="lp-contact-panel lp-rise" style={{ "--i": 2 } as React.CSSProperties}>
            <Crosshair at="tl" />
            <Crosshair at="br" />
            {sent ? (
              <div className="lp-contact-done" role="status">
                <span className="lp-contact-done-mark" aria-hidden>
                  <Check size={22} />
                </span>
                <h2>Заявка принята</h2>
                <p>
                  Менеджер Samad позвонит на номер <span className="lp-mono">{phone.trim()}</span> в рабочее время, расскажет о подключении и ответит на
                  вопросы.
                </p>
                <div className="lp-actions">
                  <Link href="/" className="lp-btn lp-btn-primary">
                    На главную
                    <ArrowRight />
                  </Link>
                  <Link href="/chessboard" className="lp-btn lp-btn-ghost">
                    Как устроена шахматка
                  </Link>
                </div>
              </div>
            ) : (
              <form className="lp-form" onSubmit={submit} noValidate aria-label="Заявка на подключение">
                <h2 className="lp-form-title">Заявка на подключение</h2>
                <FieldBox id={ids.name} label="Имя" error={errors.name}>
                  <input
                    id={ids.name}
                    name="name"
                    autoComplete="name"
                    required
                    maxLength={120}
                    value={name}
                    disabled={busy}
                    aria-invalid={errors.name ? true : undefined}
                    aria-describedby={describe("name")}
                    onChange={(event) => {
                      setName(event.target.value);
                      clear("name");
                    }}
                  />
                </FieldBox>
                <FieldBox id={ids.phone} label="Телефон" error={errors.phone}>
                  <input
                    id={ids.phone}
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
                    aria-describedby={describe("phone")}
                    onChange={(event) => {
                      setPhone(event.target.value);
                      clear("phone");
                    }}
                  />
                </FieldBox>
                <div className="lp-form-pair">
                  <FieldBox id={ids.company} label="Компания" optional>
                    <input
                      id={ids.company}
                      name="company"
                      autoComplete="organization"
                      maxLength={160}
                      value={company}
                      disabled={busy}
                      onChange={(event) => setCompany(event.target.value)}
                    />
                  </FieldBox>
                  <FieldBox id={ids.email} label="Почта" optional error={errors.email}>
                    <input
                      id={ids.email}
                      name="email"
                      type="email"
                      inputMode="email"
                      autoComplete="email"
                      spellCheck={false}
                      maxLength={200}
                      value={email}
                      disabled={busy}
                      aria-invalid={errors.email ? true : undefined}
                      aria-describedby={describe("email")}
                      onChange={(event) => {
                        setEmail(event.target.value);
                        clear("email");
                      }}
                    />
                  </FieldBox>
                </div>
                <FieldBox id={ids.comment} label="Комментарий" optional>
                  <textarea
                    id={ids.comment}
                    name="comment"
                    rows={3}
                    maxLength={1000}
                    placeholder="Сколько ЖК и квартир, что важно в первую очередь"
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
                  {busy ? "Отправляю…" : "Отправить заявку"}
                  {busy ? null : <ArrowRight />}
                </button>
                <p className="lp-form-foot">
                  Как мы храним данные из заявки:{" "}
                  <Link href="/privacy" className="lp-link">
                    политика конфиденциальности
                  </Link>
                </p>
                <p className="lp-form-foot">
                  Уже подключены?{" "}
                  <Link href="/crm/login" className="lp-link">
                    Войти в CRM
                  </Link>
                </p>
              </form>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}

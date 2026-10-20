"use client";

import { Button, TextField } from "@wedom/ui";
import { Photo } from "@/components/media/photo";
import { useState, type FormEvent } from "react";
import { portalLogin } from "@/lib/portal-session";
import { useDemoActions } from "@/lib/use-demo";

export function PortalLogin() {
  const actions = useDemoActions();
  const [phone, setPhone] = useState("");
  const [code, setCode] = useState("");
  const [reason, setReason] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = (await portalLogin(phone, code)) ?? (await actions.loginPortal(phone));
    setReason(result.ok ? null : result.reason);
  }

  return (
    <div className="grid gap-10 min-[900px]:grid-cols-[minmax(0,1fr)_minmax(0,0.95fr)]">
      <section aria-labelledby="portal-login-title" className="w-full max-w-[400px] py-2 min-[900px]:py-10">
        <h1 id="portal-login-title" className="font-display text-[30px] font-light leading-[1.08] tracking-[-0.04em] text-ink [text-wrap:balance] sm:text-[34px]">
          Вход в кабинет покупателя
        </h1>
        <p className="mt-3 text-[14px] leading-[1.55] text-secondary">
          Введите телефон и код доступа, который выдаёт офис. В демо-песочнице код не нужен.
        </p>
        <form className="mt-7 flex flex-col gap-3" onSubmit={onSubmit}>
          <TextField
            label="Телефон"
            name="phone"
            type="tel"
            inputMode="tel"
            autoComplete="tel"
            autoFocus
            spellCheck={false}
            value={phone}
            aria-invalid={reason ? true : undefined}
            onChange={(event) => {
              setPhone(event.target.value);
              if (reason) setReason(null);
            }}
            hint="Подойдёт номер из карточки: с плюсом и пробелами или одними цифрами."
          />
          <TextField
            label="Код доступа"
            name="code"
            inputMode="numeric"
            autoComplete="one-time-code"
            spellCheck={false}
            value={code}
            onChange={(event) => {
              setCode(event.target.value.replace(/\D/g, "").slice(0, 6));
              if (reason) setReason(null);
            }}
            hint="6 цифр. В демо-режиме оставьте пустым."
          />
          {reason ? (
            <p className="text-[13px] leading-5 text-bad-ink" role="alert">
              {reason}
            </p>
          ) : null}
          <Button type="submit" variant="primary" className="mt-1 w-full">
            Войти
          </Button>
        </form>
      </section>
      <figure className="relative hidden min-h-[520px] overflow-hidden bg-subtle min-[900px]:block">
        <Photo
          name="balcony-warm"
          widths={[700, 1200, 1800]}
          sizes="(min-width: 900px) 44vw, 1px"
          className="absolute inset-0 h-full w-full object-cover"
        />
        <figcaption className="absolute bottom-4 right-4 bg-[oklch(0.16_0.006_70/0.72)] px-2 py-1 text-[11px] leading-4 text-[oklch(0.94_0.008_85)]">
          Фото: Mylène Haudebourg / Unsplash
        </figcaption>
      </figure>
    </div>
  );
}

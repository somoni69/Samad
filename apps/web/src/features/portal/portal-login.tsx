"use client";

import { Button, Panel, TextField } from "@wedom/ui";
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
    <Panel className="max-w-md px-4 py-5">
      <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">Вход в кабинет покупателя</h1>
      <p className="mt-2 text-[13px] leading-5 text-secondary">
        Введите телефон и код доступа, который выдаёт офис. В демо-песочнице код не нужен.
      </p>
      <form className="mt-4 flex flex-col gap-3" onSubmit={onSubmit}>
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
        <div>
          <Button type="submit" variant="primary">
            Войти
          </Button>
        </div>
      </form>
    </Panel>
  );
}

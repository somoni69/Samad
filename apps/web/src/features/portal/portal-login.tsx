"use client";

import { Button, Panel, TextField } from "@wedom/ui";
import { useState, type FormEvent } from "react";
import { portalLogin } from "@/lib/portal-session";
import { useDemoActions } from "@/lib/use-demo";

export function PortalLogin() {
  const actions = useDemoActions();
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState<string | null>(null);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = (await portalLogin(phone)) ?? (await actions.loginPortal(phone));
    setReason(result.ok ? null : result.reason);
  }

  return (
    <Panel className="max-w-md px-4 py-5">
      <h1 className="text-[20px] font-semibold tracking-[-0.015em] text-ink">Вход по номеру телефона</h1>
      <p className="mt-2 text-[13px] leading-5 text-secondary">
        Это демо-песочница: кабинет открывается телефоном из карточки покупателя, без пароля.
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
        {reason ? (
          <p className="text-[13px] leading-5 text-[#7F1D1D]" role="alert">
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

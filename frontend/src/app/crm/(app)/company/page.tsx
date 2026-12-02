"use client";

import { useEffect, useState } from "react";
import { editsDaysLeft, editsUntil, formatDate, licenceDaysLeft, PACKAGES } from "@wedom/shared";
import { Badge, Button, focusFirstInvalid, PageHeader, Panel, TextField } from "@wedom/ui";
import { announceDone } from "@/lib/action-feedback";
import { apiMe, apiUpdateTenant, reasonOf } from "@/lib/api-client";
import { setLiveBase } from "@/lib/api-sync";
import { createLiveBase } from "@/lib/live-state";
import { licenceEndsText } from "@/components/shell/licence-notice";
import { useLicence } from "@/lib/licence";
import { useCan } from "@/lib/permissions";
import { useAppState } from "@/lib/app-state";

export default function CompanyPage() {
  const state = useAppState();
  const can = useCan("users");
  const tenant = state.tenant;
  const { licence } = useLicence();
  const daysLeft = licenceDaysLeft(licence);
  const editsEnd = editsUntil(licence);
  const editsLeft = editsDaysLeft(licence);

  const [name, setName] = useState(tenant.name);
  const [inn, setInn] = useState(tenant.inn);
  const [city, setCity] = useState(tenant.city);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [nameError, setNameError] = useState("");
  // «Сохранить» нужна, только когда что-то правили: иначе кнопка в шапке зовёт к лишнему действию.
  const dirty = name.trim() !== tenant.name || inn.trim() !== tenant.inn || city.trim() !== tenant.city;

  // Значения подтягиваются из профиля компании: после правки сервер отдаёт новую карточку.
  useEffect(() => {
    setName(tenant.name);
    setInn(tenant.inn);
    setCity(tenant.city);
  }, [tenant]);

  if (!can.view) {
    return (
      <>
        <PageHeader title="Компания" description="Название, ИНН и город компании; лицензия Samad — ниже." />
        <Panel className="px-4 py-6 text-[13px] text-secondary">
          Нет прав на этот раздел. Их выдаёт директор во вкладке «Права ролей».
        </Panel>
      </>
    );
  }

  async function save() {
    if (saving || !dirty) return;
    if (!name.trim()) {
      setNameError("Укажите название компании.");
      focusFirstInvalid(document);
      return;
    }
    setSaving(true);
    setError("");
    try {
      await apiUpdateTenant({
        name: name.trim(),
        inn: inn.trim(),
        city: city.trim(),
      });
      const profile = await apiMe();
      setLiveBase(createLiveBase(profile));
      announceDone("Карточка компании сохранена");
    } catch (reason) {
      setError(reasonOf(reason));
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Компания"
        description="Название, ИНН и город компании; лицензия Samad — ниже."
        actions={
          can.edit ? (
            <Button variant="primary" onClick={() => void save()} disabled={saving || !dirty}>
              {saving ? "Сохраняю…" : "Сохранить"}
            </Button>
          ) : null
        }
      />
      <Panel className="p-4">
        <div className="grid gap-4 md:grid-cols-2">
          <TextField
            label="Название компании"
            value={name}
            disabled={!can.edit}
            error={nameError}
            onChange={(event) => {
              setName(event.target.value);
              if (nameError) setNameError("");
            }}
            placeholder="ООО «Дом»"
          />
          <TextField
            label="ИНН"
            value={inn}
            disabled={!can.edit}
            onChange={(event) => setInn(event.target.value)}
            placeholder="123456789"
          />
          <TextField
            label="Город"
            value={city}
            disabled={!can.edit}
            onChange={(event) => setCity(event.target.value)}
            placeholder="Душанбе"
          />
        </div>
        {error ? (
          <p className="mt-4 border-t border-line pt-3 text-[12px] text-bad-ink" role="alert">
            {error}
          </p>
        ) : null}
      </Panel>
      <Panel className="mt-4 p-4">
        <h2 className="wedom-block-title">Лицензия Samad</h2>
        <p className="mt-1 text-[12px] leading-4 text-secondary">
          Пакеты и места задаёт Samad. Лицензия оплачивается один раз и действует бессрочно. Чтобы расширить её, напишите своему менеджеру Samad.
        </p>
        <dl className="mt-3 grid gap-3 text-[13px] md:grid-cols-4">
          <div>
            <dt className="text-[12px] text-muted">Пакеты</dt>
            <dd className="mt-1 flex flex-wrap gap-1">
              {licence && licence.packages.length === 0 ? <span className="text-secondary">только база</span> : null}
              {PACKAGES.filter((item) => !licence || licence.packages.includes(item.id)).map((item) => (
                <Badge key={item.id} tone="installment">
                  {item.title}
                </Badge>
              ))}
              {/* Неподключённые пакеты тоже названы: так видно, что можно попросить у Samad. */}
              {licence && licence.packages.length < PACKAGES.length ? (
                <span className="basis-full text-[12px] text-muted">
                  Не подключены: {PACKAGES.filter((item) => !licence.packages.includes(item.id)).map((item) => item.title).join(", ")}
                </span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Сотрудники с доступом</dt>
            <dd className="num mt-1 text-ink">
              {licence ? (licence.seatLimit === null ? `${licence.seatsUsed}, без ограничения` : `${licence.seatsUsed} из ${licence.seatLimit}`) : "—"}
              {licence && licence.seatLimit !== null && licence.seatsUsed >= licence.seatLimit ? (
                <span className="mt-0.5 block text-[12px] text-secondary">Мест нет: нового сотрудника не добавить</span>
              ) : null}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Лицензия</dt>
            <dd className="mt-1 text-ink">
              {licence?.paidAt ? (
                <>
                  Бессрочная, оплачена <span className="num">{formatDate(licence.paidAt)}</span>
                </>
              ) : licence?.paidUntil ? (
                <>
                  Пробный доступ до <span className="num">{formatDate(licence.paidUntil)}</span>
                  {daysLeft !== null && daysLeft >= 0 && daysLeft <= 30 ? <span className="text-secondary">, {licenceEndsText(daysLeft)}</span> : null}
                </>
              ) : (
                "без срока"
              )}
            </dd>
          </div>
          {editsEnd ? (
            <div>
              <dt className="text-[12px] text-muted">Правки</dt>
              <dd className="mt-1 text-ink">
                {(editsLeft ?? 0) < 0 ? (
                  <>
                    Срок правок закончился <span className="num">{formatDate(editsEnd)}</span>
                  </>
                ) : (
                  <>
                    Принимаем до <span className="num">{formatDate(editsEnd)}</span> включительно
                    <span className="mt-0.5 block text-[12px] text-secondary">30 дней после оплаты. Пишите менеджеру Samad.</span>
                  </>
                )}
              </dd>
            </div>
          ) : null}
        </dl>
      </Panel>
    </>
  );
}

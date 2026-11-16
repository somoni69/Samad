"use client";

import { useEffect, useState } from "react";
import { formatDate, licenceDaysLeft, PACKAGES } from "@wedom/shared";
import { Badge, Button, PageHeader, Panel, TextField } from "@wedom/ui";
import { apiMe, apiUpdateTenant, reasonOf } from "@/lib/api-client";
import { setLiveBase } from "@/lib/api-sync";
import { createLiveBase } from "@/lib/live-state";
import { licenceEndsText } from "@/components/shell/licence-notice";
import { useLicence } from "@/lib/licence";
import { useCan } from "@/lib/permissions";
import { useDemo } from "@/lib/use-demo";

export default function CompanyPage() {
  const state = useDemo();
  const can = useCan("users");
  const tenant = state.tenant;
  const { licence } = useLicence();
  const daysLeft = licenceDaysLeft(licence);

  const [name, setName] = useState(tenant.name);
  const [inn, setInn] = useState(tenant.inn);
  const [city, setCity] = useState(tenant.city);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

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
    if (saving) return;
    if (!name.trim()) {
      setError("Укажите название компании.");
      return;
    }
    setSaving(true);
    setError("");
    setNote("");
    try {
      await apiUpdateTenant({
        name: name.trim(),
        inn: inn.trim(),
        city: city.trim(),
      });
      const profile = await apiMe();
      setLiveBase(createLiveBase(profile));
      setNote("Карточка сохранена: новые значения уже видны в шапке и расчётах.");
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
            <Button variant="primary" onClick={() => void save()} disabled={saving}>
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
            onChange={(event) => setName(event.target.value)}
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
        {note ? (
          <p className="mt-4 border-t border-line pt-3 text-[12px] text-secondary" role="status">
            {note}
          </p>
        ) : null}
        {error ? (
          <p className="mt-4 border-t border-line pt-3 text-[12px] text-bad-ink" role="alert">
            {error}
          </p>
        ) : null}
      </Panel>
      <Panel className="mt-4 p-4">
        <h2 className="wedom-block-title">Лицензия Samad</h2>
        <p className="mt-1 text-[12px] leading-4 text-secondary">
          Пакеты, места, срок и тариф задаёт Samad. Чтобы расширить или продлить лицензию, напишите своему менеджеру Samad.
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
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Сотрудники с доступом</dt>
            <dd className="num mt-1 text-ink">
              {licence ? (licence.seatLimit === null ? `${licence.seatsUsed}, без ограничения` : `${licence.seatsUsed} из ${licence.seatLimit}`) : "—"}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Оплачено до</dt>
            <dd className="mt-1 text-ink">
              {licence?.paidUntil ? (
                <>
                  <span className="num">{formatDate(licence.paidUntil)}</span>
                  {daysLeft !== null && daysLeft >= 0 && daysLeft <= 30 ? <span className="text-secondary">, {licenceEndsText(daysLeft)}</span> : null}
                </>
              ) : (
                "без срока"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[12px] text-muted">Тариф</dt>
            <dd className="num mt-1 text-ink">
              {tenant.tariffPerUnit ? `${tenant.tariffPerUnit} TJS за квартиру в год` : "—"}
              {tenant.minAnnualFee ? `, не меньше ${tenant.minAnnualFee} TJS в год` : ""}
            </dd>
          </div>
        </dl>
      </Panel>
    </>
  );
}

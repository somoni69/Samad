"use client";

import { useEffect, useState } from "react";
import { Button, NumberField, PageHeader, Panel, TextField } from "@wedom/ui";
import { apiMe, apiUpdateTenant, reasonOf } from "@/lib/api-client";
import { setLiveBase } from "@/lib/api-sync";
import { createLiveBase } from "@/lib/live-state";
import { parseDecimal } from "@/features/directories/parse";
import { useCan } from "@/lib/permissions";
import { useDemo } from "@/lib/use-demo";

function amount(value: string): number | null {
  if (value.trim() === "") return 0;
  return parseDecimal(value);
}

export default function CompanyPage() {
  const state = useDemo();
  const can = useCan("users");
  const tenant = state.tenant;

  const [name, setName] = useState(tenant.name);
  const [inn, setInn] = useState(tenant.inn);
  const [city, setCity] = useState(tenant.city);
  const [tariff, setTariff] = useState(tenant.tariffPerUnit ? String(tenant.tariffPerUnit) : "");
  const [minFee, setMinFee] = useState(tenant.minAnnualFee ? String(tenant.minAnnualFee) : "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  // Значения подтягиваются из профиля компании: после правки сервер отдаёт новую карточку.
  useEffect(() => {
    setName(tenant.name);
    setInn(tenant.inn);
    setCity(tenant.city);
    setTariff(tenant.tariffPerUnit ? String(tenant.tariffPerUnit) : "");
    setMinFee(tenant.minAnnualFee ? String(tenant.minAnnualFee) : "");
  }, [tenant]);

  if (!can.view) {
    return (
      <>
        <PageHeader title="Компания" description="Название, ИНН и тарифы, по которым считаются платежи." />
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
    const tariffValue = amount(tariff);
    if (tariffValue === null) {
      setError("Тариф за квартиру — число в сомони. Проверьте значение.");
      return;
    }
    const feeValue = amount(minFee);
    if (feeValue === null) {
      setError("Минимальный годовой пакет — число в сомони. Проверьте значение.");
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
        tariffPerUnit: tariffValue,
        minAnnualFee: feeValue,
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
        description="Название, ИНН и тарифы, по которым считаются платежи."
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
          <NumberField
            label="Тариф за квартиру в год, TJS"
            value={tariff}
            disabled={!can.edit}
            onChange={(event) => setTariff(event.target.value)}
            hint="Базовый тариф — 70 TJS в год за квартиру в строящемся блоке."
          />
          <NumberField
            label="Минимальный годовой пакет, TJS"
            value={minFee}
            disabled={!can.edit}
            onChange={(event) => setMinFee(event.target.value)}
            hint="Минимальный годовой пакет — 9 900 TJS в год с компании."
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
    </>
  );
}

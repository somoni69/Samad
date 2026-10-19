"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { clientById, duplicatePhones, formatDateTime } from "@wedom/shared";
import { Button, DataTable, KpiGrid, PageHeader, Panel, type DataColumn } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useDemo, useDemoActions } from "@/lib/use-demo";
import { PhoneActions } from "@/features/sales/phone-actions";

type DuplicateRow = { phone: string; names: string; count: number };
type SessionRow = { clientId: string; name: string; phone: string; lastSeen: string; devices: number };

export default function ClientPortalPage() {
  const state = useDemo();
  const actions = useDemoActions();
  const can = useCan("client-portal");
  const [copied, setCopied] = useState(false);
  // The QR has to point at this host; reading window during SSR or the static export would mismatch.
  const [portalUrl, setPortalUrl] = useState("/lk");

  useEffect(() => {
    setPortalUrl(`${window.location.origin}/lk`);
  }, []);

  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(false), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);

  const duplicates = useMemo<DuplicateRow[]>(
    () =>
      duplicatePhones(state).map((row) => ({
        phone: row.phone,
        names: row.ids.map((id) => clientById(state, id)?.fullName ?? "—").join(", "),
        count: row.ids.length,
      })),
    [state],
  );

  const sessions = useMemo<SessionRow[]>(
    () =>
      state.portalSessions
        .map((session) => {
          const client = clientById(state, session.clientId);
          return {
            clientId: session.clientId,
            name: client?.fullName ?? "—",
            phone: client?.phone ?? "",
            lastSeen: session.lastSeen,
            devices: session.devices,
          };
        })
        .sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)),
    [state],
  );

  const duplicateColumns: DataColumn<DuplicateRow>[] = [
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "names", header: "Клиенты", sortValue: (row) => row.names, cell: (row) => row.names },
    { id: "count", header: "Карточек", numeric: true, sortValue: (row) => row.count, cell: (row) => row.count },
  ];

  const sessionColumns: DataColumn<SessionRow>[] = [
    { id: "name", header: "ФИО", sortValue: (row) => row.name, cell: (row) => row.name },
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "seen", header: "Был в сети", numeric: true, sortValue: (row) => row.lastSeen, cell: (row) => formatDateTime(row.lastSeen) },
    { id: "devices", header: "Устройства", numeric: true, sortValue: (row) => row.devices, cell: (row) => row.devices },
    {
      id: "close",
      header: "",
      cell: (row) =>
        can.edit ? (
          <Button
            variant="danger"
            className="h-6 px-2 text-[12px]"
            onClick={async () => {
              await run(actions.closePortalSession(row.clientId));
            }}
          >
            Закрыть доступ
          </Button>
        ) : null,
    },
  ];

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(portalUrl);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div>
      <PageHeader title="Кабинет клиента" description="Публичная ссылка и QR для ресепшен. Покупатель входит по телефону." />
      <KpiGrid
        items={[
          { label: "Сессии", value: String(sessions.length) },
          { label: "Дубли телефонов", value: String(duplicates.length) },
        ]}
      />
      <div className="mb-4 grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Panel className="flex items-center justify-center p-4">
          <QRCodeSVG value={portalUrl} size={168} marginSize={4} bgColor="#FFFFFF" fgColor="#111315" level="M" title="QR кабинета покупателя" />
        </Panel>
        <Panel className="p-4">
          <h2 className="text-[15px] font-semibold text-ink">Публичная ссылка</h2>
          <p className="mt-1 max-w-xl text-[13px] leading-5 text-secondary">Напечатайте QR на ресепшен. Покупатель открывает кабинет и входит по номеру телефона.</p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <a href={portalUrl} className="text-[13px] font-medium text-navy">
              {portalUrl}
            </a>
            <Button variant="secondary" onClick={copyLink}>
              {copied ? "Скопировано" : "Скопировать"}
            </Button>
          </div>
        </Panel>
      </div>
      <h2 className="mb-2 text-[15px] font-semibold text-ink">Дубли телефонов</h2>
      <DataTable rows={duplicates} columns={duplicateColumns} getRowId={(row) => row.phone} empty="Дублей нет" />
      <h2 className="mb-2 mt-4 text-[15px] font-semibold text-ink">Сессии кабинета</h2>
      <DataTable rows={sessions} columns={sessionColumns} getRowId={(row) => row.clientId} empty="Нет активных сессий" />
    </div>
  );
}

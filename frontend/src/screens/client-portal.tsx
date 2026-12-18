"use client";

import { useEffect, useMemo, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
import { clientById, duplicatePhones, formatDateTime, textMatches } from "@wedom/shared";
import { ActionMenu, Alert, Badge, Button, DataTable, Modal, PageHeader, Panel, Tabs, type DataColumn } from "@wedom/ui";
import { run } from "@/lib/action-feedback";
import { useCan } from "@/lib/permissions";
import { useAppState, useActions } from "@/lib/app-state";
import { PhoneActions } from "@/features/sales/phone-actions";

type DuplicateRow = { phone: string; names: string; count: number };
type SessionRow = { clientId: string; name: string; phone: string; lastSeen: string; devices: number };
type BuyerRow = { id: string; name: string; phone: string; active: boolean; lastSeen: string | null };

export default function ClientPortalPage() {
  const state = useAppState();
  const actions = useActions();
  const can = useCan("client-portal");
  const [copied, setCopied] = useState(false);
  // Три таблицы одна под другой — это три вида одного раздела: переключаются вкладками, как везде.
  const [view, setView] = useState<"buyers" | "sessions" | "duplicates">("buyers");
  const [access, setAccess] = useState<{ name: string; code: string | null } | null>(null);
  const [accessError, setAccessError] = useState("");
  const [issuing, setIssuing] = useState<string | null>(null);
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

  const buyers = useMemo<BuyerRow[]>(() => {
    const lastSeen = new Map(state.portalSessions.map((session) => [session.clientId, session.lastSeen]));
    return state.clients
      .map((client) => ({
        id: client.id,
        name: client.fullName,
        phone: client.phone,
        active: client.portalActive,
        lastSeen: lastSeen.get(client.id) ?? null,
      }))
      .sort((a, b) => a.name.localeCompare(b.name, "ru"));
  }, [state]);

  const duplicateColumns: DataColumn<DuplicateRow>[] = [
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    { id: "names", header: "Клиенты", sortValue: (row) => row.names, cell: (row) => row.names },
    { id: "count", header: "Карточек", numeric: true, sortValue: (row) => row.count, cell: (row) => row.count },
  ];

  const buyerColumns: DataColumn<BuyerRow>[] = [
    { id: "name", header: "ФИО", sortValue: (row) => row.name, cell: (row) => row.name },
    { id: "phone", header: "Телефон", sortValue: (row) => row.phone, cell: (row) => <PhoneActions phone={row.phone} /> },
    {
      id: "access",
      header: "Доступ",
      sortValue: (row) => (row.active ? 1 : 0),
      cell: (row) => <Badge tone={row.active ? "sold" : "neutral"}>{row.active ? "Открыт" : "Закрыт"}</Badge>,
    },
    {
      id: "seen",
      header: "Последний вход",
      numeric: true,
      sortValue: (row) => row.lastSeen ?? "",
      cell: (row) => (row.lastSeen ? formatDateTime(row.lastSeen) : "—"),
    },
    {
      id: "issue",
      header: "",
      // Одно действие на виду («Открыть доступ» или «Новый код»), закрытие доступа — в меню. Главная кнопка экрана одна,
      // поэтому в строках — вторичные: пять «главных» подряд спорили друг с другом.
      cell: (row) =>
        can.edit ? (
          <div className="flex items-center gap-1.5">
            <Button disabled={issuing === row.id} onClick={() => issue(row.id, row.name)}>
              {issuing === row.id ? "Выпуск…" : row.active ? "Новый код" : "Открыть доступ"}
            </Button>
            {row.active ? (
              <ActionMenu
                items={[
                  {
                    label: "Закрыть доступ",
                    tone: "danger",
                    onSelect: () => {
                      void run(actions.closePortalSession(row.id));
                    },
                  },
                ]}
              />
            ) : null}
          </div>
        ) : null,
    },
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
          <ActionMenu
            items={[
              {
                label: "Закрыть доступ",
                tone: "danger",
                onSelect: () => {
                  void run(actions.closePortalSession(row.clientId));
                },
              },
            ]}
          />
        ) : null,
    },
  ];

  async function issue(clientId: string, name: string) {
    if (issuing) return;
    setIssuing(clientId);
    setAccessError("");
    const result = await actions.issuePortalAccess(clientId);
    setIssuing(null);
    if (!result.ok) {
      setAccessError(result.reason);
      return;
    }
    setAccess({ name, code: result.code });
  }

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
      <PageHeader title="Кабинет клиента" />
      <div className="mb-4 grid gap-3 lg:grid-cols-[220px_minmax(0,1fr)]">
        <Panel className="flex items-center justify-center p-4">
          <QRCodeSVG value={portalUrl} size={168} marginSize={4} bgColor="#FFFFFF" fgColor="#111315" level="M" title="QR кабинета покупателя" />
        </Panel>
        <Panel className="p-4">
          <h2 className="wedom-block-title">Публичная ссылка</h2>
          <p className="mt-1 max-w-xl text-[13px] leading-5 text-secondary">Напечатайте QR на ресепшен. Покупатель открывает кабинет, вводит свой телефон и код, выданный офисом.</p>
          <p className="mt-1 text-[13px] text-secondary">
            Доступ открыт: <span className="num font-medium text-ink">{buyers.filter((row) => row.active).length}</span> из <span className="num">{buyers.length}</span> покупателей
          </p>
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
      <Tabs
        variant="segmented"
        label="Вид раздела"
        tabs={[
          { id: "buyers", label: "Доступ покупателей", count: buyers.length },
          { id: "sessions", label: "Сессии кабинета", count: sessions.length },
          { id: "duplicates", label: "Дубли телефонов", count: duplicates.length },
        ]}
        value={view}
        onChange={(id) => setView(id as typeof view)}
      />
      {accessError ? <Alert className="mb-2">{accessError}</Alert> : null}
      {view === "buyers" ? (
        <DataTable rows={buyers} columns={buyerColumns} getRowId={(row) => row.id} empty="Покупатели не найдены" rowMatches={textMatches} />
      ) : view === "sessions" ? (
        <DataTable rows={sessions} columns={sessionColumns} getRowId={(row) => row.clientId} empty="Нет активных сессий" rowMatches={textMatches} />
      ) : (
        <DataTable rows={duplicates} columns={duplicateColumns} getRowId={(row) => row.phone} empty="Дублей нет" />
      )}
      <Modal
        open={access !== null}
        title="Код доступа в кабинет"
        onClose={() => setAccess(null)}
        footer={<Button variant="primary" onClick={() => setAccess(null)}>Понятно</Button>}
      >
        {access ? (
          <div>
            <p className="text-[13px] leading-5 text-secondary">
              Передайте код покупателю <span className="font-medium text-ink">{access.name}</span>. Он вводит его вместе со своим телефоном на странице кабинета.
            </p>
            {access.code ? (
              <p className="num mt-3 border border-line bg-canvas px-4 py-3 text-center text-[28px] font-semibold tracking-[0.25em] text-ink" style={{ borderRadius: "var(--r-ctl)" }}>
                {access.code}
              </p>
            ) : (
              <p className="mt-3 border border-line bg-canvas px-3 py-2 text-[13px] leading-5 text-secondary" style={{ borderRadius: "var(--r-ctl)" }}>
                Сервер не вернул код. Выпустите доступ ещё раз.
              </p>
            )}
            <p className="mt-3 text-[12px] leading-5 text-muted">
              Код действует до выпуска нового или закрытия доступа. Повторный выпуск отменяет предыдущий код.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

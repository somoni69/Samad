"use client";

import {
  blockById,
  clientById,
  contractFacts,
  formatArea,
  formatDate,
  formatMoney,
  projectById,
  scheduleStatus,
  sub2,
  sum2,
  unitById,
  type ClientPayment,
  type Contract,
  type DemoState,
  type HousingCharge,
  type ScheduleItem,
} from "@wedom/shared";
import { Badge, Button, DataTable, PageHeader, type BadgeTone, type DataColumn } from "@wedom/ui";
import { useMemo } from "react";
import { portalLogout } from "@/lib/portal-session";
import { useDemo, useDemoActions } from "@/lib/use-demo";

const HOUSING_CURRENCY = "TJS" as const;

const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

const SCHEDULE_META: Record<ReturnType<typeof scheduleStatus>, { tone: BadgeTone; label: string }> = {
  pending: { tone: "neutral", label: "Ожидается" },
  partial: { tone: "installment", label: "Частично" },
  paid: { tone: "sold", label: "Оплачено" },
  overdue: { tone: "overdue", label: "Просрочено" },
};

const CONTRACT_META: Record<Contract["status"], { tone: BadgeTone; label: string }> = {
  active: { tone: "installment", label: "Действует" },
  completed: { tone: "sold", label: "Закрыт" },
  terminated: { tone: "neutral", label: "Расторгнут" },
};

const PAYMENT_META: Record<ClientPayment["status"], { tone: BadgeTone; label: string }> = {
  posted: { tone: "sold", label: "Принят" },
  liquidated: { tone: "neutral", label: "Отменён" },
};

function periodLabel(period: string) {
  const [year, month] = period.slice(0, 7).split("-");
  const name = MONTHS[Number(month) - 1];
  return year && name ? `${name} ${year}` : period;
}

function contractsWord(count: number) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (mod10 === 1 && mod100 !== 11) return "договор";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return "договора";
  return "договоров";
}

function chargeDebt(row: HousingCharge) {
  const gap = sub2(row.charged, row.paid);
  return gap > 0 ? gap : 0;
}

function MetricStrip({
  items,
  wide = false,
}: {
  items: { label: string; value: string; numeric?: boolean; alert?: boolean }[];
  wide?: boolean;
}) {
  return (
    <div
      className={wide ? "mb-5 grid grid-cols-2 gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-4" : "mb-5 grid grid-cols-1 gap-px overflow-hidden border-y border-line bg-line sm:grid-cols-3"}
    >
      {items.map((item) => (
        <div key={item.label} className="min-w-0 bg-canvas px-3 py-3">
          <div className="text-[12px] text-secondary">{item.label}</div>
          <div
            className={
              item.alert
                ? `mt-1 text-[18px] font-medium leading-6 break-words text-bad-ink ${item.numeric === false ? "" : "num"}`
                : `mt-1 text-[18px] font-medium leading-6 break-words text-ink ${item.numeric === false ? "" : "num"}`
            }
          >
            {item.value}
          </div>
        </div>
      ))}
    </div>
  );
}

function scheduleColumns(currency: Contract["currency"], today: string): DataColumn<ScheduleItem>[] {
  return [
    {
      id: "n",
      header: "№",
      width: "64px",
      sortValue: (row) => row.installmentNumber,
      cell: (row) => <span className="num">{row.installmentNumber}</span>,
    },
    {
      id: "due",
      header: "Срок",
      sortValue: (row) => row.dueDate,
      footer: () => "Итого",
      cell: (row) => <span className="num">{formatDate(row.dueDate)}</span>,
    },
    {
      id: "plan",
      header: "План",
      numeric: true,
      sortValue: (row) => row.plannedAmount,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.plannedAmount)), currency),
      cell: (row) => formatMoney(row.plannedAmount, currency),
    },
    {
      id: "paid",
      header: "Оплачено",
      numeric: true,
      sortValue: (row) => row.paidAmount,
      footer: (rows) => formatMoney(sum2(rows.map((row) => row.paidAmount)), currency),
      cell: (row) => formatMoney(row.paidAmount, currency),
    },
    {
      id: "status",
      header: "Статус",
      width: "128px",
      sortValue: (row) => scheduleStatus(row, today),
      cell: (row) => {
        const meta = SCHEDULE_META[scheduleStatus(row, today)];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
  ];
}

const HOUSING_COLUMNS: DataColumn<HousingCharge>[] = [
  {
    id: "period",
    header: "Период",
    sortValue: (row) => row.period,
    footer: () => "Итого",
    cell: (row) => periodLabel(row.period),
  },
  {
    id: "charged",
    header: "Начислено",
    numeric: true,
    sortValue: (row) => row.charged,
    footer: (rows) => formatMoney(sum2(rows.map((row) => row.charged)), HOUSING_CURRENCY),
    cell: (row) => formatMoney(row.charged, HOUSING_CURRENCY),
  },
  {
    id: "paid",
    header: "Оплачено",
    numeric: true,
    sortValue: (row) => row.paid,
    footer: (rows) => formatMoney(sum2(rows.map((row) => row.paid)), HOUSING_CURRENCY),
    cell: (row) => formatMoney(row.paid, HOUSING_CURRENCY),
  },
  {
    id: "debt",
    header: "Долг",
    numeric: true,
    sortValue: (row) => chargeDebt(row),
    footer: (rows) => formatMoney(sum2(rows.map((row) => chargeDebt(row))), HOUSING_CURRENCY),
    cell: (row) => {
      const debt = chargeDebt(row);
      return <span className={debt > 0 ? "text-bad-ink" : undefined}>{formatMoney(debt, HOUSING_CURRENCY)}</span>;
    },
  },
];

function paymentColumns(contracts: Contract[]): DataColumn<ClientPayment>[] {
  const numbers = new Map(contracts.map((contract) => [contract.id, contract.number]));
  return [
    {
      id: "date",
      header: "Дата",
      sortValue: (row) => row.paidAt,
      cell: (row) => <span className="num">{formatDate(row.paidAt)}</span>,
    },
    {
      id: "contract",
      header: "Договор",
      sortValue: (row) => numbers.get(row.contractId ?? "") ?? "",
      cell: (row) => numbers.get(row.contractId ?? "") ?? "—",
    },
    {
      id: "purpose",
      header: "Назначение",
      wrap: true,
      cell: (row) => row.purpose,
    },
    {
      id: "amount",
      header: "Сумма",
      numeric: true,
      sortValue: (row) => row.amount,
      footer: (rows) => {
        const posted = rows.filter((row) => row.status === "posted");
        const currencies = new Set(posted.map((row) => row.currency));
        if (posted.length === 0 || currencies.size !== 1) return "—";
        const currency = posted[0]?.currency;
        return formatMoney(sum2(posted.map((row) => row.amount)), currency);
      },
      cell: (row) => (
        <span className={row.status === "liquidated" ? "text-muted" : undefined}>{formatMoney(row.amount, row.currency)}</span>
      ),
    },
    {
      id: "status",
      header: "Статус",
      width: "112px",
      sortValue: (row) => row.status,
      cell: (row) => {
        const meta = PAYMENT_META[row.status];
        return <Badge tone={meta.tone}>{meta.label}</Badge>;
      },
    },
  ];
}

function ContractView({ state, contract }: { state: DemoState; contract: Contract }) {
  const unit = unitById(state, contract.unitId);
  const block = unit ? blockById(state, unit.blockId) : undefined;
  const project = unit ? projectById(state, unit.projectId) : undefined;
  const facts = contractFacts(state, contract, state.today);
  const status = CONTRACT_META[contract.status];
  const caption = unit
    ? [project?.name, block?.name, `№ ${unit.unitNumber}`, formatArea(unit.areaSqm)].filter(Boolean).join(" · ")
    : "Помещение не найдено";
  const schedule = state.scheduleItems
    .filter((item) => item.contractId === contract.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber || a.dueDate.localeCompare(b.dueDate));
  const charges = (unit ? state.housingCharges.filter((row) => row.unitId === unit.id) : []).sort((a, b) => b.period.localeCompare(a.period));
  const columns = useMemo(() => {
    const next = scheduleColumns(contract.currency, state.today);
    if (schedule.length > 0) return next;
    return next.map((column) => ({ ...column, footer: undefined }));
  }, [contract.currency, state.today, schedule.length]);

  return (
    <section className="mb-12 border-t border-ink">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 py-3">
        <h2 className="font-display text-[20px] font-normal tracking-[-0.03em] text-ink">Договор <span className="num">{contract.number}</span></h2>
        <Badge tone={status.tone}>{status.label}</Badge>
        <span className="text-[12px] text-muted">от {formatDate(contract.signedDate)}</span>
      </div>
      <div className="pb-1">
        <p className="mb-4 text-[14px] text-secondary">{caption}</p>
        <MetricStrip
          items={[
            { label: "Сумма договора", value: formatMoney(contract.totalAmount, contract.currency) },
            { label: "Оплачено", value: formatMoney(facts.paid, contract.currency) },
            { label: "Остаток", value: formatMoney(facts.remaining, contract.currency) },
          ]}
        />
        <h3 className="mb-2 text-[13px] font-semibold text-ink">График</h3>
        <DataTable
          rows={schedule}
          columns={columns}
          getRowId={(row) => row.id}
          empty={contract.status === "completed" ? "Договор закрыт, графика рассрочки нет" : "Строк графика нет"}
        />
        <h3 className="mb-2 mt-6 text-[13px] font-semibold text-ink">Ход строительства</h3>
        {block?.showProgressToBuyers ? (
          <MetricStrip
            wide
            items={[
              { label: "Готовность", value: `${block.readinessPct}%` },
              { label: "Текущий этап", value: block.currentStage, numeric: false },
              { label: "Плановая сдача", value: formatDate(block.plannedCompletion) },
              { label: "Отставание", value: `${block.delayDays} дн.`, alert: block.delayDays > 0 },
            ]}
          />
        ) : (
          <p className="text-[13px] leading-5 text-secondary">Застройщик не опубликовал ход строительства.</p>
        )}
        {charges.length > 0 ? (
          <div className="mt-6">
            <h3 className="mb-2 text-[13px] font-semibold text-ink">Квартплата, сомони</h3>
            <DataTable rows={charges} columns={HOUSING_COLUMNS} getRowId={(row) => row.id} empty="Начислений нет" />
          </div>
        ) : null}
      </div>
    </section>
  );
}

export function BuyerCabinet({ clientId, portalState }: { clientId: string; portalState?: DemoState }) {
  const demoState = useDemo();
  const state = portalState ?? demoState;
  const actions = useDemoActions();
  const logout = () => {
    portalLogout();
    actions.logoutPortal();
  };
  const client = clientById(state, clientId);
  const contracts = useMemo(
    () =>
      state.contracts
        .filter((contract) => contract.clientId === clientId)
        .sort((a, b) => b.signedDate.localeCompare(a.signedDate) || a.number.localeCompare(b.number)),
    [state.contracts, clientId],
  );
  const payments = useMemo(
    () =>
      state.payments
        .filter((payment) => payment.clientId === clientId && (payment.status === "posted" || payment.status === "liquidated"))
        .sort((a, b) => b.paidAt.localeCompare(a.paidAt) || b.id.localeCompare(a.id)),
    [state.payments, clientId],
  );
  const columns = useMemo(() => paymentColumns(state.contracts), [state.contracts]);
  const hasVoid = payments.some((payment) => payment.status === "liquidated");

  if (!client) {
    return (
      <section className="max-w-md border-t border-ink py-4">
        <p className="text-[13px] leading-5 text-secondary">Карточка покупателя не найдена. Войдите снова.</p>
        <Button className="mt-3" variant="secondary" onClick={logout}>
          Выйти
        </Button>
      </section>
    );
  }

  return (
    <div>
      <PageHeader
        title={client.fullName}
        description={`${client.phone} · ${contracts.length} ${contractsWord(contracts.length)}`}
        actions={
          <Button variant="secondary" onClick={logout}>
            Выйти
          </Button>
        }
      />
      {contracts.length === 0 ? (
        <p className="mb-4 text-[13px] leading-5 text-secondary">По этой карточке договоров нет.</p>
      ) : (
        contracts.map((contract) => <ContractView key={contract.id} state={state} contract={contract} />)
      )}
      <h2 className="mb-3 border-t border-ink pt-3 font-display text-[20px] font-normal tracking-[-0.03em] text-ink">Платежи</h2>
      {hasVoid ? (
        <p className="mb-2 text-[12px] leading-5 text-muted">Отменённые платежи показаны в списке и не входят в оплачено и остаток.</p>
      ) : null}
      <DataTable rows={payments} columns={columns} getRowId={(row) => row.id} empty="Платежей нет" />
    </div>
  );
}

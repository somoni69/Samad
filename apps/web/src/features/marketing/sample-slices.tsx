"use client";

import { Badge, STATUS_LABEL, type BadgeTone } from "@wedom/ui";
import {
  blockById,
  clientById,
  contractFacts,
  currentRate,
  formatArea,
  formatDate,
  formatDateTime,
  formatMoney,
  formatRate,
  projectById,
  scheduleStatus,
  sub2,
  sum2,
  unitById,
} from "@wedom/shared";
import { Section, Sheet, TextLink } from "@/features/marketing/frame";
import { useSampleState } from "@/features/marketing/sample-state";

function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 w-full bg-subtle" style={{ borderRadius: 2 }} role="presentation">
      <div className="h-full bg-accent" style={{ width: `${Math.min(100, Math.max(0, value))}%`, borderRadius: 2 }} />
    </div>
  );
}

export function DeveloperBlocks() {
  const state = useSampleState();
  return (
    <Sheet>
      <table className="w-full min-w-[720px] text-left text-[13px]">
        <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
          <tr>
            {["Объект", "Статус", "Этап", "Готовность", "Сдача", "Отставание"].map((cell) => (
              <th key={cell} className="h-10 px-3 font-medium">
                {cell}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {state.blocks.map((block) => {
            const project = projectById(state, block.projectId);
            return (
              <tr key={block.id} className="border-t border-line">
                <td className="h-11 px-3 font-medium text-ink">
                  {project?.name} · {block.name}
                </td>
                <td className="px-3">{block.constructionStatus === "commissioned" ? "Сдан" : "В стройке"}</td>
                <td className="px-3 text-secondary">{block.currentStage}</td>
                <td className="px-3">
                  <div className="flex items-center gap-2">
                    <span className="num w-10 shrink-0">{block.readinessPct}%</span>
                    <div className="w-20">
                      <Progress value={block.readinessPct} />
                    </div>
                  </div>
                </td>
                <td className="num px-3">
                  {block.constructionStatus === "commissioned" && block.commissionedAt
                    ? formatDate(block.commissionedAt)
                    : formatDate(block.plannedCompletion)}
                </td>
                <td className="num px-3">{block.delayDays > 0 ? `+${block.delayDays} дн.` : "0 дн."}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Sheet>
  );
}

/** Hero side panel on /developer: readiness of every block of the sample company. */
export function ReadinessPanel() {
  const state = useSampleState();
  return (
    <div className="border border-line bg-surface p-5">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink">Готовность блоков</span>
        <span className="text-muted">на примере</span>
      </div>
      <ul className="mt-4 space-y-4">
        {/* Пять блоков: длинный список растягивал первый экран и уводил заголовок вниз. */}
        {state.blocks.slice(0, 5).map((block) => {
          const project = projectById(state, block.projectId);
          return (
            <li key={block.id}>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="min-w-0 truncate text-ink">
                  {project?.name} · {block.name}
                </span>
                <span className="num shrink-0 text-ink">{block.readinessPct}%</span>
              </div>
              <div className="mt-1.5">
                <Progress value={block.readinessPct} />
              </div>
              <div className="mt-1 text-[12px] text-muted">{block.constructionStatus === "commissioned" ? "Сдан" : block.currentStage}</div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

const STATUSES = ["available", "reserved", "installment", "sold"] as const;

function sampleUnits(state: ReturnType<typeof useSampleState>) {
  return state.units.filter((unit) => unit.blockId === "blk-park-a" && unit.category !== "parking" && unit.category !== "storage");
}

function statusCounts(units: ReturnType<typeof sampleUnits>) {
  const counts: Record<BadgeTone, number> = { available: 0, reserved: 0, installment: 0, sold: 0, overdue: 0, neutral: 0 };
  for (const unit of units) counts[unit.status] += 1;
  return counts;
}

function Swatch({ status }: { status: string }) {
  const tone = cellTone(status);
  return (
    <span
      className="inline-block h-4 w-6 shrink-0 border"
      style={{ borderRadius: 2, background: tone.background, borderColor: tone.border, boxShadow: status === "available" ? "inset 2px 0 0 var(--c-accent)" : undefined }}
    />
  );
}

/** Hero side panel on /chessboard: the block as a strip of cells, then the four statuses with counts and shares. */
export function ChessStats() {
  const state = useSampleState();
  const units = sampleUnits(state);
  const counts = statusCounts(units);
  const total = units.length || 1;
  // Ячейки в порядке статусов: полоса читается как доля каждого.
  const strip = STATUSES.flatMap((status) => Array.from({ length: counts[status] }, () => status));
  return (
    <div className="mkt-chess-stats">
      <div className="flex items-baseline justify-between gap-3 text-[13px]">
        <span className="font-medium text-ink">Блок А на примере</span>
        <span className="text-muted">{units.length} помещений</span>
      </div>
      <div className="mkt-chess-strip" aria-hidden>
        {strip.map((status, i) => (
          <i key={i} data-s={status} />
        ))}
      </div>
      <dl>
        {STATUSES.map((status) => (
          <div key={status}>
            <dt>
              <i data-s={status} aria-hidden />
              {STATUS_LABEL[status]}
            </dt>
            <dd>
              {counts[status]}
              <span>{Math.round((counts[status] / total) * 100)}%</span>
            </dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

export function ChessSlice() {
  const state = useSampleState();
  const units = sampleUnits(state);
  if (!units.length) {
    return <p className="text-[14px] text-secondary">В примере нет помещений блока А.</p>;
  }

  const counts = statusCounts(units);
  const top = Math.max(...units.map((unit) => unit.floor));
  const floors = [...new Set(units.map((unit) => unit.floor))].sort((a, b) => b - a);
  const entrances = [...new Set(units.map((unit) => unit.entrance))].sort((a, b) => a - b);
  const CELL = 44;
  const GAP = 4;
  const widest = (entrance: number) =>
    Math.max(...floors.map((floor) => units.filter((unit) => unit.floor === floor && unit.entrance === entrance).length));

  return (
    <div className="space-y-4">
      <div className="w-fit max-w-full border border-strong">
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-line px-4 py-3">
          <div className="text-[13px] text-secondary">
            Сетка блока, этажи <span className="num">1-{top}</span>
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {STATUSES.map((status) => (
              <span key={status} className="inline-flex items-center gap-1.5 text-[12px] text-secondary">
                <Swatch status={status} />
                {STATUS_LABEL[status]}
                <span className="num text-ink">{counts[status]}</span>
              </span>
            ))}
          </div>
        </div>
        <div className="overflow-x-auto px-4 py-4">
          <div className="w-max">
            <div className="flex gap-4 pl-[3.5rem] text-[11px] text-muted">
              {entrances.map((entrance) => (
                <div key={entrance} style={{ width: widest(entrance) * (CELL + GAP) - GAP }}>
                  подъезд <span className="num">{entrance}</span>
                </div>
              ))}
            </div>
            <div className="mt-2 space-y-1">
              {floors.map((floor) => (
                <div key={floor} className="flex items-center gap-4">
                  <div className="num w-10 shrink-0 whitespace-nowrap text-[12px] text-muted">эт. {floor}</div>
                  {entrances.map((entrance) => {
                    const cells = units
                      .filter((unit) => unit.floor === floor && unit.entrance === entrance)
                      .sort((a, b) => a.unitNumber.localeCompare(b.unitNumber, "ru"));
                    return (
                      <div key={entrance} className="flex" style={{ gap: GAP, width: widest(entrance) * (CELL + GAP) - GAP }}>
                        {cells.map((unit) => {
                          const tone = cellTone(unit.status);
                          const kind = unit.category === "commercial" ? "коммерция" : unit.category === "penthouse" ? "пентхаус" : `${unit.rooms} комн.`;
                          return (
                            <div
                              key={unit.id}
                              title={`${unit.unitNumber} · ${kind} · ${formatArea(unit.areaSqm)}`}
                              className="flex h-8 items-center justify-center border text-[11px]"
                              style={{
                                width: CELL,
                                borderRadius: 2,
                                background: tone.background,
                                borderColor: tone.border,
                                color: tone.color,
                                boxShadow: unit.status === "available" ? "inset 2px 0 0 var(--c-accent)" : undefined,
                              }}
                            >
                              <span className="num">{unit.unitNumber.slice(-2)}</span>
                            </div>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
            <tr>
              {["Этаж", "Помещений", "В продаже", "В рассрочке", "Продано"].map((cell) => (
                <th key={cell} className="h-10 px-3 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {floors.map((floor) => {
              const onFloor = units.filter((unit) => unit.floor === floor);
              return (
                <tr key={floor} className="border-t border-line">
                  <td className="num h-9 px-3">эт. {floor}</td>
                  <td className="num px-3">{onFloor.length}</td>
                  <td className="num px-3">{onFloor.filter((unit) => unit.status === "available").length}</td>
                  <td className="num px-3">{onFloor.filter((unit) => unit.status === "installment").length}</td>
                  <td className="num px-3">{onFloor.filter((unit) => unit.status === "sold").length}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Sheet>
      <p className="text-[13px] text-secondary">
        Интерактивный фасад в CRM показывает ту же сводку по этажу. Режим на весь экран прячет меню.
      </p>
    </div>
  );
}
export function InstallmentLive() {
  const state = useSampleState();
  const ranked = state.contracts
    .filter((contract) => contract.status === "active")
    .map((contract) => ({ contract, facts: contractFacts(state, contract) }))
    .sort((a, b) => Math.abs(b.facts.deviation) - Math.abs(a.facts.deviation));
  const sample = ranked[0];

  return (
    <>
      <Section
        title="Отклонение на примере"
        intro="Отклонение равно оплаченному минус то, что уже должно было поступить: первоначальный взнос и строки графика с наступившей датой. Минус это долг. Курс в договоре зафиксирован на день подписи."
        band
      >
        {sample ? <ContractCard sample={sample} /> : <p className="text-[14px] text-secondary">В примере нет активного договора.</p>}
      </Section>
      <Section
        title="SMS и WhatsApp"
        intro="Напоминание за три дня, сообщение о просрочке и подтверждение оплаты берут сумму, дату и номер договора из графика."
      >
        <ul className="border-t border-strong">
          {state.smsTemplates.map((template) => (
            <li key={template.id} className="border-b border-line py-4">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-medium text-ink">{template.name}</span>
                <Badge tone="neutral">{template.channel === "sms" ? "SMS" : "WhatsApp"}</Badge>
              </div>
              <p className="mt-2 text-[14px] leading-6 text-secondary">{template.body}</p>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function ContractCard({
  sample,
}: {
  sample: { contract: ReturnType<typeof useSampleState>["contracts"][number]; facts: ReturnType<typeof contractFacts> };
}) {
  const state = useSampleState();
  const { contract, facts } = sample;
  const client = clientById(state, contract.clientId);
  const unit = unitById(state, contract.unitId);
  const block = unit ? blockById(state, unit.blockId) : undefined;
  const project = block ? projectById(state, block.projectId) : undefined;
  const items = state.scheduleItems
    .filter((item) => item.contractId === contract.id)
    .sort((a, b) => a.installmentNumber - b.installmentNumber);

  return (
    <div className="space-y-4">
      <p className="text-[14px] text-ink">
        {contract.number} · {client?.fullName} · {project?.name} · {unitPlace(unit)}
      </p>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <tbody>
            <Fact label="Валюта договора" value={contract.currency} />
            <Fact label="Сумма договора" value={formatMoney(contract.totalAmount, contract.currency)} />
            <Fact label="Оплачено" value={formatMoney(facts.paid, contract.currency)} />
            <Fact label="Отклонение" value={formatMoney(facts.deviation, contract.currency)} tone={facts.deviation < 0 ? "debt" : "ok"} />
            <Fact
              label="Ближайший платёж"
              value={facts.nextDate ? `${formatMoney(facts.nextAmount, contract.currency)} · ${formatDate(facts.nextDate)}` : "график закрыт"}
            />
            <Fact label="Остаток" value={formatMoney(facts.remaining, contract.currency)} />
          </tbody>
        </table>
      </Sheet>
      <Sheet>
        <table className="w-full min-w-[520px] text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
            <tr>
              {["№", "Дата", "План", "Оплачено", "Статус"].map((cell) => (
                <th key={cell} className="h-9 px-2 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => {
              const status = scheduleStatus(item, state.today);
              return (
                <tr key={item.id} className="border-t border-line">
                  <td className="num h-9 px-2">{item.installmentNumber}</td>
                  <td className="num px-2">{formatDate(item.dueDate)}</td>
                  <td className="num px-2">{formatMoney(item.plannedAmount, contract.currency)}</td>
                  <td className="num px-2">{formatMoney(item.paidAmount, contract.currency)}</td>
                  <td className="px-2">
                    <Badge tone={SCHEDULE_TONE[status]}>{SCHEDULE_LABEL[status]}</Badge>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Sheet>
    </div>
  );
}

export function BuyerSlice() {
  const state = useSampleState();
  const ranked = state.contracts.filter((item) => {
    const client = clientById(state, item.clientId);
    const unit = unitById(state, item.unitId);
    const block = unit ? blockById(state, unit.blockId) : undefined;
    return Boolean(client?.portalActive && unit && unit.category !== "parking" && unit.category !== "storage" && block);
  });
  const contract =
    ranked.find((item) => {
      const unit = unitById(state, item.unitId);
      const block = unit ? blockById(state, unit.blockId) : undefined;
      return Boolean(block?.showProgressToBuyers && item.status === "active");
    }) ?? ranked[0];

  if (!contract) {
    return <p className="text-[14px] text-secondary">В примере нет покупателя с открытым кабинетом.</p>;
  }

  const client = clientById(state, contract.clientId);
  const unit = unitById(state, contract.unitId);
  const block = unit ? blockById(state, unit.blockId) : undefined;
  const project = block ? projectById(state, block.projectId) : undefined;
  const facts = contractFacts(state, contract);

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-[14px] leading-6 text-secondary">
        Карточка на примере. Покупатель входит на /lk по телефону из договора и коду из офиса. Паспорт и ИНН на этой странице не показываем.
      </p>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <tbody>
            <Fact label="Покупатель" value={client?.fullName ?? ""} numeric={false} />
            <Fact label="Телефон для входа" value={client?.phone ?? ""} />
            <Fact label="Договор" value={contract.number} />
            <Fact label="Объект" value={`${project?.name ?? ""} · ${unitPlace(unit)}`} numeric={false} />
            <Fact label="Оплачено" value={formatMoney(facts.paid, contract.currency)} />
            <Fact label="Остаток долга" value={formatMoney(facts.remaining, contract.currency)} />
            <Fact
              label="Ход стройки"
              value={
                block?.showProgressToBuyers
                  ? `${block.readinessPct}% · ${block.currentStage}`
                  : "показ покупателю выключен"
              }
            />
          </tbody>
        </table>
      </Sheet>
      <TextLink href="/lk">Открыть кабинет покупателя</TextLink>
    </div>
  );
}

export function HousingSlice() {
  const state = useSampleState();
  const periods = [...new Set(state.housingCharges.map((row) => row.period))].sort();
  const period = periods.at(-1);
  const monthRows = period ? state.housingCharges.filter((row) => row.period === period) : [];
  const tariff = monthRows[0]?.tariffPerSqm ?? 0;
  const charged = sum2(monthRows.map((row) => row.charged));
  const paid = sum2(monthRows.map((row) => row.paid));
  const debt = sub2(charged, paid);
  const commissioned = state.blocks.filter((block) => block.constructionStatus === "commissioned");

  return (
    <div className="space-y-4">
      <p className="max-w-2xl text-[14px] leading-6 text-secondary">
        {commissioned.map((block) => {
          const project = projectById(state, block.projectId);
          const when = block.commissionedAt ? formatDate(block.commissionedAt) : "";
          return `${project?.name} · ${block.name} сдан ${when}.`;
        })}{" "}
        Тариф периода <span className="num">{formatMoney(tariff, "TJS")}</span> за 1 м². Квитанция печатается из строки оплаты.
      </p>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <tbody>
            <Fact label="Период" value={period ? period.split("-").reverse().join(".") : ""} />
            <Fact label="Квартир в начислении" value={String(monthRows.length)} />
            <Fact label="Начислено" value={formatMoney(charged, "TJS")} />
            <Fact label="Оплачено" value={formatMoney(paid, "TJS")} />
            <Fact label="Долг периода" value={formatMoney(debt, "TJS")} />
          </tbody>
        </table>
      </Sheet>
      <Sheet>
        <table className="w-full min-w-[640px] text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
            <tr>
              {["Квартира", "Площадь", "Начислено", "Оплачено", "Долг"].map((cell) => (
                <th key={cell} className="h-9 px-2 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {monthRows.slice(0, 6).map((row) => {
              const unit = unitById(state, row.unitId);
              return (
                <tr key={row.id} className="border-t border-line">
                  <td className="num h-9 px-2">{unit?.unitNumber}</td>
                  <td className="num px-2">{formatArea(row.areaSqm)}</td>
                  <td className="num px-2">{formatMoney(row.charged, "TJS")}</td>
                  <td className="num px-2">{formatMoney(row.paid, "TJS")}</td>
                  <td className="num px-2">{formatMoney(sub2(row.charged, row.paid), "TJS")}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </Sheet>
      <p className="text-[13px] text-secondary">
        В таблице 6 из <span className="num">{monthRows.length}</span> квартир периода. Остальные строки в модуле квартплаты.
      </p>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
            <tr>
              {["Дата", "Заявка", "Статус"].map((cell) => (
                <th key={cell} className="h-9 px-2 font-medium">
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {state.housingRequests.map((request) => (
              <tr key={request.id} className="border-t border-line">
                <td className="num h-9 px-2 whitespace-nowrap">{formatDateTime(request.at)}</td>
                <td className="px-2" data-wrap="">{request.text}</td>
                <td className="px-2">
                  <Badge tone={request.status === "done" ? "sold" : "neutral"}>{request.status === "done" ? "Закрыта" : "Открыта"}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>
    </div>
  );
}

export function RegionSlice() {
  const state = useSampleState();
  const rate = currentRate(state);
  const usd = state.contracts.filter((contract) => contract.currency === "USD").length;
  const tjs = state.contracts.filter((contract) => contract.currency === "TJS").length;

  return (
    <div className="space-y-4">
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <tbody>
            <Fact label="Покупка" value={rate ? `1 USD = ${formatRate(rate.buyUsdToTjs)} TJS` : "курс не задан"} />
            <Fact label="Продажа" value={rate ? `1 TJS = ${formatRate(rate.sellTjsToUsd)} USD` : "курс не задан"} />
            <Fact label="Запись курса" value={rate ? formatDateTime(rate.effectiveFrom) : ""} />
            <Fact label="Договоры USD" value={String(usd)} />
            <Fact label="Договоры TJS" value={String(tjs)} />
            <Fact label="Шаблоны SMS и WhatsApp" value={String(state.smsTemplates.length)} />
          </tbody>
        </table>
      </Sheet>
      <Sheet>
        <table className="w-full text-left text-[13px]">
          <thead className="whitespace-nowrap border-b border-strong text-[12px] font-medium text-muted">
            <tr>
              <th className="h-9 px-2 font-medium">Счёт</th>
              <th className="h-9 px-2 font-medium">Валюта</th>
            </tr>
          </thead>
          <tbody>
            {state.accounts.map((account) => (
              <tr key={account.id} className="border-t border-line">
                <td className="h-9 px-2">{account.name}</td>
                <td className="num px-2">{account.currency}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Sheet>
    </div>
  );
}

const SCHEDULE_LABEL = {
  pending: "Ожидается",
  partial: "Частично",
  paid: "Оплачен",
  overdue: "Просрочен",
} as const;

const SCHEDULE_TONE = {
  pending: "neutral",
  partial: "reserved",
  paid: "sold",
  overdue: "overdue",
} as const satisfies Record<keyof typeof SCHEDULE_LABEL, BadgeTone>;

function Fact({
  label,
  value,
  tone,
  numeric = true,
}: {
  label: string;
  value: string;
  tone?: "debt" | "ok";
  numeric?: boolean;
}) {
  const color = tone === "debt" ? "var(--c-bad-ink)" : tone === "ok" ? "var(--c-ok-ink)" : undefined;
  return (
    <tr className="border-t border-line first:border-t-0">
      <th className="h-9 whitespace-nowrap px-2 text-left text-[13px] font-normal text-secondary">{label}</th>
      <td className={numeric ? "num px-2 text-ink" : "px-2 text-ink"} data-wrap={numeric ? undefined : ""} style={color ? { color } : undefined}>
        {value}
      </td>
    </tr>
  );
}

function unitPlace(unit: { category: string; unitNumber: string } | undefined) {
  if (!unit) return "";
  if (unit.category === "commercial") return `коммерция ${unit.unitNumber}`;
  if (unit.category === "penthouse") return `пентхаус ${unit.unitNumber}`;
  if (unit.category === "parking") return `паркинг ${unit.unitNumber}`;
  return `кв. ${unit.unitNumber}`;
}

/** Тон клетки статуса — переменные --s-* из globals.css (как в CRM). */
export function cellTone(status: string) {
  if (status === "reserved") return { background: "var(--s-res-bg)", border: "var(--s-res-line)", color: "var(--s-res-ink)" };
  if (status === "installment") return { background: "var(--s-ins-bg)", border: "var(--s-ins-line)", color: "var(--s-ins-ink)" };
  if (status === "sold") return { background: "var(--s-sold-bg)", border: "var(--s-sold-line)", color: "var(--s-sold-ink)" };
  return { background: "var(--s-free-bg)", border: "var(--s-free-line)", color: "var(--s-free-ink)" };
}

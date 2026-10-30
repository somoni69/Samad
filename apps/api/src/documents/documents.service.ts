import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { add2, amountInWords, formatArea, formatDate, formatMoney, formatQty, round2, sub2, sum2, type Currency } from "@wedom/shared";
import { todayIso } from "../common/clock";
import { tenantUnitIds } from "../common/tenant-scope";
import type { PrintDoc } from "./document";

const CATEGORY: Record<string, string> = { apartment: "Квартира", penthouse: "Пентхаус", commercial: "Коммерческое", parking: "Паркинг", storage: "Кладовая" };
const CASH_TYPE: Record<string, string> = { income: "Приход", expense: "Расход", exchange: "Обмен", transfer: "Перевод" };
const REQ_TYPE: Record<string, string> = { writeoff: "Списание", transfer: "Перемещение", purchase: "Закупка" };
const MONTHS = ["январь", "февраль", "март", "апрель", "май", "июнь", "июль", "август", "сентябрь", "октябрь", "ноябрь", "декабрь"];

function periodLabel(period: string): string {
  const [year, month] = period.slice(0, 7).split("-");
  const name = MONTHS[Number(month) - 1];
  return year && name ? `${name} ${year}` : period;
}

const num = (value: unknown) => Number(value);

/** Builds the printable forms from the database, mirroring the HTML forms of the web print buttons. */
@Injectable()
export class DocumentsService {
  /** Every document is read inside the tenant of the signed-in user: printing is not a way around isolation. */
  async build(kind: string, id: string, tenantId: string, period?: string): Promise<PrintDoc> {
    if (kind === "reconciliation") return this.reconciliation(id, tenantId, period);
    if (kind === "contract") return this.contract(id, tenantId);
    if (kind === "cash") return this.cash(id, tenantId);
    if (kind === "payroll") return this.payroll(id, tenantId);
    if (kind === "receipt") return this.receipt(id, tenantId);
    if (kind === "requisition") return this.requisition(id, tenantId);
    throw new NotFoundException("Неизвестный вид документа");
  }

  private async contract(id: string, tenantId: string): Promise<PrintDoc> {
    const contract = await prisma.contract.findFirst({ where: { id, tenantId }, include: { client: true } });
    if (!contract) throw new NotFoundException("Договор не найден");
    const unit = await prisma.unit.findFirst({
      where: { id: contract.unitId, block: { project: { tenantId } } },
      include: { block: { include: { project: true } } },
    });
    if (!unit) throw new NotFoundException("Помещение не найдено");
    const [schedule, payments] = await Promise.all([
      prisma.paymentScheduleItem.findMany({ where: { contractId: id }, orderBy: [{ installmentNumber: "asc" }, { dueDate: "asc" }] }),
      prisma.clientPayment.findMany({ where: { contractId: id, status: "posted" }, select: { amount: true } }),
    ]);
    const currency = contract.currency as Currency;
    const premise = [unit.block.name, `подъезд ${unit.entrance}`, `этаж ${unit.floor}`, CATEGORY[unit.category] ?? unit.category, `№ ${unit.unitNumber}`].filter(Boolean).join(", ");
    const number = contract.number;
    return {
      title: `ДДУ ${number}`,
      heading: "Договор долевого участия",
      rows: [
        ["Номер", number],
        ["Дата", formatDate(contract.signedDate)],
        ["ФИО", contract.client.fullName],
        ["Телефон", contract.client.phone],
        ["Объект", unit.block.project.name],
        ["Помещение", premise],
        ["Сумма", formatMoney(num(contract.totalAmount), currency)],
        ["Взнос", formatMoney(num(contract.downPayment), currency)],
        ["Выплачено", formatMoney(sum2(payments.map((row) => num(row.amount))), currency)],
      ],
      table: {
        head: ["Дата", "План", "Оплачено"],
        right: [1, 2],
        rows: schedule.length
          ? schedule.map((item) => [formatDate(item.dueDate), formatMoney(num(item.plannedAmount), currency), formatMoney(num(item.paidAmount), currency)])
          : [["График не сформирован", "", ""]],
      },
    };
  }

  /** Act of reconciliation with a supplier: invoices and payments up to the end of the month, balance per currency. */
  private async reconciliation(counterpartyId: string, tenantId: string, period?: string): Promise<PrintDoc> {
    const party = await prisma.counterparty.findFirst({ where: { id: counterpartyId, tenantId } });
    if (!party) throw new NotFoundException("Контрагент не найден");
    const month = /^\d{4}-\d{2}$/.test(period ?? "") ? (period as string) : todayIso().slice(0, 7);
    const end = `${month}-31`;
    const [invoices, payments] = await Promise.all([
      prisma.supplierInvoice.findMany({ where: { tenantId, counterpartyId, status: "posted", date: { lte: end } }, orderBy: { date: "asc" } }),
      prisma.cashTransaction.findMany({ where: { tenantId, counterpartyId, type: "expense", status: "posted", txDate: { lte: end } }, orderBy: { txDate: "asc" } }),
    ]);
    // An invoice paid on the spot has no charge in this act, so its own cash leg must not count as a payment either.
    const debtPayments = payments.filter((row) => !row.id.startsWith("cash-inv-"));
    const events = [
      ...invoices.map((row) => ({ date: row.date, text: `Накладная ${row.number} (${row.supplierDoc})${row.settlement === "debt" ? ", в долг" : ", оплачена сразу"}`, currency: row.currency as Currency, charge: row.settlement === "debt" ? num(row.amount) : 0, paid: 0 })),
      ...debtPayments.map((row) => ({ date: row.txDate, text: `Оплата ${row.number}`, currency: row.currency as Currency, charge: 0, paid: num(row.amount) })),
    ].sort((a, b) => a.date.localeCompare(b.date));
    const balance = new Map<Currency, number>();
    for (const event of events) balance.set(event.currency, add2(sub2(balance.get(event.currency) ?? 0, event.paid), event.charge));
    const balanceLines = [...balance.entries()].map(([currency, value]) => {
      const closing = round2(value);
      return `Сальдо на конец периода (${currency}): ${formatMoney(closing, currency)} ${closing > 0 ? "- мы должны поставщику" : closing < 0 ? "- поставщик должен нам" : "- расчёты закрыты"}`;
    });
    return {
      title: `Акт сверки ${party.name} ${periodLabel(month)}`,
      heading: "Акт сверки взаиморасчётов",
      rows: [
        ["Поставщик", party.name],
        ["ИНН", party.inn || "-"],
        ["Период", `по ${periodLabel(month)} включительно`],
      ],
      lines: [...balanceLines, "", "От нашей организации: ____________    От поставщика: ____________"],
      table: {
        head: ["Дата", "Операция", "Валюта", "Начислено", "Оплачено"],
        right: [3, 4],
        rows: events.length ? events.map((event) => [formatDate(event.date), event.text, event.currency, event.charge ? formatMoney(event.charge, event.currency) : "", event.paid ? formatMoney(event.paid, event.currency) : ""]) : [["Операций нет", "", "", "", ""]],
      },
    };
  }

  /** ПКО/РКО as a cashier signs it: organization, party, basis and the amount in words. */
  private async cash(id: string, tenantId: string): Promise<PrintDoc> {
    const tx = await prisma.cashTransaction.findFirst({ where: { id, tenantId } });
    if (!tx) throw new NotFoundException("Ордер не найден");
    const currency = tx.currency as Currency;
    const [account, tenant, party, project, category] = await Promise.all([
      prisma.account.findFirst({ where: { id: tx.accountId, tenantId }, select: { name: true } }),
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, inn: true } }),
      tx.counterpartyId
        ? prisma.counterparty.findFirst({ where: { id: tx.counterpartyId, tenantId }, select: { name: true } })
        : null,
      tx.projectId ? prisma.project.findFirst({ where: { id: tx.projectId, tenantId }, select: { name: true } }) : null,
      tx.categoryId ? prisma.cashCategory.findFirst({ where: { id: tx.categoryId, tenantId }, select: { name: true } }) : null,
    ]);
    const short = tx.type === "income" ? "ПКО" : tx.type === "expense" ? "РКО" : null;
    const heading = short
      ? short === "ПКО"
        ? "Приходный кассовый ордер"
        : "Расходный кассовый ордер"
      : (CASH_TYPE[tx.type] ?? tx.type);
    const details: [string, string][] = [
      ["Организация", tenant?.name ?? "—"],
      ["ИНН", tenant?.inn || "—"],
      ["Номер", tx.number],
      ["Дата", formatDate(tx.txDate)],
      ["Касса / счёт", account?.name || "—"],
    ];
    if (party) details.push(["Контрагент", party.name]);
    if (project) details.push(["Объект", project.name]);
    if (category) details.push(["Статья", category.name]);
    details.push(["Сумма", formatMoney(num(tx.amount), currency)]);
    details.push(["Сумма прописью", amountInWords(num(tx.amount), currency)]);
    details.push(["Основание", tx.purpose]);
    if (tx.status === "liquidated") {
      details.push(["Статус", `Ликвидирован: ${tx.liquidationReason ?? "причина не указана"}`]);
    }
    return {
      title: `${short ?? heading} ${tx.number}`,
      heading,
      rows: details,
      lines: ["", "Главный бухгалтер ____________________          Кассир ____________________"],
    };
  }

  /** Расчётный листок: what the employee is paid for the period and what was withheld. */
  private async payroll(id: string, tenantId: string): Promise<PrintDoc> {
    const item = await prisma.payrollItem.findFirst({ where: { id, tenantId } });
    if (!item) throw new NotFoundException("Начисление не найдено");
    const employee = await prisma.employee.findFirst({
      where: { id: item.employeeId, tenantId },
      select: { fullName: true, position: true, department: true },
    });
    const net = round2(num(item.baseSalary) + num(item.bonus) - num(item.advance) - num(item.deduction));
    const name = employee?.fullName ?? "Сотрудник";
    return {
      title: `Расчётный листок ${name} ${periodLabel(item.period)}`,
      heading: "Расчётный листок",
      rows: [
        ["Сотрудник", name],
        ["Должность", [employee?.position, employee?.department].filter(Boolean).join(" · ") || "—"],
        ["Период", periodLabel(item.period)],
        ["Оклад", formatMoney(num(item.baseSalary), "TJS")],
        ["Премия", formatMoney(num(item.bonus), "TJS")],
        ["Аванс", formatMoney(num(item.advance), "TJS")],
        ["Удержание", formatMoney(num(item.deduction), "TJS")],
        ["К выплате", formatMoney(net, "TJS")],
        ["Статус", item.paid ? "Выплачено" : "Не выплачено"],
      ],
      lines: ["", "Сотрудник ____________________          Бухгалтер ____________________"],
    };
  }

  private async receipt(id: string, tenantId: string): Promise<PrintDoc> {
    const unitIds = await tenantUnitIds(prisma, tenantId);
    const charge = await prisma.housingCharge.findFirst({ where: { id, unitId: { in: unitIds } } });
    if (!charge) throw new NotFoundException("Начисление не найдено");
    const [unit, contract] = await Promise.all([
      prisma.unit.findFirst({ where: { id: charge.unitId, block: { project: { tenantId } } }, include: { block: { include: { project: true } } } }),
      prisma.contract.findFirst({
        where: { tenantId, unitId: charge.unitId, status: { not: "terminated" } },
        orderBy: { signedDate: "desc" },
        select: { client: { select: { fullName: true } } },
      }),
    ]);
    const place = unit ? [unit.block.project.name, unit.block.name].filter(Boolean).join(" · ") : "";
    const caption = unit ? `${place}${place ? ", " : ""}кв. ${unit.unitNumber}, подъезд ${unit.entrance}, эт. ${unit.floor}` : charge.unitId;
    const charged = num(charge.charged);
    const paid = num(charge.paid);
    const period = periodLabel(charge.period);
    return {
      title: `Квитанция ${period}`,
      heading: "Квитанция",
      rows: [
        ["Квартира", caption],
        ["Собственник", contract?.client.fullName ?? ""],
        ["Период", period],
        ["Площадь", formatArea(num(charge.areaSqm))],
        ["Тариф", formatMoney(num(charge.tariffPerSqm), "TJS")],
        ["Начислено", formatMoney(charged, "TJS")],
        ["Оплачено", formatMoney(paid, "TJS")],
        ["Долг", formatMoney(sub2(charged, paid), "TJS")],
      ],
    };
  }

  private async requisition(id: string, tenantId: string): Promise<PrintDoc> {
    const row = await prisma.requisition.findFirst({ where: { id, tenantId }, include: { lines: true } });
    if (!row) throw new NotFoundException("Заявка не найдена");
    const from = await prisma.project.findFirst({ where: { id: row.fromProjectId, tenantId }, select: { name: true } });
    return {
      title: row.number,
      heading: row.number,
      lines: [`Дата: ${formatDate(row.date)}`, `Тип: ${REQ_TYPE[row.type] ?? row.type}`, `Откуда: ${from?.name ?? "—"}`, `Куда: ${row.toLabel}`],
      table: {
        head: ["N", "Материал", "Ед.", "Кол-во"],
        right: [3],
        rows: row.lines.map((line, index) => [String(index + 1), line.material, line.unit, formatQty(num(line.quantity))]),
      },
    };
  }
}

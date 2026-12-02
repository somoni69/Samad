import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import {
  add2,
  amountInWords,
  formatArea,
  formatDate,
  formatMoney,
  formatQty,
  housingChargeOfOrder,
  mul2,
  payrollOrderLink,
  payrollRowOfOrder,
  round2,
  sub2,
  sum2,
  type Currency,
} from "@wedom/shared";
import { todayIso } from "../common/clock";
import { tenantUnitIds } from "../common/tenant-scope";
import type { PrintDoc } from "./document";

const CATEGORY: Record<string, string> = { apartment: "Квартира", penthouse: "Пентхаус", commercial: "Коммерческое", parking: "Паркинг", storage: "Кладовая" };
const CASH_TYPE: Record<string, string> = { income: "Приход", expense: "Расход", exchange: "Обмен", transfer: "Перевод" };
const REQ_TYPE: Record<string, string> = { writeoff: "Списание", transfer: "Перемещение", purchase: "Закупка" };
const PAYMENT_TYPE: Record<string, string> = { down: "Первый взнос", installment: "Рассрочка", full: "Полная оплата", reserve: "Бронь" };
const CONTRACT_STATUS: Record<string, string> = { active: "Действует", completed: "Оплачен полностью", terminated: "Расторгнут" };
const REQ_STATUS: Record<string, string> = { open: "Открыта, не отпущена", issued: "Отпущена", cancelled: "Отменена" };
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
    if (kind === "invoice") return this.invoice(id, tenantId);
    if (kind === "payment") return this.payment(id, tenantId);
    if (kind === "refund") return this.refund(id, tenantId);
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
    const paid = sum2(payments.map((row) => num(row.amount)));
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
        ["Выплачено", formatMoney(paid, currency)],
        ["Остаток", formatMoney(Math.max(0, round2(sub2(num(contract.totalAmount), paid))), currency)],
        // A terminated contract printed later looked like a valid one.
        ["Статус", CONTRACT_STATUS[contract.status] ?? contract.status],
      ],
      table: {
        head: ["Дата", "План", "Оплачено"],
        right: [1, 2],
        widths: [1.4, 2, 2],
        rows: schedule.length
          ? schedule.map((item) => [formatDate(item.dueDate), formatMoney(num(item.plannedAmount), currency), formatMoney(num(item.paidAmount), currency)])
          : [["График не сформирован", "", ""]],
      },
      footer: ["Застройщик ____________________          Дольщик ____________________"],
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
      lines: balanceLines,
      footer: ["От нашей организации: ____________    От поставщика: ____________"],
      table: {
        head: ["Дата", "Операция", "Валюта", "Начислено", "Оплачено"],
        right: [3, 4],
        widths: [1.3, 4.2, 0.9, 1.9, 1.9],
        rows: events.length ? events.map((event) => [formatDate(event.date), event.text, event.currency, event.charge ? formatMoney(event.charge, event.currency) : "", event.paid ? formatMoney(event.paid, event.currency) : ""]) : [["Операций нет", "", "", "", ""]],
      },
    };
  }

  /** ПКО/РКО as a cashier signs it: organization, party, basis and the amount in words. */
  private async cash(id: string, tenantId: string): Promise<PrintDoc> {
    const tx = await prisma.cashTransaction.findFirst({ where: { id, tenantId } });
    if (!tx) throw new NotFoundException("Ордер не найден");
    const currency = tx.currency as Currency;
    const [account, counterAccount, tenant, party, project, category] = await Promise.all([
      prisma.account.findFirst({ where: { id: tx.accountId, tenantId }, select: { name: true } }),
      tx.counterAccountId ? prisma.account.findFirst({ where: { id: tx.counterAccountId, tenantId }, select: { name: true, currency: true } }) : null,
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
      [counterAccount ? "Со счёта" : "Касса / счёт", account?.name || "—"],
    ];
    if (counterAccount) {
      details.push(["На счёт", counterAccount.name]);
      // An exchange pays out one currency and credits the other, so the paper must show what actually arrived.
      if (tx.type === "exchange") {
        const received = counterAccount.currency === "USD" ? num(tx.amountUsd) : num(tx.amountTjs);
        details.push(["Зачислено", formatMoney(received, counterAccount.currency as Currency)]);
      }
    }
    if (party) details.push(["Контрагент", party.name]);
    const person = await this.personOfOrder(tx, tenantId);
    if (person) details.push(person);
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
      footer: ["Главный бухгалтер ____________________          Кассир ____________________"],
    };
  }

  /**
   * Who handed the money over or took it: a buyer's payment, a salary, a refund or a flat's utilities. An order generated
   * by a document printed without a person, and a ПКО without «Принято от» is not something a cashier signs.
   */
  private async personOfOrder(
    tx: { id: string; type: string; paymentId: string | null; contractId: string | null },
    tenantId: string,
  ): Promise<[string, string] | null> {
    const payrollId = payrollRowOfOrder(tx);
    if (payrollId) {
      const row = await prisma.payrollItem.findFirst({ where: { id: payrollId, tenantId }, select: { employeeId: true } });
      const employee = row ? await prisma.employee.findFirst({ where: { id: row.employeeId, tenantId }, select: { fullName: true } }) : null;
      return employee ? ["Выдано", employee.fullName] : null;
    }
    const chargeId = housingChargeOfOrder(tx);
    if (chargeId) {
      const charge = await prisma.housingCharge.findFirst({ where: { id: chargeId, unitId: { in: await tenantUnitIds(prisma, tenantId) } }, select: { unitId: true } });
      if (!charge) return null;
      const owner = await prisma.contract.findFirst({
        where: { tenantId, unitId: charge.unitId, status: { not: "terminated" } },
        orderBy: { signedDate: "desc" },
        select: { client: { select: { fullName: true } } },
      });
      const unit = await prisma.unit.findFirst({ where: { id: charge.unitId }, select: { unitNumber: true } });
      return ["Принято от", [owner?.client.fullName, unit ? `кв. ${unit.unitNumber}` : null].filter(Boolean).join(", ") || "Собственник"];
    }
    if (tx.paymentId) {
      const payment = await prisma.clientPayment.findFirst({ where: { id: tx.paymentId, tenantId }, select: { clientId: true } });
      const client = payment ? await prisma.client.findFirst({ where: { id: payment.clientId, tenantId }, select: { fullName: true } }) : null;
      return client ? ["Принято от", client.fullName] : null;
    }
    if (tx.id.startsWith("cash-refund-") && tx.contractId) {
      const contract = await prisma.contract.findFirst({ where: { id: tx.contractId, tenantId }, select: { client: { select: { fullName: true } } } });
      return contract ? ["Выдано", contract.client.fullName] : null;
    }
    return null;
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
    const payout = item.paid
      ? await prisma.cashTransaction.findFirst({
          where: { tenantId, status: "posted", OR: [{ paymentId: payrollOrderLink(item.id) }, { id: `cash-payr-${item.id}`, paymentId: null }] },
          orderBy: { txDate: "desc" },
          select: { number: true, txDate: true },
        })
      : null;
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
        ["Статус", item.paid ? (payout ? `Выплачено: ${payout.number} от ${formatDate(payout.txDate)}` : "Выплачено") : "Не выплачено"],
      ],
      footer: ["Сотрудник ____________________          Бухгалтер ____________________"],
    };
  }

  private async receipt(id: string, tenantId: string): Promise<PrintDoc> {
    const unitIds = await tenantUnitIds(prisma, tenantId);
    const charge = await prisma.housingCharge.findFirst({ where: { id, unitId: { in: unitIds } } });
    if (!charge) throw new NotFoundException("Начисление не найдено");
    const [unit, contract, tenant] = await Promise.all([
      prisma.unit.findFirst({ where: { id: charge.unitId, block: { project: { tenantId } } }, include: { block: { include: { project: true } } } }),
      prisma.contract.findFirst({
        where: { tenantId, unitId: charge.unitId, status: { not: "terminated" } },
        orderBy: { signedDate: "desc" },
        select: { client: { select: { fullName: true } } },
      }),
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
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
        ["Организация", tenant?.name ?? "—"],
        ["Квартира", caption],
        ["Собственник", contract?.client.fullName || "—"],
        ["Период", period],
        ["Площадь", formatArea(num(charge.areaSqm))],
        ["Тариф", `${formatMoney(num(charge.tariffPerSqm), "TJS")} за м²`],
        ["Начислено", formatMoney(charged, "TJS")],
        ["Оплачено", formatMoney(paid, "TJS")],
        ["Долг", formatMoney(sub2(charged, paid), "TJS")],
      ],
    };
  }

  /** Приходная накладная: what the supplier delivered, line by line, and how it is settled. */
  private async invoice(id: string, tenantId: string): Promise<PrintDoc> {
    const invoice = await prisma.supplierInvoice.findFirst({ where: { id, tenantId }, include: { lines: true } });
    if (!invoice) throw new NotFoundException("Накладная не найдена");
    const currency = invoice.currency as Currency;
    const [tenant, supplier, project] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, inn: true } }),
      prisma.counterparty.findFirst({ where: { id: invoice.counterpartyId, tenantId }, select: { name: true, inn: true } }),
      prisma.project.findFirst({ where: { id: invoice.projectId, tenantId }, select: { name: true } }),
    ]);
    const rows: [string, string][] = [
      ["Организация", tenant?.name ?? "—"],
      ["Номер", invoice.number],
      ["Дата", formatDate(invoice.date)],
      ["Поставщик", supplier?.name ?? "—"],
      ["ИНН поставщика", supplier?.inn || "—"],
      ["Документ поставщика", invoice.supplierDoc],
      ["Объект (склад)", project?.name ?? "—"],
      ["Расчёт", invoice.settlement === "debt" ? "В долг, оплата позже" : "Оплачена сразу"],
    ];
    if (invoice.note) rows.push(["Примечание", invoice.note]);
    if (invoice.status !== "posted") rows.push(["Статус", `Ликвидирована: ${invoice.liquidationReason ?? "причина не указана"}`]);
    const total = num(invoice.amount);
    return {
      title: `Накладная ${invoice.number}`,
      heading: "Приходная накладная",
      rows,
      table: {
        head: ["N", "Материал", "Ед.", "Кол-во", "Цена", "Сумма"],
        right: [3, 4, 5],
        widths: [0.5, 3, 0.9, 1.2, 1.7, 1.9],
        rows: invoice.lines.map((line, index) => [
          String(index + 1),
          line.material,
          line.unit,
          formatQty(num(line.quantity)),
          formatMoney(num(line.price), currency),
          formatMoney(mul2(num(line.quantity), num(line.price)), currency),
        ]),
      },
      footer: [`Итого: ${formatMoney(total, currency)}`, `Сумма прописью: ${amountInWords(total, currency)}`, "", "Сдал ____________________          Принял (кладовщик) ____________________"],
    };
  }

  /** Квитанция об оплате: the buyer's proof that the money reached the company, with what is still owed on the contract. */
  private async payment(id: string, tenantId: string): Promise<PrintDoc> {
    const payment = await prisma.clientPayment.findFirst({ where: { id, tenantId } });
    if (!payment) throw new NotFoundException("Платёж не найден");
    const currency = payment.currency as Currency;
    const [tenant, client, contract, order] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, inn: true } }),
      prisma.client.findFirst({ where: { id: payment.clientId, tenantId }, select: { fullName: true } }),
      payment.contractId ? prisma.contract.findFirst({ where: { id: payment.contractId, tenantId } }) : null,
      prisma.cashTransaction.findFirst({ where: { tenantId, paymentId: id }, select: { number: true, accountId: true } }),
    ]);
    const [unit, account, paidRows] = await Promise.all([
      prisma.unit.findFirst({ where: { id: payment.unitId, block: { project: { tenantId } } }, include: { block: { include: { project: true } } } }),
      order ? prisma.account.findFirst({ where: { id: order.accountId, tenantId }, select: { name: true } }) : null,
      // As of the payment's own date: a receipt printed again months later must repeat what the buyer was given.
      contract
        ? prisma.clientPayment.findMany({ where: { contractId: contract.id, status: "posted", paidAt: { lte: payment.paidAt } }, select: { amount: true } })
        : [],
    ]);
    const amount = num(payment.amount);
    const rows: [string, string][] = [
      ["Организация", tenant?.name ?? "—"],
      ["ИНН", tenant?.inn || "—"],
      ["Дата", formatDate(payment.paidAt)],
      ["Плательщик", client?.fullName ?? "—"],
    ];
    if (contract) rows.push(["Договор", `${contract.number} от ${formatDate(contract.signedDate)}`]);
    if (unit) rows.push(["Помещение", [unit.block.project.name, unit.block.name, `№ ${unit.unitNumber}`].filter(Boolean).join(", ")]);
    rows.push(["Вид платежа", PAYMENT_TYPE[payment.paymentType] ?? payment.paymentType]);
    rows.push(["Сумма", formatMoney(amount, currency)]);
    rows.push(["Сумма прописью", amountInWords(amount, currency)]);
    rows.push(["Основание", payment.purpose]);
    if (order) rows.push(["Кассовый ордер", `${order.number}${account ? `, ${account.name}` : ""}`]);
    if (contract) {
      const paid = sum2(paidRows.map((row) => num(row.amount)));
      const asOf = formatDate(payment.paidAt);
      rows.push([`Оплачено по договору на ${asOf}`, formatMoney(paid, currency)]);
      rows.push([`Остаток по договору на ${asOf}`, formatMoney(Math.max(0, round2(sub2(num(contract.totalAmount), paid))), currency)]);
    }
    if (payment.status === "liquidated") rows.push(["Статус", `Ликвидирован: ${payment.liquidationReason ?? "причина не указана"}`]);
    return {
      title: `Квитанция ${client?.fullName ?? ""} ${formatDate(payment.paidAt)}`.trim(),
      heading: "Квитанция об оплате",
      rows,
      footer: ["Принял кассир ____________________          Плательщик ____________________"],
    };
  }

  /** Возврат денежных средств покупателю: the refund cash order with its contract, why it was terminated and what is left. */
  private async refund(id: string, tenantId: string): Promise<PrintDoc> {
    const order = await prisma.cashTransaction.findFirst({ where: { id, tenantId } });
    if (!order || !order.id.startsWith("cash-refund-") || !order.contractId) throw new NotFoundException("Возврат не найден");
    const contract = await prisma.contract.findFirst({ where: { id: order.contractId, tenantId } });
    if (!contract) throw new NotFoundException("Договор не найден");
    const currency = order.currency as Currency;
    const [tenant, client, account, unit, termination, paidRows, refundRows] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true, inn: true } }),
      prisma.client.findFirst({ where: { id: contract.clientId, tenantId }, select: { fullName: true, passportSeries: true, phone: true } }),
      prisma.account.findFirst({ where: { id: order.accountId, tenantId }, select: { name: true } }),
      prisma.unit.findFirst({ where: { id: contract.unitId, block: { project: { tenantId } } }, include: { block: { include: { project: true } } } }),
      prisma.auditLog.findFirst({ where: { tenantId, action: "terminate_contract", entityId: contract.id }, orderBy: { at: "desc" }, select: { reason: true, at: true } }),
      prisma.clientPayment.findMany({ where: { tenantId, contractId: contract.id, status: "posted" }, select: { amount: true } }),
      prisma.cashTransaction.findMany({ where: { tenantId, contractId: contract.id, status: "posted", type: "expense", id: { startsWith: "cash-refund-" } }, select: { amount: true } }),
    ]);
    const amount = num(order.amount);
    const paid = sum2(paidRows.map((row) => num(row.amount)));
    const refunded = sum2(refundRows.map((row) => num(row.amount)));
    const rows: [string, string][] = [
      ["Организация", tenant?.name ?? "—"],
      ["ИНН", tenant?.inn || "—"],
      ["Расходный ордер", order.number],
      ["Дата", formatDate(order.txDate)],
      ["Получатель", client?.fullName ?? "—"],
    ];
    if (client?.passportSeries) rows.push(["Паспорт", client.passportSeries]);
    rows.push(["Договор", `${contract.number} от ${formatDate(contract.signedDate)}, расторгнут`]);
    if (termination?.reason) rows.push(["Причина расторжения", termination.reason]);
    if (unit) rows.push(["Помещение", [unit.block.project.name, unit.block.name, `№ ${unit.unitNumber}`].filter(Boolean).join(", ")]);
    rows.push(["Со счёта", account?.name ?? "—"]);
    rows.push(["Сумма возврата", formatMoney(amount, currency)]);
    rows.push(["Сумма прописью", amountInWords(amount, currency)]);
    rows.push(["Основание", order.purpose]);
    rows.push(["Оплачено покупателем", formatMoney(paid, currency)]);
    rows.push(["Возвращено всего", formatMoney(refunded, currency)]);
    rows.push(["Осталось вернуть", formatMoney(Math.max(0, round2(sub2(paid, refunded))), currency)]);
    if (order.status === "liquidated") rows.push(["Статус", `Ликвидирован: ${order.liquidationReason ?? "причина не указана"}`]);
    return {
      title: `Возврат ${contract.number} ${order.number}`,
      heading: "Возврат денежных средств покупателю",
      rows,
      footer: [
        "Деньги получил, претензий по возврату не имею.",
        "",
        "Руководитель ____________________          Главный бухгалтер ____________________",
        "",
        "Выдал кассир ____________________          Получатель ____________________",
      ],
    };
  }

  private async requisition(id: string, tenantId: string): Promise<PrintDoc> {
    const row = await prisma.requisition.findFirst({ where: { id, tenantId }, include: { lines: true } });
    if (!row) throw new NotFoundException("Заявка не найдена");
    const [from, tenant] = await Promise.all([
      prisma.project.findFirst({ where: { id: row.fromProjectId, tenantId }, select: { name: true } }),
      prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } }),
    ]);
    // A cancelled request printed exactly like a valid one: the status is on the paper now.
    const status = REQ_STATUS[row.status] ?? row.status;
    const issued = row.status === "issued" && num(row.amountTjs) > 0 ? [`Сумма по средней цене: ${formatMoney(num(row.amountTjs), "TJS")}`] : [];
    return {
      title: `Заявка ${row.number}`,
      heading: `Заявка на склад ${row.number}`,
      lines: [
        `Организация: ${tenant?.name ?? "—"}`,
        `Дата: ${formatDate(row.date)}`,
        `Тип: ${REQ_TYPE[row.type] ?? row.type}`,
        `Откуда: ${from?.name ?? "—"}`,
        `Куда: ${row.toLabel}`,
        `Статус: ${status}${row.status === "issued" && row.issuedBy ? `, отпустил ${row.issuedBy}` : ""}`,
        ...issued,
      ],
      table: {
        head: ["N", "Материал", "Ед.", "Кол-во"],
        right: [3],
        widths: [0.6, 4, 1, 1.4],
        rows: row.lines.map((line, index) => [String(index + 1), line.material, line.unit, formatQty(num(line.quantity))]),
      },
      footer: ["Выдал ____________________          Получил ____________________"],
    };
  }
}

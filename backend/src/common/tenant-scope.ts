import { NotFoundException } from "@nestjs/common";
import type { Prisma } from "@wedom/db";

/** Every helper accepts the shared client or a transaction client. */
export type Db = Prisma.TransactionClient;

/**
 * Tenant isolation. A reference to another tenant's row is answered as a missing row, so the API never confirms
 * that the id exists in somebody else's database.
 */
async function owned<T>(query: Promise<T | null>, message: string): Promise<T> {
  const row = await query;
  if (!row) throw new NotFoundException(message);
  return row;
}

/** Housing charges and requests store only a plain unitId string, so they are scoped through the tenant's units. */
export async function tenantUnitIds(db: Db, tenantId: string): Promise<string[]> {
  const rows = await db.unit.findMany({ where: { block: { project: { tenantId } } }, select: { id: true } });
  return rows.map((row) => row.id);
}

export const ownedProject = (db: Db, tenantId: string, id: string) =>
  owned(db.project.findFirst({ where: { id, tenantId } }), "Объект не найден");

export const ownedBlock = (db: Db, tenantId: string, id: string) =>
  owned(db.block.findFirst({ where: { id, project: { tenantId } } }), "Блок не найден");

export const ownedUnit = (db: Db, tenantId: string, id: string) =>
  owned(db.unit.findFirst({ where: { id, block: { project: { tenantId } } } }), "Помещение не найдено");

export const ownedClient = (db: Db, tenantId: string, id: string) =>
  owned(db.client.findFirst({ where: { id, tenantId } }), "Клиент не найден");

export const ownedEmployee = (db: Db, tenantId: string, id: string) =>
  owned(db.employee.findFirst({ where: { id, tenantId } }), "Сотрудник не найден");

export const ownedUser = (db: Db, tenantId: string, id: string) =>
  owned(db.user.findFirst({ where: { id, tenantId } }), "Учётная запись не найдена");

export const ownedAccount = (db: Db, tenantId: string, id: string) =>
  owned(db.account.findFirst({ where: { id, tenantId } }), "Счёт не найден");

export const ownedCategory = (db: Db, tenantId: string, id: string) =>
  owned(db.cashCategory.findFirst({ where: { id, tenantId } }), "Категория не найдена");

export const ownedCounterparty = (db: Db, tenantId: string, id: string) =>
  owned(db.counterparty.findFirst({ where: { id, tenantId } }), "Контрагент не найден");

export const ownedContract = (db: Db, tenantId: string, id: string) =>
  owned(db.contract.findFirst({ where: { id, tenantId } }), "Договор не найден");

export const ownedPayment = (db: Db, tenantId: string, id: string) =>
  owned(db.clientPayment.findFirst({ where: { id, tenantId } }), "Платёж не найден");

export const ownedCashOrder = (db: Db, tenantId: string, id: string) =>
  owned(db.cashTransaction.findFirst({ where: { id, tenantId } }), "Ордер не найден");

export const ownedRate = (db: Db, tenantId: string, id: string) =>
  owned(db.exchangeRate.findFirst({ where: { id, tenantId } }), "Курс не найден");

export const ownedSmsTemplate = (db: Db, tenantId: string, id: string) =>
  owned(db.smsTemplate.findFirst({ where: { id, tenantId } }), "Шаблон не найден");

export const ownedInvoice = (db: Db, tenantId: string, id: string) =>
  owned(db.supplierInvoice.findFirst({ where: { id, tenantId } }), "Накладная не найдена");

export const ownedRequisition = (db: Db, tenantId: string, id: string) =>
  owned(db.requisition.findFirst({ where: { id, tenantId } }), "Заявка не найдена");

export const ownedTask = (db: Db, tenantId: string, id: string) =>
  owned(db.workTask.findFirst({ where: { id, tenantId } }), "Задача не найдена");

export const ownedLead = (db: Db, tenantId: string, id: string) =>
  owned(db.lead.findFirst({ where: { id, tenantId } }), "Лид не найден");

export const ownedPayrollRow = (db: Db, tenantId: string, id: string) =>
  owned(db.payrollItem.findFirst({ where: { id, tenantId } }), "Строка ведомости не найдена");

export const ownedAsset = (db: Db, tenantId: string, id: string) =>
  owned(db.asset.findFirst({ where: { id, tenantId } }), "Имущество не найдено");

export const ownedStage = (db: Db, tenantId: string, id: string) =>
  owned(db.constructionTask.findFirst({ where: { id, block: { project: { tenantId } } } }), "Этап не найден");

export const ownedNotification = (db: Db, tenantId: string, id: string) =>
  owned(db.notification.findFirst({ where: { id, tenantId } }), "Уведомление не найдено");

export async function ownedCharge(db: Db, tenantId: string, id: string) {
  const unitIds = await tenantUnitIds(db, tenantId);
  return owned(db.housingCharge.findFirst({ where: { id, unitId: { in: unitIds } } }), "Начисление не найдено");
}

export async function ownedHousingRequest(db: Db, tenantId: string, id: string) {
  const unitIds = await tenantUnitIds(db, tenantId);
  return owned(db.housingRequest.findFirst({ where: { id, unitId: { in: unitIds } } }), "Заявка не найдена");
}

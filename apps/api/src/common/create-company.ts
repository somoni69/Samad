import type { Prisma } from "@wedom/db";
import { DEFAULT_USD_TO_TJS, MODULES, sellOf, type Licence } from "@wedom/shared";
import { newId } from "./ids";
import { writeAudit } from "./ledger";
import { saveLicence } from "./licence";

/** Same string format the rest of the data uses: local date and time without a timezone suffix. */
export function localTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

/**
 * Self-registration is closed unless the server says otherwise: companies are connected by Samad's managers, who
 * create them in the admin panel. `SELF_REGISTRATION=open` reopens it (the automated tests use it).
 */
export function selfRegistrationOpen(): boolean {
  return process.env.SELF_REGISTRATION?.trim().toLowerCase() === "open";
}

export interface NewCompany {
  company: string;
  city?: string;
  directorName: string;
  email: string;
  /** The director's mobile as typed, and its sign-in key: the director signs in with an SMS code to it. */
  phone: string;
  phoneKey: string;
  /** The director's password hash, when the director also signs in with a password. */
  passwordHash?: string | null;
  licence: Licence;
  /** Who appears in the company's journal and on the licence record. */
  actor: string;
  auditAction: "register_company" | "create_company";
}

export interface CreatedCompany {
  tenantId: string;
  userId: string;
  tenant: {
    id: string;
    name: string;
    inn: string;
    city: string;
    baseCurrency: string;
    secondaryCurrency: string;
    tariffPerUnit: number;
    minAnnualFee: number;
    status: string;
  };
}

/**
 * A new customer company with its director, every module switched on, the licence, a starting chart of accounts and
 * categories and today's exchange rate. Runs inside the caller's transaction: either everything exists or nothing.
 * Used by self-registration (when it is open) and by Samad's admin panel.
 */
export async function createCompanyRecords(tx: Prisma.TransactionClient, input: NewCompany): Promise<CreatedCompany> {
  const tenantId = newId("ten");
  const tenant = {
    id: tenantId,
    name: input.company,
    inn: "",
    city: input.city?.trim() || "Душанбе",
    baseCurrency: "TJS",
    secondaryCurrency: "USD",
    tariffPerUnit: 0,
    minAnnualFee: 0,
    status: "active",
  };
  await tx.tenant.create({ data: tenant });

  const employeeId = newId("emp");
  await tx.employee.create({
    data: {
      id: employeeId,
      tenantId,
      fullName: input.directorName,
      position: "Директор",
      department: "Руководство",
      phone: input.phone,
      salaryTjs: 0,
      salesPercent: 0,
      status: "active",
    },
  });

  const userId = newId("usr");
  await tx.user.create({
    data: {
      id: userId,
      tenantId,
      employeeId,
      email: input.email,
      phone: input.phone,
      phoneKey: input.phoneKey,
      role: "director",
      active: true,
      emailVerified: false,
      passwordHash: input.passwordHash ?? null,
    },
  });

  await tx.tenantModule.createMany({
    data: MODULES.map((module) => ({ tenantId, moduleKey: module.key, isEnabled: true })),
  });
  await saveLicence(tx, tenantId, input.licence, input.actor);

  await tx.account.createMany({
    data: [
      { id: newId("acc"), tenantId, name: "Касса TJS", type: "cash", currency: "TJS", balance: 0 },
      { id: newId("acc"), tenantId, name: "Банк TJS", type: "bank", currency: "TJS", balance: 0 },
      { id: newId("acc"), tenantId, name: "Касса USD", type: "cash", currency: "USD", balance: 0 },
      { id: newId("acc"), tenantId, name: "Банк USD", type: "bank", currency: "USD", balance: 0 },
    ],
  });

  await tx.cashCategory.createMany({
    data: [
      { id: newId("cat"), tenantId, kind: "income", name: "Поступления от клиентов", parentId: null },
      { id: newId("cat"), tenantId, kind: "income", name: "Прочие поступления", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Стройматериалы", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Подрядчики", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Зарплата", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Обслуживание дома", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Возврат покупателям", parentId: null },
      { id: newId("cat"), tenantId, kind: "expense", name: "Прочие расходы", parentId: null },
    ],
  });

  await tx.exchangeRate.create({
    data: {
      id: newId("rate"),
      tenantId,
      effectiveFrom: localTimestamp(new Date()),
      buyUsdToTjs: DEFAULT_USD_TO_TJS,
      sellTjsToUsd: sellOf(DEFAULT_USD_TO_TJS),
      createdBy: input.actor,
    },
  });

  await writeAudit(tx, tenantId, input.actor, input.auditAction, "tenant", tenantId, input.email);
  return { tenantId, userId, tenant };
}

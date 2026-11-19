import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
import { trialLicence } from "@wedom/shared";
import { devCodeFor, generateAuthCode, hashAuthCode } from "../auth/codes";
import { createCompanyRecords } from "../common/create-company";
import { newId } from "../common/ids";
import { sendAuthCode } from "../common/mailer";
import { hashPassword } from "../common/password";
import { recordAdminAction } from "./admin-actions";

/** A director connected by Samad may open the letter days later: the first invitation lives longer than a staff code. */
export const WELCOME_CODE_TTL_MS = 3 * 24 * 60 * 60 * 1000;
const REQUESTS_LIMIT = 500;

export const REQUEST_STATUSES = ["new", "in_work", "done", "rejected"] as const;
export type RequestStatus = (typeof REQUEST_STATUSES)[number];

export interface ContactRequestRow {
  id: string;
  createdAt: string;
  name: string;
  phone: string;
  company: string;
  email: string;
  comment: string;
  source: string;
  status: string;
  note: string;
  handledBy: string;
  handledAt: string | null;
  tenantId: string | null;
}

const view = (row: NonNullable<Awaited<ReturnType<typeof prisma.contactRequest.findUnique>>>): ContactRequestRow => ({
  id: row.id,
  createdAt: row.createdAt.toISOString(),
  name: row.name,
  phone: row.phone,
  company: row.company,
  email: row.email,
  comment: row.comment,
  source: row.source,
  status: row.status,
  note: row.note,
  handledBy: row.handledBy,
  handledAt: row.handledAt?.toISOString() ?? null,
  tenantId: row.tenantId,
});

export interface NewCompanyInput {
  company: string;
  city?: string;
  directorName: string;
  directorEmail: string;
  requestId?: string;
}

/**
 * Companies are connected by Samad: a manager talks to the customer, then an administrator creates the company and
 * its director here. The director gets a letter with a code and sets the password at /crm/invite; until then the
 * account cannot sign in (a random password nobody knows, address not confirmed).
 */
@Injectable()
export class AdminCompaniesService {
  async requests(): Promise<{ open: number; rows: ContactRequestRow[] }> {
    const [open, rows] = await Promise.all([
      prisma.contactRequest.count({ where: { status: { in: ["new", "in_work"] } } }),
      prisma.contactRequest.findMany({ orderBy: { createdAt: "desc" }, take: REQUESTS_LIMIT }),
    ]);
    return { open, rows: rows.map(view) };
  }

  async updateRequest(id: string, change: { status?: string; note?: string }, admin: string, ip: string): Promise<ContactRequestRow> {
    const row = await prisma.contactRequest.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Заявка не найдена");
    if (change.status !== undefined && !REQUEST_STATUSES.includes(change.status as RequestStatus)) throw new BadRequestException("Неизвестный статус");
    const statusChanged = change.status !== undefined && change.status !== row.status;
    const noteChanged = change.note !== undefined && change.note.trim() !== row.note;
    if (!statusChanged && !noteChanged) return view(row);
    const saved = await prisma.contactRequest.update({
      where: { id },
      data: {
        ...(statusChanged ? { status: change.status, handledBy: admin, handledAt: new Date() } : {}),
        ...(noteChanged ? { note: change.note!.trim() } : {}),
      },
    });
    const steps = [statusChanged ? `статус: ${STATUS_TEXT[change.status as RequestStatus]}` : "", noteChanged ? `заметка: ${change.note!.trim() || "—"}` : ""];
    await recordAdminAction({ adminEmail: admin, action: "request_updated", targetType: "request", targetId: id, targetLabel: `${row.name}, ${row.phone}`, details: steps.filter(Boolean).join("; "), ip });
    return view(saved);
  }

  async create(input: NewCompanyInput, admin: string, ip: string): Promise<{ tenantId: string; mailSent: boolean; devCode?: string }> {
    const company = input.company.trim();
    const directorName = input.directorName.trim();
    const email = input.directorEmail.trim().toLowerCase();
    if (!company) throw new BadRequestException("Укажите название компании");
    if (!directorName) throw new BadRequestException("Укажите имя директора");
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException("С этой почтой уже есть учётная запись в Samad");
    }
    const request = input.requestId ? await prisma.contactRequest.findUnique({ where: { id: input.requestId } }) : null;
    if (input.requestId && !request) throw new NotFoundException("Заявка не найдена");

    const code = generateAuthCode();
    let tenantId = "";
    try {
      await prisma.$transaction(async (tx) => {
        const created = await createCompanyRecords(tx, {
          company,
          city: input.city,
          directorName,
          email,
          // Nobody knows this password: the director sets a real one with the code from the letter.
          passwordHash: hashPassword(randomBytes(24).toString("base64url")),
          emailVerified: false,
          // Starts on the trial licence; the administrator sets the bought packages, seats and date right after.
          licence: trialLicence(),
          actor: "Samad (администратор)",
          auditAction: "create_company",
        });
        tenantId = created.tenantId;
        await tx.loginCode.create({
          data: {
            id: newId("lc"),
            email,
            purpose: "invite",
            codeHash: hashAuthCode("invite", email, code),
            expiresAt: new Date(Date.now() + WELCOME_CODE_TTL_MS),
            ip: ip.slice(0, 255),
          },
        });
        if (request) {
          await tx.contactRequest.update({ where: { id: request.id }, data: { status: "done", tenantId, handledBy: admin, handledAt: new Date() } });
        }
        await recordAdminAction(
          { adminEmail: admin, action: "company_created", targetType: "tenant", targetId: tenantId, targetLabel: company, details: `директор: ${directorName}, ${email}${request ? "; по заявке" : ""}`, ip },
          tx,
        );
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("С этой почтой уже есть учётная запись в Samad");
      }
      throw error;
    }
    // After the commit: a letter about a company that was rolled back must never leave. A failed letter does not undo
    // the company: the panel says so and «Отправить приглашение» sends a new one.
    const mailSent = await sendAuthCode(email, code, "welcome").then(
      () => true,
      () => false,
    );
    const devCode = devCodeFor(code);
    return devCode ? { tenantId, mailSent, devCode } : { tenantId, mailSent };
  }

  /** A new letter for a director who has not set the password yet; the previous code stops working. */
  async resendInvite(tenantId: string, admin: string, ip: string): Promise<{ email: string; devCode?: string }> {
    const tenant = await prisma.tenant.findUnique({ where: { id: tenantId }, select: { name: true } });
    if (!tenant) throw new NotFoundException("Компания не найдена");
    const director = await prisma.user.findFirst({ where: { tenantId, role: "director", active: true }, orderBy: { createdAt: "asc" } });
    if (!director) throw new NotFoundException("У компании нет действующего директора");
    if (director.emailVerified) throw new BadRequestException("Директор уже настроил пароль и входит сам. Сбросить пароль можно в его CRM.");
    const email = director.email;
    const code = generateAuthCode();
    const now = new Date();
    await prisma.$transaction([
      prisma.loginCode.updateMany({ where: { email, purpose: "invite", consumedAt: null }, data: { consumedAt: now } }),
      prisma.loginCode.create({
        data: { id: newId("lc"), email, purpose: "invite", codeHash: hashAuthCode("invite", email, code), expiresAt: new Date(now.getTime() + WELCOME_CODE_TTL_MS), ip: ip.slice(0, 255) },
      }),
    ]);
    await sendAuthCode(email, code, "welcome");
    await recordAdminAction({ adminEmail: admin, action: "invite_sent", targetType: "tenant", targetId: tenantId, targetLabel: tenant.name, details: email, ip });
    const devCode = devCodeFor(code);
    return devCode ? { email, devCode } : { email };
  }
}

export const STATUS_TEXT: Record<RequestStatus, string> = {
  new: "новая",
  in_work: "в работе",
  done: "подключена",
  rejected: "отказ",
};

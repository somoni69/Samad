import { BadRequestException, ConflictException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
import { phoneKey, trialLicence } from "@wedom/shared";
import { randomBytes } from "node:crypto";
import { createCompanyRecords } from "../common/create-company";
import { hashPassword } from "../common/password";
import { recordAdminAction } from "./admin-actions";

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
  directorPhone: string;
  requestId?: string;
}

/**
 * Companies are connected by Samad: a manager talks to the customer, then an administrator creates the company and
 * its director here. The director signs in at /crm/login with the phone given here and a code sent by SMS.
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

  async create(input: NewCompanyInput, admin: string, ip: string): Promise<{ tenantId: string; directorPassword: string }> {
    const company = input.company.trim();
    const directorName = input.directorName.trim();
    const email = input.directorEmail.trim().toLowerCase();
    const phone = input.directorPhone.trim();
    const key = phoneKey(phone);
    if (!company) throw new BadRequestException("Укажите название компании");
    if (!directorName) throw new BadRequestException("Укажите имя директора");
    if (!key) throw new BadRequestException("Телефон директора: +992 и 9 цифр");
    if (await prisma.user.findUnique({ where: { email }, select: { id: true } })) {
      throw new ConflictException("С этой почтой уже есть учётная запись в Samad");
    }
    // The phone is the sign-in identity: one active account per number across all companies.
    if (await prisma.user.findFirst({ where: { phoneKey: key, active: true }, select: { id: true } })) {
      throw new ConflictException("С этим телефоном уже есть учётная запись в Samad");
    }
    const request = input.requestId ? await prisma.contactRequest.findUnique({ where: { id: input.requestId } }) : null;
    if (input.requestId && !request) throw new NotFoundException("Заявка не найдена");

    // Until the SMS gateway is connected the director signs in with the e-mail or phone and this password,
    // shown once to the administrator to hand over. The server keeps only its hash.
    const directorPassword = randomBytes(9).toString("base64url");
    let tenantId = "";
    try {
      await prisma.$transaction(async (tx) => {
        const created = await createCompanyRecords(tx, {
          company,
          city: input.city,
          directorName,
          email,
          phone,
          phoneKey: key,
          passwordHash: hashPassword(directorPassword),
          // Starts on the trial licence; the administrator sets the bought packages, seats and date right after.
          licence: trialLicence(),
          actor: "Samad (администратор)",
          auditAction: "create_company",
        });
        tenantId = created.tenantId;
        if (request) {
          await tx.contactRequest.update({ where: { id: request.id }, data: { status: "done", tenantId, handledBy: admin, handledAt: new Date() } });
        }
        await recordAdminAction(
          { adminEmail: admin, action: "company_created", targetType: "tenant", targetId: tenantId, targetLabel: company, details: `директор: ${directorName}, ${phone}${request ? "; по заявке" : ""}`, ip },
          tx,
        );
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException("С этой почтой уже есть учётная запись в Samad");
      }
      throw error;
    }
    return { tenantId, directorPassword };
  }
}

export const STATUS_TEXT: Record<RequestStatus, string> = {
  new: "новая",
  in_work: "в работе",
  done: "подключена",
  rejected: "отказ",
};

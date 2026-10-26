import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from "@nestjs/common";
import { prisma, Prisma } from "@wedom/db";
import { DEFAULT_USD_TO_TJS, MIN_PASSWORD, MODULES, round4, type Role } from "@wedom/shared";
import { recordFailure, clearAttempts, tooMany } from "../common/auth-throttle";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { isConsoleMail, sendAuthCode } from "../common/mailer";
import { hashPassword, verifyPassword } from "../common/password";
import { allowedActions } from "../common/permissions";
import { createStaffSession, hashSessionToken, type SessionMeta } from "../common/session";
import type { AuthUser } from "./auth-user";
import { authCodeMatches, generateAuthCode, hashAuthCode } from "./codes";

const WINDOW_MS = 15 * 60 * 1000;
const CODE_TTL_MS = 15 * 60 * 1000;
const RESEND_COOLDOWN_MS = 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const REGISTER_EMAIL_LIMIT = 5;
const REGISTER_IP_LIMIT = 20;
const LOGIN_LIMIT = 10;
const OTP_EMAIL_LIMIT = 5;
const OTP_IP_LIMIT = 20;

const THROTTLE_MESSAGE = "Слишком много попыток. Повторите позже.";
const GENERIC_CODE_MESSAGE = "Код неверный или истёк. Запросите новый.";
const GENERIC_LOGIN_MESSAGE = "Неверная почта или пароль";
const ALREADY_REGISTERED_MESSAGE = "Эта почта уже зарегистрирована. Войдите.";

export function publicProfile(user: AuthUser) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function normalizeEmail(value: string): string {
  return value.trim().toLowerCase();
}

function throttleError(message = THROTTLE_MESSAGE): HttpException {
  return new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
}

function genericCodeError(): BadRequestException {
  return new BadRequestException(GENERIC_CODE_MESSAGE);
}

function withDevCode(email: string, code: string, includeEmail: boolean) {
  const body: { ok: true; email?: string; devCode?: string } = { ok: true };
  if (includeEmail) body.email = email;
  // A local stand with console mail has no inbox to read, so the code is echoed in development only.
  if (process.env.NODE_ENV !== "production" && isConsoleMail()) body.devCode = code;
  return body;
}

interface TenantLike {
  id: string;
  name: string;
  inn: string;
  city: string;
  baseCurrency: string;
  secondaryCurrency: string;
  tariffPerUnit: Prisma.Decimal | number;
  minAnnualFee: Prisma.Decimal | number;
  status: string;
}

function tenantProfile(tenant: TenantLike) {
  return {
    id: tenant.id,
    name: tenant.name,
    inn: tenant.inn,
    city: tenant.city,
    baseCurrency: tenant.baseCurrency,
    secondaryCurrency: tenant.secondaryCurrency,
    tariffPerUnit: Number(tenant.tariffPerUnit),
    minAnnualFee: Number(tenant.minAnnualFee),
    status: tenant.status,
  };
}

/** Same string format the demo/seed uses: local date and time without a timezone suffix. */
function localTimestamp(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`;
}

interface SessionResult {
  token: string;
  body: unknown;
}

@Injectable()
export class AuthService {
  /** Shared per-request counters for endpoints that allow a limited number of attempts, not only failures. */
  private async countAttempts(keys: { key: string; limit: number }[]): Promise<void> {
    for (const entry of keys) {
      if (await tooMany(entry.key, entry.limit)) throw throttleError();
    }
    for (const entry of keys) await recordFailure(entry.key, WINDOW_MS);
  }

  async startRegistration(body: { name: string; company: string; email: string; password: string }, ip: string) {
    const email = normalizeEmail(body.email);
    const name = body.name.trim();
    const company = body.company.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException("Неверный формат почты");
    if (!name) throw new BadRequestException("Укажите имя");
    if (!company) throw new BadRequestException("Укажите компанию");
    if (body.password.length < MIN_PASSWORD) {
      throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    }

    await this.countAttempts([
      { key: `register:email:${email}`, limit: REGISTER_EMAIL_LIMIT },
      { key: `register:ip:${ip}`, limit: REGISTER_IP_LIMIT },
    ]);

    const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } });
    if (existing) throw new ConflictException(ALREADY_REGISTERED_MESSAGE);

    const code = generateAuthCode();
    const codeHash = hashAuthCode("register", email, code);
    const passwordHash = hashPassword(body.password);
    const now = new Date();
    const expiresAt = new Date(now.getTime() + CODE_TTL_MS);
    await prisma.pendingRegistration.upsert({
      where: { email },
      create: {
        email,
        name,
        company,
        passwordHash,
        codeHash,
        expiresAt,
        ip: ip.slice(0, 255),
      },
      update: {
        name,
        company,
        passwordHash,
        codeHash,
        attempts: 0,
        expiresAt,
        createdAt: now,
        ip: ip.slice(0, 255),
      },
    });

    await sendAuthCode(email, code, "register");
    return withDevCode(email, code, true);
  }

  async verifyRegistration(emailRaw: string, codeRaw: string, meta: SessionMeta): Promise<SessionResult> {
    const email = normalizeEmail(emailRaw);
    const code = codeRaw.trim();
    const pending = await prisma.pendingRegistration.findUnique({ where: { email } });
    if (!pending || pending.expiresAt.getTime() <= Date.now() || pending.attempts >= MAX_CODE_ATTEMPTS) {
      throw genericCodeError();
    }

    if (!authCodeMatches("register", email, code, pending.codeHash)) {
      const nextAttempts = pending.attempts + 1;
      await prisma.pendingRegistration.updateMany({
        where: { email, attempts: pending.attempts },
        data: { attempts: nextAttempts },
      });
      if (nextAttempts >= MAX_CODE_ATTEMPTS) {
        await prisma.pendingRegistration.deleteMany({ where: { email } });
      }
      throw genericCodeError();
    }

    const created = await this.createCompany(pending);
    const token = await createStaffSession(created.userId, meta);
    return {
      token,
      body: {
        ok: true,
        user: { id: created.userId, name: created.name, email, role: "director" as Role },
        tenant: tenantProfile(created.tenant),
      },
    };
  }

  /** Claims the pending row and creates the tenant, director, defaults and audit row in one transaction. */
  private async createCompany(pending: {
    email: string;
    name: string;
    company: string;
    passwordHash: string;
    codeHash: string;
  }): Promise<{ userId: string; name: string; tenant: TenantLike }> {
    const email = pending.email;
    try {
      return await prisma.$transaction(async (tx) => {
        // deleteMany with a count check makes a code single-use even if two verifies race;
        // the code hash guards against a newer /register/start replacing the row in between.
        const claimed = await tx.pendingRegistration.deleteMany({
          where: { email, codeHash: pending.codeHash, expiresAt: { gt: new Date() } },
        });
        if (claimed.count !== 1) throw genericCodeError();

        const duplicate = await tx.user.findUnique({ where: { email }, select: { id: true } });
        if (duplicate) throw new ConflictException(ALREADY_REGISTERED_MESSAGE);

        const tenantId = newId("ten");
        const tenant: TenantLike = {
          id: tenantId,
          name: pending.company,
          inn: "",
          city: "Душанбе",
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
            fullName: pending.name,
            position: "Директор",
            department: "Руководство",
            phone: "",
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
            email,
            phone: "",
            role: "director",
            active: true,
            emailVerified: true,
            passwordHash: pending.passwordHash,
          },
        });

        await tx.tenantModule.createMany({
          data: MODULES.map((module) => ({ tenantId, moduleKey: module.key, isEnabled: true })),
        });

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
            { id: newId("cat"), tenantId, kind: "expense", name: "Прочие расходы", parentId: null },
          ],
        });

        await tx.exchangeRate.create({
          data: {
            id: newId("rate"),
            tenantId,
            effectiveFrom: localTimestamp(new Date()),
            buyUsdToTjs: DEFAULT_USD_TO_TJS,
            sellTjsToUsd: round4(1 / DEFAULT_USD_TO_TJS),
            createdBy: pending.name,
          },
        });

        await writeAudit(tx, tenantId, pending.name, "register_company", "tenant", tenantId, email);
        return { userId, name: pending.name, tenant };
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        throw new ConflictException(ALREADY_REGISTERED_MESSAGE);
      }
      throw error;
    }
  }

  async login(emailRaw: string, password: string, meta: SessionMeta): Promise<SessionResult> {
    const email = normalizeEmail(emailRaw);
    const throttleKey = `login:${meta.ip ?? ""}:${email}`;
    if (await tooMany(throttleKey, LOGIN_LIMIT)) throw throttleError();

    const user = await prisma.user.findUnique({
      where: { email },
      include: { employee: true, tenant: true },
    });
    if (!user || !user.active || !user.emailVerified || !verifyPassword(password, user.passwordHash)) {
      await recordFailure(throttleKey, WINDOW_MS);
      throw new UnauthorizedException(GENERIC_LOGIN_MESSAGE);
    }

    await clearAttempts(throttleKey);
    await writeAudit(prisma, user.tenantId, user.employee.fullName, "sign_in", "user", user.id, null);
    const token = await createStaffSession(user.id, meta);
    return {
      token,
      body: {
        ok: true,
        user: { id: user.id, name: user.employee.fullName, email: user.email, role: user.role as Role },
        tenant: tenantProfile(user.tenant),
      },
    };
  }

  async requestLoginCode(emailRaw: string, ip: string) {
    const email = normalizeEmail(emailRaw);
    await this.countAttempts([
      { key: `otp:email:${email}`, limit: OTP_EMAIL_LIMIT },
      { key: `otp:ip:${ip}`, limit: OTP_IP_LIMIT },
    ]);

    // The resend cooldown is applied before the account lookup, so an unknown address and a real
    // account answer identically (including the second-request 429).
    const cooldownKey = `otp:cooldown:${email}`;
    if (await tooMany(cooldownKey, 1)) throw throttleError("Код уже отправлен. Подождите минуту.");
    await recordFailure(cooldownKey, RESEND_COOLDOWN_MS);

    // Unknown addresses get the same success response; nothing below reveals whether the account exists.
    const user = await prisma.user.findUnique({
      where: { email },
      select: { id: true, active: true, emailVerified: true },
    });
    if (!user || !user.active || !user.emailVerified) return { ok: true as const };

    const code = generateAuthCode();
    const now = new Date();
    await prisma.$transaction([
      prisma.loginCode.updateMany({
        where: { email, purpose: "login", consumedAt: null },
        data: { consumedAt: now },
      }),
      prisma.loginCode.create({
        data: {
          id: newId("lc"),
          email,
          purpose: "login",
          codeHash: hashAuthCode("login", email, code),
          expiresAt: new Date(now.getTime() + CODE_TTL_MS),
          ip: ip.slice(0, 255),
        },
      }),
    ]);

    await sendAuthCode(email, code, "login");
    return withDevCode(email, code, false);
  }

  async verifyLoginCode(emailRaw: string, codeRaw: string, meta: SessionMeta): Promise<SessionResult> {
    const email = normalizeEmail(emailRaw);
    const code = codeRaw.trim();
    const row = await prisma.loginCode.findFirst({
      where: { email, purpose: "login", consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!row || row.expiresAt.getTime() <= Date.now() || row.attempts >= MAX_CODE_ATTEMPTS) {
      throw genericCodeError();
    }

    if (!authCodeMatches("login", email, code, row.codeHash)) {
      const incremented = await prisma.loginCode.updateMany({
        where: { id: row.id, consumedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      if (incremented.count > 0) {
        const after = await prisma.loginCode.findUnique({ where: { id: row.id }, select: { attempts: true } });
        if (after && after.attempts >= MAX_CODE_ATTEMPTS) {
          await prisma.loginCode.updateMany({
            where: { id: row.id, consumedAt: null },
            data: { consumedAt: new Date() },
          });
        }
      }
      throw genericCodeError();
    }

    // updateMany with consumedAt null makes the code single-use even under a double submit.
    const claimed = await prisma.loginCode.updateMany({
      where: { id: row.id, consumedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
      data: { consumedAt: new Date() },
    });
    if (claimed.count !== 1) throw genericCodeError();

    const user = await prisma.user.findUnique({
      where: { email },
      include: { employee: true, tenant: true },
    });
    if (!user || !user.active || !user.emailVerified) throw genericCodeError();

    await writeAudit(prisma, user.tenantId, user.employee.fullName, "sign_in_code", "user", user.id, null);
    const token = await createStaffSession(user.id, meta);
    return {
      token,
      body: {
        ok: true,
        user: { id: user.id, name: user.employee.fullName, email: user.email, role: user.role as Role },
        tenant: tenantProfile(user.tenant),
      },
    };
  }

  async logout(token: string | undefined): Promise<void> {
    if (!token) return;
    const session = await prisma.staffSession.findUnique({
      where: { tokenHash: hashSessionToken(token) },
      include: { user: { include: { employee: true } } },
    });
    if (!session || session.revokedAt) return;

    const revoked = await prisma.staffSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 1) {
      await writeAudit(
        prisma,
        session.user.tenantId,
        session.user.employee.fullName,
        "sign_out",
        "user",
        session.user.id,
        null,
      );
    }
  }

  async me(user: AuthUser) {
    const [tenant, employee, moduleRows] = await Promise.all([
      prisma.tenant.findUnique({ where: { id: user.tenantId } }),
      user.employeeId
        ? prisma.employee.findUnique({ where: { id: user.employeeId } })
        : prisma.employee.findFirst({ where: { user: { id: user.id } } }),
      prisma.tenantModule.findMany({
        where: { tenantId: user.tenantId },
        select: { moduleKey: true, isEnabled: true },
      }),
    ]);
    if (!tenant || !employee) throw new UnauthorizedException("Сессия недействительна. Войдите снова.");

    const modules = Object.fromEntries(moduleRows.map((row) => [row.moduleKey, row.isEnabled])) as Record<string, boolean>;

    return {
      id: user.id,
      name: employee.fullName,
      email: user.email,
      role: user.role,
      permissions: await allowedActions(user.tenantId, user.role),
      tenant: tenantProfile(tenant),
      employee: {
        id: employee.id,
        position: employee.position,
        department: employee.department,
        phone: employee.phone,
      },
      modules,
    };
  }

  async changePassword(user: AuthUser, current: string, next: string): Promise<{ ok: true }> {
    if (next.length < MIN_PASSWORD) {
      throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    }
    const row = await prisma.user.findUnique({
      where: { id: user.id },
      select: { passwordHash: true },
    });
    if (!row || !verifyPassword(current, row.passwordHash)) {
      throw new UnauthorizedException("Текущий пароль неверный");
    }

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: hashPassword(next) },
    });
    // Every other device loses access; the cookie that made this request stays valid.
    await prisma.staffSession.updateMany({
      where: {
        userId: user.id,
        revokedAt: null,
        ...(user.sessionId ? { id: { not: user.sessionId } } : {}),
      },
      data: { revokedAt: new Date() },
    });
    await writeAudit(prisma, user.tenantId, user.name, "change_password", "user", user.id, null);
    return { ok: true };
  }
}

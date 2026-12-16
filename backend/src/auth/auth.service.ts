import { BadRequestException, HttpException, HttpStatus, Injectable, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { businessStamp } from "../common/clock";
import { prisma, Prisma } from "@wedom/db";
import { formatPhoneKey, MIN_PASSWORD, MODULES, moduleLicensed, phoneKey, trialLicence, type Role } from "@wedom/shared";
import { clearAttempts, recordFailure, tooMany } from "../common/auth-throttle";
import { createCompanyRecords, selfRegistrationOpen } from "../common/create-company";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { assertTenantOpen, loadLicence, seatsUsed } from "../common/licence";
import { hashPassword, verifyPassword } from "../common/password";
import { allowedActions, may } from "../common/permissions";
import { createStaffSession, hashSessionToken, listLiveStaffSessions, listTenantStaffSessions, type SessionMeta } from "../common/session";
import { devSmsCode, sendSmsCode } from "../common/sms";
import type { AuthUser } from "./auth-user";
import { authCodeMatches, generateAuthCode, hashAuthCode } from "./codes";

const WINDOW_MS = 15 * 60 * 1000;
// One SMS per number per minute; the test harness shortens it to sign the same person in again at once.
const SMS_COOLDOWN_MS = envLimit("SMS_COOLDOWN_MS", 60 * 1000);
const MAX_CODE_ATTEMPTS = 5;
/** An SMS code is short-lived: it is read off the phone at once, and a long life only helps a guesser. */
const SMS_CODE_TTL_MS = 5 * 60 * 1000;
const SMS_PHONE_LIMIT = 5;
const SMS_IP_LIMIT = 20;
const REGISTER_PHONE_LIMIT = 5;
// Tests register many companies from one address, so the per-IP ceiling is configurable.
const REGISTER_IP_LIMIT = envLimit("REGISTER_IP_LIMIT", 60);

/** Wrong passwords per address and login in 15 minutes. */
const LOGIN_LIMIT = 10;
const GENERIC_LOGIN_MESSAGE = "Неверный логин или пароль";
/** Checked when the login is unknown, so a wrong login takes as long as a wrong password. */
const DUMMY_HASH = hashPassword("samad-no-such-account");

const THROTTLE_MESSAGE = "Слишком много попыток. Повторите позже.";
const GENERIC_CODE_MESSAGE = "Код неверный или истёк. Запросите новый.";
const REGISTRATION_CLOSED_MESSAGE = "Самостоятельная регистрация закрыта. Оставьте заявку — менеджер Samad подключит вашу компанию.";

function registrationClosed(): HttpException {
  return new HttpException({ statusCode: HttpStatus.FORBIDDEN, message: REGISTRATION_CLOSED_MESSAGE, code: "registration_closed" }, HttpStatus.FORBIDDEN);
}

/** A limit from the environment, with the built-in default when the value is missing or unusable. */
function envLimit(name: string, fallback: number): number {
  const parsed = Number(process.env[name]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
}

export function publicProfile(user: AuthUser) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

function throttleError(message = THROTTLE_MESSAGE): HttpException {
  return new HttpException(message, HttpStatus.TOO_MANY_REQUESTS);
}

function genericCodeError(): BadRequestException {
  return new BadRequestException(GENERIC_CODE_MESSAGE);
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

/** The company card as every endpoint returns it; the tenants module reads the same shape from here. */
export function tenantProfile(tenant: TenantLike) {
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

interface SessionResult {
  token: string;
  body: unknown;
}

@Injectable()
export class AuthService {
  /**
   * Self-registration (closed unless SELF_REGISTRATION=open; companies are normally connected by Samad):
   * the director's phone gets an SMS code, and confirming it creates the company with that phone as the sign-in.
   * A taken address or number answers exactly like a free one and simply never gets a code.
   */
  async startRegistration(body: { name: string; company: string; email: string; phone: string }, ip: string) {
    if (!selfRegistrationOpen()) throw registrationClosed();
    const email = body.email.trim().toLowerCase();
    const name = body.name.trim();
    const company = body.company.trim();
    const phone = phoneKey(body.phone);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new BadRequestException("Неверный формат почты");
    if (!name) throw new BadRequestException("Укажите имя");
    if (!company) throw new BadRequestException("Укажите компанию");
    if (!phone) throw new BadRequestException("Введите номер телефона: +992 и 9 цифр");

    const limits = [
      { key: `register:phone:${phone}`, limit: REGISTER_PHONE_LIMIT },
      { key: `register:ip:${ip}`, limit: REGISTER_IP_LIMIT },
    ];
    for (const item of limits) if (await tooMany(item.key, item.limit)) throw throttleError();
    for (const item of limits) await recordFailure(item.key, WINDOW_MS);

    const taken =
      (await prisma.user.findUnique({ where: { email }, select: { id: true } })) ??
      (await prisma.user.findFirst({ where: { phoneKey: phone, active: true }, select: { id: true } }));
    if (taken) return { ok: true as const };

    const code = generateAuthCode();
    const now = new Date();
    const row = {
      name,
      company,
      phone,
      passwordHash: "",
      codeHash: hashAuthCode("register", phone, code),
      attempts: 0,
      expiresAt: new Date(now.getTime() + SMS_CODE_TTL_MS),
      createdAt: now,
      ip: ip.slice(0, 255),
    };
    await prisma.pendingRegistration.upsert({ where: { email }, create: { email, ...row }, update: row });
    await sendSmsCode(phone, code);
    const devCode = devSmsCode(code);
    return devCode ? { ok: true as const, devCode } : { ok: true as const };
  }

  async verifyRegistration(emailRaw: string, codeRaw: string, meta: SessionMeta): Promise<SessionResult> {
    if (!selfRegistrationOpen()) throw registrationClosed();
    const email = emailRaw.trim().toLowerCase();
    const code = codeRaw.trim();
    const pending = await prisma.pendingRegistration.findUnique({ where: { email } });
    if (!pending || pending.expiresAt.getTime() <= Date.now() || pending.attempts >= MAX_CODE_ATTEMPTS) throw genericCodeError();

    if (!authCodeMatches("register", pending.phone, code, pending.codeHash)) {
      const nextAttempts = pending.attempts + 1;
      await prisma.pendingRegistration.updateMany({ where: { email, attempts: pending.attempts }, data: { attempts: nextAttempts } });
      if (nextAttempts >= MAX_CODE_ATTEMPTS) await prisma.pendingRegistration.deleteMany({ where: { email } });
      throw genericCodeError();
    }

    const created = await this.createRegisteredCompany(pending);
    const token = await createStaffSession(created.userId, meta);
    return {
      token,
      body: {
        ok: true,
        user: { id: created.userId, name: pending.name, email, role: "director" as Role },
        tenant: tenantProfile(created.tenant),
      },
    };
  }

  /** Claims the pending row and creates the tenant, director, defaults and audit row in one transaction. */
  private async createRegisteredCompany(pending: { email: string; name: string; company: string; phone: string; codeHash: string }) {
    try {
      return await prisma.$transaction(async (tx) => {
        // deleteMany with a count check makes a code single-use even if two verifies race.
        const claimed = await tx.pendingRegistration.deleteMany({
          where: { email: pending.email, codeHash: pending.codeHash, expiresAt: { gt: new Date() } },
        });
        if (claimed.count !== 1) throw genericCodeError();
        if (await tx.user.findFirst({ where: { phoneKey: pending.phone, active: true }, select: { id: true } })) throw genericCodeError();
        return await createCompanyRecords(tx, {
          company: pending.company,
          directorName: pending.name,
          email: pending.email,
          phone: formatPhoneKey(pending.phone),
          phoneKey: pending.phone,
          licence: trialLicence(),
          actor: pending.name,
          auditAction: "register_company",
        });
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") throw genericCodeError();
      throw error;
    }
  }

  /**
   * Sign-in step one: a 6-digit code goes by SMS to the phone of an active member of staff. An unknown number
   * gets the same answer as a real one, so the form never tells whether a number is registered.
   */
  async requestSmsCode(phoneRaw: string, ip: string) {
    const phone = phoneKey(phoneRaw);
    if (!phone) throw new BadRequestException("Введите номер телефона: +992 и 9 цифр");
    const phoneLimitKey = `sms:phone:${phone}`;
    const ipKey = `sms:ip:${ip}`;
    if (await tooMany(phoneLimitKey, SMS_PHONE_LIMIT)) throw throttleError();
    if (await tooMany(ipKey, SMS_IP_LIMIT)) throw throttleError();
    await recordFailure(ipKey, WINDOW_MS);

    const cooldownKey = `sms:cooldown:${phone}`;
    if (await tooMany(cooldownKey, 1)) throw throttleError("Код уже отправлен. Подождите минуту.");
    await recordFailure(cooldownKey, SMS_COOLDOWN_MS);

    const users = await prisma.user.findMany({ where: { phoneKey: phone, active: true }, select: { id: true } });
    // Two active accounts on one number cannot be told apart by an SMS: nobody signs in until the office fixes it.
    if (users.length !== 1) return { ok: true as const };

    const code = generateAuthCode();
    const now = new Date();
    await prisma.$transaction([
      prisma.loginCode.updateMany({ where: { target: phone, purpose: "sms_login", consumedAt: null }, data: { consumedAt: now } }),
      prisma.loginCode.create({
        data: {
          id: newId("lc"),
          target: phone,
          purpose: "sms_login",
          codeHash: hashAuthCode("sms_login", phone, code),
          expiresAt: new Date(now.getTime() + SMS_CODE_TTL_MS),
          ip: ip.slice(0, 255),
        },
      }),
    ]);
    await sendSmsCode(phone, code);
    // Only a code that really went to a member of staff counts against the per-number limit.
    await recordFailure(phoneLimitKey, WINDOW_MS);
    const devCode = devSmsCode(code);
    return devCode ? { ok: true as const, devCode } : { ok: true as const };
  }

  /** Sign-in step two: the code from the SMS opens a staff session. Five wrong tries burn the code. */
  async verifySmsCode(phoneRaw: string, codeRaw: string, meta: SessionMeta): Promise<SessionResult> {
    const phone = phoneKey(phoneRaw);
    const code = codeRaw.trim();
    if (!phone) throw genericCodeError();
    const row = await prisma.loginCode.findFirst({
      where: { target: phone, purpose: "sms_login", consumedAt: null },
      orderBy: { createdAt: "desc" },
    });
    if (!row || row.expiresAt.getTime() <= Date.now() || row.attempts >= MAX_CODE_ATTEMPTS) throw genericCodeError();

    if (!authCodeMatches("sms_login", phone, code, row.codeHash)) {
      const incremented = await prisma.loginCode.updateMany({
        where: { id: row.id, consumedAt: null, attempts: { lt: MAX_CODE_ATTEMPTS } },
        data: { attempts: { increment: 1 } },
      });
      if (incremented.count > 0) {
        const after = await prisma.loginCode.findUnique({ where: { id: row.id }, select: { attempts: true } });
        if (after && after.attempts >= MAX_CODE_ATTEMPTS) {
          await prisma.loginCode.updateMany({ where: { id: row.id, consumedAt: null }, data: { consumedAt: new Date() } });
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

    const users = await prisma.user.findMany({
      where: { phoneKey: phone, active: true },
      include: { employee: true, tenant: true },
    });
    if (users.length !== 1) throw genericCodeError();
    const user = users[0];
    await assertTenantOpen(user.tenant);

    await writeAudit(prisma, user.tenantId, user.employee.fullName, "sign_in_sms", "user", user.id, null);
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

  /**
   * Sign-in by login and password, next to the SMS code while the SMS gateway is not connected. The login is the
   * e-mail or the phone of the account; a person without a password (none was set) cannot use this way.
   */
  async passwordLogin(loginRaw: string, password: string, meta: SessionMeta): Promise<SessionResult> {
    const login = loginRaw.trim().toLowerCase();
    const byEmail = login.includes("@");
    const phone = byEmail ? null : phoneKey(login);
    const throttleKey = `login:${meta.ip ?? ""}:${byEmail ? login : (phone ?? login)}`;
    if (await tooMany(throttleKey, LOGIN_LIMIT)) throw throttleError();

    const include = { employee: true, tenant: true } as const;
    const user = byEmail
      ? await prisma.user.findUnique({ where: { email: login }, include })
      : phone
        ? await prisma.user.findMany({ where: { phoneKey: phone, active: true }, include }).then((rows) => (rows.length === 1 ? rows[0] : null))
        : null;
    const passwordOk = verifyPassword(password, user?.passwordHash || DUMMY_HASH);
    if (!user || !user.active || !user.passwordHash || !passwordOk) {
      await recordFailure(throttleKey, WINDOW_MS);
      throw new UnauthorizedException(GENERIC_LOGIN_MESSAGE);
    }

    await clearAttempts(throttleKey);
    await assertTenantOpen(user.tenant);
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

  /** The signed-in person replaces their password. Every other device loses access; this cookie stays. */
  async changePassword(user: AuthUser, current: string, next: string): Promise<{ ok: true }> {
    if (next.length < MIN_PASSWORD) throw new BadRequestException(`Пароль должен быть не короче ${MIN_PASSWORD} символов`);
    const row = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
    // A person who never had a password sets the first one without a current one.
    if (!row || (row.passwordHash && !verifyPassword(current, row.passwordHash))) throw new UnauthorizedException("Текущий пароль неверный");
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash: hashPassword(next) } });
    await prisma.staffSession.updateMany({
      where: { userId: user.id, revokedAt: null, ...(user.sessionId ? { id: { not: user.sessionId } } : {}) },
      data: { revokedAt: new Date() },
    });
    await writeAudit(prisma, user.tenantId, user.name, "change_password", "user", user.id, null);
    return { ok: true };
  }

  /** Shared per-request counters for endpoints that allow a limited number of attempts, not only failures. */
  /** The live sessions of the signed-in person. The token hash stays on the server. */
  async listSessions(user: AuthUser) {
    const rows = await listLiveStaffSessions(user.id);
    return {
      sessions: rows.map((row) => ({
        id: row.id,
        // Время входа показывается как время Душанбе, а не UTC сервера.
        createdAt: businessStamp(new Date(row.createdAt)),
        lastSeenAt: businessStamp(new Date(row.lastSeenAt)),
        expiresAt: businessStamp(new Date(row.expiresAt)),
        ip: row.ip,
        userAgent: row.userAgent,
        current: row.id === user.sessionId,
      })),
    };
  }

  /** Ends one session of the signed-in person. The current one is closed through «Выйти». */
  async revokeSession(user: AuthUser, id: string): Promise<{ ok: true }> {
    if (id === user.sessionId) {
      throw new BadRequestException("Это текущая сессия — выйдите через «Выйти»");
    }
    // A director may close a session of anybody in the company; everybody else only their own.
    const companyWide = await may(user.tenantId, user.role, "users", "view");
    const session = await prisma.staffSession.findFirst({
      where: companyWide ? { id, user: { tenantId: user.tenantId } } : { id, userId: user.id },
      select: { id: true, revokedAt: true, userId: true },
    });
    // Somebody else's session is answered as a missing one: the API never confirms that it exists.
    if (!session) throw new NotFoundException("Сессия не найдена");
    if (session.revokedAt) return { ok: true };

    const revoked = await prisma.staffSession.updateMany({
      where: { id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count === 1) {
      // The owner of the closed session is in the ledger, not the person who closed it.
      await writeAudit(prisma, user.tenantId, user.name, "sign_out_session", "user", session.userId, id);
    }
    return { ok: true };
  }

  /**
   * The live sessions of the whole company. Only a caller who may see the staff list gets this:
   * everybody else keeps the list of their own sessions.
   */
  async listCompanySessions(user: AuthUser) {
    const rows = await listTenantStaffSessions(user.tenantId);
    return {
      sessions: rows.map((row) => ({
        id: row.id,
        // Время входа показывается как время Душанбе, а не UTC сервера.
        createdAt: businessStamp(new Date(row.createdAt)),
        lastSeenAt: businessStamp(new Date(row.lastSeenAt)),
        expiresAt: businessStamp(new Date(row.expiresAt)),
        ip: row.ip,
        userAgent: row.userAgent,
        current: row.id === user.sessionId,
        userId: row.userId,
        userName: row.userName,
        userEmail: row.userEmail,
        userRole: row.userRole,
      })),
    };
  }

  /**
   * Closes every other session of the signed-in person. This is the «завершить все входы» of a
   * lost phone: the browser in front of the user stays alive.
   */
  async revokeOtherSessions(user: AuthUser): Promise<{ ok: true; revoked: number }> {
    const revoked = await prisma.staffSession.updateMany({
      where: { userId: user.id, id: { not: user.sessionId }, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count > 0) {
      await writeAudit(prisma, user.tenantId, user.name, "sign_out_other_sessions", "user", user.id, String(revoked.count));
    }
    return { ok: true, revoked: revoked.count };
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

    const licence = await loadLicence(user.tenantId);
    // A module outside the licence is reported as switched off, so the menu hides it exactly like a disabled one.
    const modules: Record<string, boolean> = Object.fromEntries(moduleRows.map((row) => [row.moduleKey, row.isEnabled]));
    for (const module of MODULES) if (!moduleLicensed(licence, module.key)) modules[module.key] = false;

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
      licence: { ...licence, seatsUsed: await seatsUsed(prisma, user.tenantId) },
    };
  }

}

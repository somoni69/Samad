import { randomBytes } from "node:crypto";
import { BadRequestException, ConflictException, ForbiddenException, HttpException, HttpStatus, Injectable, Logger, NotFoundException, UnauthorizedException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { clearAttempts, recordFailure, tooMany } from "../common/auth-throttle";
import { newId } from "../common/ids";
import { hashPassword, verifyPassword } from "../common/password";
import { adminAccount, issueAdminToken, passwordHashOf, type AdminAccount, type AdminIdentity } from "./admin-auth";
import { matchTotp, newTotpSecret, openSecret, otpauthUri, sealSecret } from "./totp";

const WINDOW_MS = 15 * 60 * 1000;
/** Wrong passwords or codes per address and per account in one window. Administrators are few: the limits are tight. */
const IP_LIMIT = 5;
const ACCOUNT_LIMIT = 20;
const WRONG = "Неверная почта или пароль";
const WRONG_CODE = "Неверный код. Проверьте время на телефоне и введите свежий код из приложения.";
export const MIN_ADMIN_PASSWORD = 12;

export type LoginResult =
  | { step: "done"; token: string; email: string }
  /** The password is right and the account has a second factor: the code is asked next. */
  | { step: "code" }
  /** First sign-in: the account must add the secret to an authenticator app and confirm with a code. */
  | { step: "setup"; secret: string; uri: string };

export interface AdminAccountRow {
  id: string;
  email: string;
  name: string;
  owner: boolean;
  active: boolean;
  twoFactor: boolean;
  createdAt: string;
  lastLoginAt: string | null;
}

type Row = NonNullable<Awaited<ReturnType<typeof prisma.platformAdmin.findUnique>>>;

const view = (row: Row, owner: AdminAccount | null): AdminAccountRow => ({
  id: row.id,
  email: row.email,
  name: row.name,
  owner: owner?.email === row.email,
  active: row.active,
  twoFactor: Boolean(row.totpEnabledAt),
  createdAt: row.createdAt.toISOString(),
  lastLoginAt: row.lastLoginAt?.toISOString() ?? null,
});

const newPassword = () => randomBytes(15).toString("base64url");

@Injectable()
export class AdminAccountsService {
  private readonly log = new Logger("AdminAccounts");

  /** The owner's row exists only to hold its second factor and sessions; it is made on the first sign-in. */
  private async ownerRow(owner: AdminAccount): Promise<Row> {
    return prisma.platformAdmin.upsert({
      where: { email: owner.email },
      update: {},
      create: { id: newId("adm"), email: owner.email, name: "Владелец", createdBy: "server" },
    });
  }

  async login(emailInput: string, password: string, code: string | undefined, ip: string): Promise<LoginResult> {
    const owner = adminAccount();
    if (!owner) throw new ForbiddenException("Вход администратора не настроен на этом сервере");
    const email = emailInput.trim().toLowerCase();
    const ipKey = `admin:ip:${ip}`;
    const accountKey = `admin:account:${email}`;
    if ((await tooMany(ipKey, IP_LIMIT)) || (await tooMany(accountKey, ACCOUNT_LIMIT))) {
      throw new HttpException("Слишком много попыток. Повторите через 15 минут.", HttpStatus.TOO_MANY_REQUESTS);
    }
    const fail = async (message: string): Promise<never> => {
      await recordFailure(ipKey, WINDOW_MS);
      await recordFailure(accountKey, WINDOW_MS);
      throw new UnauthorizedException(message);
    };

    const row = email === owner.email ? await this.ownerRow(owner) : await prisma.platformAdmin.findUnique({ where: { email } });
    // A hash is checked even for an unknown address, so the answer takes the same time either way.
    const passwordOk = verifyPassword(password, (row && passwordHashOf(row)) ?? owner.passwordHash);
    if (!row || !row.active || !passwordHashOf(row) || !passwordOk) return fail(WRONG);

    const given = code?.trim();
    const stored = openSecret(row.totpSecret);
    if (!row.totpEnabledAt || !stored) {
      // Enrolment: the secret is kept between attempts so the QR code already scanned stays valid.
      const secret = stored ?? newTotpSecret();
      if (!stored) await prisma.platformAdmin.update({ where: { id: row.id }, data: { totpSecret: sealSecret(secret), totpEnabledAt: null, totpLastStep: 0 } });
      if (!given) return { step: "setup", secret, uri: otpauthUri(row.email, secret) };
      const step = matchTotp(secret, given, 0);
      if (step === null) return fail(WRONG_CODE);
      return this.finish(row.id, step, ipKey, accountKey, true);
    }
    if (!given) return { step: "code" };
    const step = matchTotp(stored, given, row.totpLastStep);
    if (step === null) return fail(WRONG_CODE);
    return this.finish(row.id, step, ipKey, accountKey, false);
  }

  private async finish(id: string, step: number, ipKey: string, accountKey: string, enrol: boolean): Promise<LoginResult> {
    await clearAttempts(ipKey);
    await clearAttempts(accountKey);
    const now = new Date();
    const row = await prisma.platformAdmin.update({
      where: { id },
      data: { totpLastStep: step, lastLoginAt: now, ...(enrol ? { totpEnabledAt: now } : {}) },
    });
    if (enrol) this.log.log(`second factor enrolled: ${row.email}`);
    return { step: "done", token: issueAdminToken(row), email: row.email };
  }

  async list(): Promise<AdminAccountRow[]> {
    const owner = adminAccount();
    const rows = await prisma.platformAdmin.findMany({ orderBy: { createdAt: "asc" } });
    return rows.map((row) => view(row, owner)).sort((a, b) => Number(b.owner) - Number(a.owner));
  }

  /** The password is generated here and returned once: the owner hands it over, the new administrator replaces it. */
  async create(emailInput: string, name: string, actor: AdminIdentity): Promise<{ admin: AdminAccountRow; password: string }> {
    const owner = adminAccount();
    const email = emailInput.trim().toLowerCase();
    if (await prisma.platformAdmin.findUnique({ where: { email } })) throw new ConflictException("Администратор с такой почтой уже есть");
    const password = newPassword();
    const row = await prisma.platformAdmin.create({
      data: { id: newId("adm"), email, name: name.trim(), passwordHash: hashPassword(password), createdBy: actor.email },
    });
    this.log.log(`administrator added: ${email} by ${actor.email}`);
    return { admin: view(row, owner), password };
  }

  /**
   * Disabling, a new password and a second-factor reset all end the open sessions of the account at once.
   * The owner account is not changed from here: its password is the server's, its second factor is reset by itself.
   */
  async update(id: string, change: { active?: boolean; name?: string; resetPassword?: boolean; resetTwoFactor?: boolean }, actor: AdminIdentity): Promise<{ admin: AdminAccountRow; password?: string }> {
    const owner = adminAccount();
    const row = await prisma.platformAdmin.findUnique({ where: { id } });
    if (!row) throw new NotFoundException("Администратор не найден");
    if (owner?.email === row.email) throw new BadRequestException("Учётная запись владельца меняется на сервере, а не из панели");
    const password = change.resetPassword ? newPassword() : undefined;
    const saved = await prisma.platformAdmin.update({
      where: { id },
      data: {
        ...(change.active === undefined ? {} : { active: change.active }),
        ...(change.name === undefined ? {} : { name: change.name.trim() }),
        ...(password ? { passwordHash: hashPassword(password) } : {}),
        ...(change.resetTwoFactor ? { totpSecret: null, totpEnabledAt: null, totpLastStep: 0 } : {}),
        ...(password || change.resetTwoFactor || change.active === false ? { sessionVersion: { increment: 1 } } : {}),
      },
    });
    this.log.log(`administrator changed: ${row.email} by ${actor.email} (${Object.keys(change).join(", ")})`);
    return { admin: view(saved, owner), password };
  }

  /** An administrator replaces the password it was handed. Returns the token of the new session. */
  async changeOwnPassword(actor: AdminIdentity, current: string, next: string): Promise<string> {
    if (actor.owner) throw new BadRequestException("Пароль владельца хранится на сервере: node apps/api/scripts/admin-password.mjs");
    const row = await prisma.platformAdmin.findUnique({ where: { id: actor.id } });
    if (!row || !verifyPassword(current, row.passwordHash)) throw new BadRequestException("Текущий пароль неверный");
    if (next === current) throw new BadRequestException("Новый пароль совпадает с текущим");
    const saved = await prisma.platformAdmin.update({ where: { id: row.id }, data: { passwordHash: hashPassword(next) } });
    this.log.log(`password changed: ${row.email}`);
    return issueAdminToken(saved);
  }

  /** Moving to a new phone: the second factor is dropped, every session ends, the next sign-in enrols again. */
  async resetOwnTwoFactor(actor: AdminIdentity): Promise<void> {
    await prisma.platformAdmin.update({
      where: { id: actor.id },
      data: { totpSecret: null, totpEnabledAt: null, totpLastStep: 0, sessionVersion: { increment: 1 } },
    });
    this.log.log(`second factor reset by the account itself: ${actor.email}`);
  }
}

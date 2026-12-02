import { BadGatewayException } from "@nestjs/common";
import nodemailer, { type Transporter } from "nodemailer";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;
const DEFAULT_FROM = "Samad <no-reply@samad.tj>";
const MAIL_ERROR = "Не удалось отправить письмо. Попробуйте позже.";

/** "welcome": the first invitation of a director whose company Samad has just connected (code valid for days). */
export type MailPurpose = "register" | "login" | "invite" | "welcome";

/** The site address for links in letters: the first of WEB_ORIGIN. */
function siteOrigin(): string {
  return (env("WEB_ORIGIN") ?? "http://localhost:3000").split(",")[0].trim().replace(/\/$/, "");
}
export type MailMode = "resend" | "smtp" | "console" | "unconfigured";

function env(name: string): string | undefined {
  return process.env[name]?.trim() || undefined;
}

interface SmtpConfig {
  host: string;
  port: number;
  secure: boolean;
  user?: string;
  pass?: string;
}

function smtpConfig(): SmtpConfig | null {
  const host = env("SMTP_HOST");
  if (!host) return null;
  const port = Number(env("SMTP_PORT") ?? "465");
  return {
    host,
    port: Number.isFinite(port) && port > 0 ? port : 465,
    secure: (env("SMTP_SECURE") ?? "true").toLowerCase() !== "false",
    user: env("SMTP_USER"),
    pass: env("SMTP_PASS"),
  };
}

/** MAIL_MODE wins when set; otherwise SMTP, then Resend, then the development console. */
function mailMode(): MailMode {
  const configured = env("MAIL_MODE")?.toLowerCase();
  if (process.env.NODE_ENV === "production" && configured === "console") return "unconfigured";
  if (configured === "resend" || configured === "smtp") return configured;
  if (configured === "console") return "console";
  if (smtpConfig()) return "smtp";
  if (env("RESEND_API_KEY")) return "resend";
  return process.env.NODE_ENV === "production" ? "unconfigured" : "console";
}

export function isConsoleMail(): boolean {
  return mailMode() === "console";
}

/** Safe diagnostics for /health: whether a real provider is selected and has its required settings. */
export function mailStatus(): { mode: MailMode; ready: boolean } {
  const mode = mailMode();
  const ready =
    mode === "smtp" ? Boolean(smtpConfig()) : mode === "resend" ? Boolean(env("RESEND_API_KEY")) : false;
  return { mode, ready };
}

function message(purpose: MailPurpose, code: string): { subject: string; text: string } {
  if (purpose === "register") {
    return {
      subject: "Подтверждение регистрации в Samad",
      text: `Код подтверждения: ${code}\n\nКод действует 15 минут. Если вы не регистрировались, проигнорируйте это письмо.`,
    };
  }
  if (purpose === "welcome") {
    return {
      subject: "Ваша компания подключена к Samad",
      text:
        "Здравствуйте! Samad подключил вашу компанию, вы — её директор.\n\n" +
        `Код для настройки пароля: ${code}\n\n` +
        `Откройте ${siteOrigin()}/crm/invite, введите эту почту, код и придумайте пароль. Код действует 3 дня; ` +
        `если не успели — попросите менеджера Samad прислать новый.`,
    };
  }
  if (purpose === "invite") {
    return {
      subject: "Приглашение в Samad",
      text: `Код для настройки пароля: ${code}\n\nОткройте /crm/invite, введите этот код и придумайте пароль. Код действует 15 минут. Если вас не приглашали, просто проигнорируйте это письмо.`,
    };
  }
  return {
    subject: "Код для входа в Samad",
    text: `Код для входа: ${code}\n\nКод действует 15 минут. Если вы не запрашивали вход, просто проигнорируйте это письмо.`,
  };
}

function fromAddress(): string {
  return env("MAIL_FROM") ?? (env("SMTP_USER") ? `Samad <${env("SMTP_USER")}>` : DEFAULT_FROM);
}

let smtpTransport: Transporter | null = null;

function transport(): Transporter {
  if (smtpTransport) return smtpTransport;
  const config = smtpConfig();
  if (!config) throw new BadGatewayException(MAIL_ERROR);
  smtpTransport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: config.user ? { user: config.user, pass: config.pass ?? "" } : undefined,
    connectionTimeout: SEND_TIMEOUT_MS,
    greetingTimeout: SEND_TIMEOUT_MS,
    socketTimeout: 20_000,
  });
  return smtpTransport;
}

async function sendSmtp(email: string, subject: string, text: string): Promise<void> {
  try {
    await transport().sendMail({ from: fromAddress(), to: email, subject, text });
  } catch {
    throw new BadGatewayException(MAIL_ERROR);
  }
}

async function sendResend(email: string, subject: string, text: string): Promise<void> {
  const key = env("RESEND_API_KEY");
  if (!key) throw new BadGatewayException(MAIL_ERROR);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify({ from: fromAddress(), to: [email], subject, text }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Resend responded with ${response.status}`);
  } catch {
    throw new BadGatewayException(MAIL_ERROR);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Tells the owner of an address that somebody tried to register with it again. Sent instead of an error on the
 * registration form, which would tell a stranger that the address belongs to a customer.
 */
export async function sendAlreadyRegistered(email: string): Promise<void> {
  const subject = "Вы уже зарегистрированы в Samad";
  const text =
    "Кто-то попытался зарегистрировать компанию в Samad с этой почтой, но учётная запись с ней уже есть.\n\n" +
    "Если это были вы — войдите на странице /crm/login. Забыли пароль — выберите там «Войти по коду из письма».\n" +
    "Если это были не вы, ничего делать не нужно: новая учётная запись не создана, пароль не изменён.";
  const mode = mailMode();
  if (mode === "console") {
    console.info(`[mail] already registered notice for ${email}`);
    return;
  }
  if (mode === "smtp") return sendSmtp(email, subject, text);
  if (mode === "resend") return sendResend(email, subject, text);
  throw new BadGatewayException(MAIL_ERROR);
}

/**
 * Sends the one-time code through SMTP or Resend. The console mode only exists on local stands;
 * production refuses to silently log codes and refuses to run without a provider.
 */
export async function sendAuthCode(email: string, code: string, purpose: MailPurpose): Promise<void> {
  const mode = mailMode();
  if (mode === "console") {
    console.info(`[mail] ${purpose} code for ${email}: ${code}`);
    return;
  }

  const { subject, text } = message(purpose, code);
  if (mode === "smtp") {
    await sendSmtp(email, subject, text);
    return;
  }
  if (mode === "resend") {
    await sendResend(email, subject, text);
    return;
  }
  throw new BadGatewayException(MAIL_ERROR);
}

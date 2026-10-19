import { BadGatewayException } from "@nestjs/common";

const RESEND_URL = "https://api.resend.com/emails";
const SEND_TIMEOUT_MS = 10_000;
const DEFAULT_FROM = "Samad <no-reply@samad.tj>";

export type MailPurpose = "register" | "login";

/** MAIL_MODE wins when set; otherwise a Resend key means Resend, and no key means the local console. */
function mailMode(): "resend" | "console" {
  const configured = process.env.MAIL_MODE?.trim().toLowerCase();
  if (configured === "resend") return "resend";
  if (configured === "console") return "console";
  return process.env.RESEND_API_KEY ? "resend" : "console";
}

export function isConsoleMail(): boolean {
  return mailMode() === "console";
}

function message(purpose: MailPurpose, code: string): { subject: string; text: string } {
  if (purpose === "register") {
    return {
      subject: "Подтверждение регистрации в Samad",
      text: `Код подтверждения: ${code}\n\nКод действует 15 минут. Если вы не регистрировались, проигнорируйте это письмо.`,
    };
  }
  return {
    subject: "Код для входа в Samad",
    text: `Код для входа: ${code}\n\nКод действует 15 минут. Если вы не запрашивали вход, просто проигнорируйте это письмо.`,
  };
}

/**
 * Sends the one-time code through Resend, or prints it to the API console when no mail provider is configured.
 * Only the code and the recipient are passed in; the caller stores a hash, never the plain code.
 */
export async function sendAuthCode(email: string, code: string, purpose: MailPurpose): Promise<void> {
  if (mailMode() === "console") {
    console.info(`[mail] ${purpose} code for ${email}: ${code}`);
    return;
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) throw new BadGatewayException("Не удалось отправить письмо. Попробуйте позже.");

  const { subject, text } = message(purpose, code);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), SEND_TIMEOUT_MS);
  try {
    const response = await fetch(RESEND_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        from: process.env.MAIL_FROM?.trim() || DEFAULT_FROM,
        to: [email],
        subject,
        text,
      }),
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`Resend responded with ${response.status}`);
  } catch {
    throw new BadGatewayException("Не удалось отправить письмо. Попробуйте позже.");
  } finally {
    clearTimeout(timer);
  }
}

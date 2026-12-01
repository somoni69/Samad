import { Logger, ServiceUnavailableException } from "@nestjs/common";
import { formatPhoneKey } from "@wedom/shared";

/**
 * How sign-in codes reach a phone. "console" writes the code to the server log (local development only);
 * a real SMS gateway is added here as its own mode. Until then a production server refuses SMS sign-in
 * instead of pretending a message went out.
 */
export type SmsMode = "console" | "unconfigured";

const log = new Logger("Sms");

export function smsMode(): SmsMode {
  const mode = process.env.SMS_MODE?.trim().toLowerCase();
  if (mode === "console" && process.env.NODE_ENV !== "production") return "console";
  if (!mode && process.env.NODE_ENV !== "production") return "console";
  return "unconfigured";
}

export function smsStatus(): { mode: SmsMode; ready: boolean } {
  const mode = smsMode();
  return { mode, ready: mode === "console" };
}

export async function sendSmsCode(phoneKey: string, code: string): Promise<void> {
  const mode = smsMode();
  if (mode === "console") {
    log.log(`Код входа для ${formatPhoneKey(phoneKey)}: ${code}`);
    return;
  }
  throw new ServiceUnavailableException("Вход по SMS ещё не подключён. Обратитесь в Samad.");
}

/** A local stand reads the code from the log, so it is also echoed to the form in development only. */
export function devSmsCode(code: string): string | undefined {
  return process.env.NODE_ENV !== "production" && smsMode() === "console" ? code : undefined;
}

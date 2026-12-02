import { Logger } from "@nestjs/common";

export interface ManagerNotice {
  id: string;
  name: string;
  phone: string;
  company: string;
  email: string;
  comment: string;
  source: string;
}

const log = new Logger("ContactRequests");

/**
 * Tells Samad's managers about a new request to be connected.
 *
 * Today the request is only written to the API log and shown in the admin panel («Заявки»). The Telegram message to
 * the managers' chat is the next step and goes here, in this one function, so nothing else changes when it is added:
 * read TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID, POST https://api.telegram.org/bot<token>/sendMessage with the text
 * of `noticeText(notice)`, a short timeout, and never throw — a failed message must not lose the request, which is
 * already saved when this runs.
 */
export async function notifyManagers(notice: ManagerNotice): Promise<void> {
  log.log(`new request ${notice.id}: ${notice.company || "без компании"}, ${notice.name}`);
}

/** The text a manager will read: who, how to reach them, what they wrote. */
export function noticeText(notice: ManagerNotice): string {
  return [
    "Новая заявка на подключение Samad",
    `Имя: ${notice.name}`,
    `Телефон: ${notice.phone}`,
    notice.company ? `Компания: ${notice.company}` : "",
    notice.email ? `Почта: ${notice.email}` : "",
    notice.comment ? `Комментарий: ${notice.comment}` : "",
  ]
    .filter(Boolean)
    .join("\n");
}

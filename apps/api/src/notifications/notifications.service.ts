import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class NotificationsService {
  async list(): Promise<unknown> {
    const rows = await prisma.notification.findMany({ orderBy: [{ at: "desc" }, { id: "desc" }] });
    return toPlain(rows);
  }

  async markRead(id: string): Promise<unknown> {
    const found = await prisma.notification.updateMany({ where: { id }, data: { read: true } });
    if (found.count === 0) throw new NotFoundException("Notification not found");
    return { ok: true };
  }

  async markAllRead(): Promise<unknown> {
    const result = await prisma.notification.updateMany({ where: { read: false }, data: { read: true } });
    return { ok: true, updated: result.count };
  }
}

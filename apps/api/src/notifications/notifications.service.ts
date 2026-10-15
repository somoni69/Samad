import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class NotificationsService {
  async list(): Promise<unknown> {
    const rows = await prisma.notification.findMany({ orderBy: [{ at: "desc" }, { id: "asc" }] });
    return toPlain(rows);
  }
}

import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { NotificationsService } from "./notifications.service";

const EVERY_MS = 10 * 60 * 1000;

/** In-process scheduler (no Redis/BullMQ available): scans shortly after start, then every 10 minutes. Idempotent. */
@Injectable()
export class OverdueScheduler implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger("OverdueScheduler");
  private first: NodeJS.Timeout | null = null;
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  constructor(private readonly notifications: NotificationsService) {}

  onModuleInit() {
    if (process.env.OVERDUE_SCAN === "off") return;
    this.first = setTimeout(() => void this.tick(), 5_000);
    this.timer = setInterval(() => void this.tick(), EVERY_MS);
    this.first.unref();
    this.timer.unref();
  }

  onModuleDestroy() {
    if (this.first) clearTimeout(this.first);
    if (this.timer) clearInterval(this.timer);
  }

  private async tick() {
    if (this.running) return;
    this.running = true;
    try {
      const result = await this.notifications.scanAllTenants();
      if (result.created > 0) this.log.log(`overdue scan: ${result.created} new notifications for ${result.contracts} contracts`);
    } catch (error) {
      this.log.warn(`overdue scan failed: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      this.running = false;
    }
  }
}

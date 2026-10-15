import { Controller, Get } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { Public } from "./auth/public.decorator";

@Controller("health")
export class HealthController {
  @Public()
  @Get()
  async status() {
    let db = false;
    try {
      await prisma.$queryRaw`SELECT 1`;
      db = true;
    } catch {
      db = false;
    }
    return { service: "wedom-api", ok: true, db };
  }
}

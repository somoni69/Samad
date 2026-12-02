import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { prisma } from "@wedom/db";

@Injectable()
export class PrismaService implements OnModuleDestroy {
  async onModuleDestroy(): Promise<void> {
    await prisma.$disconnect();
  }
}

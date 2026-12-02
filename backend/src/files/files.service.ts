import { Injectable, Logger, OnModuleInit } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { saveDataUrl } from "./facade-storage";

@Injectable()
export class FilesService implements OnModuleInit {
  private readonly log = new Logger("FilesService");

  onModuleInit() {
    void this.migrateDataUrls().catch((error) => this.log.warn(`facade migration failed: ${error instanceof Error ? error.message : String(error)}`));
  }

  /** Moves facades still stored as data URLs in Block.facadeImageUrl into files. Idempotent: only data: values are touched. */
  async migrateDataUrls(): Promise<{ moved: number; skipped: number }> {
    const blocks = await prisma.block.findMany({ where: { facadeImageUrl: { startsWith: "data:" } }, select: { id: true, facadeImageUrl: true } });
    let moved = 0;
    let skipped = 0;
    for (const block of blocks) {
      const url = await saveDataUrl(block.facadeImageUrl ?? "");
      if (!url) {
        skipped += 1;
        continue;
      }
      await prisma.block.update({ where: { id: block.id }, data: { facadeImageUrl: url } });
      moved += 1;
    }
    if (moved + skipped > 0) this.log.log(`facade migration: ${moved} moved to files, ${skipped} unsupported kept as is`);
    return { moved, skipped };
  }
}

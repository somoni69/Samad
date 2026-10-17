import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Res } from "@nestjs/common";
import { IsString } from "class-validator";
import type { Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Public } from "../auth/public.decorator";
import { RequirePermission } from "../auth/require-permission.decorator";
import { FACADE_NAME, facadeDir, MIME } from "./facade-storage";
import { SCAN_MIME, SCAN_NAME, saveScan, scanDir } from "./scan-storage";

class ScanDto {
  @IsString()
  dataUrl!: string;
}

@Controller("files")
export class FilesController {
  /** Scans hold personal documents, so both ends follow the rights of the clients module. */
  @Post("scans")
  @RequirePermission("clients", "create")
  async uploadScan(@Body() body: ScanDto) {
    const name = await saveScan(body.dataUrl);
    if (!name) throw new BadRequestException("Формат не подходит: нужны PNG, JPEG, WebP или PDF до 1,5 МБ");
    return { name, url: `/files/scans/${name}` };
  }

  @Get("scans/:name")
  @RequirePermission("clients", "view")
  scan(@Param("name") name: string, @Res() res: Response) {
    if (!SCAN_NAME.test(name)) throw new NotFoundException();
    const file = join(scanDir(), name);
    if (!existsSync(file)) throw new NotFoundException();
    res.setHeader("Content-Type", SCAN_MIME[name.split(".")[1]]);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.sendFile(file);
  }

  /**
   * Facade images are marketing material shown in <img> tags (which cannot send an Authorization header), so they are
   * public by URL; the name is 128 random bits and changes on every upload, so it cannot be guessed or enumerated.
   */
  @Public()
  @Get("facades/:name")
  facade(@Param("name") name: string, @Res() res: Response) {
    if (!FACADE_NAME.test(name)) throw new NotFoundException();
    const file = join(facadeDir(), name);
    if (!existsSync(file)) throw new NotFoundException();
    res.setHeader("Content-Type", MIME[name.split(".")[1]]);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "public, max-age=31536000, immutable");
    res.sendFile(file);
  }
}

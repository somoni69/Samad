import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Res } from "@nestjs/common";
import { IsString } from "class-validator";
import type { Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Public } from "../auth/public.decorator";
import { FACADE_NAME, facadeDir, MIME } from "./facade-storage";
import { SCAN_MIME, SCAN_NAME, saveScan, scanDir } from "./scan-storage";

class ScanDto {
  @IsString()
  dataUrl!: string;
}

@Controller("files")
export class FilesController {
  /**
   * Facade images are marketing material shown in <img> tags (which cannot send an Authorization header), so they are
   * public by URL; the name is 128 random bits and changes on every upload, so it cannot be guessed or enumerated.
   */
  /** Signed-in users upload a scan (png/jpeg/webp/pdf, up to 1.5 MB as a data URL) and get its name back. */
  @Post("scans")
  async uploadScan(@Body() body: ScanDto) {
    const name = await saveScan(body.dataUrl);
    if (!name) throw new BadRequestException("Unsupported or too large file");
    return { name, url: `/files/scans/${name}` };
  }

  @Get("scans/:name")
  scan(@Param("name") name: string, @Res() res: Response) {
    if (!SCAN_NAME.test(name)) throw new NotFoundException();
    const file = join(scanDir(), name);
    if (!existsSync(file)) throw new NotFoundException();
    res.setHeader("Content-Type", SCAN_MIME[name.split(".")[1]]);
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cache-Control", "private, max-age=3600");
    res.sendFile(file);
  }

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

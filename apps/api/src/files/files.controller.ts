import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Param, Post, Res } from "@nestjs/common";
import { IsIn, IsOptional, IsString } from "class-validator";
import type { Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Public } from "../auth/public.decorator";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { may } from "../common/permissions";
import { FACADE_NAME, facadeDir, MIME } from "./facade-storage";
import { SCAN_MIME, SCAN_NAME, saveScan, scanDir, TASK_SCAN_NAME } from "./scan-storage";

class ScanDto {
  @IsString()
  dataUrl!: string;
  /** Whose rights the file inherits: a client's passport scan or a task's attachment. Absent means a scan. */
  @IsOptional()
  @IsIn(["client", "task"])
  scope?: "client" | "task";
}

@Controller("files")
export class FilesController {
  /**
   * Passport scans and task attachments share one folder, so the decorator cannot decide: a storekeeper has no
   * right over clients at all, yet must be able to pin a photo to their own task. The check is per family below,
   * and the stored name records which family it belongs to.
   */
  @Post("scans")
  async uploadScan(@Body() body: ScanDto, @CurrentUser() user: AuthUser) {
    const asTask = body.scope === "task";
    // A passport scan is added while creating a client and from an existing card, and the matrix holds those
    // rights in separate cells; both are rights over the same personal data, so either one is enough here.
    const allowed = asTask
      ? (await may(user.tenantId, user.role, "today", "create")) || (await may(user.tenantId, user.role, "today", "edit"))
      : (await may(user.tenantId, user.role, "clients", "create")) || (await may(user.tenantId, user.role, "clients", "edit"));
    if (!allowed) throw new ForbiddenException(asTask ? "Недостаточно прав на вложение к задаче" : "Недостаточно прав на загрузку скана");
    const name = await saveScan(body.dataUrl, asTask);
    if (!name) throw new BadRequestException("Формат не подходит: нужны PNG, JPEG, WebP или PDF до 1,5 МБ");
    return { name, url: `/files/scans/${name}` };
  }

  /**
   * The name decides whose document this is, so a role that may see tasks cannot fetch a passport scan:
   * both patterns are strict, and a refusal answers the same way as a missing file.
   */
  @Get("scans/:name")
  async scan(@Param("name") name: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const taskFile = TASK_SCAN_NAME.test(name);
    if (!taskFile && !SCAN_NAME.test(name)) throw new NotFoundException();
    const allowed = taskFile ? await may(user.tenantId, user.role, "today", "view") : await may(user.tenantId, user.role, "clients", "view");
    if (!allowed) throw new ForbiddenException("Файл недоступен");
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

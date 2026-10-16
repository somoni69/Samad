import { Controller, Get, NotFoundException, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { Public } from "../auth/public.decorator";
import { FACADE_NAME, facadeDir, MIME } from "./facade-storage";

@Controller("files")
export class FilesController {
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

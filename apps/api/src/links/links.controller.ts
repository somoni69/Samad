import { Controller, Get, Param, Res } from "@nestjs/common";
import type { Response } from "express";
import { Public } from "../auth/public.decorator";
import { LinksService } from "./links.service";

@Controller("links")
export class LinksController {
  constructor(private readonly service: LinksService) {}

  /** Buyer-facing redirector: counted, then 302 to the campaign page. No session is required here. */
  @Public()
  @Get(":key")
  async go(@Param("key") key: string, @Res() res: Response) {
    res.redirect(302, await this.service.resolveTarget(key));
  }
}

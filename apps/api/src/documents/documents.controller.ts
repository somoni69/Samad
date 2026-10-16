import { BadRequestException, Controller, Get, Param, Query, Res } from "@nestjs/common";
import type { Response } from "express";
import { DocumentsService } from "./documents.service";
import { renderDocx } from "./render-docx";
import { renderPdf } from "./render-pdf";

@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /** GET /documents/:kind/:id?format=pdf|docx - kind: contract, reconciliation (id = counterparty, ?period=YYYY-MM), cash (ПКО/РКО), receipt (housing charge), requisition. */
  @Get(":kind/:id")
  async get(@Param("kind") kind: string, @Param("id") id: string, @Query("format") format: string | undefined, @Query("period") period: string | undefined, @Res() res: Response) {
    const type = format ?? "pdf";
    if (type !== "pdf" && type !== "docx") throw new BadRequestException("format must be pdf or docx");
    const doc = await this.documents.build(kind, id, period);
    const buffer = type === "pdf" ? await renderPdf(doc) : await renderDocx(doc);
    res.setHeader("Content-Type", type === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(doc.title)}.${type}`);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  }
}

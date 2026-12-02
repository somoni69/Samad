import { BadRequestException, Controller, Get, Param, Query, Res, UseGuards } from "@nestjs/common";
import type { Response } from "express";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { DocumentsService } from "./documents.service";
import { DocumentExportGuard } from "./export-permission.guard";
import { renderDocx } from "./render-docx";
import { renderPdf } from "./render-pdf";

@Controller("documents")
export class DocumentsController {
  constructor(private readonly documents: DocumentsService) {}

  /** GET /documents/:kind/:id?format=pdf|docx|json (json: the same fields, for checks and integrations) - kind: contract, reconciliation (id = counterparty, ?period=YYYY-MM), cash (ПКО/РКО), receipt (housing charge), requisition, invoice (приходная накладная), payment (квитанция клиенту), refund (возврат покупателю, id = ордер возврата). */
  @Get(":kind/:id")
  @UseGuards(DocumentExportGuard)
  async get(
    @Param("kind") kind: string,
    @Param("id") id: string,
    @Query("format") format: string | undefined,
    @Query("period") period: string | undefined,
    @CurrentUser() user: AuthUser,
    @Res() res: Response,
  ) {
    const type = format ?? "pdf";
    if (type !== "pdf" && type !== "docx" && type !== "json") throw new BadRequestException("Формат должен быть pdf, docx или json");
    const doc = await this.documents.build(kind, id, user.tenantId, period);
    if (type === "json") {
      res.setHeader("Cache-Control", "no-store");
      res.json(doc);
      return;
    }
    const buffer = type === "pdf" ? await renderPdf(doc) : await renderDocx(doc);
    res.setHeader("Content-Type", type === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    res.setHeader("Content-Disposition", `inline; filename*=UTF-8''${encodeURIComponent(doc.title)}.${type}`);
    res.setHeader("Cache-Control", "no-store");
    res.send(buffer);
  }
}

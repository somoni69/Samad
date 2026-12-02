import PDFDocument from "pdfkit";
import { join } from "node:path";
import type { PrintDoc } from "./document";

// DejaVu Sans carries Cyrillic; the standard PDF fonts do not.
const FONT_DIR = join(require.resolve("dejavu-fonts-ttf/package.json"), "..", "ttf");
const REGULAR = join(FONT_DIR, "DejaVuSans.ttf");
const BOLD = join(FONT_DIR, "DejaVuSans-Bold.ttf");

const INK = "#0B0D12";
const MUTED = "#4B5565";
const LINE = "#E1E6EE";
const HEAD = "#E8ECF3";

export function renderPdf(doc: PrintDoc): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const pdf = new PDFDocument({ size: "A4", margin: 48, info: { Title: doc.title, Producer: "Samad" } });
    const chunks: Buffer[] = [];
    pdf.on("data", (chunk: Buffer) => chunks.push(chunk));
    pdf.on("end", () => resolve(Buffer.concat(chunks)));
    pdf.on("error", reject);

    const left = pdf.page.margins.left;
    const width = pdf.page.width - left - pdf.page.margins.right;
    const ensure = (height: number) => {
      if (pdf.y + height > pdf.page.height - pdf.page.margins.bottom) pdf.addPage();
    };

    pdf.font(BOLD).fontSize(17).fillColor(INK).text(doc.heading, left, pdf.y);
    pdf.moveDown(0.6);

    if (doc.lines?.length) {
      pdf.font(REGULAR).fontSize(10).fillColor(MUTED);
      for (const line of doc.lines) pdf.text(line, left, pdf.y, { width });
      pdf.moveDown(0.6);
    }

    if (doc.rows?.length) {
      const labelWidth = 150;
      for (const [label, value] of doc.rows) {
        pdf.font(REGULAR).fontSize(10);
        const height = Math.max(pdf.heightOfString(value, { width: width - labelWidth - 12 }), 12) + 10;
        ensure(height);
        const top = pdf.y;
        pdf.rect(left, top, labelWidth, height).fillAndStroke(HEAD, LINE);
        pdf.rect(left + labelWidth, top, width - labelWidth, height).stroke(LINE);
        pdf.fillColor(INK).font(BOLD).fontSize(10).text(label, left + 6, top + 5, { width: labelWidth - 12 });
        pdf.font(REGULAR).text(value, left + labelWidth + 6, top + 5, { width: width - labelWidth - 12 });
        pdf.y = top + height;
      }
      pdf.moveDown(0.8);
    }

    if (doc.table) {
      const { head, rows, right = [], widths } = doc.table;
      const weights = widths && widths.length === head.length ? widths : head.map(() => 1);
      const weightSum = weights.reduce((sum, value) => sum + value, 0);
      const colWidths = weights.map((weight) => (width * weight) / weightSum);
      const colLeft = colWidths.map((_, index) => left + colWidths.slice(0, index).reduce((sum, value) => sum + value, 0));
      const drawRow = (cells: string[], header: boolean) => {
        pdf.font(header ? BOLD : REGULAR).fontSize(9.5);
        const height = Math.max(...cells.map((cell, index) => pdf.heightOfString(cell, { width: colWidths[index]! - 12 })), 12) + 10;
        ensure(height);
        const top = pdf.y;
        cells.forEach((cell, index) => {
          const x = colLeft[index]!;
          const colWidth = colWidths[index]!;
          if (header) pdf.rect(x, top, colWidth, height).fillAndStroke(HEAD, LINE);
          else pdf.rect(x, top, colWidth, height).stroke(LINE);
          pdf.fillColor(INK).font(header ? BOLD : REGULAR).fontSize(9.5).text(cell, x + 6, top + 5, { width: colWidth - 12, align: right.includes(index) ? "right" : "left" });
        });
        pdf.y = top + height;
      };
      drawRow(head, true);
      for (const row of rows) drawRow(row, false);
    }

    if (doc.footer?.length) {
      pdf.moveDown(0.8);
      pdf.font(REGULAR).fontSize(10).fillColor(INK);
      for (const line of doc.footer) {
        ensure(24);
        // pdfkit draws nothing for an empty string, so a blank line has to be an explicit gap.
        if (line.trim()) pdf.text(line, left, pdf.y, { width });
        else pdf.moveDown(0.8);
      }
    }

    pdf.end();
  });
}

import { AlignmentType, Document, Packer, Paragraph, ShadingType, Table, TableCell, TableRow, TextRun, WidthType } from "docx";
import type { PrintDoc } from "./document";

const cell = (text: string, options: { bold?: boolean; right?: boolean; shade?: boolean; width?: number } = {}) =>
  new TableCell({
    width: options.width ? { size: options.width, type: WidthType.PERCENTAGE } : undefined,
    shading: options.shade ? { type: ShadingType.CLEAR, fill: "E8ECF3", color: "auto" } : undefined,
    children: [new Paragraph({ alignment: options.right ? AlignmentType.RIGHT : AlignmentType.LEFT, children: [new TextRun({ text, bold: options.bold, size: 20 })] })],
  });

export function renderDocx(doc: PrintDoc): Promise<Buffer> {
  const children: (Paragraph | Table)[] = [new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: doc.heading, bold: true, size: 34 })] })];
  for (const line of doc.lines ?? []) children.push(new Paragraph({ children: [new TextRun({ text: line, size: 20, color: "4B5565" })] }));
  if (doc.rows?.length) {
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: doc.rows.map(([label, value]) => new TableRow({ children: [cell(label, { bold: true, shade: true, width: 30 }), cell(value, { width: 70 })] })),
      }),
      new Paragraph({ text: "" }),
    );
  }
  if (doc.table) {
    const { head, rows, right = [] } = doc.table;
    children.push(
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: [
          new TableRow({ tableHeader: true, children: head.map((text, index) => cell(text, { bold: true, shade: true, right: right.includes(index) })) }),
          ...rows.map((row) => new TableRow({ children: row.map((text, index) => cell(text, { right: right.includes(index) })) })),
        ],
      }),
    );
  }
  if (doc.footer?.length) {
    children.push(new Paragraph({ text: "" }));
    for (const line of doc.footer) children.push(new Paragraph({ children: [new TextRun({ text: line, size: 20 })] }));
  }
  const document = new Document({ creator: "Samad", title: doc.title, styles: { default: { document: { run: { font: "Arial" } } } }, sections: [{ children }] });
  return Packer.toBuffer(document);
}

/** A printable form: a heading, label/value rows, optional plain text lines and one table. Rendered to PDF or DOCX. */
export interface PrintDoc {
  title: string;
  heading: string;
  /** Text above the data: a short summary or a balance. */
  lines?: string[];
  /** Text below the data: totals and signature lines. */
  footer?: string[];
  rows?: [string, string][];
  /** `widths` are relative column weights; without them the columns are equal. */
  table?: { head: string[]; rows: string[][]; right?: number[]; widths?: number[] };
}

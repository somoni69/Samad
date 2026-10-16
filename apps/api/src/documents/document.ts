/** A printable form: a heading, label/value rows, optional plain text lines and one table. Rendered to PDF or DOCX. */
export interface PrintDoc {
  title: string;
  heading: string;
  lines?: string[];
  rows?: [string, string][];
  table?: { head: string[]; rows: string[][]; right?: number[] };
}

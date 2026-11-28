/** Russian count form: 1 строка, 2 строки, 5 строк, 21 строка, 11 строк. */
export function countForm(count: number, forms: readonly [one: string, few: string, many: string]): string {
  const tens = Math.abs(count) % 100;
  const ones = Math.abs(count) % 10;
  if (ones === 1 && tens !== 11) return forms[0];
  if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) return forms[1];
  return forms[2];
}

/** «3 строки», «11 помещений»: the number and its word. */
export function countText(count: number, forms: readonly [one: string, few: string, many: string]): string {
  return `${count} ${countForm(count, forms)}`;
}

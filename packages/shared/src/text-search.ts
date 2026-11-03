const digits = (value: string) => value.replace(/\D/g, "");

/**
 * Сравнение текста строки с тем, что человек ввёл в поле поиска.
 *
 * Обычной подстроки мало для телефонов: карточки хранят номер с разбивкой («+992 90 100 65 76»), а с
 * распечатки, из звонилки или Excel его вводят слитно — и экран показывает «нет клиентов» там, где карточка
 * есть. Поэтому, если в запросе пять и более цифр, добавляется сравнение по цифровой последовательности:
 * разделители перестают быть частью слова. Четыре цифры и меньше так не сравниваются — «2026» или «1001»
 * нашли бы половину базы, а человек имел в виду год или номер документа.
 */
export function textMatches(haystack: string, term: string): boolean {
  const trimmed = term.trim();
  if (!trimmed) return true;
  if (haystack.toLocaleLowerCase("ru").includes(trimmed.toLocaleLowerCase("ru"))) return true;
  const run = digits(trimmed);
  return run.length >= 5 && digits(haystack).includes(run);
}

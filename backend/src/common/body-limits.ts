import { BadRequestException, Injectable, type ArgumentMetadata, type PipeTransform } from "@nestjs/common";

/** Longest text a form field may carry. Notes and templates fit many times over; a megabyte pasted into a name does not. */
export const MAX_TEXT = 10_000;
/** Files travel as data URLs and have their own size checks where they are stored. */
const FILE_FIELDS = new Set(["dataUrl"]);
const MAX_DEPTH = 12;

function tooLong(value: unknown, depth: number): boolean {
  if (typeof value === "string") return value.length > MAX_TEXT;
  if (value === null || typeof value !== "object") return false;
  if (depth > MAX_DEPTH) return true;
  if (Array.isArray(value)) return value.some((item) => tooLong(item, depth + 1));
  return Object.entries(value).some(([key, item]) => !FILE_FIELDS.has(key) && tooLong(item, depth + 1));
}

/**
 * The DTOs check types, not lengths, and the JSON limit is 5 MB because of facade images. Without this a signed-in
 * user could store megabytes in any text column (a name, a purpose, a note) and bloat every list that returns it.
 */
@Injectable()
export class TextLimitPipe implements PipeTransform {
  transform(value: unknown, metadata: ArgumentMetadata): unknown {
    if (metadata.type === "body" && tooLong(value, 0)) {
      throw new BadRequestException(`Слишком длинный текст в одном из полей: не больше ${MAX_TEXT} знаков`);
    }
    return value;
  }
}

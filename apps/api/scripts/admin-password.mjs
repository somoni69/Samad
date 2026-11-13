// Makes the ADMIN_PASSWORD_HASH line for the Samad admin panel (same scrypt format as staff passwords).
// Usage: node apps/api/scripts/admin-password.mjs            -> generates a strong password and prints it once
//        node apps/api/scripts/admin-password.mjs "<пароль>" -> hashes the given one (at least 12 characters)
// Put the printed ADMIN_PASSWORD_HASH into the API .env and restart the API: every open admin session ends.
import { randomBytes, scryptSync } from "node:crypto";

const given = process.argv[2];
if (given !== undefined && given.length < 12) {
  console.error("Пароль администратора — не короче 12 символов.");
  process.exit(1);
}
const password = given ?? randomBytes(18).toString("base64url");
const salt = randomBytes(16);
const hash = `${salt.toString("hex")}:${scryptSync(password, salt, 64).toString("hex")}`;
if (!given) console.log(`Пароль (сохраните, больше его нигде нет): ${password}`);
console.log(`ADMIN_PASSWORD_HASH=${hash}`);

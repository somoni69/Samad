// The second factor of the admin panel against the published RFC 6238 test vectors.
// Runs on the built API: `pnpm --filter @wedom/api build` first (`pnpm test` does it).
import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import totp from "../dist/admin/totp.js";

const { base32Encode, base32Decode, matchTotp, currentStep, newTotpSecret, otpauthUri, sealSecret, openSecret } = totp;

// RFC 6238, appendix B: the ASCII secret "12345678901234567890", SHA-1. The RFC prints 8 digits; ours are the last 6.
const SECRET = base32Encode(Buffer.from("12345678901234567890"));
const VECTORS = [
  [59, "287082"],
  [1111111109, "081804"],
  [1111111111, "050471"],
  [1234567890, "005924"],
  [2000000000, "279037"],
];

test("коды совпадают с образцами RFC 6238", () => {
  for (const [seconds, code] of VECTORS) {
    assert.equal(matchTotp(SECRET, code, 0, seconds * 1000), currentStep(seconds * 1000), `T=${seconds}`);
  }
});

test("base32 туда и обратно", () => {
  assert.equal(SECRET, "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.equal(base32Decode(SECRET).toString(), "12345678901234567890");
  assert.equal(base32Decode("gezd gnbv gy3t qojq gezd gnbv gy3t qojq").toString(), "12345678901234567890");
  assert.match(newTotpSecret(), /^[A-Z2-7]{32}$/);
});

test("чужой и искажённый код не принимается", () => {
  const now = 59 * 1000;
  assert.equal(matchTotp(SECRET, "287083", 0, now), null);
  assert.equal(matchTotp(SECRET, "28708", 0, now), null);
  assert.equal(matchTotp(SECRET, "2870822", 0, now), null);
  assert.equal(matchTotp(SECRET, "", 0, now), null);
  assert.equal(matchTotp(newTotpSecret(), "287082", 0, now) === currentStep(now), false);
});

test("часы телефона могут отставать или спешить на один шаг, но не на два", () => {
  const now = 59 * 1000; // step 1
  assert.equal(matchTotp(SECRET, "287082", 0, now + 30_000), 1);
  assert.equal(matchTotp(SECRET, "287082", 0, now - 30_000), 1);
  assert.equal(matchTotp(SECRET, "287082", 0, now + 60_000), null);
});

test("использованный код второй раз не проходит", () => {
  const now = 59 * 1000;
  const step = matchTotp(SECRET, "287082", 0, now);
  assert.equal(step, 1);
  assert.equal(matchTotp(SECRET, "287082", step, now), null);
});

test("код с пробелом посередине читается", () => {
  assert.equal(matchTotp(SECRET, "287 082", 0, 59 * 1000), 1);
});

test("секрет в базе зашифрован и открывается только своим ключом", () => {
  const secret = newTotpSecret();
  const sealed = sealSecret(secret);
  assert.ok(!sealed.includes(secret));
  assert.notEqual(sealSecret(secret), sealed, "каждая запись шифруется со своим вектором");
  assert.equal(openSecret(sealed), secret);
  assert.equal(openSecret(`${sealed.slice(0, -2)}AA`), null);
  assert.equal(openSecret("мусор"), null);
  assert.equal(openSecret(null), null);
  const before = process.env.JWT_SECRET;
  process.env.JWT_SECRET = "another-secret-for-this-test-only-0123456789";
  assert.equal(openSecret(sealed), null, "после смены JWT_SECRET старый секрет не открывается");
  process.env.JWT_SECRET = before;
});

test("ссылка для QR-кода несёт почту и секрет", () => {
  const uri = otpauthUri("admin@samad.tj", SECRET);
  assert.ok(uri.startsWith("otpauth://totp/Samad%20Admin%3Aadmin%40samad.tj?"));
  assert.ok(uri.includes(`secret=${SECRET}`));
  assert.ok(uri.includes("digits=6") && uri.includes("period=30"));
});

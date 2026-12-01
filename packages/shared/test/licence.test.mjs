// The licence: packages, the paid period and its calendar in Dushanbe time.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { editsUntil, editsDaysLeft, EDITS_DAYS, licenceToday, licenceDaysLeft, licenceExpired, addLicenceDays, addLicenceMonths, normalizeLicence, trialLicence, moduleLicensed, packageOf, PACKAGE_IDS, TRIAL_DAYS, UNRESTRICTED_LICENCE } = shared;

test("день лицензии считается по Душанбе, а не по часам сервера", () => {
  // 19:30 UTC on the 16th is already 00:30 on the 17th in Dushanbe.
  assert.equal(licenceToday(new Date("2026-11-16T19:30:00Z")), "2026-11-17");
  assert.equal(licenceToday(new Date("2026-11-16T18:59:59Z")), "2026-11-16");
});

test("последний оплаченный день ещё открыт, следующий закрыт", () => {
  const licence = { paidUntil: "2026-11-16" };
  const lastEvening = new Date("2026-11-16T18:59:00Z"); // 23:59 in Dushanbe
  const nextMorning = new Date("2026-11-16T19:01:00Z"); // 00:01 on the 17th
  assert.equal(licenceDaysLeft(licence, lastEvening), 0);
  assert.equal(licenceExpired(licence, lastEvening), false);
  assert.equal(licenceDaysLeft(licence, nextMorning), -1);
  assert.equal(licenceExpired(licence, nextMorning), true);
});

test("без даты лицензия не истекает", () => {
  assert.equal(licenceDaysLeft({ paidUntil: null }), null);
  assert.equal(licenceExpired({ paidUntil: null }), false);
  assert.equal(licenceExpired(null), false);
  assert.equal(licenceExpired(UNRESTRICTED_LICENCE), false);
});

test("продление на дни и месяцы", () => {
  assert.equal(addLicenceDays("2026-12-25", 14), "2027-01-08");
  assert.equal(addLicenceMonths("2026-01-31", 1), "2026-02-28");
  assert.equal(addLicenceMonths("2026-11-16", 12), "2027-11-16");
  assert.equal(addLicenceMonths("2024-02-29", 12), "2025-02-28");
});

test("пробная лицензия: все пакеты, три места, срок", () => {
  const now = new Date("2026-11-16T06:00:00Z");
  const trial = trialLicence(now);
  assert.deepEqual(trial.packages, PACKAGE_IDS);
  assert.equal(trial.seatLimit, 3);
  assert.equal(trial.paidUntil, addLicenceDays("2026-11-16", TRIAL_DAYS));
  assert.equal(licenceDaysLeft(trial, now), TRIAL_DAYS);
});

test("лицензия из базы чистится: чужие пакеты, дробные места, несуществующая дата", () => {
  assert.deepEqual(normalizeLicence({ packages: ["sales", "hack", "finance"], seatLimit: 5.9, paidUntil: "2026-02-31" }), {
    packages: ["sales", "finance"],
    seatLimit: 5,
    paidUntil: null,
    paidAt: null,
  });
  assert.equal(normalizeLicence({ paidUntil: "2026-12-31" }).paidUntil, "2026-12-31");
  assert.equal(normalizeLicence({ paidUntil: "31.12.2026" }).paidUntil, null);
  assert.equal(normalizeLicence({ seatLimit: -1 }).seatLimit, null);
  // A record without a package list keeps everything rather than locking the company out.
  assert.deepEqual(normalizeLicence({}).packages, PACKAGE_IDS);
});

test("оплаченная лицензия бессрочна, пробный срок после оплаты не действует", () => {
  const paid = normalizeLicence({ paidUntil: "2026-01-01", paidAt: "2026-11-16" });
  assert.equal(paid.paidUntil, null);
  assert.equal(paid.paidAt, "2026-11-16");
  assert.equal(licenceExpired({ paidUntil: "2020-01-01", paidAt: "2026-11-16" }, new Date("2030-01-01T06:00:00Z")), false);
  assert.equal(licenceDaysLeft(paid), null);
  assert.equal(normalizeLicence({ paidAt: "2026-02-31" }).paidAt, null);
});

test("правки принимаются 30 дней после оплаты, потом нет", () => {
  const paid = { paidAt: "2026-11-16" };
  assert.equal(EDITS_DAYS, 30);
  assert.equal(editsUntil(paid), "2026-12-16");
  assert.equal(editsDaysLeft(paid, new Date("2026-11-16T06:00:00Z")), 30);
  assert.equal(editsDaysLeft(paid, new Date("2026-12-16T18:00:00Z")), 0);
  assert.equal(editsDaysLeft(paid, new Date("2026-12-16T19:30:00Z")), -1);
  assert.equal(editsUntil({ paidAt: null }), null);
  assert.equal(editsDaysLeft(null), null);
});

test("некупленный пакет закрывает свои разделы, база открыта всегда", () => {
  const salesOnly = { packages: ["sales"], seatLimit: null, paidUntil: null };
  assert.equal(packageOf("cashbox"), "finance");
  assert.equal(moduleLicensed(salesOnly, "leads"), true);
  assert.equal(moduleLicensed(salesOnly, "cashbox"), false);
  assert.equal(moduleLicensed(salesOnly, "warehouse"), false);
  assert.equal(moduleLicensed(salesOnly, "users"), true);
  // The 3D map has no package of its own: it goes with the chessboard.
  assert.equal(moduleLicensed(salesOnly, "twin"), moduleLicensed(salesOnly, "chess"));
  assert.equal(moduleLicensed(null, "cashbox"), true);
});

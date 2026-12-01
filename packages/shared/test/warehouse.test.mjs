// Warehouse rules shared by the API and the screens: one row per material, units, transfers.
import assert from "node:assert/strict";
import { test } from "node:test";
import shared from "../dist/index.js";

const { findStockRow, materialKey, quantityByMaterial, sameUnit, stockChangeNote, transferProblem, unitMismatch } = shared;

test("материал не зависит от регистра и лишних пробелов", () => {
  assert.equal(materialKey("  Цемент   М400 "), materialKey("цемент м400"));
  assert.notEqual(materialKey("Цемент М400"), materialKey("Цемент М500"));
  const rows = [
    { projectId: "a", material: "Цемент М400" },
    { projectId: "b", material: "цемент м400" },
  ];
  assert.equal(findStockRow(rows, "a", "ЦЕМЕНТ  м400"), rows[0]);
  assert.equal(findStockRow(rows, "b", "Цемент М400"), rows[1]);
  assert.equal(findStockRow(rows, "c", "Цемент М400"), null);
});

test("точное написание важнее похожего", () => {
  const rows = [
    { projectId: "a", material: "цемент" },
    { projectId: "a", material: "Цемент" },
  ];
  assert.equal(findStockRow(rows, "a", "Цемент"), rows[1]);
});

test("единица: регистр, точка и м3 вместо м³ не меняют смысла", () => {
  assert.equal(sameUnit("м³", "м3"), true);
  assert.equal(sameUnit("Шт.", "шт"), true);
  assert.equal(sameUnit("мешок", "т"), false);
  assert.equal(unitMismatch("Цемент", "мешок", "Мешок"), null);
  assert.match(unitMismatch("Цемент", "мешок", "т"), /«мешок».*«т»/);
});

test("перемещение — только в другой ЖК компании", () => {
  const projects = [
    { id: "a", name: "ЖК Образец" },
    { id: "b", name: "ЖК Парк" },
  ];
  assert.equal(transferProblem(projects, "a", "жк парк"), null);
  assert.match(transferProblem(projects, "a", "Блок Б, 3 этаж"), /другого ЖК/);
  assert.match(transferProblem(projects, "a", "ЖК Образец"), /одного ЖК/);
  assert.match(transferProblem(projects, "a", ""), /другого ЖК/);
});

test("одна накладная может нести материал дважды", () => {
  const sums = quantityByMaterial([
    { material: "Щебень", quantity: 10 },
    { material: "щебень ", quantity: 0.1 },
    { material: "Песок", quantity: 2 },
  ]);
  assert.deepEqual([...sums.values()], [
    { material: "Щебень", quantity: 10.1 },
    { material: "Песок", quantity: 2 },
  ]);
});

test("ручная правка позиции пишется как было → стало", () => {
  const before = { material: "Цемент", unit: "мешок", quantity: 120, avgPriceUsd: 5, avgPriceTjs: 52 };
  assert.equal(stockChangeNote(before, { ...before, quantity: 100.5 }), "Цемент: остаток 120 → 100,5 мешок");
  assert.equal(stockChangeNote(before, { ...before, avgPriceTjs: 53 }), "Цемент: средняя цена");
  assert.equal(stockChangeNote(before, before), "Цемент");
});


import type { Block, Unit } from "./types";
import { round2 } from "./money";

export function isBillableUnit(unit: Unit, blocks: Block[]): boolean {
  const block = blocks.find((item) => item.id === unit.blockId);
  if (!block) return false;
  if (block.constructionStatus === "commissioned") return false;
  return unit.category !== "parking" && unit.category !== "storage";
}

export function countBillableUnits(units: Unit[], blocks: Block[]): number {
  return units.filter((unit) => isBillableUnit(unit, blocks)).length;
}

export function annualLicenseFee(activeUnits: number, pricePerUnit = 70, minAnnualFee = 9900): number {
  return round2(Math.max(minAnnualFee, activeUnits * pricePerUnit));
}

export interface LicenseQuote {
  activeUnits: number;
  pricePerUnit: number;
  calculated: number;
  minimum: number;
  annual: number;
  commissionedUnits: number;
}

export function licenseQuote(units: Unit[], blocks: Block[], pricePerUnit = 70, minAnnualFee = 9900): LicenseQuote {
  const activeUnits = countBillableUnits(units, blocks);
  const commissionedIds = new Set(blocks.filter((block) => block.constructionStatus === "commissioned").map((block) => block.id));
  const commissionedUnits = units.filter((unit) => commissionedIds.has(unit.blockId) && unit.category !== "parking" && unit.category !== "storage").length;
  const calculated = round2(activeUnits * pricePerUnit);
  return {
    activeUnits,
    pricePerUnit,
    calculated,
    minimum: minAnnualFee,
    annual: annualLicenseFee(activeUnits, pricePerUnit, minAnnualFee),
    commissionedUnits,
  };
}

-- The running average is written on every delivery and inverted on liquidation. At two decimals the
-- inversion amplifies its own rounding by the ratio of the quantities, so a post/liquidate round trip
-- changed the book value. Four decimals keep the reversal inside a fraction of a kopeck.
ALTER TABLE "WarehouseStock" ALTER COLUMN "avgPriceUsd" SET DATA TYPE DECIMAL(18,4);
ALTER TABLE "WarehouseStock" ALTER COLUMN "avgPriceTjs" SET DATA TYPE DECIMAL(18,4);

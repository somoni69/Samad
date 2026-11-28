-- The sell quote is dollars per somoni (about 0.09). Four decimals kept three significant digits: 10.95 somoni per
-- dollar was stored as 0.0913 (= 10.9529), and the default mirror of a 10.85 buy as 0.0922 (= 10.8460), a dollar sold
-- cheaper than bought. Widening keeps every stored value as it is.
ALTER TABLE "ExchangeRate" ALTER COLUMN "sellTjsToUsd" SET DATA TYPE DECIMAL(12,8);

-- Бронь помещения: за каким клиентом и до какой даты она держится.
ALTER TABLE "Unit" ADD COLUMN "reservedClientId" TEXT;
ALTER TABLE "Unit" ADD COLUMN "reservedUntil" TEXT;

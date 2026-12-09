-- Переоформление договора на другое помещение: links between the replaced contract and its successor.
ALTER TABLE "Contract" ADD COLUMN "reissuedFromId" TEXT;
ALTER TABLE "Contract" ADD COLUMN "reissuedToId" TEXT;

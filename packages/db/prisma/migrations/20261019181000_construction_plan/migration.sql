-- The construction screen edits dependencies, facts and cost; the demo type already had them.

ALTER TABLE "ConstructionTask" ADD COLUMN "factStart" TEXT;
ALTER TABLE "ConstructionTask" ADD COLUMN "factEnd" TEXT;
ALTER TABLE "ConstructionTask" ADD COLUMN "afterId" TEXT;
ALTER TABLE "ConstructionTask" ADD COLUMN "offsetDays" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "ConstructionTask" ADD COLUMN "note" TEXT;
ALTER TABLE "ConstructionTask" ADD COLUMN "costTjs" DECIMAL(18,2);

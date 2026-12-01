-- A Samad manager handles connection requests only; existing accounts stay full administrators.
ALTER TABLE "PlatformAdmin" ADD COLUMN "role" TEXT NOT NULL DEFAULT 'admin';

CREATE TABLE "AppRecord" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AppRecord_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "AppRecord_tenantId_kind_key_key" ON "AppRecord"("tenantId", "kind", "key");

CREATE INDEX "AppRecord_tenantId_kind_idx" ON "AppRecord"("tenantId", "kind");

ALTER TABLE "AppRecord" ADD CONSTRAINT "AppRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

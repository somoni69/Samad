/** Adds the example project Paradise Hall (prototype) to an existing database without touching other rows. Idempotent. */
import { PrismaClient } from "@prisma/client";
import { paradiseHallExample } from "@wedom/shared";

const prisma = new PrismaClient();

async function main() {
  const tenant = (await prisma.tenant.findUnique({ where: { id: process.env.TENANT_ID ?? "ten-demo" } })) ?? (await prisma.tenant.findFirstOrThrow({ orderBy: { id: "asc" } }));
  const { project, blocks, units } = paradiseHallExample();
  const before = await prisma.unit.count();
  await prisma.$transaction(async (tx) => {
    await tx.project.upsert({ where: { id: project.id }, update: {}, create: { id: project.id, tenantId: tenant.id, name: project.name, address: project.address, status: project.status } });
    await tx.block.createMany({
      skipDuplicates: true,
      data: blocks.map((row) => ({
        id: row.id,
        projectId: row.projectId,
        name: row.name,
        floors: row.floors,
        entrances: row.entrances,
        constructionStatus: row.constructionStatus,
        plannedCompletion: row.plannedCompletion,
        commissionedAt: row.commissionedAt,
        showProgressToBuyers: row.showProgressToBuyers,
        readinessPct: row.readinessPct,
        delayDays: row.delayDays,
        currentStage: row.currentStage,
        foremanId: row.foremanId,
        lastVerifiedAt: row.lastVerifiedAt,
        plannedBudgetTjs: row.plannedBudgetTjs,
        facadeImageUrl: row.facadeImageUrl,
      })),
    });
    for (let offset = 0; offset < units.length; offset += 200) {
      await tx.unit.createMany({ skipDuplicates: true, data: units.slice(offset, offset + 200) });
    }
  });
  const after = await prisma.unit.count();
  console.log(JSON.stringify({ tenant: tenant.id, unitsBefore: before, unitsAfter: after, added: after - before, paradiseUnits: await prisma.unit.count({ where: { projectId: project.id } }) }));
}

main().finally(() => prisma.$disconnect());

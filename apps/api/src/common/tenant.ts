import { NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";

export async function requireTenantId(): Promise<string> {
  const tenant = await prisma.tenant.findFirst({
    orderBy: { id: "asc" },
    select: { id: true },
  });
  if (!tenant) throw new NotFoundException("Tenant not found");
  return tenant.id;
}

import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";

@Injectable()
export class ProjectsService {
  list(): Promise<unknown> {
    return prisma.project.findMany({
      orderBy: { name: "asc" },
      include: { blocks: { orderBy: { name: "asc" } } },
    });
  }

  async units(projectId: string): Promise<unknown> {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Project not found");
    return prisma.unit.findMany({
      where: { projectId },
      orderBy: [{ entrance: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
    });
  }
}

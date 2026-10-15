import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

@Injectable()
export class ProjectsService {
  async list(): Promise<unknown> {
    const rows = await prisma.project.findMany({
      orderBy: { name: "asc" },
      include: { blocks: { orderBy: { name: "asc" } } },
    });
    return toPlain(rows);
  }

  async units(projectId: string): Promise<unknown> {
    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new NotFoundException("Project not found");
    const rows = await prisma.unit.findMany({
      where: { projectId },
      orderBy: [{ entrance: "asc" }, { floor: "asc" }, { unitNumber: "asc" }],
    });
    return toPlain(rows);
  }
}

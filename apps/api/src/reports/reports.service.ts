import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

function addCount(bucket: Record<string, number>, key: string) {
  bucket[key] = (bucket[key] ?? 0) + 1;
}

function addAmount(bucket: Record<string, number>, key: string, amount: number) {
  bucket[key] = (bucket[key] ?? 0) + amount;
}

function money(bucket: Record<string, number>) {
  return Object.fromEntries(Object.entries(bucket).map(([key, value]) => [key, round2(value)]));
}

export interface ReportSummary {
  units: {
    total: number;
    areaSqm: number;
    byStatus: Record<string, number>;
  };
  contracts: {
    total: number;
    byStatus: Record<string, number>;
    totalAmountByCurrency: Record<string, number>;
  };
  byProject: Array<{
    projectId: string;
    name: string | null;
    units: {
      total: number;
      areaSqm: number;
      byStatus: Record<string, number>;
    };
    contracts: {
      total: number;
      byStatus: Record<string, number>;
      totalAmountByCurrency: Record<string, number>;
    };
  }>;
}

@Injectable()
export class ReportsService {
  async summary(tenantId: string): Promise<ReportSummary> {
    const [projects, units, contracts] = await Promise.all([
      prisma.project.findMany({ where: { tenantId }, orderBy: { name: "asc" } }),
      prisma.unit.findMany({ where: { block: { project: { tenantId } } } }),
      prisma.contract.findMany({ where: { tenantId } }),
    ]);

    const unitProject = new Map(units.map((unit) => [unit.id, unit.projectId]));
    const projectName = new Map(projects.map((project) => [project.id, project.name]));

    const unitsByStatus: Record<string, number> = {};
    const unitsByProject = new Map<string, { total: number; areaSqm: number; byStatus: Record<string, number> }>();
    let areaSqm = 0;

    for (const unit of units) {
      addCount(unitsByStatus, unit.status);
      const area = Number(unit.areaSqm);
      areaSqm += area;
      const group = unitsByProject.get(unit.projectId) ?? { total: 0, areaSqm: 0, byStatus: {} };
      group.total += 1;
      group.areaSqm += area;
      addCount(group.byStatus, unit.status);
      unitsByProject.set(unit.projectId, group);
    }

    const contractsByStatus: Record<string, number> = {};
    const contractsByCurrency: Record<string, number> = {};
    const contractsByProject = new Map<
      string,
      { total: number; byStatus: Record<string, number>; totalAmountByCurrency: Record<string, number> }
    >();

    for (const contract of contracts) {
      addCount(contractsByStatus, contract.status);
      const amount = Number(contract.totalAmount);
      addAmount(contractsByCurrency, contract.currency, amount);
      const projectId = unitProject.get(contract.unitId) ?? "unknown";
      const group = contractsByProject.get(projectId) ?? {
        total: 0,
        byStatus: {},
        totalAmountByCurrency: {},
      };
      group.total += 1;
      addCount(group.byStatus, contract.status);
      addAmount(group.totalAmountByCurrency, contract.currency, amount);
      contractsByProject.set(projectId, group);
    }

    const seen = new Set<string>();
    const byProject: ReportSummary["byProject"] = [];

    const pushProject = (projectId: string) => {
      if (seen.has(projectId)) return;
      seen.add(projectId);
      const unitGroup = unitsByProject.get(projectId);
      const contractGroup = contractsByProject.get(projectId);
      byProject.push({
        projectId,
        name: projectName.get(projectId) ?? null,
        units: {
          total: unitGroup?.total ?? 0,
          areaSqm: round2(unitGroup?.areaSqm ?? 0),
          byStatus: unitGroup?.byStatus ?? {},
        },
        contracts: {
          total: contractGroup?.total ?? 0,
          byStatus: contractGroup?.byStatus ?? {},
          totalAmountByCurrency: money(contractGroup?.totalAmountByCurrency ?? {}),
        },
      });
    };

    for (const project of projects) pushProject(project.id);
    for (const projectId of unitsByProject.keys()) pushProject(projectId);
    for (const projectId of contractsByProject.keys()) pushProject(projectId);

    return {
      units: {
        total: units.length,
        areaSqm: round2(areaSqm),
        byStatus: unitsByStatus,
      },
      contracts: {
        total: contracts.length,
        byStatus: contractsByStatus,
        totalAmountByCurrency: money(contractsByCurrency),
      },
      byProject,
    };
  }
}

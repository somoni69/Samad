import { Injectable } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { toPlain } from "../common/plain";

function round2(value: number) {
  return Math.round(value * 100) / 100;
}

@Injectable()
export class HousingService {
  async list(): Promise<unknown> {
    const [charges, requests] = await Promise.all([
      prisma.housingCharge.findMany({ orderBy: [{ period: "desc" }, { unitId: "asc" }] }),
      prisma.housingRequest.findMany({ orderBy: { at: "desc" } }),
    ]);

    let charged = 0;
    let paid = 0;
    for (const row of charges) {
      charged += Number(row.charged);
      paid += Number(row.paid);
    }

    return toPlain({
      charges,
      requests,
      totals: {
        charged: round2(charged),
        paid: round2(paid),
        debt: round2(charged - paid),
        openRequests: requests.filter((row) => row.status === "open").length,
      },
    });
  }
}

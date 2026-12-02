import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { licenceExpired } from "@wedom/shared";
import { BLOCKED_STATUS, loadLicence } from "../common/licence";

type LinkData = { url?: unknown; target?: unknown; clicks?: unknown };

/**
 * A shared campaign link is the stored "link" record opened through this API: the visitor is sent to the
 * campaign page and the click is counted on the record itself, so the CRM table shows real traffic.
 */
@Injectable()
export class LinksService {
  async resolveTarget(key: string): Promise<string> {
    const rows = await prisma.appRecord.findMany({ where: { kind: "link", key }, select: { id: true, data: true, tenantId: true, tenant: { select: { status: true } } }, take: 2 });
    if (rows.length !== 1) throw new NotFoundException("Ссылка не найдена");
    // A company that is blocked or past its paid period stops redirecting: a trial that was opened only to use
    // this server's address as a redirector ends with the trial.
    if (rows[0].tenant.status === BLOCKED_STATUS || licenceExpired(await loadLicence(rows[0].tenantId))) {
      throw new NotFoundException("Ссылка не найдена");
    }
    const data = rows[0].data as LinkData | null;
    const target = typeof data?.target === "string" ? data.target : typeof data?.url === "string" ? data.url : "";
    // Only absolute http(s) targets: a redirector must never forward to javascript: or a relative path.
    if (!/^https?:\/\//i.test(target)) throw new NotFoundException("Ссылка не найдена");
    await this.countClick(rows[0].id);
    return target;
  }

  /** One statement, so two buyers clicking at the same moment do not overwrite each other's count. */
  private countClick(id: string) {
    const clickedAt = new Date().toISOString();
    return prisma.$executeRaw`UPDATE "AppRecord"
      SET data = jsonb_set(
        jsonb_set(data, '{clicks}', to_jsonb(
          CASE WHEN data ->> 'clicks' ~ '^[0-9]{1,9}$' THEN (data ->> 'clicks')::int ELSE 0 END + 1
        )),
        '{clickedAt}',
        to_jsonb(${clickedAt}::text)
      )
      WHERE id = ${id}`;
  }
}

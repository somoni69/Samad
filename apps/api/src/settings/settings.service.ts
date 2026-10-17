import { Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { MODULES } from "@wedom/shared";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import type { CreateSmsTemplateDto, UpdateRuleDto } from "./settings.dto";

@Injectable()
export class SettingsService {
  /** Module flags are needed by every signed-in screen, so this read has no right of its own. */
  async get(tenantId: string): Promise<unknown> {
    const [modules, rules, smsTemplates] = await Promise.all([
      prisma.tenantModule.findMany({ where: { tenantId } }),
      prisma.alertRule.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
      prisma.smsTemplate.findMany({ where: { tenantId }, orderBy: { id: "asc" } }),
    ]);
    const flags: Record<string, boolean> = {};
    for (const item of MODULES) flags[item.key] = true;
    for (const row of modules) flags[row.moduleKey] = row.isEnabled;
    return toPlain({ modules: flags, rules, smsTemplates });
  }

  /** demoStore.toggleModule */
  async toggleModule(tenantId: string, key: string, enabled: boolean, actor: string): Promise<unknown> {
    if (!MODULES.some((item) => item.key === key)) throw new NotFoundException("Модуль не найден");
    await prisma.$transaction(async (tx) => {
      await tx.tenantModule.upsert({
        where: { tenantId_moduleKey: { tenantId, moduleKey: key } },
        update: { isEnabled: enabled },
        create: { tenantId, moduleKey: key, isEnabled: enabled },
      });
      await writeAudit(tx, tenantId, actor, "toggle_module", "module", key, String(enabled));
    });
    return { key, enabled };
  }

  /** demoStore.toggleRule / setRuleThreshold */
  async updateRule(tenantId: string, id: string, body: UpdateRuleDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const rule = await tx.alertRule.findFirst({ where: { id, tenantId } });
      if (!rule) throw new NotFoundException("Правило не найдено");
      const data: { active?: boolean; thresholdUsd?: number } = {};
      if (body.active !== undefined) data.active = body.active;
      if (body.thresholdUsd !== undefined) data.thresholdUsd = body.thresholdUsd;
      const row = await tx.alertRule.update({ where: { id }, data });
      if (body.active !== undefined) await writeAudit(tx, tenantId, actor, "toggle_rule", "rule", id, String(body.active));
      if (body.thresholdUsd !== undefined) await writeAudit(tx, tenantId, actor, "set_rule_threshold", "rule", id, String(body.thresholdUsd));
      return toPlain(row);
    });
  }

  /** demoStore.addSmsTemplate: stores the template only. */
  async addSmsTemplate(tenantId: string, body: CreateSmsTemplateDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const row = await tx.smsTemplate.create({ data: { id: newId("sms"), tenantId, name: body.name, channel: body.channel, body: body.body } });
      await writeAudit(tx, tenantId, actor, "add_sms_template", "sms_template", row.id, row.name);
      return toPlain(row);
    });
  }
}

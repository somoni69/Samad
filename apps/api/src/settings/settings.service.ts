import { ForbiddenException, Injectable, NotFoundException } from "@nestjs/common";
import { prisma } from "@wedom/db";
import { MODULES, moduleLicensed } from "@wedom/shared";
import { loadLicence, packageTitle } from "../common/licence";
import { newId } from "../common/ids";
import { writeAudit } from "../common/ledger";
import { toPlain } from "../common/plain";
import { ownedSmsTemplate, type Db } from "../common/tenant-scope";
import type { CreateSmsTemplateDto, UpdateRuleDto, UpdateSmsTemplateDto } from "./settings.dto";

const DEFAULT_RULES = [
  { eventType: "payment_liquidated", thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: true },
  { eventType: "cash_order_liquidated", thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: true },
  { eventType: "large_expense", thresholdUsd: 1000, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: false },
  { eventType: "large_income", thresholdUsd: 5000, notifyInApp: true, notifyWhatsapp: false, notifyTelegram: true },
  { eventType: "installment_overdue", thresholdUsd: null, notifyInApp: true, notifyWhatsapp: true, notifyTelegram: false },
] as const;

const DEFAULT_TEMPLATES = [
  { name: "Напоминание за 3 дня", channel: "sms", body: "{client_name}, взнос {amount} по договору {contract_num} до {due_date}. Кабинет: {lk_url}" },
  { name: "Просрочка", channel: "whatsapp", body: "{client_name}, по договору {contract_num} просрочено {amount}. Оплатить можно в офисе или через {lk_url}" },
  { name: "Подтверждение оплаты", channel: "sms", body: "Принят платёж {amount} по договору {contract_num}. Спасибо." },
  { name: "Приглашение в кабинет", channel: "whatsapp", body: "{client_name}, ваш кабинет покупателя: {lk_url}" },
] as const;

/** Deleting the last template must not resurrect the defaults, so the bootstrap is remembered per tenant. */
const SMS_SEED_KEY = "sms_templates_seeded";

const markTemplatesSeeded = (db: Db, tenantId: string) =>
  db.appRecord.upsert({
    where: { tenantId_kind_key: { tenantId, kind: "settings", key: SMS_SEED_KEY } },
    update: {},
    create: { id: `ar-${tenantId}-sms-seeded`, tenantId, kind: "settings", key: SMS_SEED_KEY, data: { seeded: true } },
  });

@Injectable()
export class SettingsService {
  /**
   * A company registered before the defaults existed (or before this list changes) gets them on the
   * next read; deterministic ids keep the bootstrap idempotent under parallel requests.
   */
  private async ensureDefaults(tenantId: string): Promise<void> {
    const [rules, templates, seeded] = await Promise.all([
      prisma.alertRule.count({ where: { tenantId } }),
      prisma.smsTemplate.count({ where: { tenantId } }),
      prisma.appRecord.findUnique({
        where: { tenantId_kind_key: { tenantId, kind: "settings", key: SMS_SEED_KEY } },
        select: { id: true },
      }),
    ]);
    if (rules === 0) {
      await prisma.alertRule.createMany({
        data: DEFAULT_RULES.map((rule) => ({
          id: `rule-${tenantId}-${rule.eventType}`,
          tenantId,
          eventType: rule.eventType,
          thresholdUsd: rule.thresholdUsd,
          notifyInApp: rule.notifyInApp,
          notifyWhatsapp: rule.notifyWhatsapp,
          notifyTelegram: rule.notifyTelegram,
          active: true,
        })),
        skipDuplicates: true,
      });
    }
    if (templates > 0) {
      if (!seeded) await markTemplatesSeeded(prisma, tenantId);
      return;
    }
    if (!seeded) {
      await prisma.smsTemplate.createMany({
        data: DEFAULT_TEMPLATES.map((template, index) => ({
          id: `sms-${tenantId}-${index + 1}`,
          tenantId,
          name: template.name,
          channel: template.channel,
          body: template.body,
        })),
        skipDuplicates: true,
      });
      await markTemplatesSeeded(prisma, tenantId);
    }
  }

  /** Module flags are needed by every signed-in screen, so this read has no right of its own. */
  async get(tenantId: string): Promise<unknown> {
    await this.ensureDefaults(tenantId);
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
    if (enabled && !moduleLicensed(await loadLicence(tenantId), key)) {
      throw new ForbiddenException(`Пакет «${packageTitle(key)}» не подключён в лицензии компании. Его подключает Samad.`);
    }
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

  async updateSmsTemplate(tenantId: string, id: string, body: UpdateSmsTemplateDto, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      await ownedSmsTemplate(tx, tenantId, id);
      const row = await tx.smsTemplate.update({
        where: { id },
        data: {
          ...(body.name !== undefined ? { name: body.name } : {}),
          ...(body.channel !== undefined ? { channel: body.channel } : {}),
          ...(body.body !== undefined ? { body: body.body } : {}),
        },
      });
      await writeAudit(tx, tenantId, actor, "update_sms_template", "sms_template", id, row.name);
      return toPlain(row);
    });
  }

  /** Nothing references a template, so the seeded defaults are as removable as a custom one. */
  async removeSmsTemplate(tenantId: string, id: string, actor: string): Promise<unknown> {
    return prisma.$transaction(async (tx) => {
      const template = await ownedSmsTemplate(tx, tenantId, id);
      await tx.smsTemplate.delete({ where: { id } });
      await markTemplatesSeeded(tx, tenantId);
      await writeAudit(tx, tenantId, actor, "delete_sms_template", "sms_template", id, template.name);
      return { id };
    });
  }
}

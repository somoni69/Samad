import { Prisma, PrismaClient } from "@prisma/client";
import { createInitialState, DEMO_PASSWORD } from "@wedom/shared";
// The API owns password hashing; the seed only needs the same format for the demo accounts.
import { hashPassword } from "../../../apps/api/src/common/password";

const prisma = new PrismaClient();

const blockFields = new Set(
  Prisma.dmmf.datamodel.models.find((model) => model.name === "Block")?.fields.map((field) => field.name) ?? [],
);

type Tx = Prisma.TransactionClient;

async function writeChunks<T>(rows: T[], write: (chunk: T[]) => Promise<unknown>) {
  const size = 100;
  for (let offset = 0; offset < rows.length; offset += size) {
    const chunk = rows.slice(offset, offset + size);
    if (chunk.length > 0) await write(chunk);
  }
}

async function clearAll(tx: Tx) {
  // No onDelete: Cascade. Children must go before parents.
  await tx.notificationRead.deleteMany();
  await tx.appRecord.deleteMany();
  await tx.leadNote.deleteMany();
  await tx.paymentScheduleItem.deleteMany();
  await tx.clientPayment.deleteMany();
  await tx.supplierInvoiceLine.deleteMany();
  await tx.requisitionLine.deleteMany();
  await tx.constructionTask.deleteMany();
  await tx.portalSession.deleteMany();
  await tx.unit.deleteMany();
  await tx.lead.deleteMany();
  await tx.contract.deleteMany();
  await tx.supplierInvoice.deleteMany();
  await tx.requisition.deleteMany();
  await tx.block.deleteMany();
  await tx.user.deleteMany();
  await tx.housingCharge.deleteMany();
  await tx.housingRequest.deleteMany();
  await tx.employee.deleteMany();
  await tx.project.deleteMany();
  await tx.client.deleteMany();
  await tx.account.deleteMany();
  await tx.cashCategory.deleteMany();
  await tx.counterparty.deleteMany();
  await tx.cashTransaction.deleteMany();
  await tx.exchangeRate.deleteMany();
  await tx.warehouseStock.deleteMany();
  await tx.workTask.deleteMany();
  await tx.notification.deleteMany();
  await tx.asset.deleteMany();
  await tx.payrollItem.deleteMany();
  await tx.alertRule.deleteMany();
  await tx.smsTemplate.deleteMany();
  await tx.auditLog.deleteMany();
  await tx.tenantModule.deleteMany();
  await tx.tenant.deleteMany();
}

async function main() {
  const demo = createInitialState();
  void demo.sessionUserId;
  const tenantId = demo.tenant.id;

  const leadNotes = demo.leads.flatMap((lead) =>
    lead.notes.map((note, index) => ({
      id: `${lead.id}-note-${index + 1}`,
      leadId: lead.id,
      at: note.at,
      author: note.author,
      text: note.text,
    })),
  );

  await prisma.$transaction(
    async (tx) => {
      await clearAll(tx);

      await tx.tenant.create({
        data: {
          id: tenantId,
          name: demo.tenant.name,
          inn: demo.tenant.inn,
          city: demo.tenant.city,
          baseCurrency: demo.tenant.baseCurrency,
          secondaryCurrency: demo.tenant.secondaryCurrency,
          tariffPerUnit: demo.tenant.tariffPerUnit,
          minAnnualFee: demo.tenant.minAnnualFee,
          status: demo.tenant.status,
        },
      });

      await writeChunks(
        Object.entries(demo.modules).map(([moduleKey, isEnabled]) => ({
          tenantId,
          moduleKey,
          isEnabled,
        })),
        (data) => tx.tenantModule.createMany({ data }),
      );

      await writeChunks(
        demo.employees.map((row) => ({
          id: row.id,
          tenantId,
          fullName: row.fullName,
          position: row.position,
          department: row.department,
          phone: row.phone,
          salaryTjs: row.salaryTjs,
          salesPercent: row.salesPercent,
          status: row.status,
        })),
        (data) => tx.employee.createMany({ data }),
      );

      await writeChunks(
        demo.users.map((row) => ({
          id: row.id,
          tenantId,
          employeeId: row.employeeId,
          email: row.email,
          phone: row.phone,
          role: row.role,
          active: row.active,
          emailVerified: true,
          passwordHash: hashPassword(DEMO_PASSWORD),
        })),
        (data) => tx.user.createMany({ data }),
      );

      await writeChunks(
        demo.projects.map((row) => ({
          id: row.id,
          tenantId,
          name: row.name,
          address: row.address,
          status: row.status,
        })),
        (data) => tx.project.createMany({ data }),
      );

      await writeChunks(
        demo.blocks.map((row) => {
          const data: Prisma.BlockCreateManyInput = {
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
          };
          if (blockFields.has("plannedBudgetTjs")) Object.assign(data, { plannedBudgetTjs: row.plannedBudgetTjs });
          if (blockFields.has("facadeImageUrl")) Object.assign(data, { facadeImageUrl: row.facadeImageUrl });
          return data;
        }),
        (data) => tx.block.createMany({ data }),
      );

      await writeChunks(
        demo.units.map((row) => ({
          id: row.id,
          blockId: row.blockId,
          projectId: row.projectId,
          entrance: row.entrance,
          floor: row.floor,
          unitNumber: row.unitNumber,
          category: row.category,
          rooms: row.rooms,
          areaSqm: row.areaSqm,
          pricePerSqm: row.pricePerSqm,
          currency: row.currency,
          status: row.status,
        })),
        (data) => tx.unit.createMany({ data }),
      );

      await writeChunks(
        demo.clients.map((row) => ({
          id: row.id,
          tenantId,
          fullName: row.fullName,
          phone: row.phone,
          birthDate: row.birthDate,
          passportSeries: row.passportSeries,
          passportIssuedBy: row.passportIssuedBy,
          passportIssuedAt: row.passportIssuedAt,
          inn: row.inn,
          address: row.address,
          note: row.note,
          portalActive: row.portalActive,
        })),
        (data) => tx.client.createMany({ data }),
      );

      await writeChunks(
        demo.leads.map((row) => ({
          id: row.id,
          tenantId,
          stage: row.stage,
          clientName: row.clientName,
          phone: row.phone,
          source: row.source,
          projectId: row.projectId,
          roomsLabel: row.roomsLabel,
          budget: row.budget,
          budgetCurrency: row.budgetCurrency,
          managerId: row.managerId,
          nextFollowupAt: row.nextFollowupAt,
          waiting: row.waiting,
        })),
        (data) => tx.lead.createMany({ data }),
      );

      await writeChunks(leadNotes, (data) => tx.leadNote.createMany({ data }));

      await writeChunks(
        demo.contracts.map((row) => ({
          id: row.id,
          tenantId,
          number: row.number,
          unitId: row.unitId,
          clientId: row.clientId,
          managerId: row.managerId,
          signedDate: row.signedDate,
          currency: row.currency,
          exchangeRate: row.exchangeRate,
          totalAmount: row.totalAmount,
          downPayment: row.downPayment,
          status: row.status,
        })),
        (data) => tx.contract.createMany({ data }),
      );

      await writeChunks(
        demo.scheduleItems.map((row) => ({
          id: row.id,
          contractId: row.contractId,
          installmentNumber: row.installmentNumber,
          dueDate: row.dueDate,
          plannedAmount: row.plannedAmount,
          paidAmount: row.paidAmount,
        })),
        (data) => tx.paymentScheduleItem.createMany({ data }),
      );

      await writeChunks(
        demo.payments.map((row) => ({
          id: row.id,
          tenantId,
          contractId: row.contractId,
          unitId: row.unitId,
          clientId: row.clientId,
          paidAt: row.paidAt,
          paymentType: row.paymentType,
          currency: row.currency,
          amount: row.amount,
          exchangeRate: row.exchangeRate,
          amountUsd: row.amountUsd,
          amountTjs: row.amountTjs,
          purpose: row.purpose,
          status: row.status,
          liquidationReason: row.liquidationReason,
          liquidatedBy: row.liquidatedBy,
          liquidatedAt: row.liquidatedAt,
        })),
        (data) => tx.clientPayment.createMany({ data }),
      );

      await writeChunks(
        demo.accounts.map((row) => ({
          id: row.id,
          tenantId,
          name: row.name,
          type: row.type,
          currency: row.currency,
          balance: row.balance,
        })),
        (data) => tx.account.createMany({ data }),
      );

      await writeChunks(
        demo.categories.map((row) => ({
          id: row.id,
          tenantId,
          kind: row.kind,
          name: row.name,
          parentId: row.parentId,
        })),
        (data) => tx.cashCategory.createMany({ data }),
      );

      await writeChunks(
        demo.counterparties.map((row) => ({
          id: row.id,
          tenantId,
          name: row.name,
          inn: row.inn,
          contact: row.contact,
          phone: row.phone,
          specialty: row.specialty,
        })),
        (data) => tx.counterparty.createMany({ data }),
      );

      await writeChunks(
        demo.cashTx.map((row) => ({
          id: row.id,
          tenantId,
          number: row.number,
          txDate: row.txDate,
          type: row.type,
          accountId: row.accountId,
          counterAccountId: row.counterAccountId,
          projectId: row.projectId,
          categoryId: row.categoryId,
          contractId: row.contractId,
          counterpartyId: row.counterpartyId,
          currency: row.currency,
          amount: row.amount,
          exchangeRate: row.exchangeRate,
          amountUsd: row.amountUsd,
          amountTjs: row.amountTjs,
          balanceAfter: row.balanceAfter,
          purpose: row.purpose,
          status: row.status,
          liquidationReason: row.liquidationReason,
          liquidatedBy: row.liquidatedBy,
          paymentId: row.paymentId,
        })),
        (data) => tx.cashTransaction.createMany({ data }),
      );

      await writeChunks(
        demo.rates.map((row) => ({
          id: row.id,
          tenantId,
          effectiveFrom: row.effectiveFrom,
          buyUsdToTjs: row.buyUsdToTjs,
          sellTjsToUsd: row.sellTjsToUsd,
          createdBy: row.createdBy,
        })),
        (data) => tx.exchangeRate.createMany({ data }),
      );

      await writeChunks(
        demo.stocks.map((row) => ({
          id: row.id,
          tenantId,
          projectId: row.projectId,
          material: row.material,
          unit: row.unit,
          quantity: row.quantity,
          avgPriceUsd: row.avgPriceUsd,
          avgPriceTjs: row.avgPriceTjs,
        })),
        (data) => tx.warehouseStock.createMany({ data }),
      );

      await writeChunks(
        demo.invoices.map((row) => ({
          id: row.id,
          tenantId,
          number: row.number,
          date: row.date,
          projectId: row.projectId,
          supplierDoc: row.supplierDoc,
          counterpartyId: row.counterpartyId,
          settlement: row.settlement,
          currency: row.currency,
          amount: row.amount,
          exchangeRate: row.exchangeRate,
          amountUsd: row.amountUsd,
          amountTjs: row.amountTjs,
          note: row.note,
          status: row.status,
          liquidationReason: row.liquidationReason,
        })),
        (data) => tx.supplierInvoice.createMany({ data }),
      );

      for (const invoice of demo.invoices) {
        for (const line of invoice.lines) {
          await tx.supplierInvoiceLine.create({
            data: {
              invoiceId: invoice.id,
              material: line.material,
              unit: line.unit,
              quantity: line.quantity,
              price: line.price,
              currency: line.currency,
            },
          });
        }
      }

      await writeChunks(
        demo.requisitions.map((row) => ({
          id: row.id,
          tenantId,
          number: row.number,
          date: row.date,
          type: row.type,
          fromProjectId: row.fromProjectId,
          toLabel: row.toLabel,
          amountUsd: row.amountUsd,
          amountTjs: row.amountTjs,
          createdBy: row.createdBy,
          issuedBy: row.issuedBy,
          status: row.status,
        })),
        (data) => tx.requisition.createMany({ data }),
      );

      for (const requisition of demo.requisitions) {
        for (const line of requisition.lines) {
          await tx.requisitionLine.create({
            data: {
              requisitionId: requisition.id,
              material: line.material,
              unit: line.unit,
              quantity: line.quantity,
            },
          });
        }
      }

      await writeChunks(
        demo.tasks.map((row) => ({
          id: row.id,
          tenantId,
          title: row.title,
          category: row.category,
          bucket: row.bucket,
          dueDate: row.dueDate,
          done: row.done,
          projectId: row.projectId,
          blockId: row.blockId,
          phone: row.phone,
          assigneeId: row.assigneeId,
          mine: row.mine,
        })),
        (data) => tx.workTask.createMany({ data }),
      );

      await writeChunks(
        demo.notifications.map((row) => ({
          id: row.id,
          tenantId,
          at: row.at,
          author: row.author,
          title: row.title,
          body: row.body,
          href: row.href,
          critical: row.critical,
          rule: row.rule,
          read: row.read,
        })),
        (data) => tx.notification.createMany({ data }),
      );

      await writeChunks(
        demo.construction.map((row) => ({
          id: row.id,
          blockId: row.blockId,
          stageName: row.stageName,
          plannedStart: row.plannedStart,
          plannedEnd: row.plannedEnd,
          progressPct: row.progressPct,
          delayDays: row.delayDays,
          responsibleId: row.responsibleId,
        })),
        (data) => tx.constructionTask.createMany({ data }),
      );

      await writeChunks(
        demo.assets.map((row) => ({
          id: row.id,
          tenantId,
          name: row.name,
          inventoryNo: row.inventoryNo,
          molId: row.molId,
          location: row.location,
          projectId: row.projectId,
          bookValueTjs: row.bookValueTjs,
          depreciationTjs: row.depreciationTjs,
        })),
        (data) => tx.asset.createMany({ data }),
      );

      await writeChunks(
        demo.payroll.map((row) => ({
          id: row.id,
          tenantId,
          employeeId: row.employeeId,
          period: row.period,
          baseSalary: row.baseSalary,
          bonus: row.bonus,
          advance: row.advance,
          deduction: row.deduction,
          paid: row.paid,
        })),
        (data) => tx.payrollItem.createMany({ data }),
      );

      await writeChunks(
        demo.housingCharges.map((row) => ({
          id: row.id,
          unitId: row.unitId,
          period: row.period,
          areaSqm: row.areaSqm,
          tariffPerSqm: row.tariffPerSqm,
          charged: row.charged,
          paid: row.paid,
        })),
        (data) => tx.housingCharge.createMany({ data }),
      );

      await writeChunks(
        demo.housingRequests.map((row) => ({
          id: row.id,
          unitId: row.unitId,
          at: row.at,
          author: row.author,
          phone: row.phone,
          text: row.text,
          status: row.status,
        })),
        (data) => tx.housingRequest.createMany({ data }),
      );

      await writeChunks(
        demo.rules.map((row) => ({
          id: row.id,
          tenantId,
          eventType: row.eventType,
          thresholdUsd: row.thresholdUsd,
          notifyInApp: row.notifyInApp,
          notifyWhatsapp: row.notifyWhatsapp,
          notifyTelegram: row.notifyTelegram,
          active: row.active,
        })),
        (data) => tx.alertRule.createMany({ data }),
      );

      await writeChunks(
        demo.smsTemplates.map((row) => ({
          id: row.id,
          tenantId,
          name: row.name,
          channel: row.channel,
          body: row.body,
        })),
        (data) => tx.smsTemplate.createMany({ data }),
      );

      await writeChunks(
        demo.audit.map((row) => ({
          id: row.id,
          tenantId,
          at: row.at,
          actor: row.actor,
          action: row.action,
          entity: row.entity,
          entityId: row.entityId,
          reason: row.reason,
        })),
        (data) => tx.auditLog.createMany({ data }),
      );

      await writeChunks(
        demo.portalSessions.map((row) => ({
          clientId: row.clientId,
          lastSeen: row.lastSeen,
          devices: row.devices,
        })),
        (data) => tx.portalSession.createMany({ data }),
      );
    },
    { maxWait: 20_000, timeout: 120_000 },
  );

  const invoiceLines = demo.invoices.reduce((count, row) => count + row.lines.length, 0);
  const requisitionLines = demo.requisitions.reduce((count, row) => count + row.lines.length, 0);
  console.log(`Seeded tenant ${tenantId}.`);
  console.log(
    [
      `modules ${Object.keys(demo.modules).length}`,
      `employees ${demo.employees.length}`,
      `users ${demo.users.length}`,
      `projects ${demo.projects.length}`,
      `blocks ${demo.blocks.length}`,
      `units ${demo.units.length}`,
      `clients ${demo.clients.length}`,
      `leads ${demo.leads.length}`,
      `leadNotes ${leadNotes.length}`,
      `contracts ${demo.contracts.length}`,
      `scheduleItems ${demo.scheduleItems.length}`,
      `payments ${demo.payments.length}`,
      `accounts ${demo.accounts.length}`,
      `categories ${demo.categories.length}`,
      `counterparties ${demo.counterparties.length}`,
      `cashTx ${demo.cashTx.length}`,
      `rates ${demo.rates.length}`,
      `stocks ${demo.stocks.length}`,
      `invoices ${demo.invoices.length}`,
      `invoiceLines ${invoiceLines}`,
      `requisitions ${demo.requisitions.length}`,
      `requisitionLines ${requisitionLines}`,
      `tasks ${demo.tasks.length}`,
      `notifications ${demo.notifications.length}`,
      `construction ${demo.construction.length}`,
      `assets ${demo.assets.length}`,
      `payroll ${demo.payroll.length}`,
      `housingCharges ${demo.housingCharges.length}`,
      `housingRequests ${demo.housingRequests.length}`,
      `rules ${demo.rules.length}`,
      `smsTemplates ${demo.smsTemplates.length}`,
      `audit ${demo.audit.length}`,
      `portalSessions ${demo.portalSessions.length}`,
    ].join(", "),
  );
}

main()
  .catch((error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.error(message);
    const exit = (globalThis as { process?: { exit: (code: number) => never } }).process?.exit;
    if (exit) exit(1);
    throw error instanceof Error ? error : new Error(message);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

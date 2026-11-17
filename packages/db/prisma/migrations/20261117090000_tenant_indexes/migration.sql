-- CreateIndex
CREATE INDEX "Account_tenantId_idx" ON "Account"("tenantId");

-- CreateIndex
CREATE INDEX "AlertRule_tenantId_idx" ON "AlertRule"("tenantId");

-- CreateIndex
CREATE INDEX "Asset_tenantId_idx" ON "Asset"("tenantId");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_at_idx" ON "AuditLog"("tenantId", "at");

-- CreateIndex
CREATE INDEX "Block_projectId_idx" ON "Block"("projectId");

-- CreateIndex
CREATE INDEX "CashCategory_tenantId_idx" ON "CashCategory"("tenantId");

-- CreateIndex
CREATE INDEX "CashTransaction_tenantId_txDate_idx" ON "CashTransaction"("tenantId", "txDate");

-- CreateIndex
CREATE INDEX "CashTransaction_tenantId_counterpartyId_idx" ON "CashTransaction"("tenantId", "counterpartyId");

-- CreateIndex
CREATE INDEX "CashTransaction_paymentId_idx" ON "CashTransaction"("paymentId");

-- CreateIndex
CREATE INDEX "Client_tenantId_idx" ON "Client"("tenantId");

-- CreateIndex
CREATE INDEX "ClientPayment_tenantId_paidAt_idx" ON "ClientPayment"("tenantId", "paidAt");

-- CreateIndex
CREATE INDEX "ClientPayment_contractId_idx" ON "ClientPayment"("contractId");

-- CreateIndex
CREATE INDEX "ClientPayment_clientId_idx" ON "ClientPayment"("clientId");

-- CreateIndex
CREATE INDEX "ConstructionTask_blockId_idx" ON "ConstructionTask"("blockId");

-- CreateIndex
CREATE INDEX "Contract_tenantId_idx" ON "Contract"("tenantId");

-- CreateIndex
CREATE INDEX "Contract_clientId_idx" ON "Contract"("clientId");

-- CreateIndex
CREATE INDEX "Contract_unitId_idx" ON "Contract"("unitId");

-- CreateIndex
CREATE INDEX "Counterparty_tenantId_idx" ON "Counterparty"("tenantId");

-- CreateIndex
CREATE INDEX "Employee_tenantId_idx" ON "Employee"("tenantId");

-- CreateIndex
CREATE INDEX "ExchangeRate_tenantId_effectiveFrom_idx" ON "ExchangeRate"("tenantId", "effectiveFrom");

-- CreateIndex
CREATE INDEX "HousingCharge_unitId_idx" ON "HousingCharge"("unitId");

-- CreateIndex
CREATE INDEX "HousingRequest_unitId_idx" ON "HousingRequest"("unitId");

-- CreateIndex
CREATE INDEX "Lead_tenantId_idx" ON "Lead"("tenantId");

-- CreateIndex
CREATE INDEX "LeadNote_leadId_idx" ON "LeadNote"("leadId");

-- CreateIndex
CREATE INDEX "Notification_tenantId_at_idx" ON "Notification"("tenantId", "at");

-- CreateIndex
CREATE INDEX "PaymentScheduleItem_contractId_idx" ON "PaymentScheduleItem"("contractId");

-- CreateIndex
CREATE INDEX "PayrollItem_tenantId_period_idx" ON "PayrollItem"("tenantId", "period");

-- CreateIndex
CREATE INDEX "Project_tenantId_idx" ON "Project"("tenantId");

-- CreateIndex
CREATE INDEX "Requisition_tenantId_date_idx" ON "Requisition"("tenantId", "date");

-- CreateIndex
CREATE INDEX "RequisitionLine_requisitionId_idx" ON "RequisitionLine"("requisitionId");

-- CreateIndex
CREATE INDEX "SmsTemplate_tenantId_idx" ON "SmsTemplate"("tenantId");

-- CreateIndex
CREATE INDEX "SupplierInvoice_tenantId_date_idx" ON "SupplierInvoice"("tenantId", "date");

-- CreateIndex
CREATE INDEX "SupplierInvoiceLine_invoiceId_idx" ON "SupplierInvoiceLine"("invoiceId");

-- CreateIndex
CREATE INDEX "Unit_blockId_idx" ON "Unit"("blockId");

-- CreateIndex
CREATE INDEX "Unit_projectId_idx" ON "Unit"("projectId");

-- CreateIndex
CREATE INDEX "User_tenantId_idx" ON "User"("tenantId");

-- CreateIndex
CREATE INDEX "WarehouseStock_tenantId_idx" ON "WarehouseStock"("tenantId");

-- CreateIndex
CREATE INDEX "WorkTask_tenantId_idx" ON "WorkTask"("tenantId");


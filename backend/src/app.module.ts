import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { AssetsModule } from "./assets/assets.module";
import { CashModule } from "./cash/cash.module";
import { ClientsModule } from "./clients/clients.module";
import { ContractsModule } from "./contracts/contracts.module";
import { DocumentsModule } from "./documents/documents.module";
import { FilesModule } from "./files/files.module";
import { HealthController } from "./health.controller";
import { HousingModule } from "./housing/housing.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { LeadsModule } from "./leads/leads.module";
import { LinksModule } from "./links/links.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PayrollModule } from "./payroll/payroll.module";
import { PaymentsModule } from "./payments/payments.module";
import { RecordsModule } from "./records/records.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProjectsModule } from "./projects/projects.module";
import { ReportsModule } from "./reports/reports.module";
import { EmployeesModule } from "./employees/employees.module";
import { CounterpartiesModule } from "./counterparties/counterparties.module";
import { ConstructionModule } from "./construction/construction.module";
import { TasksModule } from "./tasks/tasks.module";
import { AuditLogModule } from "./audit-log/audit-log.module";
import { ScheduleItemsModule } from "./schedule-items/schedule-items.module";
import { SettingsModule } from "./settings/settings.module";
import { PortalModule } from "./portal/portal.module";
import { UnitsModule } from "./units/units.module";
import { UsersModule } from "./users/users.module";
import { WarehouseModule } from "./warehouse/warehouse.module";
import { TenantsModule } from "./tenants/tenants.module";
import { SearchModule } from "./search/search.module";
import { AdminModule } from "./admin/admin.module";
import { ErrorsModule } from "./errors/errors.module";
import { ContactModule } from "./contact/contact.controller";

@Module({
  imports: [
    PrismaModule,
    ErrorsModule,
    ContactModule,
    AuthModule,
    ProjectsModule,
    ContractsModule,
    PaymentsModule,
    CashModule,
    WarehouseModule,
    HousingModule,
    ReportsModule,
    UsersModule,
    AssetsModule,
    UnitsModule,
    InvoicesModule,
    ClientsModule,
    LeadsModule,
    LinksModule,
    NotificationsModule,
    PayrollModule,
    ScheduleItemsModule,
    AuditLogModule,
    TasksModule,
    ConstructionModule,
    CounterpartiesModule,
    EmployeesModule,
    SettingsModule,
    PortalModule,
    FilesModule,
    RecordsModule,
    DocumentsModule,
    TenantsModule,
    SearchModule,
    AdminModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

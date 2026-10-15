import { Module } from "@nestjs/common";
import { AuthModule } from "./auth/auth.module";
import { AssetsModule } from "./assets/assets.module";
import { CashModule } from "./cash/cash.module";
import { ClientsModule } from "./clients/clients.module";
import { ContractsModule } from "./contracts/contracts.module";
import { HealthController } from "./health.controller";
import { HousingModule } from "./housing/housing.module";
import { InvoicesModule } from "./invoices/invoices.module";
import { LeadsModule } from "./leads/leads.module";
import { NotificationsModule } from "./notifications/notifications.module";
import { PaymentsModule } from "./payments/payments.module";
import { PrismaModule } from "./prisma/prisma.module";
import { ProjectsModule } from "./projects/projects.module";
import { ReportsModule } from "./reports/reports.module";
import { UnitsModule } from "./units/units.module";
import { UsersModule } from "./users/users.module";
import { WarehouseModule } from "./warehouse/warehouse.module";

@Module({
  imports: [
    PrismaModule,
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
    NotificationsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}

import { Module } from "@nestjs/common";
import { AdminAccountsService } from "./admin-accounts.service";
import { AdminCompaniesService } from "./admin-companies.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Module({ controllers: [AdminController], providers: [AdminService, AdminAccountsService, AdminCompaniesService] })
export class AdminModule {}

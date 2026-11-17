import { Module } from "@nestjs/common";
import { AdminAccountsService } from "./admin-accounts.service";
import { AdminController } from "./admin.controller";
import { AdminService } from "./admin.service";

@Module({ controllers: [AdminController], providers: [AdminService, AdminAccountsService] })
export class AdminModule {}

import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put, UseGuards } from "@nestjs/common";
import { IsDefined } from "class-validator";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RecordPermissionGuard } from "./record-permission.guard";
import { RecordsService } from "./records.service";

class SaveRecordDto {
  @IsDefined()
  data!: unknown;
}

@Controller("records")
@UseGuards(RecordPermissionGuard)
export class RecordsController {
  constructor(private readonly service: RecordsService) {}

  @Get(":kind")
  list(@Param("kind") kind: string, @CurrentUser() user: AuthUser) {
    return this.service.list(user.tenantId, kind);
  }

  @Post(":kind")
  @HttpCode(HttpStatus.OK)
  add(@Param("kind") kind: string, @Body() body: SaveRecordDto, @CurrentUser() user: AuthUser) {
    return this.service.save(user.tenantId, kind, undefined, body.data, user);
  }

  @Put(":kind/:key")
  put(@Param("kind") kind: string, @Param("key") key: string, @Body() body: SaveRecordDto, @CurrentUser() user: AuthUser) {
    return this.service.save(user.tenantId, kind, key, body.data, user);
  }
}

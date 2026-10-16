import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from "@nestjs/common";
import { IsDefined } from "class-validator";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RecordsService } from "./records.service";

class SaveRecordDto {
  @IsDefined()
  data!: unknown;
}

@Controller("records")
export class RecordsController {
  constructor(private readonly service: RecordsService) {}

  @Get(":kind")
  list(@Param("kind") kind: string) {
    return this.service.list(kind);
  }

  @Post(":kind")
  @HttpCode(HttpStatus.OK)
  add(@Param("kind") kind: string, @Body() body: SaveRecordDto, @CurrentUser() user: AuthUser) {
    return this.service.save(kind, undefined, body.data, user);
  }

  @Put(":kind/:key")
  put(@Param("kind") kind: string, @Param("key") key: string, @Body() body: SaveRecordDto, @CurrentUser() user: AuthUser) {
    return this.service.save(kind, key, body.data, user);
  }
}

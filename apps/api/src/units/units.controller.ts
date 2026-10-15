import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateUnitDto, ImportUnitsDto } from "./import-units.dto";
import { UnitsService } from "./units.service";

@Controller("units")
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  list() {
    return this.units.list();
  }

  @Post()
  add(@Body() body: CreateUnitDto, @CurrentUser() user: AuthUser) {
    return this.units.add(body, user.name);
  }

  @Post(":id/book")
  @HttpCode(HttpStatus.OK)
  book(@Param("id") id: string) {
    return this.units.book(id);
  }

  @Post("import")
  @HttpCode(HttpStatus.OK)
  importRows(@Body() body: ImportUnitsDto) {
    return this.units.importRows(body);
  }
}

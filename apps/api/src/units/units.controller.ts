import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { ImportUnitsDto } from "./import-units.dto";
import { UnitsService } from "./units.service";

@Controller("units")
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  list() {
    return this.units.list();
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

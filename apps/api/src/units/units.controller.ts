import { Body, Controller, Get, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ImportUnitsDto } from "./import-units.dto";
import { UnitsService } from "./units.service";

@Controller("units")
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Get()
  list() {
    return this.units.list();
  }

  @Post("import")
  @HttpCode(HttpStatus.OK)
  importRows(@Body() body: ImportUnitsDto) {
    return this.units.importRows(body);
  }
}

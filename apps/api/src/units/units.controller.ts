import { Body, Controller, HttpCode, HttpStatus, Post } from "@nestjs/common";
import { ImportUnitsDto } from "./import-units.dto";
import { UnitsService } from "./units.service";

@Controller("units")
export class UnitsController {
  constructor(private readonly units: UnitsService) {}

  @Post("import")
  @HttpCode(HttpStatus.OK)
  importRows(@Body() body: ImportUnitsDto) {
    return this.units.importRows(body);
  }
}

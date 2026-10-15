import { Controller, Get } from "@nestjs/common";
import { ConstructionService } from "./construction.service";

@Controller("construction")
export class ConstructionController {
  constructor(private readonly service: ConstructionService) {}

  @Get()
  list() {
    return this.service.list();
  }
}

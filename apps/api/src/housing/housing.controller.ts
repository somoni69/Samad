import { Controller, Get } from "@nestjs/common";
import { HousingService } from "./housing.service";

@Controller("housing")
export class HousingController {
  constructor(private readonly housing: HousingService) {}

  @Get()
  list() {
    return this.housing.list();
  }
}

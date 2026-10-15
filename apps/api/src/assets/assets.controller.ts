import { Body, Controller, Get, Post } from "@nestjs/common";
import { AssetsService } from "./assets.service";
import { CreateAssetDto } from "./create-asset.dto";

@Controller("assets")
export class AssetsController {
  constructor(private readonly assets: AssetsService) {}

  @Get()
  list() {
    return this.assets.list();
  }

  @Post()
  create(@Body() body: CreateAssetDto) {
    return this.assets.create(body);
  }
}

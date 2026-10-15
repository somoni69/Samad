import { Body, Controller, ForbiddenException, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { CreateSmsTemplateDto, ToggleModuleDto, UpdateRuleDto } from "./settings.dto";
import { SettingsService } from "./settings.service";

// demo canSee(): the modules and rules pages are director-only
function directorOnly(user: AuthUser) {
  if (user.role !== "director") throw new ForbiddenException("Only a director can change this setting");
}

@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  @Get()
  get() {
    return this.settings.get();
  }

  @Post("modules/:key")
  @HttpCode(HttpStatus.OK)
  toggleModule(@Param("key") key: string, @Body() body: ToggleModuleDto, @CurrentUser() user: AuthUser) {
    directorOnly(user);
    return this.settings.toggleModule(key, body.enabled, user.name);
  }

  @Post("rules/:id")
  @HttpCode(HttpStatus.OK)
  updateRule(@Param("id") id: string, @Body() body: UpdateRuleDto, @CurrentUser() user: AuthUser) {
    directorOnly(user);
    return this.settings.updateRule(id, body, user.name);
  }

  @Post("sms-templates")
  addSms(@Body() body: CreateSmsTemplateDto, @CurrentUser() user: AuthUser) {
    return this.settings.addSmsTemplate(body, user.name);
  }
}

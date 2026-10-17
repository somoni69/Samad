import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { CreateSmsTemplateDto, ToggleModuleDto, UpdateRuleDto } from "./settings.dto";
import { SettingsService } from "./settings.service";

@Controller("settings")
export class SettingsController {
  constructor(private readonly settings: SettingsService) {}

  /** No right required: the module flags decide what the shell renders for any signed-in user. */
  @Get()
  get(@CurrentUser() user: AuthUser) {
    return this.settings.get(user.tenantId);
  }

  @Post("modules/:key")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("modules", "edit")
  toggleModule(@Param("key") key: string, @Body() body: ToggleModuleDto, @CurrentUser() user: AuthUser) {
    return this.settings.toggleModule(user.tenantId, key, body.enabled, user.name);
  }

  @Post("rules/:id")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("rules", "edit")
  updateRule(@Param("id") id: string, @Body() body: UpdateRuleDto, @CurrentUser() user: AuthUser) {
    return this.settings.updateRule(user.tenantId, id, body, user.name);
  }

  @Post("sms-templates")
  @RequirePermission("sms", "create")
  addSms(@Body() body: CreateSmsTemplateDto, @CurrentUser() user: AuthUser) {
    return this.settings.addSmsTemplate(user.tenantId, body, user.name);
  }
}

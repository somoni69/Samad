import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Patch, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { RequirePermission } from "../auth/require-permission.decorator";
import { ProjectsService } from "./projects.service";
import {
  CreateBlockDto,
  CreateProjectDto,
  FacadeDto,
  FacadeFitDto,
  PlannedBudgetDto,
  SetForemanDto,
  ShowProgressDto,
  UpdateBlockDto,
  UpdateProjectDto,
} from "./structure.dto";

@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  @RequirePermission(["projects", "chess"], "view")
  list(@CurrentUser() user: AuthUser) {
    return this.projects.list(user.tenantId);
  }

  @Get(":id/units")
  @RequirePermission(["projects", "chess"], "view")
  units(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.units(user.tenantId, id);
  }

  @Post()
  @RequirePermission("projects", "create")
  addProject(@Body() body: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.addProject(user.tenantId, body, user.name);
  }

  @Post(":id/blocks")
  @RequirePermission("projects", "create")
  addBlock(@Param("id") id: string, @Body() body: CreateBlockDto, @CurrentUser() user: AuthUser) {
    return this.projects.addBlock(user.tenantId, id, body, user.name);
  }

  @Patch("blocks/:id")
  @RequirePermission("projects", "edit")
  updateBlock(@Param("id") id: string, @Body() body: UpdateBlockDto, @CurrentUser() user: AuthUser) {
    return this.projects.updateBlock(user.tenantId, id, body, user.name);
  }

  @Delete("blocks/:id")
  @RequirePermission("projects", "edit")
  removeBlock(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.removeBlock(user.tenantId, id, user.name);
  }

  @Patch(":id")
  @RequirePermission("projects", "edit")
  updateProject(@Param("id") id: string, @Body() body: UpdateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.updateProject(user.tenantId, id, body, user.name);
  }

  @Delete(":id")
  @RequirePermission("projects", "edit")
  removeProject(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.removeProject(user.tenantId, id, user.name);
  }

  @Post("blocks/:id/verify")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  verify(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.verify(user.tenantId, id, user.name);
  }

  @Post("blocks/:id/commission")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  commission(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.commission(user.tenantId, id, user.name);
  }

  @Post("blocks/:id/show-progress")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  showProgress(@Param("id") id: string, @Body() body: ShowProgressDto, @CurrentUser() user: AuthUser) {
    return this.projects.setShowProgress(user.tenantId, id, body.value, user.name);
  }

  @Post("blocks/:id/planned-budget")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  plannedBudget(@Param("id") id: string, @Body() body: PlannedBudgetDto, @CurrentUser() user: AuthUser) {
    return this.projects.setPlannedBudget(user.tenantId, id, body.plannedBudgetTjs, user.name);
  }

  @Post("blocks/:id/facade")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  facade(@Param("id") id: string, @Body() body: FacadeDto, @CurrentUser() user: AuthUser) {
    return this.projects.setFacade(user.tenantId, id, body.dataUrl ?? null, user.name);
  }

  @Post("blocks/:id/facade-fit")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("projects", "edit")
  facadeFit(@Param("id") id: string, @Body() body: FacadeFitDto, @CurrentUser() user: AuthUser) {
    return this.projects.setFacadeFit(user.tenantId, id, body, user.name);
  }

  @Post("blocks/:id/foreman")
  @HttpCode(HttpStatus.OK)
  @RequirePermission("schedule", "edit")
  foreman(@Param("id") id: string, @Body() body: SetForemanDto, @CurrentUser() user: AuthUser) {
    return this.projects.setForeman(user.tenantId, id, body.employeeId, user.name);
  }
}

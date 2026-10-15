import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post } from "@nestjs/common";
import { CurrentUser, type AuthUser } from "../auth/auth-user";
import { ProjectsService } from "./projects.service";
import { CreateBlockDto, CreateProjectDto, FacadeDto, PlannedBudgetDto, ShowProgressDto } from "./structure.dto";

@Controller("projects")
export class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Get()
  list() {
    return this.projects.list();
  }

  @Get(":id/units")
  units(@Param("id") id: string) {
    return this.projects.units(id);
  }

  @Post()
  addProject(@Body() body: CreateProjectDto, @CurrentUser() user: AuthUser) {
    return this.projects.addProject(body, user.name);
  }

  @Post(":id/blocks")
  addBlock(@Param("id") id: string, @Body() body: CreateBlockDto, @CurrentUser() user: AuthUser) {
    return this.projects.addBlock(id, body, user.name);
  }

  @Post("blocks/:id/verify")
  @HttpCode(HttpStatus.OK)
  verify(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    return this.projects.verify(id, user.name);
  }

  @Post("blocks/:id/show-progress")
  @HttpCode(HttpStatus.OK)
  showProgress(@Param("id") id: string, @Body() body: ShowProgressDto, @CurrentUser() user: AuthUser) {
    return this.projects.setShowProgress(id, body.value, user.name);
  }

  @Post("blocks/:id/planned-budget")
  @HttpCode(HttpStatus.OK)
  plannedBudget(@Param("id") id: string, @Body() body: PlannedBudgetDto, @CurrentUser() user: AuthUser) {
    return this.projects.setPlannedBudget(id, body.plannedBudgetTjs, user.name);
  }

  @Post("blocks/:id/facade")
  @HttpCode(HttpStatus.OK)
  facade(@Param("id") id: string, @Body() body: FacadeDto, @CurrentUser() user: AuthUser) {
    return this.projects.setFacade(id, body.dataUrl ?? null, user.name);
  }
}

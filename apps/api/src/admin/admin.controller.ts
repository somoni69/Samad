import { Body, Controller, Get, HttpCode, HttpStatus, Ip, Param, Patch, Post, Req, Res, UseGuards } from "@nestjs/common";
import { IsBoolean, IsEmail, IsIn, IsNotEmpty, IsOptional, IsString, Matches, MaxLength, MinLength } from "class-validator";
import type { Response } from "express";
import { Public } from "../auth/public.decorator";
import { AdminAccountsService, MIN_ADMIN_PASSWORD } from "./admin-accounts.service";
import { AdminCompaniesService } from "./admin-companies.service";
import { listAdminActions, recordAdminAction } from "./admin-actions";
import { ADMIN_ROLES, adminTokenFromCookie, clearAdminCookie, setAdminCookie, verifyAdminToken, type AdminRole } from "./admin-auth";
import { UpdateLicenceDto } from "./admin.dto";
import { PlatformAdminGuard, PlatformFullAdminGuard, PlatformOwnerGuard, type AdminRequest } from "./admin.guard";
import { AdminService } from "./admin.service";

class AdminLoginDto {
  @IsString()
  @IsNotEmpty()
  email!: string;

  @IsString()
  @IsNotEmpty()
  password!: string;

  /** Six digits from the authenticator app; absent on the first step. */
  @IsOptional()
  @Matches(/^\s*\d{3}\s?\d{3}\s*$/, { message: "Код — шесть цифр из приложения" })
  code?: string;
}

class CreateAdminDto {
  @IsEmail({}, { message: "Укажите почту" })
  @MaxLength(200)
  email!: string;

  @IsString()
  @MaxLength(120)
  name!: string;

  /** "manager" works with connection requests only. Absent means a full administrator. */
  @IsOptional()
  @IsIn(ADMIN_ROLES, { message: "Роль: admin или manager" })
  role?: AdminRole;
}

class UpdateAdminDto {
  @IsOptional()
  @IsIn(ADMIN_ROLES, { message: "Роль: admin или manager" })
  role?: AdminRole;

  @IsOptional()
  @IsBoolean()
  active?: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  name?: string;

  @IsOptional()
  @IsBoolean()
  resetPassword?: boolean;

  @IsOptional()
  @IsBoolean()
  resetTwoFactor?: boolean;
}

class CreateCompanyDto {
  @IsString()
  @IsNotEmpty({ message: "Укажите название компании" })
  @MaxLength(160)
  company!: string;

  @IsOptional()
  @IsString()
  @MaxLength(80)
  city?: string;

  @IsString()
  @IsNotEmpty({ message: "Укажите имя директора" })
  @MaxLength(120)
  directorName!: string;

  @IsEmail({}, { message: "Укажите почту директора" })
  @MaxLength(200)
  directorEmail!: string;

  @IsOptional()
  @IsString()
  @MaxLength(60)
  requestId?: string;
}

class UpdateRequestDto {
  @IsOptional()
  @IsString()
  @MaxLength(20)
  status?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}

class ChangePasswordDto {
  @IsString()
  @IsNotEmpty()
  current!: string;

  @IsString()
  @MinLength(MIN_ADMIN_PASSWORD, { message: `Пароль администратора — не короче ${MIN_ADMIN_PASSWORD} символов` })
  @MaxLength(200)
  next!: string;
}

/**
 * Samad's admin panel: every customer company, its packages, seats, status and prices, and Samad's own administrators.
 * @Public: the staff session guard does not apply here; the admin cookie is checked by PlatformAdminGuard.
 */
@Public()
@Controller("admin")
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly accounts: AdminAccountsService,
    private readonly companies: AdminCompaniesService,
  ) {}

  /**
   * Two steps on one route. Password alone answers `{ step: "code" }` (or `"setup"` with the secret on the first
   * sign-in) and sets no cookie; password with the code answers `{ step: "done" }` and opens the session.
   */
  @Post("auth/login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: AdminLoginDto, @Ip() ip: string, @Res({ passthrough: true }) response: Response) {
    const result = await this.accounts.login(body.email, body.password, body.code, ip);
    if (result.step !== "done") return result;
    setAdminCookie(response, result.token);
    return { step: "done", ok: true, email: result.email };
  }

  @Post("auth/logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Req() request: AdminRequest, @Ip() ip: string, @Res({ passthrough: true }) response: Response) {
    // No guard here: an expired cookie must still be able to sign out. The step is logged only for a live session.
    const admin = await verifyAdminToken(adminTokenFromCookie(request.headers.cookie));
    if (admin) await recordAdminAction({ adminEmail: admin.email, action: "logout", ip });
    clearAdminCookie(response);
    return { ok: true };
  }

  @Get("auth/me")
  @UseGuards(PlatformAdminGuard)
  me(@Req() request: AdminRequest) {
    return { email: request.admin!.email, name: request.admin!.name, owner: request.admin!.owner, role: request.admin!.role };
  }

  @Post("auth/password")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformAdminGuard)
  async changePassword(@Body() body: ChangePasswordDto, @Req() request: AdminRequest, @Ip() ip: string, @Res({ passthrough: true }) response: Response) {
    setAdminCookie(response, await this.accounts.changeOwnPassword(request.admin!, body.current, body.next, ip));
    return { ok: true };
  }

  @Post("auth/two-factor/reset")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformAdminGuard)
  async resetTwoFactor(@Req() request: AdminRequest, @Ip() ip: string, @Res({ passthrough: true }) response: Response) {
    await this.accounts.resetOwnTwoFactor(request.admin!, ip);
    clearAdminCookie(response);
    return { ok: true };
  }

  @Get("admins")
  @UseGuards(PlatformOwnerGuard)
  admins() {
    return this.accounts.list();
  }

  @Post("admins")
  @UseGuards(PlatformOwnerGuard)
  createAdmin(@Body() body: CreateAdminDto, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.accounts.create(body.email, body.name, body.role ?? "admin", request.admin!, ip);
  }

  @Patch("admins/:id")
  @UseGuards(PlatformOwnerGuard)
  updateAdmin(@Param("id") id: string, @Body() body: UpdateAdminDto, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.accounts.update(id, body, request.admin!, ip);
  }

  @Get("errors")
  @UseGuards(PlatformFullAdminGuard)
  errors() {
    return this.admin.errors();
  }

  @Post("errors/resolve-all")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformFullAdminGuard)
  resolveAllErrors(@Req() request: AdminRequest, @Ip() ip: string) {
    return this.admin.resolveErrors(null, request.admin!.email, ip);
  }

  @Post("errors/:id/resolve")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformFullAdminGuard)
  resolveError(@Param("id") id: string, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.admin.resolveErrors(id, request.admin!.email, ip);
  }

  @Get("tenants")
  @UseGuards(PlatformFullAdminGuard)
  list() {
    return this.admin.list();
  }

  @Patch("tenants/:id")
  @UseGuards(PlatformFullAdminGuard)
  update(@Param("id") id: string, @Body() body: UpdateLicenceDto, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.admin.update(id, body, request.adminEmail ?? "admin", ip);
  }

  /** A company connected by Samad: the company and its director, who signs in by the phone given here. Managers may do it too. */
  @Post("tenants")
  @UseGuards(PlatformAdminGuard)
  createCompany(@Body() body: CreateCompanyDto, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.companies.create(body, request.admin!.email, ip);
  }

  @Post("tenants/:id/invite")
  @HttpCode(HttpStatus.OK)
  @UseGuards(PlatformAdminGuard)
  resendInvite(@Param("id") id: string, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.companies.resendInvite(id, request.admin!.email, ip);
  }

  /** Requests from «Связаться с менеджером», the newest first: administrators and managers. */
  @Get("requests")
  @UseGuards(PlatformAdminGuard)
  requests() {
    return this.companies.requests();
  }

  @Patch("requests/:id")
  @UseGuards(PlatformAdminGuard)
  updateRequest(@Param("id") id: string, @Body() body: UpdateRequestDto, @Req() request: AdminRequest, @Ip() ip: string) {
    return this.companies.updateRequest(id, body, request.admin!.email, ip);
  }

  /** Every full administrator reads the journal; nobody changes or deletes it from the panel. */
  @Get("actions")
  @UseGuards(PlatformFullAdminGuard)
  actions() {
    return listAdminActions();
  }
}
